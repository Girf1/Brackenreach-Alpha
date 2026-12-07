"""Run in the full Unreal Editor with -ExecutePythonScript to exercise a real graphics device."""

import json
import os
from pathlib import Path
import time

import unreal as ue

import portrait_studio as studio
from studio_frame import VIEWS, read_pair, reviewed_png


class EditorCheck:
    def __init__(self):
        default = Path(__file__).resolve().parents[2] / ".runtime/unreal-exchange"
        self.fixtures = Path(os.environ.get("BRACKENREACH_STUDY_EXPORT", default))
        saved = studio._full_path(ue.Paths.project_saved_dir())
        self.folder = saved / "PortraitStudy" / str(time.time_ns())
        self.folder.mkdir(parents=True)
        self.queue = [(fixture, view, size, -19, "default") for fixture in ("keeper", "vanguard", "wayfinder")
                      for view in VIEWS for size in (152, 1024)]
        self.queue.extend(("vanguard", view, 1024, yaw, label) for view in VIEWS
                          for yaw, label in ((71, "side"), (161, "back")))
        self.fixture = None
        self.report = {"engine": ue.SystemLibrary.get_engine_version(), "captures": []}
        variables = ("r.DynamicGlobalIlluminationMethod", "r.ReflectionMethod", "r.GenerateMeshDistanceFields",
                     "r.Shadow.Virtual.Enable", "r.RayTracing", "r.Nanite.ProjectEnabled")
        self.report["renderer"] = {key: ue.SystemLibrary.get_console_variable_int_value(key) for key in variables}
        self.report["texture_pool_mb"] = ue.SystemLibrary.get_console_variable_int_value("r.Streaming.PoolSize")
        self.report["render_target_retention_mb"] = ue.SystemLibrary.get_console_variable_int_value("r.RenderTargetPoolMin")
        self.samples = {}
        self.capture = None
        self.callback = None
        self.busy = False
        self.deadline = 0

    def check_images(self):
        # Compare RGB samples of the same composition. Ignore white noise, encoder changes
        # and one-channel rounding, all of which can give otherwise equal files new hashes.
        pairs = []
        for name in VIEWS:
            for a, b in (("keeper", "vanguard"), ("vanguard", "wayfinder"), ("keeper", "wayfinder")):
                pairs.append(((a, name, "default"), (b, name, "default")))
            for a, b in (("default", "side"), ("side", "back"), ("default", "back")):
                pairs.append((("vanguard", name, a), ("vanguard", name, b)))
        for fixture in ("keeper", "vanguard", "wayfinder"):
            pairs.append(((fixture, "portrait", "default"), (fixture, "loadout", "default")))
        differences = []
        for left, right in pairs:
            a, b = self.samples[left], self.samples[right]
            fraction = sum(max(abs(x-y) for x, y in zip(i, j)) >= 18 for i, j in zip(a, b)) / len(a)
            differences.append(round(fraction, 3))
            if fraction < .025:
                raise ValueError(f"Camera compositions barely changed between {left} and {right}.")
        self.report.update(image_comparisons=len(pairs), minimum_changed_fraction=min(differences))

    def finish(self, state, message=""):
        ue.unregister_slate_post_tick_callback(self.callback)
        self.report.update(state=state, detail=message)
        (self.folder / "result.json").write_text(json.dumps(self.report, indent=2), encoding="utf-8")
        ue.log(f"Brackenreach portrait study {state}: {self.folder}")
        ue.EditorPythonScripting.set_keep_python_script_alive(False)

    def tick(self, _delta):
        if self.busy:
            return
        self.busy = True
        try:
            if not self.queue:
                self.report["max_fps"] = ue.SystemLibrary.get_console_variable_float_value("t.MaxFPS")
                if self.report["max_fps"] != 12 or any(self.report["renderer"].values()):
                    raise RuntimeError("The studio did not apply its shared-GPU settings.")
                if self.report["texture_pool_mb"] != 192 or self.report["render_target_retention_mb"] != 64:
                    raise RuntimeError("The studio did not apply its texture and render-target budgets.")
                self.check_images()
                self.finish("complete")
                return
            fixture, name, size, yaw, angle = self.queue[0]
            path = self.folder / f"{fixture}-{name}-{angle}-{size}.png"
            if self.capture is not None:
                if time.monotonic() > self.deadline:
                    raise RuntimeError("Timed out waiting for " + path.name)
                if self.capture.is_task_done() and path.is_file():
                    samples = [] if size == 1024 else None
                    path.write_bytes(reviewed_png(path.read_bytes(), size, samples))
                    if samples:
                        self.samples[fixture, name, angle] = samples
                    self.report["captures"].append(path.name)
                    self.capture = None
                    self.queue.pop(0)
                return
            if self.fixture != fixture:
                folder = self.fixtures / fixture
                expected = read_pair(folder)
                studio.build(folder)
                # Reopening checks actor reuse and guards against resetting an artist's stage.
                studio.build(folder)
                actors = studio._actors()
                menu = ue.ToolMenus.get().find_menu("LevelEditor.MainMenu.BrackenreachCamera")
                if menu is None:
                    raise RuntimeError("Missing Brackenreach camera menu.")
                for view in VIEWS:
                    mesh = actors["Character " + view].static_mesh_component.static_mesh
                    if mesh.get_num_triangles(0) <= 0 or any(not mesh.find_socket(n) for n in expected[view].sockets):
                        raise RuntimeError("Missing native geometry or attachment socket.")
                    if any(slot.material_interface.parent.get_name() != "M_CharacterPigment" for slot in mesh.static_materials):
                        raise RuntimeError("A native character surface is using an unexpected material.")
                self.report["camera_menu"] = True
                self.fixture = fixture
            studio.turn(yaw)
            camera = studio.view(name)
            self.capture = ue.AutomationLibrary.take_high_res_screenshot(size, size, str(path), camera=camera,
                                                                        delay=1.0, force_game_view=True)
            self.deadline = time.monotonic() + 180
        except Exception as error:
            ue.log_error(str(error))
            self.finish("failed", str(error))
        finally:
            self.busy = False


check = EditorCheck()
ue.EditorPythonScripting.set_keep_python_script_alive(True)
check.callback = ue.register_slate_post_tick_callback(check.tick)
