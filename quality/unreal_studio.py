"""Regression checks for the optional local game-to-Unreal character exchange."""

from contextlib import closing
import json
from pathlib import Path
import shutil
from tempfile import TemporaryDirectory
from threading import Thread
import time
import unittest
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from brackenreach import app, character
from brackenreach.narrator import Narrator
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
