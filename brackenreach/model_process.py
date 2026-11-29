"""Run the bundled storyteller in a Windows AppContainer and one-process job."""

from contextlib import ExitStack, contextmanager
import ctypes
from ctypes import wintypes
import json
import os
from pathlib import Path
import stat
import subprocess
from threading import Event, Lock, Thread
from time import monotonic, sleep
from uuid import uuid4


_JOB_OBJECT_EXTENDED_LIMIT_INFORMATION = 9
_JOB_OBJECT_LIMIT_ACTIVE_PROCESS = 0x00000008
_JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE = 0x00002000
_PROC_THREAD_ATTRIBUTE_HANDLE_LIST = 0x00020002
_PROC_THREAD_ATTRIBUTE_SECURITY_CAPABILITIES = 0x00020009
_PROC_THREAD_ATTRIBUTE_JOB_LIST = 0x0002000D
_CREATE_UNICODE_ENVIRONMENT = 0x00000400
_EXTENDED_STARTUPINFO_PRESENT = 0x00080000
_STARTF_USESTDHANDLES = 0x00000100
_WAIT_OBJECT_0 = 0
_WAIT_TIMEOUT = 258
_FILE_READ = 0x00120089
_FILE_READ_EXECUTE = 0x001200A9
_SE_FILE_OBJECT = 1
_DACL_SECURITY_INFORMATION = 0x00000004
_GRANT_ACCESS = 1
_REVOKE_ACCESS = 4
_MAX_PACKET = 65_536
_RUN_LOCK = Lock()


class _BasicJobLimits(ctypes.Structure):
    _fields_ = [
        ("PerProcessUserTimeLimit", ctypes.c_longlong), ("PerJobUserTimeLimit", ctypes.c_longlong),
        ("LimitFlags", wintypes.DWORD), ("MinimumWorkingSetSize", ctypes.c_size_t),
        ("MaximumWorkingSetSize", ctypes.c_size_t), ("ActiveProcessLimit", wintypes.DWORD),
        ("Affinity", ctypes.c_size_t), ("PriorityClass", wintypes.DWORD), ("SchedulingClass", wintypes.DWORD),
    ]


class _ExtendedJobLimits(ctypes.Structure):
    _fields_ = [
        ("BasicLimitInformation", _BasicJobLimits), ("IoInfo", ctypes.c_uint64 * 6),
        ("ProcessMemoryLimit", ctypes.c_size_t), ("JobMemoryLimit", ctypes.c_size_t),
        ("PeakProcessMemoryUsed", ctypes.c_size_t), ("PeakJobMemoryUsed", ctypes.c_size_t),
    ]


class _StartupInfo(ctypes.Structure):
    _fields_ = [
        ("cb", wintypes.DWORD), ("lpReserved", wintypes.LPWSTR), ("lpDesktop", wintypes.LPWSTR),
        ("lpTitle", wintypes.LPWSTR), ("dwX", wintypes.DWORD), ("dwY", wintypes.DWORD),
        ("dwXSize", wintypes.DWORD), ("dwYSize", wintypes.DWORD), ("dwXCountChars", wintypes.DWORD),
        ("dwYCountChars", wintypes.DWORD), ("dwFillAttribute", wintypes.DWORD), ("dwFlags", wintypes.DWORD),
        ("wShowWindow", wintypes.WORD), ("cbReserved2", wintypes.WORD), ("lpReserved2", ctypes.c_void_p),
        ("hStdInput", wintypes.HANDLE), ("hStdOutput", wintypes.HANDLE), ("hStdError", wintypes.HANDLE),
    ]


class _StartupInfoEx(ctypes.Structure):
    _fields_ = [("StartupInfo", _StartupInfo), ("lpAttributeList", ctypes.c_void_p)]


class _ProcessInfo(ctypes.Structure):
    _fields_ = [
        ("hProcess", wintypes.HANDLE), ("hThread", wintypes.HANDLE),
        ("dwProcessId", wintypes.DWORD), ("dwThreadId", wintypes.DWORD),
    ]


class _SecurityCapabilities(ctypes.Structure):
    _fields_ = [("AppContainerSid", ctypes.c_void_p), ("Capabilities", ctypes.c_void_p),
                ("CapabilityCount", wintypes.DWORD), ("Reserved", wintypes.DWORD)]


class _Trustee(ctypes.Structure):
    _fields_ = [("MultipleTrustee", ctypes.c_void_p), ("MultipleTrusteeOperation", ctypes.c_int),
                ("TrusteeForm", ctypes.c_int), ("TrusteeType", ctypes.c_int), ("Name", ctypes.c_void_p)]


class _ExplicitAccess(ctypes.Structure):
    _fields_ = [("AccessPermissions", wintypes.DWORD), ("AccessMode", ctypes.c_int),
                ("Inheritance", wintypes.DWORD), ("Trustee", _Trustee)]


class _SecurityDescriptor(ctypes.Structure):
    _fields_ = [("Revision", wintypes.BYTE), ("Sbz1", wintypes.BYTE), ("Control", wintypes.WORD),
                ("Owner", ctypes.c_void_p), ("Group", ctypes.c_void_p), ("Sacl", ctypes.c_void_p),
                ("Dacl", ctypes.c_void_p)]


if os.name == "nt":
    import _winapi
    import msvcrt

    _kernel = ctypes.WinDLL("kernel32.dll", use_last_error=True, winmode=0x00000800)
    _security = ctypes.WinDLL("advapi32.dll", use_last_error=True, winmode=0x00000800)
    _userenv = ctypes.WinDLL("userenv.dll", use_last_error=True, winmode=0x00000800)
    _pointer = ctypes.c_void_p
    _out_pointer = ctypes.POINTER(_pointer)
    _dword = wintypes.DWORD
    _handle = wintypes.HANDLE
    _size = ctypes.c_size_t

    def _bind(name, result, *arguments, dll=_kernel):
        function = getattr(dll, name)
        function.restype = result
        function.argtypes = arguments
        return function

    _create_job = _bind("CreateJobObjectW", _handle, _pointer, wintypes.LPCWSTR)
    _set_job_info = _bind("SetInformationJobObject", wintypes.BOOL, _handle, ctypes.c_int, _pointer, _dword)
    _initialize_attributes = _bind("InitializeProcThreadAttributeList", wintypes.BOOL,
                                   _pointer, _dword, _dword, ctypes.POINTER(_size))
    _set_attribute = _bind("UpdateProcThreadAttribute", wintypes.BOOL, _pointer, _dword, _size,
                           _pointer, _size, _pointer, _pointer)
    _delete_attributes = _bind("DeleteProcThreadAttributeList", None, _pointer)
    _create_process = _bind("CreateProcessW", wintypes.BOOL, wintypes.LPCWSTR, wintypes.LPWSTR,
                            _pointer, _pointer, wintypes.BOOL, _dword, _pointer, wintypes.LPCWSTR,
                            ctypes.POINTER(_StartupInfoEx), ctypes.POINTER(_ProcessInfo))
    _close_handle = _bind("CloseHandle", wintypes.BOOL, _handle)
    _wait = _bind("WaitForSingleObject", _dword, _handle, _dword)
    _exit_code = _bind("GetExitCodeProcess", wintypes.BOOL, _handle, ctypes.POINTER(_dword))
    _local_free = _bind("LocalFree", _pointer, _pointer)
    _create_profile = _bind("CreateAppContainerProfile", ctypes.c_long, wintypes.LPCWSTR, wintypes.LPCWSTR,
                            wintypes.LPCWSTR, _pointer, _dword, _out_pointer, dll=_userenv)
    _delete_profile = _bind("DeleteAppContainerProfile", ctypes.c_long, wintypes.LPCWSTR, dll=_userenv)
    _free_sid = _bind("FreeSid", _pointer, _pointer, dll=_security)
    _get_security = _bind("GetNamedSecurityInfoW", _dword, wintypes.LPCWSTR, ctypes.c_int, _dword,
                          _pointer, _pointer, _out_pointer, _pointer, _out_pointer, dll=_security)
    _set_acl_entries = _bind("SetEntriesInAclW", _dword, _dword, ctypes.POINTER(_ExplicitAccess),
                             _pointer, _out_pointer, dll=_security)
    _init_descriptor = _bind("InitializeSecurityDescriptor", wintypes.BOOL, _pointer, _dword, dll=_security)
    _set_descriptor_dacl = _bind("SetSecurityDescriptorDacl", wintypes.BOOL, _pointer,
                                 wintypes.BOOL, _pointer, wintypes.BOOL, dll=_security)
    _set_file_security = _bind("SetFileSecurityW", wintypes.BOOL, wintypes.LPCWSTR, _dword, _pointer, dll=_security)


def _require(result):
    if not result:
        raise ctypes.WinError(ctypes.get_last_error())
    return result


@contextmanager
def _startup_with_job(job, sid, stdio):
    size = ctypes.c_size_t()
    count = 3
    # Windows reports the buffer size on the first call when no buffer is supplied.
    _initialize_attributes(None, count, 0, ctypes.byref(size))
    if not size.value:
        raise ctypes.WinError(ctypes.get_last_error())
    attributes = ctypes.create_string_buffer(size.value)
    _require(_initialize_attributes(attributes, count, 0, ctypes.byref(size)))
    try:
        job_list = (wintypes.HANDLE * 1)(job)
        _require(_set_attribute(attributes, 0, _PROC_THREAD_ATTRIBUTE_JOB_LIST, job_list,
                                ctypes.sizeof(job_list), None, None))
        startup = _StartupInfoEx()
        startup.StartupInfo.cb = ctypes.sizeof(startup)
        startup.lpAttributeList = ctypes.addressof(attributes)
        # No capability SIDs. The worker receives no network capability.
        capabilities = _SecurityCapabilities(sid, None, 0, 0)
        _require(_set_attribute(attributes, 0, _PROC_THREAD_ATTRIBUTE_SECURITY_CAPABILITIES,
                                ctypes.byref(capabilities), ctypes.sizeof(capabilities), None, None))
        inherited_handles = tuple(dict.fromkeys(stdio))
        inherited = (wintypes.HANDLE * len(inherited_handles))(*inherited_handles)
        _require(_set_attribute(attributes, 0, _PROC_THREAD_ATTRIBUTE_HANDLE_LIST, inherited,
                                ctypes.sizeof(inherited), None, None))
        startup.StartupInfo.dwFlags = _STARTF_USESTDHANDLES
        startup.StartupInfo.hStdInput, startup.StartupInfo.hStdOutput, startup.StartupInfo.hStdError = stdio
        yield startup
    finally:
        _delete_attributes(attributes)


class _WindowsModelProcess:
    def __init__(self, process, job):
        self._process = process
        self._job = job

    def poll(self):
        status = _wait(self._process, 0)
        if status == _WAIT_TIMEOUT:
            return None
        _require(status == _WAIT_OBJECT_0)
        result = wintypes.DWORD()
        _require(_exit_code(self._process, ctypes.byref(result)))
        return result.value

    def close(self):
        if self._job is None:
            return
        job, self._job = self._job, None
        try:
            _close_handle(job)
            _wait(self._process, 5000)
        finally:
            _close_handle(self._process)


def _start_windows(command, *, cwd, env, sid, stdio):
    job = _require(_create_job(None, None))
    child = _ProcessInfo()
    try:
        limits = _ExtendedJobLimits()
        limits.BasicLimitInformation.ActiveProcessLimit = 1
        limits.BasicLimitInformation.LimitFlags = _JOB_OBJECT_LIMIT_ACTIVE_PROCESS | _JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
        _require(_set_job_info(job, _JOB_OBJECT_EXTENDED_LIMIT_INFORMATION, ctypes.byref(limits), ctypes.sizeof(limits)))
        command_line = ctypes.create_unicode_buffer(subprocess.list2cmdline(command))
        environment = "\0".join(f"{name}={env[name]}" for name in sorted(env, key=str.upper))
        environment_block = ctypes.create_unicode_buffer(environment + "\0")
        flags = subprocess.CREATE_NO_WINDOW | _CREATE_UNICODE_ENVIRONMENT | _EXTENDED_STARTUPINFO_PRESENT
        with _startup_with_job(job, sid, stdio) as startup:
            # Windows applies the job and AppContainer before the worker runs.
            _require(_create_process(command[0], command_line, None, None, True, flags, environment_block,
                                     str(cwd), ctypes.byref(startup), ctypes.byref(child)))
        return _WindowsModelProcess(child.hProcess, job)
    except BaseException:
        _close_handle(job)
        if child.hProcess:
            _close_handle(child.hProcess)
        raise
    finally:
        if child.hThread:
            _close_handle(child.hThread)


def _checked_path(value, *, directory=False):
    path = Path(value)
    if not (path.is_absolute() and len(path.drive) == 2 and path.drive[1] == ":"):
        raise OSError("Storyteller paths must be absolute local Windows paths.")
    if any(":" in part or part == ".." for part in path.parts[1:]):
        raise OSError("Unexpected component in storyteller paths.")
    for item in (path, *path.parents):
        if item.lstat().st_file_attributes & stat.FILE_ATTRIBUTE_REPARSE_POINT:
            raise OSError("Storyteller paths cannot cross a Windows reparse point.")
    if not (path.is_dir() if directory else path.is_file()):
        raise OSError("Unexpected type in storyteller paths.")
    return path


@contextmanager
def _worker_profile():
    sid = ctypes.c_void_p()
    name = "Brackenreach.Storyteller." + uuid4().hex
    result = _create_profile(name, "Brackenreach storyteller", "Local story generation", None, 0, ctypes.byref(sid))
    if result < 0:
        raise OSError(f"Windows could not create the storyteller AppContainer ({result & 0xffffffff:#010x}).")
    try:
        yield sid
    finally:
        _free_sid(sid)
        if _delete_profile(name) < 0:
            raise OSError("Windows could not remove the temporary storyteller AppContainer.")


def _change_read_access(path, sid, mode):
    original_acl = ctypes.c_void_p()
    original_descriptor = ctypes.c_void_p()
    updated_acl = ctypes.c_void_p()
    result = _get_security(str(path), _SE_FILE_OBJECT, _DACL_SECURITY_INFORMATION,
                           None, None, ctypes.byref(original_acl), None, ctypes.byref(original_descriptor))
    if result:
        raise ctypes.WinError(result)
    try:
        if not original_acl:
            raise OSError("The storyteller expects ordinary file permissions.")
        executable = path.is_dir() or path.suffix.lower() in {".exe", ".dll", ".pyd"}
        permissions = _FILE_READ_EXECUTE if executable else _FILE_READ
        entry = _ExplicitAccess(permissions, mode, 0, _Trustee(None, 0, 0, 0, sid))
        result = _set_acl_entries(1, ctypes.byref(entry), original_acl, ctypes.byref(updated_acl))
        if result:
            raise ctypes.WinError(result)
        descriptor = _SecurityDescriptor()
        _require(_init_descriptor(ctypes.byref(descriptor), 1))
        _require(_set_descriptor_dacl(ctypes.byref(descriptor), True, updated_acl, False))
        _require(_set_file_security(str(path), _DACL_SECURITY_INFORMATION, ctypes.byref(descriptor)))
    finally:
        if updated_acl:
            _local_free(updated_acl)
        if original_descriptor:
            _local_free(original_descriptor)


def _available(reader):
    try:
        available, _ = _winapi.PeekNamedPipe(reader)
        return available
    except OSError as error:
        if error.winerror != 109:  # The child closed its output pipe.
            raise
        return 0


def _read_pipe(reader, count):
    chunk, status = _winapi.ReadFile(reader, count)
    if status:
        raise ctypes.WinError(status)
    return chunk


def _collect_completion(process, reader, deadline, output_limit):
    output = bytearray()
    while monotonic() < deadline:
        status = process.poll()
        available = _available(reader)
        if available:
            if available > output_limit - len(output):
                return None
            output.extend(_read_pipe(reader, min(available, 16_384)))
            continue
        if status is not None:
            return bytes(output) if status == 0 else None
        sleep(0.015)
    return None


def _duplicate_handle(handle, *, inherit=True):
    process = _winapi.GetCurrentProcess()
    return _winapi.DuplicateHandle(process, handle, process, 0, inherit, _winapi.DUPLICATE_SAME_ACCESS)


@contextmanager
def _isolated_process(command, *, cwd, env, readable, scratch, pipe_input, directories=()):
    if os.name != "nt":
        raise OSError("The bundled storyteller AppContainer requires Windows.")
    engine = _checked_path(cwd, directory=True)
    scratch = _checked_path(scratch, directory=True)
    executable = _checked_path(command[0])
    paths = dict.fromkeys(_checked_path(path) for path in readable)
    if executable not in paths:
        raise OSError("The storyteller executable must be one of the verified files.")
    windows_env = {name: env[name] for name in ("SYSTEMROOT", "WINDIR") if name in env}
    # Windows requires LOCALAPPDATA and redirects it to the temporary profile.
    # llama.cpp reads APPDATA and PROGRAMDATA for configuration.
    for name in ("LOCALAPPDATA", "APPDATA", "PROGRAMDATA", "USERPROFILE", "TEMP", "TMP",
                 "HF_HOME", "HF_HUB_CACHE", "HF_XET_CACHE", "LLAMA_CACHE"):
        windows_env[name] = str(scratch)
    readable_directories = (_checked_path(path, directory=True) for path in directories)
    with ExitStack() as cleanup:
        sid = cleanup.enter_context(_worker_profile())
        for path in dict.fromkeys((engine, scratch, *readable_directories, *paths)):
            _change_read_access(path, sid, _GRANT_ACCESS)
            cleanup.callback(_change_read_access, path, sid, _REVOKE_ACCESS)
        reader, writer = _winapi.CreatePipe(None, 0)
        cleanup.callback(_close_handle, reader)
        with ExitStack() as child_handles:
            child_handles.callback(_close_handle, writer)
            child_stdout = _duplicate_handle(writer)
            child_handles.callback(_close_handle, child_stdout)
            null = child_handles.enter_context(open(os.devnull, "r+b"))
            child_null = _duplicate_handle(msvcrt.get_osfhandle(null.fileno()))
            child_handles.callback(_close_handle, child_null)
            child_stdin, input_writer = child_null, None
            if pipe_input:
                input_reader, input_writer = _winapi.CreatePipe(None, 0)
                child_handles.callback(_close_handle, input_reader)
                cleanup.callback(_close_handle, input_writer)
                child_stdin = _duplicate_handle(input_reader)
                child_handles.callback(_close_handle, child_stdin)
            process = _start_windows(command, cwd=engine, env=windows_env, sid=sid,
                                     stdio=(child_stdin, child_stdout, child_null))
            cleanup.callback(process.close)
        yield process, reader, input_writer


class _ModelSession:
    def __init__(self, process, reader, writer):
        self.process = process
        self.reader = reader
        self.writer = writer

    def _read(self, length, deadline):
        result = bytearray()
        while len(result) < length:
            if monotonic() >= deadline:
                raise TimeoutError("The storyteller response timed out.")
            available = _available(self.reader)
            if available:
                result.extend(_read_pipe(self.reader, min(length - len(result), available)))
            elif self.process.poll() is not None:
                raise OSError("The storyteller stopped before responding.")
            else:
                sleep(0.015)
        return result

    def _receive(self, deadline):
        size = int.from_bytes(self._read(4, deadline), "little")
        if not 0 < size <= _MAX_PACKET:
            raise ValueError("Invalid storyteller packet size.")
        try:
            payload = json.loads(self._read(size, deadline).decode("utf-8"))
        except (UnicodeError, RecursionError) as error:
            raise ValueError("Invalid storyteller packet.") from error
        if not isinstance(payload, dict):
            raise ValueError("Invalid storyteller packet.")
        return payload

    def receive(self, *, timeout):
        return self._receive(monotonic() + timeout)

    def request(self, payload, *, timeout):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        if not 0 < len(body) <= _MAX_PACKET:
            raise ValueError("Invalid storyteller request size.")
        packet = len(body).to_bytes(4, "little") + body
        deadline = monotonic() + timeout
        written = Event()
        succeeded = False
        # An unresponsive worker can fill its input pipe. Keep the write off
        # the game thread so the caller can time out and close the job.
        writer = _duplicate_handle(self.writer, inherit=False)

        def write_packet():
            nonlocal succeeded
            try:
                size, status = _winapi.WriteFile(writer, packet)
                succeeded = size == len(packet) and status == 0
            except OSError:
                pass
            finally:
                _close_handle(writer)
                written.set()

        try:
            Thread(target=write_packet, daemon=True).start()
        except BaseException:
            _close_handle(writer)
            raise
        if not written.wait(max(0, deadline - monotonic())):
            raise TimeoutError("The storyteller request timed out.")
        if not succeeded:
            raise OSError("The storyteller stopped accepting requests.")
        return self._receive(deadline)


@contextmanager
def open_isolated_model(command, *, cwd, env, readable, scratch, directories=()):
    """Open a resident storyteller with private pipes and no network capability."""
    if not _RUN_LOCK.acquire(blocking=False):
        raise OSError("The local storyteller is already running.")
    try:
        with _isolated_process(command, cwd=cwd, env=env, readable=readable,
                               scratch=scratch, pipe_input=True, directories=directories) as (process, reader, writer):
            yield _ModelSession(process, reader, writer)
    finally:
        _RUN_LOCK.release()


def run_isolated_model(command, *, cwd, env, readable, scratch, timeout, output_limit=65_536):
    """Run a verified completion worker with bounded output and no network capability."""
    deadline = monotonic() + timeout
    if not _RUN_LOCK.acquire(timeout=timeout):
        return None
    try:
        with _isolated_process(command, cwd=cwd, env=env, readable=readable,
                               scratch=scratch, pipe_input=False) as (process, reader, _):
            return _collect_completion(process, reader, deadline, output_limit)
    finally:
        _RUN_LOCK.release()
