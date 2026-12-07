"""Start Brackenreach and its local storyteller."""

from contextlib import ExitStack, contextmanager, nullcontext
from http.client import HTTPException
import os
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from threading import Lock
from zipfile import BadZipFile

from . import app
from .model_process import open_isolated_model, run_isolated_model
from .model_setup import ENGINE_EXECUTABLE, MODEL_ASSETS, engine_directory, setup_engine, setup_models, worker_libraries
from .narrator import Narrator, configured_timeout


RUNTIME = app.ROOT / ".runtime"
MODEL_ID = "qwen2.5-7b-instruct"
WORKER_SCRIPT = Path(__file__).with_name("model_worker.py")
BUNDLED_PYTHON_FILES = (
    "python.exe", "python314.dll", "python314.zip", "python314._pth", "vcruntime140.dll",
    "vcruntime140_1.dll", "_ctypes.pyd", "libffi-8.dll",
)


def bundled_python_files():
    executable = Path(sys.executable)
    directory = WORKER_SCRIPT.resolve().parents[2] / "python"
    if executable != directory / "python.exe" or not WORKER_SCRIPT.is_file():
        return ()
    files = tuple(directory / name for name in BUNDLED_PYTHON_FILES)
    if not all(path.is_file() for path in files):
        return ()
    if (directory / "python314._pth").read_text(encoding="ascii").splitlines() != [
        "python314.zip", ".", r"..\game",
    ]:
        return ()
    return files


class LocalStoryteller:
    def __init__(self, runtime, executable, *, cpu=False, recover_resident=False):
        self.runtime = runtime.resolve()
        self.executable = executable.resolve()
        self.weights = tuple(self.runtime / "models" / asset.name for asset in MODEL_ASSETS)
        self.libraries = tuple(worker_libraries(self.executable.parent, cpu=cpu))
        self.cpu = cpu
        self.timeout = configured_timeout(120.0 if cpu else 60.0)
        self.lock = Lock()
        self.worker = None
        self.worker_resources = ExitStack()
        self._recovery_available = recover_resident
        self._recovery_pending = False
        self.environment = {name: os.environ[name] for name in ("SYSTEMROOT", "WINDIR") if name in os.environ}

    def start_resident(self):
        try:
            python_files = bundled_python_files()
            if not python_files:
                return False
            with ExitStack() as startup:
                scratch = Path(startup.enter_context(TemporaryDirectory(prefix="worker-", dir=self.runtime)))
                command = [str(python_files[0]), "-I", "-B", str(WORKER_SCRIPT),
                           str(self.executable.parent), str(self.weights[0]), "cpu" if self.cpu else "vulkan"]
                worker = startup.enter_context(open_isolated_model(
                    command, cwd=self.executable.parent, env=self.environment,
                    readable=(*python_files, WORKER_SCRIPT, *self.libraries, *self.weights),
                    scratch=scratch, directories=(python_files[0].parent,),
                ))
                if worker.receive(timeout=self.timeout).get("ready") is not True:
                    return False
                self.worker_resources = startup.pop_all()
                self.worker = worker
                return True
        except (OSError, ValueError):
            return False

    def _close_resident(self):
        self.worker = None
        try:
            self.worker_resources.close()
        except OSError:
            # Cleanup runs after the process has been terminated.
            pass

    def close(self):
        with self.lock:
            self._recovery_pending = False
            self._close_resident()

    def __call__(self, system_prompt, context, limit, temperature):
        # The tokenizer recognizes role markers. Encode angle brackets in the
        # untrusted JSON so player text cannot add a ChatML role to this prompt.
        context = context.replace("<", r"\u003c").replace(">", r"\u003e")
        prompt = (f"<|im_start|>system\n{system_prompt}<|im_end|>\n"
                  f"<|im_start|>user\n{context}<|im_end|>\n<|im_start|>assistant\n")
        prompt = prompt.encode("utf-8", errors="backslashreplace")
        if len(prompt) > 32_768 or not self.lock.acquire(blocking=False):
            return None
        try:
            if self._recovery_pending:
                self._recovery_pending = False
                if not self.start_resident():
                    return None
            if self.worker is not None:
                try:
                    reply = self.worker.request(
                        {"prompt": prompt.decode("utf-8"), "limit": limit, "temperature": temperature},
                        timeout=self.timeout,
                    )
                    if "text" not in reply or (reply["text"] is not None and not isinstance(reply["text"], str)):
                        raise ValueError("Invalid storyteller response.")
                    return reply["text"]
                except (OSError, ValueError):
                    # End the broken job before the next turn can restart it.
                    # One restart per launcher session avoids repeated warm-up on a persistent failure.
                    self._close_resident()
                    self._recovery_pending = self._recovery_available
                    self._recovery_available = False
                    return None
            with TemporaryDirectory(prefix="turn-", dir=self.runtime) as directory:
                scratch = Path(directory)
                prompt_path = scratch / "prompt.txt"
                prompt_path.write_bytes(prompt)
                command = [
                    str(self.executable), "--model", str(self.weights[0]), "--file", str(prompt_path),
                    "--ctx-size", "6144", "--n-predict", str(limit), "--temp", str(temperature),
                    "--n-gpu-layers", "0" if self.cpu else "99", "--offline", "--no-conversation",
                    "--no-display-prompt", "--no-perf", "--no-escape", "--simple-io", "--color", "off",
                    "--verbosity", "0",
                ]
                if self.cpu:
                    command += ["--device", "none"]
                output = run_isolated_model(
                    command, cwd=self.executable.parent, env=self.environment,
                    readable=(self.executable, *self.libraries, *self.weights, prompt_path),
                    scratch=scratch, timeout=self.timeout,
                )
                if output:
                    return output.decode("utf-8").rstrip().removesuffix(" [end of text]").strip()
        except (OSError, UnicodeError):
            return None
        finally:
            self.lock.release()


def cached_engines(runtime):
    layouts = (("vulkan", True), ("cpu", True), ("vulkan", False))
    return [(backend, managed) for backend, managed in layouts
            if (engine_directory(runtime, backend, managed=managed) / ENGINE_EXECUTABLE).is_file()]


def get_local_model(runtime, *, install):
    layouts = (("vulkan", True), ("cpu", True)) if install else cached_engines(runtime)
    for backend, managed in layouts:
        try:
            executable = setup_engine(runtime, backend, install=install, managed_cache=managed)
            print(f"Starting the local storyteller (Qwen2.5 7B, {backend})…", flush=True)
            completion = LocalStoryteller(runtime, executable, cpu=backend == "cpu", recover_resident=True)
            if completion.start_resident() or completion(
                "Reply with the requested word.", "Reply with ready.", 8, 0.0,
            ):
                return completion
        except (OSError, HTTPException, BadZipFile):
            pass
        print(f"Could not verify or start the {backend} storyteller.", file=sys.stderr, flush=True)
    return None


@contextmanager
def local_narrator(runtime=RUNTIME, *, install=False):
    if os.environ.get("DND_AI_URL"):
        yield Narrator.from_environment()
        return
    if os.name != "nt":
        yield Narrator()
        return
    if not install and (not cached_engines(runtime) or
                        not all((runtime / "models" / asset.name).is_file() for asset in MODEL_ASSETS)):
        print("No complete local storyteller cache found. Using built-in narration.", flush=True)
        yield Narrator()
        return

    completion = None
    try:
        print("Checking local storyteller files…", flush=True)
        setup_models(runtime, install=install)
        completion = get_local_model(runtime, install=install)
    except (OSError, HTTPException):
        print("Could not verify or load the local storyteller files.", file=sys.stderr, flush=True)
    if completion:
        print("The local storyteller is ready.", flush=True)
        try:
            yield Narrator(model=MODEL_ID, local_completion=completion)
        finally:
            completion.close()
    else:
        print("Local model unavailable. Using built-in narration.", flush=True)
        yield Narrator()


def installed_directory():
    override = os.environ.get("BRACKENREACH_DATA_DIR")
    if override:
        return Path(override).expanduser().resolve()
    return Path(os.environ.get("LOCALAPPDATA") or Path.home()) / "Fenlatch Games" / "Brackenreach Data"


@contextmanager
def installed_session(directory):
    directory.mkdir(parents=True, exist_ok=True)
    if os.name != "nt":
        yield True
        return
    import msvcrt

    with (directory / "launcher.lock").open("a+b") as lock:
        try:
            msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
        except OSError:
            print("Brackenreach is already starting or running. Check the existing launcher window.", flush=True)
            yield False
            return
        yield True


def main():
    arguments = sys.argv[1:]
    installed = "--installed" in arguments
    built_in = "--built-in" in arguments
    sys.argv[1:] = [argument for argument in arguments if argument not in {"--installed", "--built-in"}]
    runtime = RUNTIME
    session = nullcontext(True)
    if installed:
        directory = installed_directory()
        sys.argv[1:1] = ["--db", str(directory / "saves" / "campaigns.sqlite3")]
        runtime = directory / "storyteller"
        session = installed_session(directory)
    if any(flag in sys.argv[1:] for flag in ("--help", "-h", "--review")):
        app.main()
        return
    with session as acquired:
        if not acquired:
            return
        if installed and not built_in and not os.environ.get("DND_AI_URL") and any(
            not (runtime / "models" / asset.name).is_file() for asset in MODEL_ASSETS
        ):
            print("First-time Qwen setup can download about 4.7 GB.", flush=True)
            print("To play with built-in narration, close this window and choose "
                  "Brackenreach (Built-in Narration) from Start.", flush=True)
        narration = nullcontext(Narrator()) if built_in else local_narrator(runtime, install=installed)
        with narration as narrator:
            app.main(narrator=narrator)


if __name__ == "__main__":
    main()
