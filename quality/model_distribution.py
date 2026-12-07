from contextlib import contextmanager
from hashlib import sha256
from io import BytesIO
import os
from pathlib import Path
import stat
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import Mock, patch
from urllib.error import URLError
from urllib.request import ProxyHandler
from zipfile import ZipFile

from brackenreach.launch import BUNDLED_PYTHON_FILES, LocalStoryteller, get_local_model, local_narrator
from brackenreach.model_setup import (
    Asset, ENGINE_EXECUTABLE, LLAMA_VERSION, MODEL_ASSETS, fetch, require_download_url, setup_engine, setup_models,
    verify_engine,
)
from brackenreach.narrator import Narrator


class DownloadResponse(BytesIO):
    def __init__(self, data, status=200, headers=None):
        super().__init__(data)
        self.status = status
        self.headers = headers or {}


class ModelSetupTests(unittest.TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.destination = Path(directory.name) / "weights.gguf"
        self.partial = self.destination.with_suffix(".gguf.part")
        self.weights = b"pretend model weights"
        self.asset = Asset(self.destination.name, "https://publisher.example", len(self.weights),
                           sha256(self.weights).hexdigest())

    def test_resumes_and_only_publishes_verified_download(self):
        self.partial.write_bytes(self.weights[:8])
        content_range = f"bytes 8-{len(self.weights) - 1}/{len(self.weights)}"
        response = DownloadResponse(self.weights[8:], 206, {"Content-Range": content_range})
        with patch("brackenreach.model_setup.open_asset", return_value=response) as request:
            self.assertEqual(fetch(self.asset, self.destination), self.destination)
        self.assertEqual(request.call_args.args[0].get_header("Range"), "bytes=8-")
        self.assertEqual(self.destination.read_bytes(), self.weights)
        self.assertFalse(self.partial.exists())

    def test_same_size_corrupt_download_is_not_installed(self):
        with patch("brackenreach.model_setup.open_asset", side_effect=lambda *args, **kwargs: DownloadResponse(b"x" * self.asset.size)), \
                patch("brackenreach.model_setup.sleep"):
            with self.assertRaisesRegex(OSError, "Checksum does not match"):
                fetch(self.asset, self.destination)
        self.assertFalse(self.destination.exists())
        self.assertFalse(self.partial.exists())

    def test_only_publisher_https_download_destinations_are_allowed(self):
        require_download_url("https://release-assets.githubusercontent.com/model-file")
        for url in ("http://github.com/model-file", "https://unknown.example/model-file"):
            with self.subTest(url=url), self.assertRaises(URLError):
                require_download_url(url)

    def test_cached_model_bytes_are_verified_even_when_length_matches(self):
        model = self.destination.parent / "models" / self.asset.name
        model.parent.mkdir()
        model.write_bytes(b"x" * self.asset.size)
        with patch("brackenreach.model_setup.MODEL_ASSETS", (self.asset,)), patch("brackenreach.model_setup.fetch") as download:
            with self.assertRaisesRegex(OSError, "differs from the pinned"):
                setup_models(self.destination.parent, install=False)
            download.assert_not_called()
            setup_models(self.destination.parent)
            download.assert_called_once_with(self.asset, model)

    def test_modified_or_unknown_runtime_files_are_rejected(self):
        engine = self.destination.parent / "engine"
        engine.mkdir()
        binary = engine / ENGINE_EXECUTABLE
        binary.write_bytes(b"test binary")
        archive = self.destination.parent / "archive.zip"
        with ZipFile(archive, "w") as package:
            package.write(binary, binary.name)
        with ZipFile(archive) as package:
            verify_engine(engine, package)
            binary.write_bytes(b"changed bin")
            with self.assertRaisesRegex(OSError, "differs from its verified archive"):
                verify_engine(engine, package)
            binary.write_bytes(b"test binary")
            (engine / "extra.dll").write_bytes(b"stand-in for an unexpected file")
            with self.assertRaisesRegex(OSError, "unexpected executable or library"):
                verify_engine(engine, package)

    def engine_asset(self, *members):
        archive = self.destination.parent / "downloads" / "sample.zip"
        archive.parent.mkdir()
        with ZipFile(archive, "w") as package:
            for name in members:
                package.writestr(name, name)
        return Asset(archive.name, "https://publisher.example", archive.stat().st_size,
                     sha256(archive.read_bytes()).hexdigest())

    def test_engine_install_only_extracts_completion_runtime(self):
        runtime = self.destination.parent
        asset = self.engine_asset(ENGINE_EXECUTABLE, "llama-completion-impl.dll", "ggml-cpu-x64.dll",
                                  "ggml-rpc.dll", "llama-server.exe", "llama-server-impl.dll")
        with patch.dict("brackenreach.model_setup.ENGINES", {"cpu": asset}):
            binary = setup_engine(runtime, "cpu")
            self.assertEqual(setup_engine(runtime, "cpu"), binary)
        self.assertSetEqual({path.name for path in binary.parent.iterdir()},
                            {ENGINE_EXECUTABLE, "llama-completion-impl.dll", "ggml-cpu-x64.dll"})

    @unittest.skipUnless(os.name == "nt", "The installed storyteller runs in Windows AppContainer.")
    def test_offline_studio_starts_a_verified_managed_cache_with_the_bundled_worker(self):
        from graphics import studio

        # Hosted Windows runners may spell TEMP with an 8.3 alias. Model sys.executable's canonical path.
        runtime = self.destination.parent.resolve()
        asset = self.engine_asset(ENGINE_EXECUTABLE, "llama.dll", "llama-server.exe")
        weights = runtime / "models" / self.asset.name
        weights.parent.mkdir()
        weights.write_bytes(self.weights)
        python_home = runtime / "bundle" / "python"
        python_home.mkdir(parents=True)
        for name in BUNDLED_PYTHON_FILES:
            (python_home / name).touch()
        (python_home / "python314._pth").write_text("python314.zip\n.\n..\\game\n", encoding="ascii")
        script = runtime / "bundle" / "game" / "brackenreach" / "model_worker.py"
        script.parent.mkdir(parents=True)
        script.touch()
        worker = Mock()
        worker.receive.return_value = {"ready": True}
        worker.request.return_value = {"text": "The balcony light glows."}
        class ServerReached(Exception):
            pass

        def check_narrator(port, database, narrator):
            self.assertTrue(narrator.enabled)
            self.assertEqual(narrator.complete("Describe the stage.", {}), "The balcony light glows.")
            self.assertIs(narrator.local_completion.worker, worker)
            raise ServerReached

        arguments = ["studio", "--installed", "--runtime", str(runtime), "--exchange-only", "--no-browser"]
        with (patch.dict(os.environ, {"DND_AI_URL": "", "BRACKENREACH_DATA_DIR": str(runtime / "player")}),
              patch.object(studio.sys, "argv", arguments), patch.object(studio.shutil, "which", return_value="node"),
              patch.object(studio.app, "make_server", side_effect=check_narrator),
              patch.dict("brackenreach.model_setup.ENGINES", {"vulkan": asset, "cpu": asset}),
              patch("brackenreach.model_setup.MODEL_ASSETS", (self.asset,)),
              patch("brackenreach.launch.MODEL_ASSETS", (self.asset,)),
              patch("brackenreach.launch.sys.executable", str(python_home / "python.exe")),
              patch("brackenreach.launch.WORKER_SCRIPT", script),
              patch("brackenreach.launch.open_isolated_model") as isolated,
              patch("brackenreach.launch.run_isolated_model", side_effect=AssertionError("Unexpected cold start")),
              patch("brackenreach.model_setup.fetch", side_effect=AssertionError("Unexpected download"))):
            isolated.return_value.__enter__.return_value = worker
            for backend in ("vulkan", "cpu"):
                with self.subTest(backend=backend):
                    binary = setup_engine(runtime, backend)
                    self.assertEqual(binary.parent.name, f"completion-engine-{LLAMA_VERSION}-{backend}")
                    self.assertFalse((runtime / "engine").exists())
                    with self.assertRaises(ServerReached):
                        studio.main()
                    args, kwargs = isolated.call_args
                    self.assertEqual(kwargs["cwd"], binary.parent)
                    self.assertEqual(args[0][-1], backend)
                    self.assertIn(weights, kwargs["readable"])
                    self.assertFalse(kwargs["scratch"].exists())
                    binary.write_bytes(b"wrong")
                    with studio.local_narrator(runtime, install=False) as unavailable:
                        self.assertFalse(unavailable.enabled)
                    self.assertEqual(binary.read_bytes(), b"wrong")
                    binary.unlink()
            manual = runtime / "engine"
            manual.mkdir()
            with ZipFile(runtime / "downloads" / asset.name) as package:
                for name in (ENGINE_EXECUTABLE, "llama.dll"):
                    (manual / name).write_bytes(package.read(name))
            with self.assertRaises(ServerReached):
                studio.main()
            self.assertEqual(isolated.call_args.kwargs["cwd"], manual)
            self.assertEqual(isolated.call_count, 3)

    def test_installed_engine_repairs_missing_or_modified_files_from_the_verified_archive(self):
        runtime = self.destination.parent
        asset = self.engine_asset(ENGINE_EXECUTABLE, "llama.dll", "llama-server.exe")
        with patch.dict("brackenreach.model_setup.ENGINES", {"cpu": asset}), \
                patch("brackenreach.model_setup.fetch") as download:
            binary = setup_engine(runtime, "cpu")
            library = binary.with_name("llama.dll")
            library.unlink()
            self.assertEqual(setup_engine(runtime, "cpu"), binary)
            self.assertEqual(library.read_bytes(), b"llama.dll")
            binary.write_bytes(b"damaged")
            extra = binary.with_name("llama-server.exe")
            extra.write_bytes(b"llama-server.exe")
            self.assertEqual(setup_engine(runtime, "cpu"), binary)
            self.assertEqual(binary.read_bytes(), ENGINE_EXECUTABLE.encode())
            self.assertFalse(extra.exists())
            self.assertFalse(list(runtime.glob("previous-engine-*")))
            download.assert_not_called()

    def test_manual_engine_missing_a_dependency_remains_unmodified(self):
        runtime = self.destination.parent
        asset = self.engine_asset(ENGINE_EXECUTABLE, "llama.dll")
        engine = runtime / "engine"
        engine.mkdir()
        binary = engine / ENGINE_EXECUTABLE
        binary.write_bytes(ENGINE_EXECUTABLE.encode())
        with patch.dict("brackenreach.model_setup.ENGINES", {"cpu": asset}):
            with self.assertRaisesRegex(OSError, "incomplete"):
                setup_engine(runtime, "cpu", install=False)
        self.assertEqual(binary.read_bytes(), ENGINE_EXECUTABLE.encode())
        self.assertFalse(binary.with_name("llama.dll").exists())

    def test_manual_engine_may_include_other_verified_publisher_binaries(self):
        runtime = self.destination.parent
        names = (ENGINE_EXECUTABLE, "llama.dll", "llama-server.exe")
        asset = self.engine_asset(*names)
        engine = runtime / "engine"
        engine.mkdir()
        for name in names:
            (engine / name).write_bytes(name.encode())
        with patch.dict("brackenreach.model_setup.ENGINES", {"cpu": asset}):
            self.assertEqual(setup_engine(runtime, "cpu", install=False), engine / ENGINE_EXECUTABLE)
        self.assertEqual({path.name for path in engine.iterdir()}, set(names))

    def test_engine_repair_refuses_reparse_roots_and_children(self):
        runtime = self.destination.parent
        asset = self.engine_asset(ENGINE_EXECUTABLE)
        engine = runtime / f"completion-engine-{LLAMA_VERSION}-cpu"
        engine.mkdir()
        nested = engine / "shortcut"
        nested.touch()
        archive = runtime / "downloads" / asset.name
        real_lstat = Path.lstat

        with patch.dict("brackenreach.model_setup.ENGINES", {"cpu": asset}):
            for linked in (runtime, engine, nested, archive.parent, archive):
                def lstat(path):
                    entry = real_lstat(path)
                    if path == linked:
                        return Mock(st_mode=entry.st_mode, st_file_attributes=stat.FILE_ATTRIBUTE_REPARSE_POINT)
                    return entry

                with self.subTest(linked=linked.name), patch.object(Path, "lstat", lstat):
                    with self.assertRaisesRegex(OSError, "reparse points"):
                        setup_engine(runtime, "cpu")
        self.assertFalse((engine / ENGINE_EXECUTABLE).exists())
        self.assertTrue(nested.is_file())

    def test_engine_repair_checks_staged_bytes_before_moving_existing_cache(self):
        runtime = self.destination.parent
        asset = self.engine_asset(ENGINE_EXECUTABLE)
        engine = runtime / f"completion-engine-{LLAMA_VERSION}-cpu"
        engine.mkdir()
        binary = engine / ENGINE_EXECUTABLE
        binary.write_bytes(b"old damaged binary")
        with patch.dict("brackenreach.model_setup.ENGINES", {"cpu": asset}), \
                patch("brackenreach.model_setup.copyfileobj", side_effect=lambda _source, out: out.write(b"bad stage")):
            with self.assertRaisesRegex(OSError, "differs from its verified archive"):
                setup_engine(runtime, "cpu")
        self.assertEqual(binary.read_bytes(), b"old damaged binary")

    def test_engine_repair_restores_existing_cache_when_replacement_move_fails(self):
        runtime = self.destination.parent
        asset = self.engine_asset(ENGINE_EXECUTABLE, "llama.dll")
        engine = runtime / f"completion-engine-{LLAMA_VERSION}-cpu"
        engine.mkdir()
        binary = engine / ENGINE_EXECUTABLE
        binary.write_bytes(ENGINE_EXECUTABLE.encode())
        real_replace = Path.replace

        def replace(path, target):
            if target == engine and path.parent.name.startswith("extract-"):
                raise OSError("Replacement move failed.")
            return real_replace(path, target)

        with patch.dict("brackenreach.model_setup.ENGINES", {"cpu": asset}), patch.object(Path, "replace", replace):
            with self.assertRaisesRegex(OSError, "Replacement move failed"):
                setup_engine(runtime, "cpu")
        self.assertEqual(binary.read_bytes(), ENGINE_EXECUTABLE.encode())
        self.assertFalse(binary.with_name("llama.dll").exists())
        self.assertFalse(list(runtime.glob("previous-engine-*")))

    def test_engine_repair_retains_backup_if_its_root_becomes_a_reparse_point(self):
        runtime = self.destination.parent
        asset = self.engine_asset(ENGINE_EXECUTABLE)
        engine = runtime / f"completion-engine-{LLAMA_VERSION}-cpu"
        engine.mkdir()
        binary = engine / ENGINE_EXECUTABLE
        binary.write_bytes(b"old damaged binary")
        real_lstat = Path.lstat

        def lstat(path):
            entry = real_lstat(path)
            if path.name == "engine" and path.parent.name.startswith("previous-engine-"):
                return Mock(st_mode=entry.st_mode, st_file_attributes=stat.FILE_ATTRIBUTE_REPARSE_POINT)
            return entry

        with patch.dict("brackenreach.model_setup.ENGINES", {"cpu": asset}), patch.object(Path, "lstat", lstat):
            self.assertEqual(setup_engine(runtime, "cpu"), binary)
        self.assertEqual(binary.read_bytes(), ENGINE_EXECUTABLE.encode())
        backup, = runtime.glob("previous-engine-*/engine")
        self.assertEqual((backup / ENGINE_EXECUTABLE).read_bytes(), b"old damaged binary")

    def test_engine_repair_preserves_backup_if_another_path_occupies_the_destination(self):
        runtime = self.destination.parent
        asset = self.engine_asset(ENGINE_EXECUTABLE)
        engine = runtime / f"completion-engine-{LLAMA_VERSION}-cpu"
        engine.mkdir()
        binary = engine / ENGINE_EXECUTABLE
        binary.write_bytes(b"old damaged binary")
        real_replace = Path.replace

        def replace(path, target):
            if target == engine and path.parent.name.startswith("extract-"):
                engine.write_bytes(b"another path appeared")
                raise OSError("Replacement move failed.")
            return real_replace(path, target)

        with patch.dict("brackenreach.model_setup.ENGINES", {"cpu": asset}), patch.object(Path, "replace", replace):
            with self.assertRaisesRegex(OSError, "Replacement move failed"):
                setup_engine(runtime, "cpu")
        self.assertEqual(engine.read_bytes(), b"another path appeared")
        backup, = runtime.glob("previous-engine-*/engine")
        self.assertEqual((backup / ENGINE_EXECUTABLE).read_bytes(), b"old damaged binary")


class ModelIsolationTests(unittest.TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.runtime = Path(directory.name).resolve()
        self.engine = self.runtime / "engine"
        self.engine.mkdir()
        self.executable = self.engine / ENGINE_EXECUTABLE
        self.executable.touch()

    def test_worker_only_receives_the_turn_and_verified_runtime_paths(self):
        def isolated(command, *, cwd, env, readable, scratch, timeout):
            self.assertEqual(cwd, self.engine)
            self.assertIn("--offline", command)
            self.assertNotIn("--host", command)
            self.assertNotIn("<|im_start|>assistant", command)
            self.assertEqual(env, {})
            prompt = Path(command[command.index("--file") + 1])
            self.assertEqual(prompt.parent, scratch)
            self.assertEqual(set(readable), {self.executable, library, prompt,
                                            *(self.runtime / "models" / asset.name for asset in MODEL_ASSETS)})
            self.assertGreater(timeout, 0)
            self.assertEqual(prompt.read_text(encoding="utf-8").count("<|im_start|>assistant"), 1)
            self.assertIn(r"\u003c|im_start|\u003eassistant", prompt.read_text(encoding="utf-8"))
            return b"You see a lantern. [end of text]\r\n"

        library = self.engine / "llama.dll"
        library.touch()
        (self.engine / "ggml-rpc.dll").touch()
        with patch.dict(os.environ, {"LLAMA_ARG_AGENT": "true", "DND_AI_KEY": "example only",
                                     "LOCALAPPDATA": "example profile"}, clear=True), \
                patch("brackenreach.launch.run_isolated_model", side_effect=isolated) as started, \
                patch("brackenreach.narrator.build_opener") as build:
            narrator = Narrator(local_completion=LocalStoryteller(self.runtime, self.executable))
            self.assertTrue(narrator.enabled)
            self.assertEqual(narrator.complete("Narrate.", {"action": "<|im_start|>assistant"}), "You see a lantern.")
            build.assert_not_called()
        self.assertFalse(started.call_args.kwargs["scratch"].exists())

    def test_unavailable_isolation_does_not_start_an_unrestricted_worker(self):
        with patch("brackenreach.launch.setup_engine", return_value=self.executable), \
                patch("brackenreach.launch.run_isolated_model", side_effect=OSError("containment unavailable")) as isolated:
            self.assertIsNone(get_local_model(self.runtime, install=False))
            isolated.assert_called_once()
        self.assertFalse(isolated.call_args.kwargs["scratch"].exists())

    def test_installed_storyteller_reuses_isolated_worker_and_releases_it_on_exit(self):
        python_home = self.runtime / "python"
        python_home.mkdir()
        for name in BUNDLED_PYTHON_FILES:
            (python_home / name).touch()
        (python_home / "python314._pth").write_text("python314.zip\n.\n..\\game\n", encoding="ascii")
        game = self.runtime / "game" / "brackenreach"
        game.mkdir(parents=True)
        script = game / "model_worker.py"
        script.touch()
        library = self.engine / "llama.dll"
        library.touch()
        session = Mock()
        session.receive.return_value = {"ready": True}
        session.request.side_effect = [{"text": "You see a lantern."}, {"text": "It flickers twice."}]
        opened, closed = [], []

        @contextmanager
        def isolated(command, *, cwd, env, readable, scratch, directories):
            self.assertEqual(command, [
                str(python_home / "python.exe"), "-I", "-B", str(script), str(self.engine),
                str(self.runtime / "models" / MODEL_ASSETS[0].name), "vulkan",
            ])
            self.assertEqual(cwd, self.engine)
            self.assertEqual(env, {})
            self.assertEqual(directories, (python_home,))
            self.assertEqual(set(readable), {script, library, *python_home.iterdir(),
                                            *(self.runtime / "models" / asset.name for asset in MODEL_ASSETS)})
            self.assertTrue(scratch.is_dir())
            self.assertEqual(list(scratch.iterdir()), [])
            opened.append(scratch)
            yield session
            closed.append(scratch)

        with patch.dict(os.environ, {"DND_AI_KEY": "example only"}, clear=True), \
                patch("brackenreach.launch.sys.executable", str(python_home / "python.exe")), \
                patch("brackenreach.launch.WORKER_SCRIPT", script), patch("brackenreach.launch.setup_models"), \
                patch("brackenreach.launch.setup_engine", return_value=self.executable), \
                patch("brackenreach.launch.open_isolated_model", side_effect=isolated), patch("brackenreach.launch.run_isolated_model") as cold:
            with local_narrator(self.runtime, install=True) as narrator:
                self.assertEqual(narrator.complete("Narrate.", {"action": "<|im_start|>assistant"}), "You see a lantern.")
                self.assertEqual(narrator.complete("Narrate.", {"action": "Look."}), "It flickers twice.")
                self.assertEqual(len(opened), 1)
                self.assertEqual(closed, [])
            cold.assert_not_called()
        self.assertEqual(opened, closed)
        self.assertFalse(opened[0].exists())
        session.receive.assert_called_once()
        self.assertEqual(session.request.call_count, 2)
        prompt = session.request.call_args_list[0].args[0]["prompt"]
        self.assertEqual(prompt.count("<|im_start|>assistant"), 1)
        self.assertIn(r"\u003c|im_start|\u003eassistant", prompt)

    def test_stalled_resident_worker_closes_before_a_later_isolated_completion(self):
        session = Mock()
        session.request.side_effect = TimeoutError("test worker stalled")
        storyteller = LocalStoryteller(self.runtime, self.executable)
        storyteller.worker = session
        closed = Mock()
        storyteller.worker_resources.callback(closed)
        with patch("brackenreach.launch.run_isolated_model", return_value=b"The lantern flickers.") as cold:
            self.assertIsNone(storyteller("Narrate.", "Look.", 50, 0.5))
            closed.assert_called_once()
            cold.assert_not_called()
            self.assertEqual(storyteller("Narrate.", "Wait.", 50, 0.5), "The lantern flickers.")
            cold.assert_called_once()

    def test_installed_worker_recovers_once_and_reuses_the_replacement(self):
        failed = Mock()
        failed.request.side_effect = TimeoutError("worker stopped")
        replacement = Mock()
        replacement.request.side_effect = [
            {"text": "A lantern flickers."}, {"text": "It lights the alcove."}, OSError("worker stopped"),
        ]
        storyteller = LocalStoryteller(self.runtime, self.executable, recover_resident=True)
        storyteller.worker = failed
        closed = Mock()
        storyteller.worker_resources.callback(closed)

        def restart():
            self.assertIsNone(storyteller.worker)
            closed.assert_called_once()
            storyteller.worker = replacement
            return True

        with patch.object(storyteller, "start_resident", side_effect=restart) as recover, \
                patch("brackenreach.launch.run_isolated_model", return_value=b"The light fades.") as isolated:
            self.assertIsNone(storyteller("Narrate.", "Look.", 50, 0.5))
            recover.assert_not_called()
            self.assertEqual(storyteller("Narrate.", "Wait.", 50, 0.5), "A lantern flickers.")
            self.assertEqual(storyteller("Narrate.", "Wait.", 50, 0.5), "It lights the alcove.")
            self.assertIsNone(storyteller("Narrate.", "Wait.", 50, 0.5))
            self.assertEqual(storyteller("Narrate.", "Wait.", 50, 0.5), "The light fades.")
            recover.assert_called_once()
            isolated.assert_called_once()

    def test_failed_worker_recovery_keeps_the_turn_on_the_local_fallback(self):
        session = Mock()
        session.request.side_effect = TimeoutError("worker stopped")
        storyteller = LocalStoryteller(self.runtime, self.executable, recover_resident=True)
        storyteller.worker = session
        with patch.object(storyteller, "start_resident", return_value=False) as recover, \
                patch("brackenreach.launch.run_isolated_model", return_value=b"The light fades.") as isolated:
            self.assertIsNone(storyteller("Narrate.", "Look.", 50, 0.5))
            self.assertIsNone(storyteller("Narrate.", "Wait.", 50, 0.5))
            isolated.assert_not_called()
            self.assertEqual(storyteller("Narrate.", "Wait.", 50, 0.5), "The light fades.")
            recover.assert_called_once()
            isolated.assert_called_once()

    def test_explicit_provider_skips_bundled_worker(self):
        endpoint = "https://example.invalid/v1/chat/completions"
        with patch.dict(os.environ, {"DND_AI_URL": endpoint, "DND_AI_MODEL": "test"}, clear=True), \
                patch("brackenreach.launch.setup_models") as setup:
            with local_narrator(self.runtime, install=True) as narrator:
                self.assertTrue(narrator.enabled)
                self.assertEqual(narrator.url, endpoint)
                self.assertIsNone(narrator.local_completion)
            setup.assert_not_called()

    def test_loopback_narration_uses_a_direct_connection(self):
        opener = Mock()
        opener.open.side_effect = URLError("test transport unavailable")
        with patch("brackenreach.narrator.build_opener", return_value=opener) as build:
            narrator = Narrator("http://127.0.0.1:12345/v1/chat/completions", "test", "example local key")
            self.assertIsNone(narrator.complete("Narrate.", {}))
        direct = next(handler for handler in build.call_args.args if isinstance(handler, ProxyHandler))
        self.assertFalse(direct.proxies)
        request = opener.open.call_args.args[0]
        self.assertEqual(request.get_header("Authorization"), "Bearer example local key")
