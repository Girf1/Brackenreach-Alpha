"""Serve bundled llama.cpp inference over the AppContainer's inherited pipes."""

from contextlib import ExitStack
import ctypes as c
import json
import os
from pathlib import Path
import sys


MAX_PACKET = 65_536
MAX_PROMPT_BYTES = 32_768
MAX_REPLY_TOKENS = 200
CONTEXT_TOKENS = 6_144
BATCH_TOKENS = 512
_DECODE = 1
_THREADS = 8
_SYSTEM_DLL = 0x00000800
_LOCAL_DLL = _SYSTEM_DLL | 0x00000100
_PTR = c.c_void_p
_INT = c.c_int32
_UINT = c.c_uint32
_BOOL = c.c_bool


# Layouts follow the pinned b12843 include/llama.h on Windows x64. Update these
# bindings together with the pinned runtime if its C ABI changes.
class _ModelSettings(c.Structure):
    _fields_ = [
        ("devices", _PTR), ("tensor_buft_overrides", _PTR), ("n_gpu_layers", _INT),
        ("split_mode", _INT), ("load_mode", _INT), ("lazy_mode", _INT), ("main_gpu", _INT),
        ("tensor_split", _PTR), ("progress_callback", _PTR), ("progress_callback_user_data", _PTR),
        ("kv_overrides", _PTR), ("vocab_only", _BOOL), ("check_tensors", _BOOL),
        ("use_extra_bufts", _BOOL), ("no_host", _BOOL), ("no_alloc", _BOOL), ("load_mtp", _BOOL),
    ]


class _ContextSettings(c.Structure):
    _fields_ = [
        ("n_ctx", _UINT), ("n_batch", _UINT), ("n_ubatch", _UINT), ("n_seq_max", _UINT),
        ("n_rs_seq", _UINT), ("n_outputs_max", _UINT), ("n_outputs_max_per_seq", _UINT),
        ("n_threads", _INT), ("n_threads_batch", _INT), ("ctx_type", _INT), ("rope_scaling_type", _INT),
        ("pooling_type", _INT), ("attention_type", _INT), ("flash_attn_type", _INT),
        ("rope_freq_base", c.c_float), ("rope_freq_scale", c.c_float), ("yarn_ext_factor", c.c_float),
        ("yarn_attn_factor", c.c_float), ("yarn_beta_fast", c.c_float), ("yarn_beta_slow", c.c_float),
        ("yarn_orig_ctx", _UINT), ("cb_eval", _PTR), ("cb_eval_user_data", _PTR), ("type_k", _INT),
        ("type_v", _INT), ("moe_cache_size", c.c_size_t), ("moe_cache_cpu_share", c.c_float),
        ("abort_callback", _PTR), ("abort_callback_data", _PTR), ("embeddings", _BOOL),
        ("offload_kqv", _BOOL), ("no_perf", _BOOL), ("op_offload", _BOOL), ("swa_full", _BOOL),
        ("kv_unified", _BOOL), ("samplers", _PTR), ("n_samplers", c.c_size_t), ("ctx_other", _PTR),
    ]


class _SamplerChainSettings(c.Structure):
    _fields_ = [("no_perf", _BOOL)]


def _bind(dll, name, result, *arguments):
    function = getattr(dll, name)
    function.restype = result
    function.argtypes = arguments
    return function


def _llama_api(engine):
    dll = c.CDLL(str(engine / "llama.dll"), winmode=_LOCAL_DLL)
    for name, result, arguments in (
        ("backend_init", None, ()), ("backend_free", None, ()),
        ("model_default_params", _ModelSettings, ()), ("context_default_params", _ContextSettings, ()),
        ("model_load_from_file", _PTR, (c.c_char_p, _ModelSettings)),
        ("model_free", None, (_PTR,)), ("model_get_vocab", _PTR, (_PTR,)),
        ("init_from_model", _PTR, (_PTR, _ContextSettings)), ("free", None, (_PTR,)),
        ("n_ctx", _UINT, (_PTR,)), ("n_batch", _UINT, (_PTR,)), ("get_memory", _PTR, (_PTR,)),
        ("memory_clear", None, (_PTR, _BOOL)), ("vocab_is_eog", _BOOL, (_PTR, _INT)),
        ("tokenize", _INT, (_PTR, c.c_char_p, _INT, c.POINTER(_INT), _INT, _BOOL, _BOOL)),
        ("detokenize", _INT, (_PTR, c.POINTER(_INT), _INT, _PTR, _INT, _BOOL, _BOOL)),
        ("batch_ext_init", _PTR, (_PTR,)), ("batch_ext_free", None, (_PTR,)),
        ("batch_ext_clear", None, (_PTR,)), ("batch_ext_add_token", _INT, (_PTR, _INT, _INT)),
        ("batch_ext_set_pos", _BOOL, (_PTR, _INT, c.POINTER(_INT))),
        ("batch_ext_set_output_logits", _BOOL, (_PTR, _INT, _BOOL)),
        ("process", _INT, (_PTR, _INT, _PTR)),
        ("sampler_chain_init", _PTR, (_SamplerChainSettings,)),
        ("sampler_chain_add", None, (_PTR, _PTR)), ("sampler_free", None, (_PTR,)),
        ("sampler_init_greedy", _PTR, ()), ("sampler_init_dist", _PTR, (_UINT,)),
        ("sampler_init_top_k", _PTR, (_INT,)), ("sampler_init_top_p", _PTR, (c.c_float, c.c_size_t)),
        ("sampler_init_min_p", _PTR, (c.c_float, c.c_size_t)), ("sampler_init_temp", _PTR, (c.c_float,)),
        ("sampler_sample", _INT, (_PTR, _PTR, _INT)),
    ):
        _bind(dll, "llama_" + name, result, *arguments)
    return dll


def _must_exist(value):
    if not value:
        raise RuntimeError("The model runtime could not allocate a required resource.")
    return value


class _Model:
    def __init__(self, engine, weights, cpu, cleanup):
        if not cpu:
            # On the pinned Vulkan build, NVIDIA's cooperative matrix 2
            # pipelines can take several seconds to compile on the first turn.
            os.environ["GGML_VK_DISABLE_COOPMAT2"] = "1"
        cleanup.enter_context(os.add_dll_directory(engine))
        ggml = c.CDLL(str(engine / "ggml.dll"), winmode=_LOCAL_DLL)
        load_backends = _bind(ggml, "ggml_backend_load_all_from_path", None, c.c_char_p)
        load_backends(os.fsencode(engine))
        self.api = api = _llama_api(engine)
        api.llama_backend_init()
        cleanup.callback(api.llama_backend_free)
        model_params = api.llama_model_default_params()
        model_params.n_gpu_layers = 0 if cpu else -1
        model = _must_exist(api.llama_model_load_from_file(os.fsencode(weights), model_params))
        cleanup.callback(api.llama_model_free, model)
        context_params = api.llama_context_default_params()
        context_params.n_ctx = CONTEXT_TOKENS
        context_params.n_batch = BATCH_TOKENS
        context_params.n_threads = context_params.n_threads_batch = min(_THREADS, os.cpu_count() or 1)
        context_params.no_perf = True
        self.context = _must_exist(api.llama_init_from_model(model, context_params))
        cleanup.callback(api.llama_free, self.context)
        self.vocab = _must_exist(api.llama_model_get_vocab(model))
        self.memory = _must_exist(api.llama_get_memory(self.context))
        self.batch = _must_exist(api.llama_batch_ext_init(self.context))
        cleanup.callback(api.llama_batch_ext_free, self.batch)
        self.max_context = api.llama_n_ctx(self.context)
        self.batch_size = api.llama_n_batch(self.context)

    def decode(self, tokens, position, want_logits):
        api = self.api
        api.llama_batch_ext_clear(self.batch)
        for index, token in enumerate(tokens):
            slot = api.llama_batch_ext_add_token(self.batch, 0, token)
            if slot < 0 or not api.llama_batch_ext_set_pos(self.batch, slot, c.byref(_INT(position + index))):
                raise RuntimeError("The model runtime rejected an input batch.")
        if want_logits and not api.llama_batch_ext_set_output_logits(self.batch, slot, True):
            raise RuntimeError("The model runtime could not enable token output.")
        if api.llama_process(self.context, _DECODE, self.batch):
            raise RuntimeError("The model runtime could not evaluate an input batch.")

    def complete(self, prompt, limit, temperature):
        api = self.api
        tokens = (_INT * self.max_context)()
        count = api.llama_tokenize(self.vocab, prompt, len(prompt), tokens, len(tokens), True, True)
        if not 0 < count <= self.max_context - limit:
            return None
        with ExitStack() as turn:
            # The saved campaign supplied by the game is the sole memory for
            # each reply. Clear both sequence indexes and cached model data.
            turn.callback(api.llama_memory_clear, self.memory, True)
            if temperature == 0:
                sampler = _must_exist(api.llama_sampler_init_greedy())
                turn.callback(api.llama_sampler_free, sampler)
            else:
                sampler = _must_exist(api.llama_sampler_chain_init(_SamplerChainSettings(True)))
                turn.callback(api.llama_sampler_free, sampler)
                for stage, args in (
                    (api.llama_sampler_init_top_k, (40,)), (api.llama_sampler_init_top_p, (0.95, 1)),
                    (api.llama_sampler_init_min_p, (0.05, 1)), (api.llama_sampler_init_temp, (temperature,)),
                    (api.llama_sampler_init_dist, (0xFFFFFFFF,)),
                ):
                    api.llama_sampler_chain_add(sampler, _must_exist(stage(*args)))
            for start in range(0, count, self.batch_size):
                end = min(start + self.batch_size, count)
                self.decode(tokens[start:end], start, end == count)
            generated = []
            for index in range(limit):
                token = api.llama_sampler_sample(sampler, self.context, -1)
                if api.llama_vocab_is_eog(self.vocab, token):
                    break
                generated.append(token)
                if index + 1 < limit:
                    self.decode((token,), count + index, True)
            if not generated:
                return None
            buffer = c.create_string_buffer(MAX_PACKET // 2)
            output = (_INT * len(generated))(*generated)
            size = api.llama_detokenize(self.vocab, output, len(output), buffer, len(buffer), True, False)
            if size > 0:
                return buffer.raw[:size].decode("utf-8", errors="replace").strip()
            return None


def _inside_appcontainer():
    if os.name != "nt":
        return False
    from ctypes import wintypes

    system = c.WinDLL("kernel32.dll", winmode=_SYSTEM_DLL)
    security = c.WinDLL("advapi32.dll", winmode=_SYSTEM_DLL)
    current = _bind(system, "GetCurrentProcess", wintypes.HANDLE)
    close = _bind(system, "CloseHandle", wintypes.BOOL, wintypes.HANDLE)
    open_token = _bind(security, "OpenProcessToken", wintypes.BOOL, wintypes.HANDLE,
                       wintypes.DWORD, c.POINTER(wintypes.HANDLE))
    token_info = _bind(security, "GetTokenInformation", wintypes.BOOL, wintypes.HANDLE,
                       c.c_int, _PTR, wintypes.DWORD, c.POINTER(wintypes.DWORD))
    token = wintypes.HANDLE()
    if not open_token(current(), 0x8, c.byref(token)):
        return False
    try:
        returned = wintypes.DWORD()
        contained = wintypes.DWORD()
        if not token_info(token, 29, c.byref(contained), c.sizeof(contained), c.byref(returned)) or not contained:
            return False
        token_info(token, 30, None, 0, c.byref(returned))
        if returned.value < c.sizeof(wintypes.DWORD) or returned.value > 4096:
            return False
        capabilities = c.create_string_buffer(returned.value)
        return bool(token_info(token, 30, capabilities, len(capabilities), c.byref(returned))
                    and wintypes.DWORD.from_buffer(capabilities).value == 0)
    finally:
        close(token)


def _send(stream, packet):
    value = json.dumps(packet, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    stream.write(len(value).to_bytes(4, "little") + value)
    stream.flush()


def _receive(stream):
    header = stream.read(4)
    if not header:
        return None
    size = int.from_bytes(header, "little")
    if len(header) != 4 or not 0 < size <= MAX_PACKET:
        raise ValueError("Invalid storyteller packet.")
    raw = stream.read(size)
    if len(raw) != size:
        raise ValueError("Truncated storyteller packet.")
    incoming = json.loads(raw.decode("utf-8"))
    if type(incoming) is not dict or set(incoming) != {"prompt", "limit", "temperature"}:
        raise ValueError("Invalid storyteller request.")
    prompt, limit, temperature = incoming["prompt"], incoming["limit"], incoming["temperature"]
    if (type(prompt) is not str or type(limit) is not int or not 1 <= limit <= MAX_REPLY_TOKENS
            or type(temperature) not in (int, float) or not 0 <= temperature <= 2):
        raise ValueError("Invalid storyteller request.")
    prompt = prompt.encode("utf-8")
    if not 0 < len(prompt) <= MAX_PROMPT_BYTES:
        raise ValueError("Invalid storyteller prompt length.")
    return prompt, limit, temperature


def main():
    if len(sys.argv) != 4 or sys.argv[3] not in {"cpu", "vulkan"} or not _inside_appcontainer():
        return 1
    try:
        with ExitStack() as cleanup:
            model = _Model(Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3] == "cpu", cleanup)
            _send(sys.stdout.buffer, {"ready": True})
            while (request := _receive(sys.stdin.buffer)) is not None:
                _send(sys.stdout.buffer, {"text": model.complete(*request)})
    except (OSError, RuntimeError, ValueError):
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
