// Fort / island ground shader (t172): the lidar fort mesh of El Morro and the Isla de Cabras mesh must compile WITH their
// floor + wall shading (brick / concrete gun decks, red earth plaza, masonry walls, sand / riprap / asphalt / brick floors).
// Between 2026-12-20 and t172 the injection anchor silently missed and both maps fell back to the plain ground shader.
// Usage: npm run build && node tests/e2e_fortshader.mjs [--no-shots]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SHOTS = !process.argv.includes('--no-shots');
const OUT = path.join(ROOT, 'screenshots', 'fortshader'); mkdirSync(OUT, { recursive: true });
const port = 5300 + Math.floor(Math.random() * 500);
const srv = spawn('python3', ['-m', 'http.server', String(port), '-d', path.join(ROOT, 'dist')], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
let fails = 0, passes = 0;
const check = (ok, msg) => { if (ok) { passes++; console.log('  ✓', msg); } else { fails++; console.log('  ✗', msg); } };
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

const run = async (map, meshName) => {
  console.log(`${map} (${meshName})`);
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => { try { localStorage.setItem('bof.tutorialDone', '1'); } catch { /* */ } });
  const pg = await ctx.newPage(), errs = [], warns = [];
  pg.on('pageerror', (e) => errs.push(String(e)));
  pg.on('console', (m) => { const t = m.text(); if (/fort shader|\[possess\] (shader|fine ground)|Shader Error/i.test(t)) warns.push(t.slice(0, 300)); });
  const E = (fn, a) => pg.evaluate(fn, a);
  await pg.goto(`http://127.0.0.1:${port}/?map=${map}&diff=medium&fpq=medium`);
  await pg.waitForFunction(() => window.__game, null, { timeout: 30000 });
  await E(() => { const H = window.__game; H.sandbox?.(); H.addCredits?.(5000); });
  const pads = await E(() => window.__game.pads());
  await E((p) => { const H = window.__game; H.g.deployCd = {}; for (const [dx, dy] of [[0, 90], [90, 0], [-90, 0], [0, -90]]) if (H.deploy('odst', p.x + dx, p.y + dy)) return; }, pads[0]);
  await pg.waitForTimeout(800); await E(() => window.__game.selectSquad(window.__game.g.squads.length - 1));
  await pg.waitForSelector('#sp-possess'); await pg.click('#sp-possess');
  const inFp = await pg.waitForFunction((n) => !!window.__possess?.cur?.scene.getObjectByName(n), meshName, { timeout: 90000 }).then(() => true, () => false);
  check(inFp, `first person with the ${meshName} mesh loaded`);
  if (inFp) {
    // the program is made when the mesh is first drawn: on a busy machine that can take a while longer than the mesh itself
    await pg.waitForFunction((n) => { const P = window.__possess?.cur; let mat = null; P?.scene.getObjectByName(n)?.traverse((o) => { if (!mat && o.isMesh) mat = o.material; }); return !!mat && !!P.renderer.properties.get(mat).currentProgram; }, meshName, { timeout: 60000, polling: 500 }).catch(() => {});
    await pg.waitForTimeout(3000);
    const r = await E((n) => {
      const P = window.__possess.cur, gl = P.renderer.getContext(); let mat = null;
      P.scene.getObjectByName(n).traverse((o) => { if (!mat && o.isMesh) mat = o.material; });
      const prog = P.renderer.properties.get(mat).currentProgram;
      if (!prog) return { compiled: false };
      const fs = gl.getAttachedShaders(prog.program).map((s) => gl.getShaderSource(s)).find((s) => s.includes('gl_FragColor') || s.includes('pc_fragColor')) ?? '';
      return { compiled: true, linked: !!gl.getProgramParameter(prog.program, gl.LINK_STATUS), walls: fs.includes('t80: wall faces'), floors: fs.includes('t93: floors'), cabras: fs.includes('w7 = smoothstep') && fs.includes('vM1'), audit: P.samplerAudit() };
    }, meshName);
    check(r.compiled && r.linked, `the ${meshName} shader compiles and links (${JSON.stringify({ compiled: r.compiled, linked: r.linked })})`);
    check(r.walls && r.floors, `…with the masonry wall + floor shading injected (walls ${r.walls}, floors ${r.floors})`);
    if (map === 'tropical') check(r.cabras, `…and the Isla de Cabras floor classes (sand, riprap, asphalt, stone, brick)`);
    check(r.audit && r.audit.errors === 0 && r.audit.max <= 16, `no shader errors, ${r.audit?.max} samplers (≤ 16 for older phones)`);
    if (SHOTS) { await E(() => { window.__possess.cur.pitch = -0.35; }); await pg.waitForTimeout(1500); await pg.screenshot({ path: path.join(OUT, `${map}.png`) }).catch(() => {}); }
  }
  check(!warns.length, `no shader fallback warnings${warns.length ? ': ' + warns.slice(0, 2).join(' | ') : ''}`);
  check(!errs.length, `no page errors${errs.length ? ': ' + errs.slice(0, 2).join(' | ') : ''}`);
  await ctx.close();
};
try {
  await run('morro', 'fort3d');
  await run('tropical', 'cabras3d');
} catch (e) { fails++; console.log('  ✗ threw', e); }
console.log(`${passes} passed, ${fails} failed`);
await browser.close(); srv.kill(); process.exit(fails ? 1 : 0);
