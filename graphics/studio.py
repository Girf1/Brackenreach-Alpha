"""Run the actual game and mirror its current character in a private Unreal Editor stage."""

import argparse
from contextlib import ExitStack, nullcontext
from hashlib import sha256
import json
import os
from pathlib import Path
import re
import shutil
import struct
import subprocess
import sys
from tempfile import TemporaryDirectory
from threading import Condition, Thread
import webbrowser
from typing import NamedTuple

from brackenreach import app, character, character_profile
from brackenreach.launch import installed_directory, installed_session, local_narrator
from brackenreach.narrator import Narrator


ROOT = Path(__file__).resolve().parents[1]
PROJECT = ROOT / "graphics" / "unreal"
PROJECT_NAME = "BrackenreachStudio.uproject"
EXPORTER = ROOT / "graphics" / "exchange" / "export-character.js"
VISUAL_IDS = {field: {choice["id"] for choice in choices} for field, choices in character.APPEARANCE.items()}
VISUAL_IDS.update({
    "race": {item["id"] for item in character.RACES}, "class": {item["id"] for item in character.CLASSES},
    "subclass": {sub["id"] for item in character.CLASSES for sub in item["subclasses"]},
    "gender": {item["id"] for item in character.GENDERS}, "sigil": set(character.SUBCLASS_SIGILS),
    "life_stage": set(character_profile.STAGES),
})
GEAR = {slot: {item["id"]: {key: item[key] for key in ("id", "look", "tone") if key in item}
               for item in items} for slot, items in character.EQUIPMENT.items()}
FRAME_PATH = re.compile(r"/studio-frames/([0-9a-f]{64})/([1-9][0-9]{0,15})/(portrait|loadout)\.png")
STUDIO_ASSETS = {"/unreal-preview.js": "text/javascript", "/unreal-preview.css": "text/css"}


class StudioAsset(NamedTuple):
    content: bytes
    mime: str


def visual_recipe(hero):
    """Select catalog IDs only. Names, biographies, story text and slot IDs stay in the game."""
    visual = {field: value for field, value in hero.get("visual", {}).items()
              if isinstance(value, str) and value in VISUAL_IDS.get(field, ())}
    stage = hero.get("profile", {}).get("life_stage")
    if stage in character_profile.STAGES:
        visual.setdefault("life_stage", stage)
    equipment = {}
    for slot, item in hero.get("equipment", {}).items():
        if isinstance(item, dict) and item.get("id") in GEAR.get(slot, {}):
            equipment[slot] = GEAR[slot][item["id"]]
    return {"visual": visual, "grounded": hero.get("grounded") is True, "equipment": equipment}


def read_json(path):
    try:
        value = json.loads(path.read_text(encoding="utf-8"))
        return value if isinstance(value, dict) else {}
    except (OSError, ValueError):
        return {}


def atomic_json(path, obj):
    temp = path.with_suffix(".part")
    temp.write_text(json.dumps(obj, ensure_ascii=True), encoding="utf-8")
    temp.replace(path)


class LiveStage:
    """One worker and one pending character. Never block a game turn on an art import."""

    def __init__(self, folder, node, *, wait_for_editor=True):
        self.folder = folder
        self.node = node
        self.wait_for_editor = wait_for_editor
        self.condition = Condition()
        self.sequence = self.latest = 0
        self.visible_revision = 0
        self.visible_look = ""
        self.pending = self.last_written = None
        self.exporting = None
        self.closed = False
        self.thread = Thread(target=self.run, name="portrait-export")
        self.thread.start()

    def ticket(self):
        with self.condition:
            if self.closed:
                return None
            self.sequence += 1
            return self.sequence

    def submit(self, ticket, hero):
        with self.condition:
            if self.closed or ticket is None:
                return None
            recipe = visual_recipe(hero)
            look = sha256(json.dumps(recipe, sort_keys=True, separators=(",", ":")).encode()).hexdigest()
            if ticket > self.latest:
                self.latest = ticket
                self.pending = (recipe, look)
                self.condition.notify()
        return look

    def frame_info(self):
        with self.condition:
            if self.closed:
                return {"revision": 0, "look": "", "frames": False, "closed": True}
            status = read_json(self.folder / "studio-status.json")
            acknowledged = self.visible_revision > 0 and status.get("revision") == self.visible_revision
            ready = acknowledged and status.get("state") == "ready" and status.get("frames") is True
            unavailable = acknowledged and not ready and status.get("state") in ("ready", "error", "closed")
            return {"revision": self.visible_revision, "look": self.visible_look,
                    "frames": ready, "unavailable": unavailable}

    def frame(self, look, revision, view):
        info = self.frame_info()
        if not info["frames"] or (look, revision) != (info["look"], str(info["revision"])):
            raise app.RequestError(404, "This Unreal camera is not available.")
        path = self.folder / revision / (view + ".png")
        try:
            if path.is_symlink() or not 32 <= path.stat().st_size <= 4 * 1024 * 1024:
                raise ValueError
            data = path.read_bytes()
            if data[:16] != b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR" or struct.unpack_from(">II", data, 16) != (512, 512):
                raise ValueError
            return StudioAsset(data, "image/png")
        except (OSError, ValueError, struct.error):
            raise app.RequestError(404, "This Unreal camera is not available.") from None

    def run(self):
        visible = 0
        while True:
            with self.condition:
                self.condition.wait_for(lambda: self.closed or self.pending is not None)
                if self.closed:
                    return
                if self.pending == self.last_written:
                    self.pending = None
                    continue
                if self.wait_for_editor and visible:
                    status = read_json(self.folder / "studio-status.json")
                    if status.get("revision") != visible or status.get("state") not in ("ready", "error"):
                        self.condition.wait(.25)
                        continue
                revision, (recipe, look) = self.latest, self.pending
                self.pending = None
            target = self.folder / str(revision)
            try:
                target.mkdir()
                source = target / "cosmetics.json"
                source.write_text(json.dumps(recipe), encoding="utf-8")
                with self.condition:
                    if self.closed:
                        return
                    self.exporting = process = subprocess.Popen(
                        [self.node, EXPORTER, "--input", source, "--pair", target], stdout=subprocess.DEVNULL)
                try:
                    if process.wait(timeout=90):
                        raise ValueError("Character exporter exited early")
                except subprocess.TimeoutExpired:
                    process.kill()
                    process.wait()
                    raise
                finally:
                    with self.condition:
                        self.exporting = None
                if not all((target / name).is_file() for name in ("portrait.glb", "loadout.glb")):
                    raise ValueError("Incomplete export")
                with self.condition:
                    if self.closed or (self.pending is not None and self.pending[1] != look):
                        shutil.rmtree(target)
                        continue
                    atomic_json(self.folder / "current.json", {
                        "revision": revision, "portrait": "portrait.glb", "loadout": "loadout.glb",
                        "lighting": recipe["visual"].get("lighting", "studio"),
                    })
                    self.last_written = recipe, look
                    self.visible_revision, self.visible_look = revision, look
            except (OSError, ValueError, subprocess.SubprocessError):
                shutil.rmtree(target, ignore_errors=True)
                if self.closed:
                    return
                print("Unreal character export failed. The previous stage is still available.", file=sys.stderr)
                continue
            if visible:
                shutil.rmtree(self.folder / str(visible), ignore_errors=True)
            visible = revision

    def close(self):
        with self.condition:
            if self.closed:
                return
            self.closed = True
            self.pending = self.last_written = None
            self.visible_revision, self.visible_look = 0, ""
            if self.exporting is not None:
                self.exporting.kill()
            self.condition.notify()
        self.thread.join()
        atomic_json(self.folder / "current.json", {"closed": True})


class StudioHandler(app.Handler):
    def reply(self, status, content, mime):
        if mime.startswith("text/html") and status == 200 and self.server.live_stage.wait_for_editor:
            content = content.replace(b"</head>", b'<link rel="stylesheet" href="/unreal-preview.css">'
                                      b'<script defer src="/unreal-preview.js"></script></head>', 1)
        super().reply(status, content, mime)

    def send_json(self, status, payload):
        if isinstance(payload, StudioAsset):
            self.reply(status, payload.content, payload.mime)
        else:
            super().send_json(status, payload)

    def route(self, method, path):
        stage = self.server.live_stage
        if method == "GET" and stage.wait_for_editor:
            if path == "/api/studio/frames":
                return 200, stage.frame_info()
            if path in STUDIO_ASSETS:
                return 200, StudioAsset((ROOT / "graphics" / path[1:]).read_bytes(), STUDIO_ASSETS[path])
            if image := FRAME_PATH.fullmatch(path):
                return 200, stage.frame(*image.groups())
        ticket = stage.ticket()
        status, payload = super().route(method, path)
        if ticket is not None and isinstance(payload.get("hero"), dict):
            look = stage.submit(ticket, payload["hero"])
            if stage.wait_for_editor and look is not None:
                payload = {**payload, "hero": {**payload["hero"], "studio_look": look}}
        return status, payload


def find_editor(explicit):
    if explicit:
        candidates = [explicit]
    else:
        candidates = []
        launcher = Path(os.environ.get("PROGRAMDATA", ".")) / "Epic/UnrealEngineLauncher/LauncherInstalled.dat"
        for item in read_json(launcher).get("InstallationList", []):
            if str(item.get("AppName", "")).startswith("UE_5."):
                candidates.append(Path(item["InstallLocation"]) / "Engine/Binaries/Win64/UnrealEditor.exe")
        roots = [Path(os.environ.get("ProgramFiles", ".")), Path.home()]
        for games in (parent / "Epic Games" for parent in roots):
            candidates.extend(sorted(games.glob("UE_5.*/Engine/Binaries/Win64/UnrealEditor.exe"), reverse=True))
        if exe := shutil.which("UnrealEditor"):
            candidates.append(Path(exe))
    for candidate in candidates:
        if candidate.is_file() and candidate.stem.lower() == "unrealeditor":
            return candidate.resolve()
    raise FileNotFoundError("Unreal Editor was not found. Install UE5 or supply --editor with its executable path.")


def session_project(directory):
    studio = directory / "studio"
    studio.mkdir()
    shutil.copy2(PROJECT / PROJECT_NAME, studio / PROJECT_NAME)
    for part in ("Config", "Content/Python"):
        shutil.copytree(PROJECT / part, studio / part, ignore=shutil.ignore_patterns("__pycache__", "*.pyc"))
    return studio / PROJECT_NAME


def run_editor(editor, folder):
    env = {**os.environ, "BRACKENREACH_LIVE_STAGE": str(folder / "current.json"),
           "BRACKENREACH_CAPTURE_FRAMES": "1"}
    with subprocess.Popen([editor, session_project(folder)], env=env) as process:
        try:
            return process.wait()
        except KeyboardInterrupt:
            process.terminate()
            process.wait()
            raise


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--editor", type=Path, help="Path to a UE5 UnrealEditor executable.")
    parser.add_argument("--exchange-only", action="store_true", help="Run the game and export meshes without an editor.")
    parser.add_argument("--no-browser", action="store_true", help="Print the local game address without opening it.")
    parser.add_argument("--built-in", action="store_true", help="Use built-in narration.")
    parser.add_argument("--runtime", type=Path, help="Directory containing an installed Brackenreach storyteller.")
    parser.add_argument("--database", type=Path, help="Campaign database. Defaults to separate persistent studio slots.")
    parser.add_argument("--installed", action="store_true",
                        help="Use the installed game's shared save slots and storyteller.")
    args = parser.parse_args()
    node = shutil.which("node")
    if not node:
        parser.error("Install Node.js to export the character meshes.")
    try:
        editor = None if args.exchange_only else find_editor(args.editor)
    except FileNotFoundError as error:
        parser.error(str(error))
    profile = installed_directory()
    storage = profile / "studio" if args.installed else ROOT / ".runtime" / "unreal-session"
    storage.mkdir(parents=True, exist_ok=True)
    database = args.database or (profile / "saves" / "campaigns.sqlite3" if args.installed
                                 else storage / "campaigns.sqlite3")
    runtime = args.runtime or profile / "storyteller"
    context = nullcontext(Narrator()) if args.built_in else local_narrator(runtime, install=False)
    with ExitStack() as stack:
        if args.installed and not stack.enter_context(installed_session(profile)):
            return 1
        session_files = TemporaryDirectory(dir=storage, prefix="stage-")
        folder = Path(stack.enter_context(session_files))
        narrator = stack.enter_context(context)
        stage = LiveStage(folder, node, wait_for_editor=bool(editor))
        stack.callback(stage.close)
        server = stack.enter_context(app.make_server(0, database, narrator))
        server.RequestHandlerClass = StudioHandler
        server.live_stage = stage
        stage.submit(stage.ticket(), character.build("Studio"))
        url = f"http://127.0.0.1:{server.server_port}"
        thread = Thread(target=server.serve_forever, name="studio-game", daemon=True)
        thread.start()
        stack.callback(thread.join)
        stack.callback(server.shutdown)
        print(f"Game: {url}\nCharacter exchange: {folder}", flush=True)
        if not args.no_browser:
            webbrowser.open(url)
        try:
            if editor:
                exit_code = run_editor(editor, folder)
                stage.close()
                try:
                    session_files.cleanup()
                except OSError:
                    print("A studio file is still in use. Cleanup will run again when the launcher closes.",
                          file=sys.stderr)
                if exit_code:
                    print(f"Unreal exited with code {exit_code}.", file=sys.stderr)
                print(f"Unreal is closed. Continue your campaign at {url}. Press Ctrl+C here to quit.", flush=True)
            while thread.is_alive():
                thread.join(.5)
        except KeyboardInterrupt:
            pass
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
