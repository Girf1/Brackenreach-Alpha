from contextlib import nullcontext, redirect_stdout
from io import StringIO
import os
from pathlib import Path
import re
import struct
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from brackenreach import launch
from brackenreach.app import STATIC
from installer import check_release


class ReleaseCheckTests(unittest.TestCase):
    def test_manifest_includes_runtime_modules_and_assets(self):
        root = check_release.ROOT
        manifest = (root / "installer" / "release-files.txt").read_text(encoding="utf-8").splitlines()
        expected = ["CREDITS.md", "LICENSE"]
        for folder in ("brackenreach", "static"):
            expected.extend(path.relative_to(root).as_posix() for path in (root / folder).iterdir() if path.is_file())
        expected.extend((
            "graphics/studio.py", "graphics/unreal-preview.css", "graphics/unreal-preview.js",
            "graphics/exchange/glb.js", "graphics/exchange/export-character.js",
            "graphics/unreal/BrackenreachStudio.uproject", "graphics/unreal/Config/DefaultEngine.ini",
            "graphics/unreal/Content/Python/init_unreal.py", "graphics/unreal/Content/Python/portrait_studio.py",
            "graphics/unreal/Content/Python/studio_backdrop.py", "graphics/unreal/Content/Python/studio_frame.py",
            "graphics/unreal/Content/Python/studio_illustration.py",
        ))
        self.assertCountEqual(manifest, expected)

    def test_unreal_shortcut_is_opt_in_and_uses_the_installed_game(self):
        setup = (check_release.ROOT / "installer/Brackenreach.iss").read_text(encoding="utf-8")
        task, = (line for line in setup.splitlines() if line.startswith('Name: "unrealstudio"'))
        self.assertIn("Flags: unchecked", task)
        icon, = (line for line in setup.splitlines() if "Tasks: unrealstudio" in line)
        self.assertIn(r'Filename: "{app}\python\python.exe"', icon)
        self.assertIn('Parameters: "-B -m graphics.studio --installed"', icon)
        self.assertIn(r'WorkingDir: "{app}\game"', icon)

    def test_packaged_web_assets_have_local_routes(self):
        paths = {path.name for path in (check_release.ROOT / "static").iterdir() if path.is_file()}
        self.assertEqual(set(STATIC.values()), paths)

    def test_windows_setup_fetches_its_runtime_from_the_pinned_publisher(self):
        installer = check_release.ROOT / "installer"
        setup = (installer / "Brackenreach.iss").read_text(encoding="utf-8")
        build = (installer / "Build-Installer.ps1").read_text(encoding="utf-8")
        files = setup.split("[Files]", 1)[1].split("[Icons]", 1)[0]
        runtime_entries = [line for line in files.splitlines() if 'DestDir: "{app}\\python"' in line]
        self.assertTrue(runtime_entries)
        for entry in runtime_entries:
            self.assertIn('Source: "{tmp}\\', entry)
            self.assertIn("Flags: external ", entry)
        self.assertIn("https://www.python.org/ftp/python/", setup)
        self.assertRegex(setup, r"PythonSHA256 = '[0-9a-f]{64}'")
        self.assertIn("PythonDownload.Add(PythonURL, PythonArchive, PythonSHA256)", setup)
        self.assertNotIn("PythonRoot", build)
        self.assertNotIn("embed-amd64.zip", build)

    def test_built_in_windows_shortcut_uses_the_same_save_and_skips_model_setup(self):
        setup = (check_release.ROOT / "installer" / "Brackenreach.iss").read_text(encoding="utf-8")
        icons = setup.split("[Icons]", 1)[1].split("[Run]", 1)[0]
        self.assertIn('Parameters: "-B -m brackenreach --installed --built-in --open"', icons)
        with TemporaryDirectory() as folder:
            profile = Path(folder)
            with patch.object(sys, "argv", ["brackenreach", "--installed", "--built-in", "--open"]), \
                    patch.dict(os.environ, {"DND_AI_URL": "https://example.com/completions"}), \
                    patch.object(launch, "installed_directory", return_value=profile), \
                    patch.object(launch, "installed_session", return_value=nullcontext(True)) as lock, \
                    patch.object(launch, "local_narrator") as setup_model, patch.object(launch.app, "main") as run:
                launch.main()
                self.assertEqual(sys.argv[1:], ["--db", str(profile / "saves" / "campaigns.sqlite3"), "--open"])
            lock.assert_called_once_with(profile)
            setup_model.assert_not_called()
            run.assert_called_once()
            self.assertFalse(run.call_args.kwargs["narrator"].enabled)

    def test_private_content_is_blocked_without_printing_it(self):
        private_path = "C:" + "/".join(("", "Users", "ExamplePerson", "file.txt"))
        token = "gh" + "p_" + "x" * 36
        with TemporaryDirectory() as directory:
            filename = "example" + "@" + "person.test.txt"
            path = Path(directory) / filename
            path.write_text(f"{private_path}\n{token}", encoding="utf-8")
            output = StringIO()
            with patch("sys.argv", ["check_release", "--tree", directory]), redirect_stdout(output):
                self.assertEqual(check_release.main(), 1)
        self.assertIn("personal filesystem path", output.getvalue())
        self.assertIn("credential-shaped text", output.getvalue())
        self.assertIn("private-looking filename", output.getvalue())
        self.assertNotIn(private_path, output.getvalue())
        self.assertNotIn(token, output.getvalue())
        self.assertNotIn(filename, output.getvalue())

    def test_strict_export_rejects_local_save_directories(self):
        with TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "README.md").write_text("Brackenreach", encoding="utf-8")
            (root / "data").mkdir()
            (root / "data" / "campaigns.sqlite3").write_bytes(b"discardable test data")
            self.assertEqual(check_release.check_tree(root, re.compile("never-matches"), False), (1, []))
            self.assertEqual(check_release.check_tree(root, re.compile("never-matches"), True),
                             (1, [(root / "data", "local-only directory")]))

    def test_image_metadata_and_trailing_data_are_rejected(self):
        ending = struct.pack(">I4sI", 0, b"IEND", 0)
        data = check_release.PNG_SIGNATURE + struct.pack(">I4sI", 0, b"tEXt", 0) + ending + ending
        findings = list(check_release.png_findings(data, re.compile("never-matches")))
        self.assertIn("unreviewed PNG metadata chunk", findings)
        self.assertIn("invalid PNG ending or trailing content", findings)
