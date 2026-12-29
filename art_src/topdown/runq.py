"""python queue.py out_dir list.txt [workers]: renders every pose of every key in list.txt (add lines while it runs; 'end' stops it)."""
import sys, os, time, subprocess
H = os.path.dirname(os.path.abspath(__file__)); out, lst = sys.argv[1:3]; NW = int(sys.argv[3]) if len(sys.argv) > 3 else 4; done, run = set(), []; env = {**os.environ, 'THREADS': '1'}
def poses(k): return int(subprocess.run([sys.executable, '-c', f"import sys; sys.argv=['x','pack']; sys.path.insert(0,{H!r})\nimport re\nsrc=open({H!r}+'/make.py').read(); src=src[:src.index('SHARP =')]; exec(src); print(UNITS[{k!r}][2])"], capture_output=True, text=True).stdout or 0)
PO = {}
while True:
    run = [(j, p) for j, p in run if p.poll() is None]; keys = [l.strip() for l in open(lst) if l.strip()]
    for k in keys:
        if k != 'end' and k not in PO: PO[k] = poses(k); print('POSES', k, PO[k], flush=True)
    jobs = [(k, i) for k in keys if k != 'end' for i in range(PO[k]) if (k, i) not in done]
    while len(run) < NW and jobs: j = jobs.pop(0); done.add(j); run.append((j, subprocess.Popen([sys.executable, H + '/make.py', out, j[0], f'{j[1]}/{PO[j[0]]}'], env=env, stdout=open(f'{out}/log_{j[0]}_{j[1]}.txt', 'w'), stderr=subprocess.STDOUT))); print('START', *j, flush=True)
    if 'end' in keys and not run and not jobs: break
    time.sleep(0.5)
