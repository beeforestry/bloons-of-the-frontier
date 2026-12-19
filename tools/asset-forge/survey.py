"""Prepare survey assets offline. Never writes directly to game assets."""
import argparse
import json
import math
from pathlib import Path
import shutil
import subprocess


def run(executable, *arguments, cwd):
    subprocess.run([executable, *map(str, arguments)], cwd=cwd, check=True)


def tools(*names):
    missing = [name for name in names if not shutil.which(name)]
    if missing:
        raise SystemExit("Install the required tools first: " + ", ".join(missing))


def photo(args):
    job, images = args.job.resolve(), args.images.resolve()
    if not images.is_dir() or sum(p.suffix.lower() in {".jpg", ".jpeg", ".png"} for p in images.iterdir()) < 8:
        raise SystemExit("Supply a directory with at least eight overlapping photographs")
    tools("colmap", "InterfaceCOLMAP", "DensifyPointCloud", "ReconstructMesh", "TextureMesh")
    job.mkdir(parents=True)
    db, sparse, dense = job / "photos.db", job / "sparse", job / "dense"
    sparse.mkdir()
    for command, option, extra in [
        ("feature_extractor", ("FeatureExtraction", "SiftExtraction"), ["--image_path", images]),
        ("exhaustive_matcher", ("FeatureMatching", "SiftMatching"), []),
    ]:
        help_text = subprocess.run(["colmap", command, "-h"], capture_output=True, text=True)
        names = help_text.stdout + help_text.stderr
        cpu_option = next((f"--{name}.use_gpu" for name in option if f"--{name}.use_gpu" in names), None)
        if not cpu_option:
            raise SystemExit(f"Cannot locate the CPU option in {command}")
        run("colmap", command, "--database_path", db, cpu_option, "0", *extra, cwd=job)
    run("colmap", "mapper", "--database_path", db, "--image_path", images, "--output_path", sparse, cwd=job)
    model = sparse / str(args.component)
    if not (model / "images.bin").is_file():
        raise SystemExit(f"No reconstructed component at {model}")
    run("colmap", "image_undistorter", "--image_path", images, "--input_path", model,
        "--output_path", dense, "--output_type", "COLMAP", "--max_image_size", args.max_image_size, cwd=job)
    run("InterfaceCOLMAP", "-i", dense, "--image-folder", dense / "images", "-o", "scene.mvs", cwd=job)
    run("DensifyPointCloud", "-i", "scene.mvs", "-o", "dense.mvs", "--resolution-level", "2", cwd=job)
    run("ReconstructMesh", "-i", "dense.mvs", "-o", "mesh.mvs", cwd=job)
    run("TextureMesh", "-i", "mesh.mvs", "-o", "textured.mvs", "--export-type", "obj", cwd=job)
    if not (job / "textured.obj").is_file():
        raise SystemExit(f"OpenMVS did not produce {job / 'textured.obj'}")
    print(job / "textured.obj")


def lidar(args):
    job = args.job.resolve()
    source = args.las.resolve()
    if not source.is_file():
        raise SystemExit("Supply an existing classified LAS or LAZ file")
    west, south, east, north = args.bounds
    if not all(map(math.isfinite, (*args.bounds, args.cell))) or not (west < east and south < north and args.cell > 0):
        raise SystemExit("Set finite ordered bounds in a projected CRS and a positive cell size")
    if not args.write_only:
        tools("pdal")
    job.mkdir(parents=True)
    bounds = f"([{west},{east}],[{south},{north}])"
    pipeline = [
        {"type": "readers.las", "filename": str(source)},
        {"type": "filters.reprojection", "out_srs": args.crs},
        {"type": "filters.crop", "bounds": bounds},
        {"type": "filters.expression", "expression": "Classification == 2"},
        {"type": "writers.gdal", "filename": str(job / "ground.tif"), "bounds": bounds,
         "resolution": args.cell, "output_type": "mean", "nodata": -9999},
    ]
    plan = job / "pipeline.json"
    plan.write_text(json.dumps(pipeline, indent=2) + "\n")
    if not args.write_only:
        run("pdal", "pipeline", plan, cwd=job)
        if not (job / "ground.tif").stat().st_size:
            raise SystemExit("No ground raster was produced")
    print(plan if args.write_only else job / "ground.tif")


parser = argparse.ArgumentParser()
commands = parser.add_subparsers(dest="command", required=True)
p = commands.add_parser("photo")
p.add_argument("job", type=Path)
p.add_argument("images", type=Path)
p.add_argument("--component", type=int, default=0)
p.add_argument("--max-image-size", type=int, default=2000)
p.set_defaults(action=photo)
p = commands.add_parser("lidar")
p.add_argument("job", type=Path)
p.add_argument("las", type=Path)
p.add_argument("--crs", required=True)
p.add_argument("--bounds", type=float, nargs=4, required=True, metavar=("W", "S", "E", "N"))
p.add_argument("--cell", type=float, default=.5)
p.add_argument("--write-only", action="store_true")
p.set_defaults(action=lidar)
if __name__ == "__main__":
    parsed = parser.parse_args()
    parsed.action(parsed)
