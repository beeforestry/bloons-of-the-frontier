// Separate, persistent volume settings. The old shared bof.vol setting is the starting value for both.
export type VolumeChannel = 'music' | 'sfx';
const KEYS: Record<VolumeChannel, string> = { music: 'bof.musicVolume', sfx: 'bof.sfxVolume' };
const listeners = new Set<() => void>();
const values: Record<VolumeChannel, number> = { music: 35, sfx: 35 };
const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v)));

function read(k: string): string | null { try { return localStorage.getItem(k); } catch { return null; } }
function valid(v: string | null): boolean { return v !== null && v.trim() !== '' && Number.isFinite(Number(v)); }
function load() {
  const old = read('bof.vol');
  const legacy = valid(old) ? clamp(Number(old) * 100) : 35;
  for (const ch of ['music', 'sfx'] as const) {
    const v = read(KEYS[ch]);
    values[ch] = valid(v) ? clamp(Number(v)) : legacy;
  }
}
load();

/** 0–100; zero is muted. */
export function getVolume(ch: VolumeChannel): number { return values[ch]; }
export function setChannelVolume(ch: VolumeChannel, v: number) {
  if (!Number.isFinite(v)) return;
  values[ch] = clamp(v);
  try { localStorage.setItem(KEYS[ch], String(values[ch])); } catch { /* private browsing */ }
  listeners.forEach((f) => f());
}
export function onVolumeChange(f: () => void): () => void { listeners.add(f); return () => { listeners.delete(f); }; }
window.addEventListener('storage', (e) => {
  if (e.key === null || e.key === KEYS.music || e.key === KEYS.sfx) { load(); listeners.forEach((f) => f()); }
});
