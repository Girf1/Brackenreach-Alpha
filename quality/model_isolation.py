import ctypes
from ctypes import wintypes
import os
from pathlib import Path
from shutil import copyfile
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from brackenreach import model_process


@unittest.skipUnless(os.name == "nt", "Uses Windows AppContainer and Job Objects")
class WindowsModelProcessTests(unittest.TestCase):
    def inspect_worker(self, worker):
        kernel = ctypes.WinDLL("kernel32.dll", use_last_error=True, winmode=0x00000800)
        security = ctypes.WinDLL("advapi32.dll", use_last_error=True, winmode=0x00000800)
        query_job = kernel.QueryInformationJobObject
        query_job.argtypes = [wintypes.HANDLE, ctypes.c_int, ctypes.c_void_p, wintypes.DWORD,
                              ctypes.POINTER(wintypes.DWORD)]
        query_job.restype = wintypes.BOOL
        limits = model_process._ExtendedJobLimits()
        self.assertTrue(query_job(worker._job, 9, ctypes.byref(limits), ctypes.sizeof(limits), None))
        self.assertEqual(limits.BasicLimitInformation.ActiveProcessLimit, 1)
        self.assertEqual(limits.BasicLimitInformation.LimitFlags & 0x2008, 0x2008)

        open_token = security.OpenProcessToken
        open_token.argtypes = [wintypes.HANDLE, wintypes.DWORD, ctypes.POINTER(wintypes.HANDLE)]
        open_token.restype = wintypes.BOOL
        token_info = security.GetTokenInformation
        token_info.argtypes = [wintypes.HANDLE, ctypes.c_int, ctypes.c_void_p, wintypes.DWORD,
                               ctypes.POINTER(wintypes.DWORD)]
        token_info.restype = wintypes.BOOL
        token = wintypes.HANDLE()
        self.assertTrue(open_token(worker._process, 0x8, ctypes.byref(token)))  # TOKEN_QUERY
        try:
            required = wintypes.DWORD()
            is_appcontainer = wintypes.DWORD()
            self.assertTrue(token_info(token, 29, ctypes.byref(is_appcontainer), ctypes.sizeof(is_appcontainer),
                                       ctypes.byref(required)))  # TokenIsAppContainer
            self.assertEqual(is_appcontainer.value, 1)
            token_info(token, 30, None, 0, ctypes.byref(required))  # TokenCapabilities
            capabilities = ctypes.create_string_buffer(required.value)
            self.assertTrue(token_info(token, 30, capabilities, required.value, ctypes.byref(required)))
            self.assertEqual(wintypes.DWORD.from_buffer(capabilities).value, 0)
        finally:
            model_process._close_handle(token)

    def test_worker_reads_only_granted_fixtures_with_an_appcontainer_token(self):
        start_windows = model_process._start_windows

        def inspect_start(*args, **kwargs):
            worker = start_windows(*args, **kwargs)
            try:
                self.inspect_worker(worker)
            except BaseException:
                worker.close()
                raise
            return worker

        with TemporaryDirectory(prefix="brackenreach-probe-") as directory:
            scratch = Path(directory)
            command_prompt = scratch / "cmd.exe"
            copyfile(Path(os.environ["SYSTEMROOT"]) / "System32" / "cmd.exe", command_prompt)
            permitted = scratch / "permitted.txt"
            permitted.write_bytes(b"granted fixture")
            guarded = scratch / "guarded.txt"
            guarded.write_bytes(b"private fixture")

            def run(*command, output_limit=65_536):
                try:
                    return model_process.run_isolated_model(
                        [str(command_prompt), "/d", "/q", "/c", *command],
                        cwd=scratch, env=os.environ, readable=(command_prompt, permitted),
                        scratch=scratch, timeout=10, output_limit=output_limit,
                    )
                except OSError as error:
                    if any(f"create the storyteller AppContainer ({code})" in str(error)
                           for code in ("0x80070005", "0x80070057")):
                        self.skipTest("Current test runner cannot create an AppContainer profile")
                    raise

            with patch.object(model_process, "_start_windows", side_effect=inspect_start):
                self.assertEqual(run("type", str(permitted)), b"granted fixture")
                self.assertIsNone(run("type", str(guarded)))
                self.assertIsNone(run("echo", "write attempt", ">", str(permitted)))
                self.assertIsNone(run("type", str(permitted), output_limit=2))
                self.assertEqual(permitted.read_bytes(), b"granted fixture")
