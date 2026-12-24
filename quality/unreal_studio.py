"""Regression checks for the optional local game-to-Unreal character exchange."""

from concurrent.futures import ThreadPoolExecutor
from contextlib import closing, contextmanager
import json
import os
from pathlib import Path
import shutil
import struct
import subprocess
import sys
from tempfile import TemporaryDirectory
from threading import Event, Thread
import time
import unittest
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from brackenreach import app, character
from brackenreach.narrator import Narrator
from graphics import studio
from graphics.unreal.Content.Python.studio_frame import interchange_bytes, read_pair
from graphics.studio import LiveStage, StudioHandler, atomic_json, read_json, visual_recipe


def wait_for(read, timeout=20):
    end = time.monotonic() + timeout
    while time.monotonic() < end:
        found = read()
        if found:
            return found
        time.sleep(.04)
    raise AssertionError("The expected character revision did not arrive.")


class StudioTests(unittest.TestCase):
    def test_only_catalog_fields_cross_between_processes(self):
        hero = character.build("Private hero name", {"profile": {"age": 75, "role": "Private role"}})
        hero["visual"]["nose_shape"] = "private-character-note"
        hero["equipment"]["head"]["tone"] = "private-inventory-note"
        hero["visual"].pop("life_stage", None)
        recipe = visual_recipe(hero)
        self.assertNotIn("private", json.dumps(recipe).lower())
        self.assertNotIn("nose_shape", recipe["visual"])
        self.assertEqual(recipe["visual"]["life_stage"], "elder")
        self.assertEqual(set(recipe), {"grounded", "equipment", "visual"})

    def test_shutdown_reaps_an_inflight_export_and_discards_pending_recipes(self):
        start_process = subprocess.Popen
        with TemporaryDirectory() as tmp:
            stage = LiveStage(Path(tmp), "unused", wait_for_editor=False)
            try:
                with patch.object(studio.subprocess, "Popen", side_effect=lambda *args, **kwargs:
                                  start_process([sys.executable, "-c", "import time; time.sleep(60)"])) as exports:
                    stage.submit(stage.ticket(), character.build("First"))
                    process = wait_for(lambda: stage.exporting)
                    stage.submit(stage.ticket(), character.build("Next", {"appearance": {"lighting": "amber"}}))
                    started = time.monotonic()
                    stage.close()
                    self.assertLess(time.monotonic() - started, 5)
                    self.assertIsNotNone(process.poll())
                    self.assertFalse(stage.thread.is_alive())
                    self.assertIsNone(stage.pending)
                    self.assertIsNone(stage.submit(123, character.build("Late request")))
                    self.assertEqual(exports.call_count, 1)
            finally:
                stage.close()

    @unittest.skipUnless(shutil.which("node"), "Node.js is required for the Unreal mesh exporter.")
    def test_editor_exit_preserves_playable_campaign_and_releases_graphics(self):
        close_editor, ready, narrator_stopped = Event(), Event(), Event()
        server = None
        make_server = app.make_server
        narrator = Narrator("http://127.0.0.1:11434/v1/chat/completions", "test")

        @contextmanager
        def storyteller(*args, **kwargs):
            try:
                yield narrator
            finally:
                narrator_stopped.set()

        def start_server(*args):
            nonlocal server
            server = make_server(*args)
            return server

        def editor_window(editor, folder):
            ready.set()
            if not close_editor.wait(30):
                raise AssertionError("The test did not release its editor window")
            return 0

        def request(path, data=None):
            headers = {"Content-Type": "application/json", "X-Brackenreach-Client": "local-game"}
            body = None if data is None else json.dumps(data).encode()
            req = Request(f"http://127.0.0.1:{server.server_port}" + path, data=body, headers=headers)
            with urlopen(req, timeout=6) as response:
                return json.load(response)

        with (TemporaryDirectory() as profile, patch.object(sys, "argv", ["studio", "--installed", "--no-browser"]),
              patch.object(studio, "installed_directory", return_value=Path(profile)),
              patch.object(studio, "find_editor", return_value=Path("editor")),
              patch.object(studio, "run_editor", side_effect=editor_window),
              patch.object(studio, "local_narrator", side_effect=storyteller) as contexts,
              patch.object(app, "make_server", side_effect=start_server),
              patch.object(Narrator, "complete", side_effect=[
                  "Mira opens the theater.", "Mira labels the bronze bell.",
                  "Mira offered the bronze bell for Tuesday."]) as complete,
              ThreadPoolExecutor(max_workers=1) as launcher):
            result = launcher.submit(studio.main)
            try:
                self.assertTrue(ready.wait(15))
                stage = server.live_stage
                game = request("/api/campaigns", {"hero": "Lin", "premise": "Theater rehearsal with Mira."})
                path = "/api/campaigns/" + game["id"]
                fact = "I note that Mira promised to lend us the bronze bell on Tuesday."
                first = request(path + "/turns", {"action": fact, "version": game["version"], "request_id": "one"})
                self.assertIn("studio_look", first["hero"])
                manifest = wait_for(lambda: read_json(stage.folder / "current.json"))
                revision = manifest["revision"]
                atomic_json(stage.folder / "studio-status.json",
                            {"state": "ready", "revision": revision, "frames": True})
                live = request("/api/studio/frames")
                self.assertTrue(live["frames"])
                close_editor.set()
                wait_for(lambda: stage.closed and not stage.folder.exists())
                self.assertFalse(result.done())
                self.assertFalse(stage.thread.is_alive())
                self.assertFalse(narrator_stopped.is_set())
                self.assertIs(server.campaigns.narrator, narrator)
                if os.name == "nt":
                    with studio.installed_session(Path(profile)) as second_launcher:
                        self.assertFalse(second_launcher)
                self.assertEqual(request("/api/studio/frames"),
                                 {"closed": True, "revision": 0, "look": "", "frames": False})
                with self.assertRaises(HTTPError) as missing:
                    request(f"/studio-frames/{live['look']}/{revision}/portrait.png")
                missing.exception.close()
                self.assertEqual(missing.exception.code, 404)
                with patch.object(studio, "visual_recipe", side_effect=AssertionError("Late character export")):
                    resumed = request(path + "/turns", {"action": "What did Mira promise me?",
                                      "version": first["version"], "request_id": "two"})
                    self.assertNotIn("studio_look", resumed["hero"])
                    self.assertEqual(resumed["version"], first["version"] + 1)
                    self.assertIn("bronze bell", resumed["turns"][-1]["narration"])
                    context = complete.call_args.args[1]
                    self.assertIn(fact, [turn["action"] for turn in context["recent_story"] + context["campaign_record"]])
                    self.assertEqual(request(path)["turns"], resumed["turns"])
                    self.assertNotIn("studio_look", request("/api/characters/preview",
                                     {"hero": "Lin", "character": {"appearance": {"lighting": "amber"}}})["hero"])
                self.assertFalse(stage.folder.exists())
            finally:
                close_editor.set()
                if server is not None:
                    server.shutdown()
            self.assertEqual(result.result(timeout=10), 0)
            self.assertTrue(narrator_stopped.is_set())
            contexts.assert_called_once()

    @unittest.skipUnless(shutil.which("node"), "Node.js is required for the Unreal mesh exporter.")
    def test_unreal_import_keeps_geometry_and_original_camera_file_intact(self):
        with TemporaryDirectory() as tmp:
            folder = Path(tmp)
            exporter = Path(__file__).resolve().parents[1] / "graphics/exchange/export-character.js"
            subprocess.run([shutil.which("node"), exporter, "--pair", folder], check=True, capture_output=True)
            for snapshot in read_pair(folder).values():
                original = snapshot.path.read_bytes()
                clean = interchange_bytes(snapshot)
                self.assertEqual(original, snapshot.path.read_bytes())
                self.assertEqual(struct.unpack_from("<I", clean, 8)[0], len(clean))
                size, = struct.unpack_from("<I", clean, 12)
                old, = struct.unpack_from("<I", original, 12)
                expected = json.loads(original[20:20 + old])
                self.assertIn("brackenreach", expected["asset"].pop("extras"))
                self.assertEqual(json.loads(clean[20:20 + size]), expected)
                self.assertEqual(clean[20 + size:], original[20 + old:])
                snapshot.path.write_bytes(original[:-1])
                with self.assertRaisesRegex(ValueError, "changed after validation"):
                    interchange_bytes(snapshot)

    @unittest.skipUnless(shutil.which("node"), "Node.js is required for the Unreal mesh exporter.")
    def test_exchange_only_keeps_writing_both_views_without_editor_receipts(self):
        with TemporaryDirectory() as tmp:
            folder = Path(tmp)
            stage = LiveStage(folder, shutil.which("node"), wait_for_editor=False)
            try:
                for light in ("studio", "amber"):
                    hero = character.build("Sample", {"appearance": {"lighting": light}})
                    ticket = stage.ticket()
                    stage.submit(ticket, hero)
                    wait_for(lambda: read_json(folder / "current.json").get("revision") == ticket)
                    self.assertTrue(all((folder / str(ticket) / (view + ".glb")).is_file()
                                        for view in ("portrait", "loadout")))
                self.assertFalse((folder / "studio-status.json").exists())
            finally:
                stage.close()

    def test_interrupt_terminates_and_reaps_the_dedicated_editor(self):
        with (TemporaryDirectory() as tmp, patch.object(studio.subprocess, "Popen") as start):
            process = start.return_value.__enter__.return_value
            process.wait.side_effect = [KeyboardInterrupt(), 0]
            with self.assertRaises(KeyboardInterrupt):
                studio.run_editor(Path("editor"), Path(tmp))
            process.terminate.assert_called_once_with()
            self.assertEqual(process.wait.call_count, 2)

    @unittest.skipUnless(shutil.which("node"), "Node.js is required for the Unreal mesh exporter.")
    def test_live_preview_coalesces_changes_and_preserves_both_views(self):
        with TemporaryDirectory() as tmp:
            folder = Path(tmp)
            stage = LiveStage(folder, shutil.which("node"))
            try:
                with app.make_server(0, folder / "test.sqlite3", Narrator()) as server:
                    server.RequestHandlerClass = StudioHandler
                    server.live_stage = stage
                    thread = Thread(target=server.serve_forever)
                    thread.start()
                    try:
                        url = f"http://127.0.0.1:{server.server_port}/api/characters/preview"

                        def preview(value, headers):
                            payload = {"hero": "Studio example", "mode": "general",
                                       "character": {"appearance": {"lighting": value}}}
                            req = Request(url, data=json.dumps(payload).encode(), headers=headers)
                            with closing(urlopen(req, timeout=5)) as reply:
                                return json.load(reply)

                        with self.assertRaises(HTTPError) as refused:
                            preview("studio", {"Content-Type": "application/json"})
                        refused.exception.close()
                        self.assertEqual(refused.exception.code, 403)
                        self.assertFalse((folder / "current.json").exists())
                        headers = {"Content-Type": "application/json", "X-Brackenreach-Client": "local-game"}
                        self.assertEqual(preview("studio", headers)["hero"]["visual"]["lighting"], "studio")
                        current = folder / "current.json"
                        first = wait_for(lambda: read_json(current))
                        preview("amber", headers)
                        preview("overcast", headers)
                        self.assertEqual(read_json(current), first)
                        atomic_json(folder / "studio-status.json", {"revision": first["revision"], "state": "ready"})
                        final = wait_for(lambda: (data if (data := read_json(current)).get("lighting") == "overcast" else None))
                        self.assertGreater(final["revision"], first["revision"])
                        for view in ("portrait", "loadout"):
                            data = (folder / str(final["revision"]) / final[view]).read_bytes()
                            self.assertEqual(data[:4], b"glTF")
                            self.assertEqual(int.from_bytes(data[8:12], "little"), len(data))
                            self.assertNotIn(b"Studio example", data)
                        wait_for(lambda: not (folder / str(first["revision"])).exists())
                        atomic_json(folder / "studio-status.json",
                                    {"revision": final["revision"], "state": "ready", "frames": True})
                        info = stage.frame_info()
                        self.assertEqual(info["look"], preview("overcast", headers)["hero"]["studio_look"])
                        base = f"http://127.0.0.1:{server.server_port}"
                        with closing(urlopen(Request(base + "/api/studio/frames", headers=headers), timeout=5)) as response:
                            self.assertEqual(json.load(response), info)
                        frame_path = f"/studio-frames/{info['look']}/{info['revision']}/portrait.png"
                        with self.assertRaises(HTTPError) as missing:
                            urlopen(base + frame_path, timeout=5)
                        missing.exception.close()
                        self.assertEqual(missing.exception.code, 404)
                        stage.submit(first["revision"], character.build("Delayed response"))
                        preview("overcast", headers)
                        self.assertEqual(read_json(current), final)
                    finally:
                        server.shutdown()
                        thread.join()
            finally:
                stage.close()
            self.assertEqual(read_json(folder / "current.json"), {"closed": True})
