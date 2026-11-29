"""Install the pinned local storyteller on the first installed launch."""

from dataclasses import dataclass
from hashlib import sha256
from http.client import HTTPException
from pathlib import Path
import re
from shutil import copyfileobj, disk_usage
from tempfile import TemporaryDirectory
from time import monotonic, sleep
from urllib.error import URLError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener
from zipfile import ZipFile


@dataclass(frozen=True)
class Asset:
    name: str
    url: str
    size: int
    sha256: str


LLAMA_VERSION = "b12843"
LLAMA_RELEASE = f"https://github.com/ggml-org/llama.cpp/releases/download/{LLAMA_VERSION}"
ENGINE_EXECUTABLE = "llama-completion.exe"
WORKER_LIBRARIES = frozenset({
    "ggml.dll", "ggml-base.dll", "ggml-vulkan.dll", "libomp.dll", "llama-common.dll",
    "llama-completion-impl.dll", "llama.dll", "mtmd.dll",
})
ENGINES = {
    "vulkan": Asset(f"llama-{LLAMA_VERSION}-bin-win-vulkan-x64.zip", LLAMA_RELEASE, 39_399_534,
                    "36c21a6f74695b573a9099cc78073d2b880e01c71faf43414c2bc3c1dea90826"),
    "cpu": Asset(f"llama-{LLAMA_VERSION}-bin-win-cpu-x64.zip", LLAMA_RELEASE, 25_413_702,
                 "53cc9a5e7a796398a86b0665ff07a360735ad070ee13e4fdd69f68950ff1b44c"),
}
QWEN_REVISION = "bb5d59e06d9551d752d08b292a50eb208b07ab1f"
QWEN_REPO = f"https://huggingface.co/Qwen/Qwen2.5-7B-Instruct-GGUF/resolve/{QWEN_REVISION}"
MODEL_ASSETS = (
    Asset("qwen2.5-7b-instruct-q4_k_m-00001-of-00002.gguf", QWEN_REPO, 3_993_201_344,
          "dfce12e3862a5283ccfb88221b48480e58745165de856439950d0f22590580db"),
    Asset("qwen2.5-7b-instruct-q4_k_m-00002-of-00002.gguf", QWEN_REPO, 689_872_288,
          "539cf93f78e887edea1c04e2d7d8cdaca9d01dae9c9025bcb8accbe29df3d72a"),
)
DOWNLOAD_HOSTS = {"github.com", "release-assets.githubusercontent.com", "objects.githubusercontent.com",
                  "huggingface.co", "cas-bridge.xethub.hf.co", "cdn-lfs.huggingface.co",
                  "cdn-lfs-us-1.huggingface.co", "cdn-lfs-eu-1.huggingface.co"}


def require_download_url(url):
    try:
        parts = urlsplit(url)
        if (parts.scheme == "https" and parts.hostname in DOWNLOAD_HOSTS and parts.port in (None, 443)
                and parts.username is None and parts.password is None):
            return
    except ValueError:
        pass
    raise URLError("Model downloads require HTTPS from a recognized publisher host.")


class PublisherRedirect(HTTPRedirectHandler):
    def redirect_request(self, request, stream, status, message, headers, url):
        require_download_url(url)
        return super().redirect_request(request, stream, status, message, headers, url)


def open_asset(request, timeout):
    require_download_url(request.full_url)
    return build_opener(PublisherRedirect()).open(request, timeout=timeout)


def existing_size(path):
    try:
        return path.stat().st_size
    except FileNotFoundError:
        return 0


def stream_checksum(source):
    digest = sha256()
    while chunk := source.read(1024 * 1024):
        digest.update(chunk)
    return digest.hexdigest()


def checksum(path):
    with path.open("rb") as source:
        return stream_checksum(source)


def matches_asset(path, asset):
    return existing_size(path) == asset.size and checksum(path) == asset.sha256


def append_download(asset, partial):
    offset = existing_size(partial)
    if offset == asset.size:
        return
    headers = {"User-Agent": "Brackenreach-Setup/1.0"}
    if 0 < offset < asset.size:
        headers["Range"] = f"bytes={offset}-"
    request = Request(f"{asset.url}/{asset.name}", headers=headers)
    with open_asset(request, timeout=35) as response:
        if response.status == 206:
            content_range = re.fullmatch(r"bytes (\d+)-(\d+)/(\d+)", response.headers.get("Content-Range", ""))
            if not content_range or tuple(map(int, content_range.groups())) != (offset, asset.size - 1, asset.size):
                raise OSError(f"Unexpected download range for {asset.name}.")
        elif response.status == 200:
            offset = 0
        else:
            raise OSError(f"Unexpected download response for {asset.name}.")
        started = monotonic()
        with partial.open("ab" if offset else "wb") as output:
            while chunk := response.read(1024 * 1024):
                offset += len(chunk)
                if offset > asset.size:
                    raise OSError(f"Download is larger than expected for {asset.name}.")
                output.write(chunk)
                if monotonic() - started >= 5:
                    print(f"  {asset.name}  {100 * offset // asset.size}%", flush=True)
                    started = monotonic()
    if offset != asset.size:
        raise OSError(f"Download ended before {asset.name} was complete.")


def fetch(asset, destination):
    destination.parent.mkdir(parents=True, exist_ok=True)
    partial = destination.with_suffix(destination.suffix + ".part")
    remaining = asset.size - existing_size(partial)
    if remaining > disk_usage(destination.parent).free:
        raise OSError(f"There is not enough disk space for {asset.name}.")
    for attempt in range(3):
        try:
            print(f"Getting {asset.name} ({asset.size / 1_000_000:.0f} MB)…", flush=True)
            append_download(asset, partial)
            if checksum(partial) != asset.sha256:
                partial.unlink()
                raise OSError(f"Checksum does not match the publisher's file for {asset.name}.")
            partial.replace(destination)
            return destination
        except (OSError, HTTPException):
            if attempt == 2:
                raise
            sleep(attempt + 1)


def setup_models(runtime, *, install=True):
    for asset in MODEL_ASSETS:
        model = runtime / "models" / asset.name
        if matches_asset(model, asset):
            continue
        if not install:
            raise OSError("The local model differs from the pinned publisher files.")
        fetch(asset, model)


def engine_members(package):
    return {item.filename.casefold(): item for item in package.infolist()
            if not item.is_dir() and re.fullmatch(r"[A-Za-z0-9_.-]+", item.filename)
            and item.filename not in {".", ".."}}


def worker_library(name):
    return name in WORKER_LIBRARIES or (name.startswith("ggml-cpu-") and name.endswith(".dll"))


def worker_libraries(engine, *, cpu):
    return (path for path in engine.iterdir() if worker_library(path.name.casefold())
            and (not cpu or path.name.casefold() != "ggml-vulkan.dll"))


def verify_engine(engine, package):
    members = engine_members(package)
    for path in engine.iterdir():
        name = path.name.casefold()
        if path.suffix.casefold() not in {".dll", ".exe"}:
            continue
        if name not in members or path.is_symlink() or not path.is_file():
            raise OSError("The local engine contains an unexpected executable or library.")
        with package.open(members[name]) as source:
            if stream_checksum(source) != checksum(path):
                raise OSError("The local engine differs from its verified archive.")


def setup_engine(runtime, backend, *, install=True):
    engine = runtime / (f"completion-engine-{LLAMA_VERSION}-{backend}" if install else "engine")
    executable = engine / ENGINE_EXECUTABLE
    asset = ENGINES[backend]
    archive = runtime / "downloads" / asset.name
    if not install and not archive.is_file():
        archive = runtime / f"llama-{backend}-{LLAMA_VERSION}.zip"
    if not matches_asset(archive, asset):
        if not install:
            raise OSError("The local engine needs its original verified publisher archive.")
        fetch(asset, archive)
    with ZipFile(archive) as package:
        if engine.exists():
            if not executable.is_file():
                raise OSError("The local engine is incomplete.")
            verify_engine(engine, package)
            return executable
        with TemporaryDirectory(prefix="extract-", dir=runtime) as staging:
            staged_engine = Path(staging) / "engine"
            staged_engine.mkdir()
            for name, item in engine_members(package).items():
                if name == ENGINE_EXECUTABLE or worker_library(name) or name.startswith("license-"):
                    with package.open(item) as source, (staged_engine / item.filename).open("wb") as output:
                        copyfileobj(source, output)
            if not (staged_engine / ENGINE_EXECUTABLE).is_file():
                raise OSError("The verified archive is missing the completion executable.")
            staged_engine.replace(engine)
        return executable
