"""Unreal Editor character studio. Run 'import portrait_studio as studio; studio.build()'."""

from hashlib import sha256
import json
from math import atan2, degrees, isfinite
import os
from pathlib import Path
import time
from tempfile import TemporaryDirectory

import unreal as ue
import studio_backdrop
import studio_illustration

from studio_frame import VIEWS, camera_offset, convert, interchange_bytes, live_revision, match_axes, read_pair, reviewed_png


ROOT = "/Game/BrackenreachStudio"
TAG = "BrackenreachStudio"
VEC = ue.Vector
PALETTES = {
    "studio": ((1, .89, .74), (.64, .75, 1), (.88, .77, 1)),
    "amber": ((1, .65, .32), (.60, .43, .86), (.92, .68, 1)),
    "overcast": ((.80, .89, 1), (.75, .84, 1), (.66, .87, 1)),
}
_current_view = "portrait"
_current_yaw = -19.0
_live = None


def _sub(cls):
    return ue.get_editor_subsystem(cls)


def _xyz(v):
    return v.x, v.y, v.z


def _full_path(engine_path):
    return Path(ue.Paths.convert_relative_path_to_full(engine_path)).resolve()


def _import(snapshot, destination, preferred=None):
    assets = _sub(ue.EditorAssetSubsystem)
    imported = []
    if assets.does_directory_exist(destination):
        for name in assets.list_assets(destination, recursive=True, include_folder=False):
            asset = assets.load_asset(name)
            if isinstance(asset, ue.StaticMesh):
                imported.append(asset)
    if not imported:
        task = ue.AssetImportTask()
        task.destination_path = destination
        task.automated = True
        task.save = True
        with TemporaryDirectory(prefix="brackenreach-import-") as folder:
            mesh_path = Path(folder) / snapshot.path.name
            mesh_path.write_bytes(interchange_bytes(snapshot))
            task.filename = str(mesh_path)
            ue.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
        imported = [asset for asset in task.get_objects() if isinstance(asset, ue.StaticMesh)]
    if len(imported) != 1:
        raise RuntimeError("Interchange must import exactly one static character mesh per view.")
    mesh = imported[0]
    # Small eyelid edges, pupils and individual fastenings must retain their authored triangles.
    geo = _sub(ue.StaticMeshEditorSubsystem)
    nanite = geo.get_nanite_settings(mesh)
    if nanite.enabled:
        nanite.enabled = False
        geo.set_nanite_settings(mesh, nanite, apply_changes=False)
    build = geo.get_lod_build_settings(mesh, 0)
    build.recompute_normals = False
    build.recompute_tangents = False
    build.use_mikk_t_space = False
    geo.set_lod_build_settings(mesh, 0, build)
    box = mesh.get_bounding_box()
    quarter = match_axes(snapshot.bounds, (_xyz(box.min), _xyz(box.max)), preferred)
    if mesh.get_num_sections(0) != snapshot.materials or any(s.material_interface is None for s in mesh.static_materials):
        raise RuntimeError("A character mesh section or its material did not import.")
    studio_illustration.apply(ROOT, mesh, snapshot.pigments)
    for name, position in snapshot.sockets.items():
        if mesh.find_socket(name) is None:
            socket = ue.StaticMeshSocket(outer=mesh)
            socket.set_editor_property("socket_name", name)
            socket.relative_location = VEC(*convert(position, quarter))
            socket.set_editor_property("tag", TAG)
            mesh.add_socket(socket)
    if not assets.save_loaded_asset(mesh, only_if_is_dirty=False):
        raise RuntimeError("The editor could not save the character mesh.")
    return mesh, quarter


def _import_pair(pair, destination):
    face = _import(pair["portrait"], destination + "/portrait")
    body = _import(pair["loadout"], destination + "/loadout", face[1])
    return {"portrait": face, "loadout": body}


def _open_level(path):
    levels = _sub(ue.LevelEditorSubsystem)
    world = _sub(ue.UnrealEditorSubsystem).get_editor_world()
    if world and world.get_path_name().split(".", 1)[0] == path:
        return
    if ue.EditorLoadingAndSavingUtils.get_dirty_map_packages():
        raise RuntimeError("Save your current level before switching to the character studio.")
    if _sub(ue.EditorAssetSubsystem).does_asset_exist(path):
        ok = levels.load_level(path)
    else:
        ok = levels.new_level(path)
    if not ok:
        raise RuntimeError("The editor could not open the character studio level.")


def _actors():
    return {a.get_actor_label(): a for a in _sub(ue.EditorActorSubsystem).get_all_level_actors()
            if TAG in map(str, a.tags)}


def _actor(existing, label, cls, position, rotation=None):
    rotation = rotation or ue.Rotator()
    actor = existing.get(label)
    if actor is None:
        actor = _sub(ue.EditorActorSubsystem).spawn_actor_from_class(cls, position, rotation)
        if actor is None:
            raise RuntimeError("The editor could not create the " + label + " actor.")
        actor.set_actor_label(label)
        actor.set_editor_property("tags", [TAG])
        existing[label] = actor
    else:
        actor.set_actor_location_and_rotation(position, rotation, False, True)
    return actor


def _matte():
    assets = _sub(ue.EditorAssetSubsystem)
    path = ROOT + "/M_StudioPaper"
    if assets.does_asset_exist(path):
        return assets.load_asset(path)
    mat = ue.AssetToolsHelpers.get_asset_tools().create_asset("M_StudioPaper", ROOT, ue.Material, ue.MaterialFactoryNew())
    edit = ue.MaterialEditingLibrary
    pigment = edit.create_material_expression(mat, ue.MaterialExpressionConstant3Vector)
    pigment.set_editor_property("constant", ue.LinearColor(.047, .067, .078, 1))
    edit.connect_material_property(pigment, "", ue.MaterialProperty.MP_BASE_COLOR)
    roughness = edit.create_material_expression(mat, ue.MaterialExpressionConstant)
    roughness.set_editor_property("r", .91)
    edit.connect_material_property(roughness, "", ue.MaterialProperty.MP_ROUGHNESS)
    edit.recompile_material(mat)
    if not assets.save_loaded_asset(mat):
        raise RuntimeError("The editor could not save the studio backdrop material.")
    return mat


def _set_stage(pair, imports):
    existing = _actors()
    cube = ue.load_asset("/Engine/BasicShapes/Cube")
    paper = _matte()
    halo = studio_backdrop.material(ROOT)
    quarter = imports["loadout"][1]
    floor_z = pair["loadout"].bounds[0][1] * 100 - 1
    # Place the portrait and the equipped body in separate camera bays, clear of each other's shadows.
    for name, offset in (("portrait", -600), ("loadout", 600)):
        snap = pair[name]
        mesh, axes = imports[name]
        base = VEC(offset, 0, 0)
        obj = _actor(existing, "Character " + name, ue.StaticMeshActor, base,
                     ue.Rotator(yaw=-(_current_yaw + 19.0)))
        obj.static_mesh_component.set_static_mesh(mesh)
        obj.static_mesh_component.set_default_custom_primitive_data_float(0, float(axes))
        obj.static_mesh_component.set_default_custom_primitive_data_float(1, tuple(PALETTES).index(snap.lighting))
        center, width, pitch = snap.frame
        target = VEC(offset, 0, 100 * center)
        eye = VEC(*camera_offset(axes, pitch)) * 4 + target
        camera = _actor(existing, "Camera " + name, ue.CameraActor, eye,
                        ue.MathLibrary.find_look_at_rotation(eye, target))
        cam = camera.camera_component
        cam.set_projection_mode(ue.CameraProjectionMode.ORTHOGRAPHIC)
        cam.set_aspect_ratio(1.0)
        cam.set_ortho_width(100 * width)
        # The iris and eyelid layers are fractions of a centimetre apart. Far-ranging
        # landscape depth planes make those layers flicker in an orthographic close-up.
        cam.set_auto_calculate_ortho_planes(False)
        cam.set_editor_property("update_ortho_planes", False)
        cam.set_ortho_near_clip_plane(5.0)
        cam.set_ortho_far_clip_plane(850.0)
        direction = camera_offset(axes, 0)
        yaw = degrees(atan2(direction[1], direction[0]))
        wall_pos = VEC(offset - direction[0] * 1.78, -direction[1] * 1.78, target.z)
        for label, pos, scale, angle in (("Backdrop ", wall_pos, (.002, 6, 6), yaw),
                                         ("Floor ", VEC(offset, 0, floor_z), (8, 8, .02), 0)):
            block = _actor(existing, label + name, ue.StaticMeshActor, pos, ue.Rotator(yaw=angle))
            block.static_mesh_component.set_static_mesh(cube)
            block.set_actor_scale3d(VEC(*scale))
            if label == "Backdrop ":
                wall = block.static_mesh_component
                wall.set_material(0, halo)
                wall.set_cast_shadow(False)
                for index, value in enumerate(studio_backdrop.framing(name, width)):
                    wall.set_default_custom_primitive_data_float(index, value)
            else:
                block.static_mesh_component.set_material(0, paper)
    colors = PALETTES[pair["loadout"].lighting]
    for i, (name, source, intensity) in enumerate((("Key", (-.55, .69, .60), 3.4),
                                                   ("Fill", (.60, .25, .65), 1.5),
                                                   ("Rim", (.35, .45, -.83), 2.8))):
        pos = VEC(*convert(source, quarter)) * 4
        direction = ue.MathLibrary.find_look_at_rotation(pos, VEC())
        light = _actor(existing, name + " light", ue.DirectionalLight, pos, direction)
        component = light.get_component_by_class(ue.DirectionalLightComponent)
        component.set_mobility(ue.ComponentMobility.MOVABLE)
        component.set_forward_shading_priority(1 if name == "Key" else 0)
        component.set_light_color(ue.LinearColor(*colors[i], 1))
        component.set_intensity(intensity)
        component.set_cast_shadows(i == 0)
        component.set_editor_property("light_source_angle", 4 if name == "Key" else 8)
    _sub(ue.EditorActorSubsystem).clear_actor_selection_set()
    ue.AutomationLibrary.set_editor_active_viewport_view_mode(ue.ViewModeIndex.VMI_LIT)


def view(name="portrait"):
    """Pilot the requested orthographic camera. Call again with 'loadout' for equipped gear."""
    global _current_view
    if name not in VIEWS:
        raise ValueError("Choose portrait or loadout.")
    camera = _actors().get("Camera " + name)
    if camera is None:
        raise RuntimeError("Open a generated studio level before choosing a camera.")
    level = _sub(ue.LevelEditorSubsystem)
    level.pilot_level_actor(camera)
    # The editor can reset t.MaxFPS after processing the project's startup CVars.
    # Apply the limit to its actual world once it opens a studio camera.
    fps = ue.SystemLibrary.get_console_variable_float_value("t.MaxFPS")
    if fps <= 0 or fps > 12:
        ue.SystemLibrary.execute_console_command(_sub(ue.UnrealEditorSubsystem).get_editor_world(), "t.MaxFPS 12")
    if _live is not None and _live.capture is None:
        level.editor_invalidate_viewports()
    _current_view = name
    return camera


def turn(degrees):
    """Set the game's absolute yaw in both bays. The default three-quarter portrait is -19."""
    global _current_yaw
    if type(degrees) not in (int, float) or not isfinite(degrees):
        raise ValueError("Supply a finite turntable angle in degrees.")
    actors = _actors()
    subjects = [actors.get("Character " + name) for name in VIEWS]
    if any(actor is None for actor in subjects):
        raise RuntimeError("Open a generated studio level before turning the characters.")
    yaw = (degrees + 180.0) % 360.0 - 180.0
    # The camera already supplies the game's -19-degree framing. Rotation about glTF Y maps
    # to negative native yaw. Rotate each mesh about its own rig pivot, leaving the stage fixed.
    rotation = ue.Rotator(yaw=-(yaw + 19.0))
    for actor in subjects:
        actor.set_actor_rotation(rotation, False)
    if _live is not None:
        _sub(ue.LevelEditorSubsystem).editor_invalidate_viewports()
    _current_yaw = yaw
    return yaw


def capture(name="portrait", size=1024):
    """Queue a real, square editor capture. Find the PNG under the project's Saved/Screenshots."""
    if type(size) is not int or size not in (152, 512, 1024, 2048):
        raise ValueError("Choose a capture size of 152, 512, 1024, or 2048.")
    camera = view(name)
    folder = _full_path(ue.Paths.project_saved_dir()) / "Screenshots" / "Brackenreach"
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / f"{name}-{time.time_ns()}.png"
    return ue.AutomationLibrary.take_high_res_screenshot(size, size, str(path), camera=camera, delay=.5)


def build(folder=None):
    """Open a persistent level for the two files produced by export-character.js --pair."""
    root = Path(__file__).resolve().parents[4]
    pair = read_pair(folder or root / ".runtime/unreal-exchange/human")
    digest = sha256(("studio-paint-v2" + "".join(s.digest for s in pair.values())).encode()).hexdigest()[:20]
    destination = ROOT + "/Looks/Look_" + digest
    map_path = destination + "/Studio"
    _open_level(map_path)
    # A completed persistent level can be art-directed by hand and reopened unchanged.
    required = {"Key light", "Fill light", "Rim light"} | {
        part + name for part in ("Character ", "Camera ", "Backdrop ", "Floor ") for name in VIEWS}
    if required.issubset(_actors()):
        return view()
    imports = _import_pair(pair, destination)
    _set_stage(pair, imports)
    if not _sub(ue.LevelEditorSubsystem).save_current_level():
        raise RuntimeError("The editor could not save the character studio level.")
    return view()


class LiveCapture:
    """Capture one camera per editor task. Publish both files after their pixels pass review."""

    def __init__(self, folder):
        self.folder = folder
        self.frames = {}
        self.task = None
        self.image = None
        self.deadline = None

    def advance(self):
        name = VIEWS[len(self.frames)]
        if self.task is None:
            camera = _actors()["Camera " + name]
            if _live is not None and not self.frames:
                _sub(ue.LevelEditorSubsystem).editor_set_viewport_realtime(True)
            self.image = self.folder / f"capture-{time.time_ns()}.png"
            self.task = ue.AutomationLibrary.take_high_res_screenshot(512, 512, str(self.image),
                                                                      camera=camera, delay=.5)
            if self.task is None:
                raise RuntimeError("A native editor viewport is required for capture.")
            self.deadline = time.monotonic() + 45
            return False
        if time.monotonic() > self.deadline:
            raise TimeoutError("The native camera did not deliver its image.")
        if not self.task.is_task_done() or not self.image.is_file():
            return False
        if self.image.stat().st_size > 3 * 1024 * 1024:
            raise ValueError("Native image is too large.")
        data = self.image.read_bytes()
        if not data.endswith(b"\0\0\0\0IEND\xaeB`\x82"):
            return False  # The editor task can finish before the encoder flushes the file.
        self.frames[name] = reviewed_png(data, 512)
        self.task = None
        if len(self.frames) != len(VIEWS):
            return False
        for view_name, frame in self.frames.items():
            delivery = self.folder / (view_name + ".frame")
            delivery.write_bytes(frame)
            delivery.replace(self.folder / (view_name + ".png"))
        return True


class LiveStage:
    """Receive complete character revisions in an explicitly launched disposable editor project."""

    def __init__(self, manifest):
        self.manifest = manifest
        self.directory = manifest.parent
        self.project = (self.directory / "studio").resolve()
        self.applied = 0
        self.seen = None
        self.failures = 0
        self.next_check = 0
        self.bank = None
        self.last = None
        self.tick_handle = None
        self.busy = False
        self.capture = None
        self.capture_enabled = os.environ.get("BRACKENREACH_CAPTURE_FRAMES") == "1"
        self.pending_status = None

    def flush(self):
        if self.pending_status is None:
            return
        target = self.directory / "studio-status.json"
        tmp = target.with_suffix(".tmp")
        try:
            tmp.write_text(json.dumps(self.pending_status), encoding="utf-8")
            tmp.replace(target)
            self.pending_status = None
        except PermissionError:
            # A concurrent Windows reader can briefly hold the receipt file open.
            pass

    def status(self, state, revision, detail="", frames=False):
        self.pending_status = {"state": state, "revision": revision, "detail": detail, "frames": frames}
        self.flush()

    def idle_viewport(self):
        # The active viewport can outlive either of its cameras, or disappear with its editor.
        if _live is self:
            try:
                level = _sub(ue.LevelEditorSubsystem)
                if level is not None:
                    level.editor_set_viewport_realtime(False)
                    level.editor_invalidate_viewports()
            except (RuntimeError, ReferenceError) as error:
                ue.log_warning(f"Brackenreach viewport cleanup: {error}")

    def capture_tick(self):
        try:
            if not self.capture.advance():
                self.next_check = time.monotonic() + .1
                return
            self.status("ready", self.applied, frames=True)
        except Exception as error:
            ue.log_warning(f"Brackenreach camera capture: {error}")
            self.status("ready", self.applied, "Native frame unavailable; using the game renderer.")
        self.capture = None
        try:
            view(_current_view)
        except RuntimeError as error:
            ue.log_warning(f"Brackenreach viewport: {error}")
        finally:
            self.idle_viewport()

    def update(self, data):
        pair = live_revision(self.directory, data)
        next_bank = "B" if self.bank == "A" else "A"
        dest = ROOT + "/Live/" + next_bank
        assets = _sub(ue.EditorAssetSubsystem)
        # This path is generated by the studio, independent of all manifest values. Only recycle the
        # inactive slot in the launcher's disposable project. The visible look stays referenced.
        if _full_path(ue.Paths.project_dir()) != self.project or self.project.parent != self.directory:
            raise RuntimeError("Live staging requires the temporary studio project.")
        if assets.does_directory_exist(dest) and not assets.delete_directory(dest):
            raise RuntimeError("The editor could not recycle the previous staging directory.")
        imports = _import_pair(pair, dest)
        _open_level(ROOT + "/Live/Studio")
        try:
            _set_stage(pair, imports)
            view(_current_view)
            if not _sub(ue.LevelEditorSubsystem).save_current_level():
                raise RuntimeError("The live level could not be saved.")
        except Exception:
            if self.last is not None:
                _set_stage(*self.last)
                view(_current_view)
            raise
        self.last = pair, imports
        self.bank = next_bank
        self.applied = data["revision"]

    def tick(self, _delta):
        now = time.monotonic()
        if self.busy or now < self.next_check or not self.manifest.is_file():
            return
        self.busy = True
        self.next_check = now + .5
        try:
            self.flush()
            if self.manifest.resolve().parent != self.directory or self.manifest.stat().st_size > 2048:
                raise ValueError("Invalid live manifest location or length.")
            data = json.loads(self.manifest.read_text(encoding="utf-8"))
            if data == {"closed": True}:
                self.stop()
                return
            if self.capture is not None:
                self.capture_tick()
                return
            revision = data.get("revision")
            if type(revision) is not int or revision <= self.applied:
                return
            if revision != self.seen:
                self.seen, self.failures = revision, 0
            if self.failures >= 3:
                return
            self.update(data)
            if self.capture_enabled:
                self.capture = LiveCapture(self.directory / str(revision))
                self.capture_tick()
            else:
                self.idle_viewport()
                self.status("ready", revision)
        except Exception as error:
            self.idle_viewport()
            self.failures += 1
            if self.failures <= 3:
                ue.log_error(f"Brackenreach live stage: {error}")
                self.status("error", self.seen or 0, type(error).__name__ + ": character staging failed.")
            self.next_check = time.monotonic() + min(5, self.failures)
        finally:
            self.busy = False

    def stop(self):
        try:
            if self.tick_handle is not None:
                ue.unregister_slate_post_tick_callback(self.tick_handle)
        finally:
            self.tick_handle = None
            self.capture = None
            self.idle_viewport()
            self.status("closed", self.applied)


def start_live():
    global _live
    value = os.environ.get("BRACKENREACH_LIVE_STAGE")
    if not value or (_live and _live.tick_handle is not None):
        return
    manifest = Path(value).resolve()
    if manifest.name != "current.json" or _full_path(ue.Paths.project_dir()) != manifest.parent / "studio":
        raise ValueError("The live manifest must belong to this temporary project.")
    _live = LiveStage(manifest)
    _live.status("waiting", 0)
    _live.tick_handle = ue.register_slate_post_tick_callback(_live.tick)
