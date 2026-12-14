"""Drop-in replacement for the `torchmcubes` package that TripoSR imports.

torchmcubes has to be compiled (CUDA toolkit + Visual Studio Build Tools), which is the usual reason
TripoSR fails to install on Windows. This shim implements the one function TripoSR uses on top of
PyMCubes (BSD-3, prebuilt wheels). It runs on the CPU, which costs about a second at resolution 256.
setup-triposr.ps1 copies it into TripoSR's venv as site-packages/torchmcubes.py.
"""
import mcubes
import numpy as np
import torch


def marching_cubes(vol: torch.Tensor, thresh: float):
    v = vol.detach().float().cpu().numpy()
    verts, faces = mcubes.marching_cubes(v, float(thresh))
    # torchmcubes returns (x, y, z) = reversed array-index order; TripoSR swaps it back itself.
    verts = np.ascontiguousarray(verts[:, ::-1], dtype=np.float32)
    faces = np.ascontiguousarray(faces[:, ::-1], dtype=np.int64)
    return torch.from_numpy(verts).to(vol.device), torch.from_numpy(faces).to(vol.device)
