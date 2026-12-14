"""Resource guard: RAM / VRAM monitoring and a single heavy-model slot.

Rules this module enforces (from the factory brief):
  * never assume a model fits: check free VRAM against the model's measured need first
  * only one large model loaded at a time (ComfyUI checkpoint, TripoSR, ...): acquiring the
    slot for a new model unloads the previous one
  * do not exhaust system RAM: wait (or pause the queue) when free RAM drops below a floor
  * CPU fallback when the GPU is absent or too small
Works on Windows and Linux with only the standard library; psutil is used when installed.
"""
from __future__ import annotations

import ctypes
import json
import os
import platform
import shutil
import subprocess
import time
from dataclasses import dataclass

from .paths import WORK

SLOT_FILE = WORK / "model_slot.json"


@dataclass
class Snapshot:
    ram_total_gb: float
    ram_free_gb: float
    gpu_name: str | None
    vram_total_gb: float | None
    vram_free_gb: float | None
    cpu_count: int

    def as_dict(self):
        return self.__dict__.copy()


def _ram():
    try:
        import psutil  # type: ignore
        vm = psutil.virtual_memory()
        return vm.total / 2**30, vm.available / 2**30
    except Exception:
        pass
    if platform.system() == "Windows":
        class MS(ctypes.Structure):
            _fields_ = [("dwLength", ctypes.c_ulong), ("dwMemoryLoad", ctypes.c_ulong),
                        ("ullTotalPhys", ctypes.c_ulonglong), ("ullAvailPhys", ctypes.c_ulonglong),
                        ("ullTotalPageFile", ctypes.c_ulonglong), ("ullAvailPageFile", ctypes.c_ulonglong),
                        ("ullTotalVirtual", ctypes.c_ulonglong), ("ullAvailVirtual", ctypes.c_ulonglong),
                        ("ullAvailExtendedVirtual", ctypes.c_ulonglong)]
        m = MS()
        m.dwLength = ctypes.sizeof(MS)
        ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(m))
        return m.ullTotalPhys / 2**30, m.ullAvailPhys / 2**30
    info = {}
    with open("/proc/meminfo") as f:
        for line in f:
            k, v = line.split(":", 1)
            info[k] = int(v.split()[0]) * 1024
    return info["MemTotal"] / 2**30, info.get("MemAvailable", info["MemFree"]) / 2**30


def _gpu():
    exe = shutil.which("nvidia-smi")
    if not exe:
        return None, None, None
    try:
        out = subprocess.run([exe, "--query-gpu=name,memory.total,memory.used", "--format=csv,noheader,nounits"],
                             capture_output=True, text=True, timeout=10).stdout.strip().splitlines()
        if not out:
            return None, None, None
        name, total, used = [s.strip() for s in out[0].split(",")]
        total, used = float(total) / 1024, float(used) / 1024
        return name, total, total - used
    except Exception:
        return None, None, None


def snapshot() -> Snapshot:
    rt, rf = _ram()
    name, vt, vf = _gpu()
    return Snapshot(round(rt, 2), round(rf, 2), name, None if vt is None else round(vt, 2),
                    None if vf is None else round(vf, 2), os.cpu_count() or 1)


def wait_for_ram(min_free_gb: float, log, timeout_s=600, poll_s=5) -> bool:
    """Block until free RAM >= min_free_gb, or give up (caller then pauses the queue)."""
    t0 = time.time()
    while True:
        s = snapshot()
        if s.ram_free_gb >= min_free_gb:
            return True
        if time.time() - t0 > timeout_s:
            log(f"RAM guard: only {s.ram_free_gb:.1f} GB free (need {min_free_gb}); pausing")
            return False
        log(f"RAM guard: {s.ram_free_gb:.1f} GB free, waiting for {min_free_gb} GB…")
        time.sleep(poll_s)


def fits(model: dict, snap: Snapshot | None = None, headroom_gb=0.4) -> tuple[str, str]:
    """Decide where a model can run. Returns (device, reason): device in {'cuda','cpu','no'}.
    model: entry from config/models.json with vram_gb, ram_gb, cpu_ok."""
    s = snap or snapshot()
    need_v = float(model.get("vram_gb", 0))
    need_r = float(model.get("ram_gb", 0))
    if s.vram_free_gb is not None and need_v and s.vram_free_gb >= need_v + headroom_gb:
        if s.ram_free_gb >= need_r * 0.5:
            return "cuda", f"{s.vram_free_gb:.1f} GB VRAM free >= {need_v} GB needed"
    if s.vram_total_gb and need_v and model.get("lowvram_gb") and s.vram_free_gb >= model["lowvram_gb"] + headroom_gb:
        return "cuda-lowvram", f"fits only with offloading ({model['lowvram_gb']} GB mode)"
    if model.get("cpu_ok") and s.ram_free_gb >= need_r + 1.0:
        return "cpu", "GPU too small or absent; CPU fallback (slow)"
    return "no", (f"needs {need_v} GB VRAM / {need_r} GB RAM; have "
                  f"{s.vram_free_gb} GB VRAM free, {s.ram_free_gb:.1f} GB RAM free")


class ModelSlot:
    """One heavy model at a time across all factory processes (file-backed)."""

    def __init__(self, log=print):
        self.log = log

    def current(self) -> dict | None:
        if SLOT_FILE.exists():
            try:
                return json.loads(SLOT_FILE.read_text())
            except Exception:
                return None
        return None

    def acquire(self, name: str, unload_hooks: dict):
        cur = self.current()
        if cur and cur.get("name") != name:
            hook = unload_hooks.get(cur.get("kind"))
            self.log(f"model slot: unloading {cur['name']} before loading {name}")
            if hook:
                try:
                    hook(cur)
                except Exception as e:
                    self.log(f"  unload hook failed ({e}); continuing")
        SLOT_FILE.write_text(json.dumps({"name": name, "kind": name.split(":")[0], "since": time.time()}))

    def release(self):
        if SLOT_FILE.exists():
            SLOT_FILE.unlink()
