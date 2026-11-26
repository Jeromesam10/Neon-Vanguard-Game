import { DEPTH } from './constants.js';

/**
 * Creates outlined pixel-font text.
 * opts: big, tint, ox, oy (origin), depth
 */
export function txt(scene, x, y, str, opts = {}) {
  const { big = false, tint = 0xffffff, ox = 0.5, oy = 0.5, depth = DEPTH.HUD } = opts;
  const t = scene.add
    .bitmapText(x, y, big ? 'fontBig' : 'font', String(str).toUpperCase())
    .setLetterSpacing(big ? -2 : -1)
    .setOrigin(ox, oy)
    .setTint(tint)
    .setDepth(depth);
  t.setCenterAlign();
  return t;
}

export function padScore(n, len = 7) {
  return String(Math.max(0, Math.floor(n))).padStart(len, '0');
}
