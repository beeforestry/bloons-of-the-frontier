// t212: the medals' drawings: a bronze disc, silver shield or gold star-burst with a symbol, all inline SVG (nothing to download).
import { MEDALS, type MedalId } from './medals';

const TIER = [['#e0a878', '#7a4522', '#ffd9b4'], ['#e6edf0', '#6f828b', '#ffffff'], ['#ffd963', '#a3661a', '#fff3bd']];
const star = (n: number, R: number, r: number) => Array.from({ length: n * 2 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / n, q = i % 2 ? r : R; return `${i ? 'L' : 'M'}${(32 + Math.cos(a) * q).toFixed(1)} ${(32 + Math.sin(a) * q).toFixed(1)}`; }).join('') + 'Z';
const FRAME = ['M32 5A27 27 0 1 1 31.9 5Z', 'M32 4L57 12V34C57 47 46 55 32 61C18 55 7 47 7 34V12Z', star(12, 30, 24.5)];
const ln = (d: string, w = 3.4) => `<path d="${d}" fill="none" stroke="#1a1208" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`, fl = (d: string) => `<path d="${d}" fill="#1a1208"/>`;
const bullets = (n: number) => { let s = ''; const w = 8.6, x0 = 32 - ((n - 1) * w) / 2; for (let i = 0; i < n; i++) { const x = x0 + i * w; s += fl(`M${x - 3} 44V27C${x - 3} 22 ${x - 1} 19 ${x} 17.5C${x + 1} 19 ${x + 3} 22 ${x + 3} 27V44Z`) + `<rect x="${x - 3}" y="39" width="6" height="1.8" fill="#ffffff80"/>`; } return s; };
const flame = (n: number) => fl('M32 13C35 21 44 25 44 36A12 12 0 0 1 20 36C20 30 23 27 25 23C26 27 28 28 29 28C30 23 29 18 32 13Z') + `<text x="32" y="42" text-anchor="middle" font-family="Lilita, system-ui" font-size="15" fill="#fff6d8">${n}</text>`;
const ART: Record<string, string> = {
  n2: bullets(2), n3: bullets(3), n4: bullets(4), n5: bullets(5),
  aim: `<circle cx="32" cy="32" r="11" fill="none" stroke="#1a1208" stroke-width="3.2"/>${ln('M32 15V23M32 41V49M15 32H23M41 32H49')}<circle cx="32" cy="32" r="3.4" fill="#c9261a"/>`,
  far: ln('M16 44L31 24L37 32L48 18') + fl('M49.5 15L49 25L41 18.6Z') + `<circle cx="16" cy="44" r="3" fill="#1a1208"/>`,
  shield: fl('M32 15L46 20V32C46 40 40 45 32 49C24 45 18 40 18 32V20Z') + `<path d="M32 21V43M24 29H40" stroke="#ffffffb0" stroke-width="3" fill="none"/>`,
  cross: fl('M27 16H37V27H48V37H37V48H27V37H16V27H27Z'),
  skull: fl('M32 14C22 14 17 21 17 29C17 34 19 37 22 39V46H42V39C45 37 47 34 47 29C47 21 42 14 32 14Z') + `<circle cx="26" cy="29" r="4" fill="#ffe08a"/><circle cx="38" cy="29" r="4" fill="#ffe08a"/><path d="M28 46V41M32 46V41M36 46V41" stroke="#ffe08a" stroke-width="1.6"/>`,
  moon: fl('M39 16A17 17 0 1 0 47 41A14 14 0 0 1 39 16Z') + fl(star(5, 5.5, 2.3).replace(/([ML])([\d.]+) ([\d.]+)/g, (_, c, x, y) => `${c}${(+x + 10).toFixed(1)} ${(+y - 5).toFixed(1)}`)),
  one: `<circle cx="32" cy="22" r="6" fill="#1a1208"/>${fl('M21 47C21 36 25 30 32 30C39 30 43 36 43 47Z')}`,
  wing: ln('M15 26C24 25 29 30 32 38C35 30 40 25 49 26M18 33C25 33 29 36 32 43C35 36 39 33 46 33', 3.6) + `<circle cx="32" cy="20" r="4" fill="#1a1208"/>`,
  s5: flame(5), s10: flame(10), s15: flame(15), s25: flame(25),
};
export function medalSvg(id: MedalId, size = 56): string {
  const m = MEDALS[id], [a, b, c] = TIER[m.tier - 1], g = `md${m.tier}_${size}`;
  return `<svg class="medal t${m.tier}" width="${size}" height="${size}" viewBox="0 0 64 64" role="img" aria-label="${m.name}"><defs><radialGradient id="${g}" cx=".36" cy=".26" r=".95"><stop offset="0" stop-color="${c}"/><stop offset=".45" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient></defs><path d="${FRAME[m.tier - 1]}" fill="url(#${g})" stroke="#120b04" stroke-width="1.8" stroke-linejoin="round"/><circle cx="32" cy="${m.tier === 2 ? 31 : 32}" r="20.5" fill="#ffffff22" stroke="#ffffff66" stroke-width="1"/>${ART[m.art]}</svg>`;
}
