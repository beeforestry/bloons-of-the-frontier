"""Local production CLI. Never loads AI dependencies in the web game."""
import argparse
import json
import os
import re
import shutil
import subprocess as sp
from pathlib import Path

ROOT = Path(__file__).resolve().parent
HOME = Path(os.environ.get('FORGE_HOME', '~/.frontier-forge')).expanduser().resolve()
SOURCES = json.loads((ROOT/'sources.json').read_text())
BUDGETS = {'prop':(6000,1024), 'enemy':(12000,1024), 'hero':(30000,2048), 'foliage':(4000,512)}

def prepare(name):
    repo, revision = SOURCES[name]
    folder = HOME/name
    if not folder.exists():
        HOME.mkdir(parents=True,exist_ok=True)
        sp.run(['git','clone','--no-checkout','https://github.com/'+repo+'.git',folder],check=True)
        sp.run(['git','checkout','--detach',revision],cwd=folder,check=True)
        sp.run(['git','submodule','update','--init','--recursive'],cwd=folder,check=True)
    current = sp.check_output(['git','rev-parse','HEAD'],cwd=folder,text=True).strip()
    if current != revision:
        raise SystemExit(f'{folder} is at {current}. Expected {revision}. Use a fresh FORGE_HOME.')
    return folder

def interpreter(name):
    return Path(os.environ.get(name.upper()+'_PYTHON',HOME/name/'.venv/bin/python')).expanduser().absolute()

def check_cuda(name):
    py = interpreter(name)
    if not py.is_file():
        return 'missing interpreter '+str(py)
    script = 'import torch;print(torch.cuda.get_device_properties(0).total_memory if torch.cuda.is_available() else 0)'
    r=sp.run([py,'-c',script],capture_output=True,text=True)
    if r.returncode or not r.stdout.strip().isdigit():
        return 'PyTorch/CUDA probe failed'
    gib=int(r.stdout.strip())/2**30
    if not gib or gib < {'trellis':23,'triposg':7.5,'unirig':0,'hunyuan':6}[name]:
        return f'check GPU memory ({gib:.1f} GiB available on device)'
    return ''

def run_gpu(name, args, output):
    folder=HOME/name
    if not folder.exists():
        raise SystemExit(f'Missing {folder}. Run forge.py fetch {name} and install its GPU environment.')
    prepare(name)
    py=interpreter(name)
    env=dict(os.environ,PATH=str(py.parent)+os.pathsep+os.environ['PATH'])
    sp.run([str(x) for x in args],cwd=folder,env=env,check=True)
    if not output.is_file() or not output.stat().st_size:
        raise SystemExit('Backend produced no model: '+str(output))

def rig(src, job):
    # Upstream launchers parse arguments in shell strings. Isolate all filenames.
    if not re.fullmatch(r'[/a-zA-Z0-9_.-]+',str(job)):
        raise SystemExit('UniRig needs a simple absolute work path without spaces.')
    local, skeleton, skin, result = (job/s for s in ['rig-input.glb','skeleton.fbx','skin.fbx','rigged.glb'])
    shutil.copyfile(src,local)
    for stage,source,target in [('generate_skeleton',local,skeleton),('generate_skin',skeleton,skin)]:
        run_gpu('unirig',['bash','launch/inference/'+stage+'.sh','--input',source,'--output',target],target)
    run_gpu('unirig',['bash','launch/inference/merge.sh','--source',skin,'--target',local,'--output',result],result)
    return result

def main():
    cli=argparse.ArgumentParser()
    subs=cli.add_subparsers(dest='cmd',required=True)
    subs.add_parser('doctor')
    subs.add_parser('fetch').add_argument('model',choices=SOURCES)
    p=subs.add_parser('build')
    p.add_argument('job',type=Path)
    p.add_argument('--backend',choices=['glb','blender','triposg','trellis','hunyuan'],default='glb')
    p.add_argument('--input',type=Path)
    p.add_argument('--profile',choices=BUDGETS,default='prop')
    p.add_argument('--paint',action='store_true',help='Run Hunyuan texture synthesis after geometry')
    p.add_argument('--rig',action='store_true')
    a=cli.parse_args()
    if a.cmd=='doctor':
        for tool in ['node','blender','git','nvidia-smi']:
            print(tool,shutil.which(tool) or 'unavailable')
        for name in SOURCES:
            print(name,'checkout:',(HOME/name/'.git').exists(), check_cuda(name) or 'CUDA detected')
        return
    if a.cmd=='fetch':
        print(prepare(a.model))
        return
    if not (ROOT/'node_modules/@gltf-transform/core').exists():
        cli.error('Run npm ci in tools/asset-forge first.')
    source=a.input.resolve() if a.input else None
    if a.backend!='blender':
        if not source or not source.is_file():
            cli.error('Supply --input with an existing image or GLB')
        if a.backend=='glb' and source.suffix.lower()!='.glb':
            cli.error('Expected .glb')
    elif source:
        cli.error('Blender builds the included museum asset. Omit --input.')
    if a.paint and a.backend != 'hunyuan':
        cli.error('--paint requires --backend hunyuan')
    if a.rig and a.backend=='blender':
        cli.error('The museum exhibit is static')
    backends=[k for k in (a.backend,'unirig' if a.rig else '') if k in SOURCES]
    for k in backends:
        reason=check_cuda(k)
        if reason:
            cli.error(k+': '+reason)
    if a.paint:
        py = interpreter('hunyuan')
        total = int(sp.check_output([py, '-c', 'import torch;print(torch.cuda.get_device_properties(0).total_memory)'], text=True))
        if total < 15.5 * 2**30:
            cli.error('Hunyuan shape and paint require about 16 GiB VRAM')
    job=a.job.resolve()
    job.mkdir(parents=True,exist_ok=False)
    raw=job/'raw.glb'
    faces,size=BUDGETS[a.profile]
    if a.backend=='blender':
        sp.run(['blender','-b','--factory-startup','--python-exit-code','1','-P',ROOT/'museum.py','--',raw],check=True)
    elif a.backend=='triposg':
        run_gpu('triposg',[interpreter('triposg'),'-m','scripts.inference_triposg','--image-input',source,
                           '--faces',faces,'--output-path',raw],raw)
    elif a.backend=='trellis':
        run_gpu('trellis',[interpreter('trellis'),ROOT/'trellis_backend.py',source,raw,faces,size],raw)
    elif a.backend=='hunyuan':
        run_gpu('hunyuan',[interpreter('hunyuan'),ROOT/'hunyuan_backend.py',source,raw,
                           '--paint' if a.paint else '--shape'],raw)
    else:
        raw=source
    if a.rig:
        raw=rig(raw,job)
    dest=job/'model.glb'
    r=sp.run(['node',ROOT/'pack.mjs',raw,dest,a.profile],check=True,text=True,stdout=sp.PIPE)
    report=json.loads(r.stdout)
    if a.rig and not report['after']['skins']:
        dest.unlink()
        raise SystemExit('No GLB skin after UniRig')
    report['source']=a.backend
    if a.backend == 'hunyuan':
        report['paint'] = a.paint
    report['upstreams']={k:SOURCES[k] for k in backends}
    (job/'report.json').write_text(json.dumps(report,indent=2)+'\n')
    print(dest,report['after']['tris'],'triangles,',report['after']['bytes'],'bytes')
if __name__=='__main__':
    main()
