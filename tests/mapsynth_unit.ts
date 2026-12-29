// MapSynth textures: every picture the game asks for is there in all three sizes and stays light, the numbers match the layers, the shader's
// strings fit together, and the Graphics settings pick the right size. Usage: npx tsx tests/mapsynth_unit.ts
import { existsSync, readFileSync, statSync } from 'node:fs';
import { MAPSYNTH } from '../src/fps/mapsynthData'; import { MS_LAYERS, msGlsl, msHighlight } from '../src/fps/mapsynth';
import { resolveGfx, presetOf, texOf } from '../src/ui/gfx'; import { groundShares } from '../src/render/groundDetail2d';
let bad = 0; const check = (ok: boolean, m: string) => { console.log(`  ${ok ? '✓' : '✗'} ${m}`); if (!ok) bad++; };
const dir = 'public/assets/tex/ms', names = [...MS_LAYERS, 'bark'], sum = { 256: 0, 512: 0, 1024: 0 };
/** [width, height] of a lossy WebP */
const size = (f: string) => { const b = readFileSync(f), i = b.indexOf('VP8 '); return [b.readUInt16LE(i + 14) & 0x3fff, b.readUInt16LE(i + 16) & 0x3fff]; };
let missing = 0, odd = 0; for (const n of names) for (const s of [256, 512, 1024] as const) for (const k of ['c', 's']) { const f = `${dir}/${n}_${k}_${s}.webp`; if (!existsSync(f)) { missing++; continue; } sum[s] += statSync(f).size; const [w, h] = size(f); if (h !== s || w !== (k === 's' ? s * 2 : s)) odd++; }
check(!missing && !odd, `every surface has its colour and its height + roughness picture in three sizes (${missing} missing, ${odd} of the wrong size)`);
check(sum[256] < 400e3 && sum[512] < 1.2e6 && sum[1024] < 3.5e6, `light: ${Object.entries(sum).map(([k, v]) => `${k} px ${(v / 1024).toFixed(0)} KB`).join(', ')}`);
check(names.every((n) => { const d = MAPSYNTH[n]; return d && d[0] > 0.5 && d[1] > 0 && d[1] < 0.2 && d[2].every((c) => c > 0.02 && c < 0.8) && d[3] > 0.1 && d[3] <= 1; }), 'the numbers the shader gets are sane');
check(MAPSYNTH.wetsand[3] < 0.5 && MAPSYNTH.mud[3] < 0.5 && MAPSYNTH.sand[3] > 0.75, 'wet sand and mud shine, dry sand does not');
const g = msGlsl(true); check(g.split('{').length === g.split('}').length && g.includes('const int t_st = 7') && !msGlsl(false).includes('t_st'), 'the shader part is whole, and only the masonry gets the wall layer');
check(msHighlight(msHighlight('#include <lights_lambert_pars_fragment>')).split('void RE_Direct_Ms').length === 2, 'the highlight goes in once');
const st = { preset: 'auto' as const, set: {} }, phone = resolveGfx(true, st, ''), desk = resolveGfx(false, st, '');
check(phone.tex === 512 && !phone.on.parallax, 'phones start on Medium without parallax'); check(desk.tex === 1024 && desk.on.parallax, 'desktops start on High with it'); check(texOf('low') === 256 && !presetOf('low', false).parallax, 'Low takes the smallest set');
check(resolveGfx(false, { preset: 'high', set: {}, tex: 256 }, '').tex === 256, 'a size chosen by hand wins');
const w = [0, 0, 0, 0], at = (r: number, a: number, b: number) => { groundShares(r, a, b, w); return w.map((x) => +x.toFixed(2)); };
check(at(74, 92, 34)[0] > 0.8 && at(200, 170, 125)[1] > 0.6 && at(110, 80, 50)[2] > 0.6 && at(140, 135, 128)[3] > 0.7 && at(28, 78, 74).every((x) => x < 0.25), 'the map\'s colours are read as lawn, sand, earth, stone and water');
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
