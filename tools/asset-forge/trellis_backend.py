"""Executed only by the TRELLIS.2 interpreter. Based on upstream example.py."""
import os
import sys

os.environ.setdefault("OPENCV_IO_ENABLE_OPENEXR","1")
os.environ.setdefault("PYTORCH_CUDA_ALLOC_CONF","expandable_segments:True")
sys.path.insert(0, os.getcwd())
from PIL import Image
import o_voxel
from trellis2.pipelines import Trellis2ImageTo3DPipeline

image, target, faces, size = sys.argv[1:]
pipe = Trellis2ImageTo3DPipeline.from_pretrained("microsoft/TRELLIS.2-4B")
pipe.cuda()
with Image.open(image) as source:
    mesh = pipe.run(source)[0]
mesh.simplify(16777216)
result = o_voxel.postprocess.to_glb(
    vertices=mesh.vertices, faces=mesh.faces, attr_volume=mesh.attrs,
    coords=mesh.coords, attr_layout=mesh.layout, voxel_size=mesh.voxel_size,
    aabb=[[-.5]*3,[.5]*3], decimation_target=int(faces), texture_size=int(size),
    remesh=True, remesh_band=1, remesh_project=0, verbose=False)
result.export(target, extension_webp=True)
