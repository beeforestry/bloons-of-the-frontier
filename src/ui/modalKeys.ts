/** Esc closes the topmost dialog and nothing behind it. Returns how to stop listening. */
export function onEscape(close: () => void): () => void {
  const f = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); } };
  addEventListener('keydown', f, true); return () => removeEventListener('keydown', f, true);
}
