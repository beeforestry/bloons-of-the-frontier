// Shared procedural drawing and cosmetic events for balloon pops and gunfire, in the map and first person.
import type { EnemyData } from './types';

let seed = 0x1230abcd;
/** Cosmetic randomness, independent of the simulation's random numbers. */
export function cosmeticRandom() { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }

export function hexColor(c: string | undefined, fallback = '#ffd784') { return c && /^#[0-9a-f]{6}$/i.test(c) ? c : fallback; }
export function rgb(c: string): [number, number, number] {
  const n = parseInt(hexColor(c).slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
export function mixColor(c: string, to: string, t: number) {
  const a = rgb(c), b = rgb(to);
  return '#' + a.map((v, i) => Math.round((v + (b[i] - v) * t) * 255).toString(16).padStart(2, '0')).join('');
}

export type PopStyle = 'rubber' | 'metal' | 'ceramic' | 'bomb' | 'blimp';
export function popStyle(d: EnemyData): PopStyle {
  if (d.vine === 'bomb' || /bomb/i.test(d.id)) return 'bomb';
  if (d.lead || d.id === 'lead') return 'metal';
  if (d.id === 'ceramic') return 'ceramic';
  if (d.boss || d.id === 'moab') return 'blimp';
  return 'rubber';
}

export const GUN_SHOTS = new Set(['bullet', 'shell', 'flak', 'missile', 'laser', 'rail', 'tesla']);
export const TRACER_SHOTS: Record<string, string> = { bullet: '#ffc45a', flak: '#ffa040', laser: '#ff4545', rail: '#7ec8ff', tesla: '#9fe7ff' };

export interface CombatEvent {
  seq: number; time: number;
  type: 'start' | 'impact' | 'pop' | 'beam';
  x: number; y: number; x2: number; y2: number;
  kind: string; color: string;
  dur: number; width: number;
  /** A hitscan shot ended further on; this is where it actually struck. */
  hit: boolean;
  alt?: number; hitX?: number; hitY?: number;
  /** Travelling shot, so first person can show a flash even if it landed before the next frame. */
  projectile?: { alive: boolean };
}
/** Bounded cosmetic queue; each view keeps its own cursor. */
export class CombatQueue {
  items: CombatEvent[] = [];
  seq = 0;
  push(e: Omit<CombatEvent, 'seq' | 'time' | 'x2' | 'y2' | 'dur' | 'width' | 'hit'> & Partial<CombatEvent>, time: number) {
    this.items.push({ x2: e.x, y2: e.y, dur: 0.1, width: 2, hit: false, ...e, time, seq: ++this.seq });
    if (this.items.length > 240) this.items.splice(0, this.items.length - 240);
  }
}

/** The 4–6 point star of the first-person muzzle flash (12-19), shared by both views. */
export function paintMuzzleStar(c: CanvasRenderingContext2D, s: number, ox = 0) {
  const m = s / 2;
  c.save(); c.translate(ox + m, m);
  for (let k = 0; k < 6; k++) {
    c.save(); c.rotate((k / 6) * Math.PI * 2 + (k % 2) * 0.2);
    const L = m * (k % 2 ? 0.62 : 0.95), gr = c.createLinearGradient(0, 0, L, 0);
    gr.addColorStop(0, 'rgba(255,250,220,1)'); gr.addColorStop(0.35, 'rgba(255,190,80,0.9)'); gr.addColorStop(1, 'rgba(255,90,10,0)');
    c.fillStyle = gr; c.beginPath(); c.moveTo(0, -m * 0.09); c.quadraticCurveTo(L * 0.55, -m * 0.05, L, 0); c.quadraticCurveTo(L * 0.55, m * 0.05, 0, m * 0.09); c.fill(); c.restore();
  }
  const g = c.createRadialGradient(0, 0, 0, 0, 0, m * 0.45);
  g.addColorStop(0, 'rgba(255,248,225,1)'); g.addColorStop(0.4, 'rgba(255,210,120,0.8)'); g.addColorStop(1, 'rgba(255,120,30,0)');
  c.fillStyle = g; c.beginPath(); c.arc(0, 0, m * 0.45, 0, 7); c.fill();
  c.restore();
}

/** White rubber piece: 0 = torn balloon shred, 1 = rectangular confetti, 2 = angular metal / ceramic chip. */
export function paintPiece(c: CanvasRenderingContext2D, s: number, kind: 0 | 1 | 2, ox = 0) {
  c.save(); c.translate(ox, 0); c.scale(s / 64, s / 64);
  const g = c.createLinearGradient(8, 12, 30, 54);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.45, '#eeeeee'); g.addColorStop(0.55, '#b8b8b8'); g.addColorStop(1, '#dddddd');
  c.fillStyle = g; c.strokeStyle = 'rgba(40,40,40,0.65)'; c.lineWidth = 2; c.lineJoin = 'round';
  c.beginPath();
  if (kind === 0) {
    c.moveTo(5, 30); c.quadraticCurveTo(22, 5, 59, 15); c.lineTo(48, 28); c.lineTo(55, 32);
    c.quadraticCurveTo(30, 57, 12, 47); c.lineTo(18, 36); c.lineTo(9, 38);
  } else if (kind === 1) {
    c.moveTo(14, 19); c.quadraticCurveTo(33, 12, 51, 20); c.lineTo(49, 45); c.quadraticCurveTo(31, 39, 15, 46);
  } else {
    c.moveTo(7, 37); c.lineTo(25, 10); c.lineTo(57, 23); c.lineTo(44, 49); c.lineTo(23, 53);
  }
  c.closePath(); c.fill(); c.stroke();
  c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = 2.5;
  c.beginPath(); c.moveTo(18, 29); c.quadraticCurveTo(33, 17, 46, 22); c.stroke();
  c.restore();
}

let starCanvas: HTMLCanvasElement | null = null;
export function muzzleStarCanvas() {
  if (starCanvas) return starCanvas;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  paintMuzzleStar(c.getContext('2d')!, 128);
  return starCanvas = c;
}
