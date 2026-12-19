"""Hunyuan3D-2 backend based on the pinned upstream Python example."""
import gc
import os
import sys

sys.path.insert(0, os.getcwd())

import torch
from hy3dgen.shapegen import Hunyuan3DDiTFlowMatchingPipeline

image, output, mode = sys.argv[1:]
model = "tencent/Hunyuan3D-2"
shape = Hunyuan3DDiTFlowMatchingPipeline.from_pretrained(model)
mesh = shape(image=image, generator=torch.Generator(device="cuda").manual_seed(27))[0]
del shape
gc.collect()
torch.cuda.empty_cache()

if mode == "--paint":
    from hy3dgen.texgen import Hunyuan3DPaintPipeline
    mesh = Hunyuan3DPaintPipeline.from_pretrained(model)(mesh, image=image)

mesh.export(output)
