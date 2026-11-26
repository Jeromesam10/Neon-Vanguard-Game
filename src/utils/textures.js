import { GLYPHS } from './font.js';
import { GAME_W, GAME_H } from './constants.js';

/**
 * Procedural 16-bit style pixel art. Every texture in the game is generated
 * here at boot from character grids or per-pixel functions and drawn into
 * canvas textures — no image files are ever loaded.
 */

export const PAL = {
  K: '#0b0b1a', // outline
  W: '#ffffff',
  C: '#5ef2ff', // cyan
  B: '#2a7bff', // blue
  D: '#1b3a8c', // dark blue
  G: '#9aa7c7', // light grey
  g: '#5a6488', // dark grey
  R: '#ff3b5c', // red
  r: '#a3133a', // dark red
  O: '#ff9a1f', // orange
  Y: '#ffe14d', // yellow
  P: '#c64dff', // purple
  p: '#6b1fa8', // dark purple
  M: '#ff4dd8', // magenta
  L: '#7dff6b', // lime
  l: '#1f9a4a', // dark green
};

// ---------------------------------------------------------------- helpers

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(x, y, s = 0) {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** grid from a per-pixel function returning a palette char or null */
function gridFromFn(w, h, fn) {
  const rows = [];
  for (let y = 0; y < h; y++) {
    let row = '';
    for (let x = 0; x < w; x++) row += fn(x, y) || '.';
    rows.push(row);
  }
  return rows;
}

/** pads by 1px and adds a dark outline around every filled pixel */
function outline(rows) {
  const h = rows.length;
  const w = rows[0].length;
  const filled = (x, y) => y >= 0 && y < h && x >= 0 && x < w && rows[y][x] !== '.';
  const out = [];
  for (let y = -1; y <= h; y++) {
    let row = '';
    for (let x = -1; x <= w; x++) {
      if (filled(x, y)) {
        row += rows[y][x];
        continue;
      }
      let n = false;
      for (let dy = -1; dy <= 1 && !n; dy++)
        for (let dx = -1; dx <= 1 && !n; dx++) if (filled(x + dx, y + dy)) n = true;
      row += n ? 'K' : '.';
    }
    out.push(row);
  }
  return out;
}

function drawGrid(ctx, rows, ox, oy) {
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const c = PAL[row[x]];
      if (!c) continue;
      ctx.fillStyle = c;
      ctx.fillRect(ox + x, oy + y, 1, 1);
    }
  }
}

/** Builds a horizontal sprite-sheet canvas texture with numbered frames. */
function makeSheet(scene, key, frames, { outlined = true } = {}) {
  const fr = outlined ? frames.map(outline) : frames;
  const h = fr[0].length;
  const w = fr[0][0].length;
  for (const f of fr) {
    if (f.length !== h || f.some((r) => r.length !== w)) {
      throw new Error(`Texture "${key}" has inconsistent frame size`);
    }
  }
  const tex = scene.textures.createCanvas(key, w * fr.length, h);
  const ctx = tex.getContext();
  fr.forEach((rows, i) => {
    drawGrid(ctx, rows, i * w, 0);
    tex.add(i, 0, i * w, 0, w, h);
  });
  tex.refresh();
  return { w, h };
}

const swap = (rows, map) => rows.map((r) => [...r].map((c) => map[c] ?? c).join(''));

// ---------------------------------------------------------------- sprites

function playerShip(scene) {
  const hull = [
    '......W......',
    '.....KCK.....',
    '.....KCK.....',
    '....KBCBK....',
    '....KBWBK....',
    '...KDBCBDK...',
    '.K.KBBCBBK.K.',
    'KGKKBBBBBKKGK',
    'KGBBDBBBDBBGK',
    'KBBDDKKKDDBBK',
    '.KKDK...KDKK.',
  ];
  const f0 = [...hull, '...KOK.KOK...', '....Y...Y....', '.............'];
  const f1 = [...hull, '...KYK.KYK...', '....O...O....', '....r...r....'];
  makeSheet(scene, 'player', [f0, f1]);
}

function dart(scene) {
  const f0 = [
    'K.......K',
    'MK.....KM',
    'MMK...KMM',
    'pMMKKKMMp',
    '.pMMWMMp.',
    '..pMRMp..',
    '...pMp...',
    '....p....',
  ];
  const f1 = swap(f0, { W: 'R', R: 'W' }).map((r, i) => (i === 0 ? '.K.....K.' : r));
  makeSheet(scene, 'dart', [f0, f1]);
}

function gunner(scene) {
  const f0 = [
    '....KKKKK....',
    '..KKgGGGgKK..',
    '.KgGGGGGGGgK.',
    'KgGOOOOOOOGgK',
    'KgOOYWWWYOOgK',
    'KgGOOOOOOOGgK',
    '.KgGGKKKGGgK.',
    '..KKgKRKgKK..',
    '....KKRKK....',
    '.....KRK.....',
    '......K......',
  ];
  const f1 = f0.map((r, i) => (i === 4 ? 'KgOOWYYYWOOgK' : r));
  // charge frame: barrel glows white-hot, core goes red
  const f2 = swap(f0, { R: 'W', O: 'R', Y: 'W' });
  makeSheet(scene, 'gunner', [f0, f1, f2]);
}

function brute(scene) {
  const f0 = [
    '..KKK.....KKK..',
    '.KpPPK...KPPpK.',
    'KpPPPPKKKPPPPpK',
    'KpPPGGGGGGGPPpK',
    'KPPGgKKKKKgGPPK',
    'KPPGKRRWRRKGPPK',
    'KPPGKRRRRRKGPPK',
    'KpPGgKKKKKgGPpK',
    '.KpPGGGGGGGPpK.',
    '.KpPPPLLLPPPpK.',
    '..KppPLLLPppK..',
    '...KKpppppKK...',
    '.....KKKKK.....',
  ];
  const f1 = swap(
    f0.map((r, i) => (i === 5 ? 'KPPGKRWRRRKGPPK' : r)),
    { L: 'l' },
  );
  const f2 = swap(f0, { R: 'W', L: 'W', P: 'M' }); // charge
  makeSheet(scene, 'brute', [f0, f1, f2]);
}

function kamikaze(scene) {
  const f0 = [
    '....K....',
    '...KRK...',
    'K.KRORK.K',
    '.KRRYRRK.',
    'KROYWYORK',
    '.KRRYRRK.',
    'K.KRORK.K',
    '...KRK...',
    '....K....',
  ];
  const f1 = [
    'K...K...K',
    '.K.KRK.K.',
    '..KRORK..',
    '.KRRYRRK.',
    'KROYWYORK',
    '.KRRYRRK.',
    '..KRORK..',
    '.K.KRK.K.',
    'K...K...K',
  ];
  const f2 = swap(f1, { R: 'W', O: 'Y', Y: 'W' }); // lock-on flash
  makeSheet(scene, 'kamikaze', [f0, f1, f2]);
}

function boss(scene) {
  const W = 48;
  const H = 34;
  const cx = 23.5;
  const frame = (f) =>
    gridFromFn(W, H, (x, y) => {
      const dxc = Math.abs(x - cx);
      // top spikes
      for (const k of [9.5, 16.5]) {
        const kx = Math.abs(dxc - (cx - k));
        if (y < 6 && kx <= (y + 1) / 2.4) return y < 2 ? 'M' : 'P';
      }
      // side cannons
      if (dxc >= 14.5 && dxc <= 18.5 && y >= 16 && y <= 29) {
        if (y >= 27) return f === 2 ? (y === 29 ? 'W' : 'Y') : y === 29 ? 'Y' : 'O';
        if (dxc > 17.5 || dxc < 15.5) return 'g';
        return y % 3 === 0 ? 'D' : 'G';
      }
      // eye
      const de = Math.hypot(x - cx + (f === 1 ? 0 : 0), y - 13.5);
      if (de <= 6.6) {
        if (de > 5.6) return 'K';
        if (de > 4.5) return f === 2 ? 'O' : 'r';
        if (de > 2.4) return f === 2 ? 'Y' : 'R';
        const pd = Math.hypot(x - cx - (f === 1 ? 1 : 0), y - 13.5);
        if (f === 2) return 'W';
        return pd < 1.3 ? 'W' : 'Y';
      }
      // hull
      const ex = (x - cx) / 23.5;
      const ey = (y - 13) / 11;
      const e = ex * ex + ey * ey;
      if (e <= 1) {
        const ix = (x - cx) / 17;
        const iy = (y - 13) / 8;
        const ie = ix * ix + iy * iy;
        if (ie <= 1) {
          if (ie > 0.78) return 'B';
          if ((x + y) % 2 === 0 && ie > 0.6) return 'C';
          return 'D';
        }
        if (y < 7) return 'G';
        if (y === 18 || y === 8) return 'K';
        return dxc > 19 ? 'p' : 'g';
      }
      // jaw / teeth
      if (y >= 23 && y <= 26 && dxc < 9) {
        const tooth = Math.floor(dxc) % 3;
        if (y - 23 < (tooth === 1 ? 4 : 2)) return f === 2 ? 'R' : 'G';
      }
      return null;
    });
  return makeSheet(scene, 'boss', [frame(0), frame(1), frame(2)]);
}

// -------------------------------------------------------------- projectiles

function projectiles(scene) {
  makeSheet(scene, 'pbullet', [['.W.', 'CWC', 'CWC', 'CWC', 'BCB', 'BCB', '.B.', '.B.']], {
    outlined: false,
  });
  makeSheet(scene, 'pbullet2', [['.C.', 'CWC', 'CWC', '.C.', '.B.']], { outlined: false });

  const e0 = ['.rRRr.', 'rRWWRr', 'RWWWWR', 'RWWWWR', 'rRWWRr', '.rRRr.'];
  const e1 = ['.rOOr.', 'rOYYOr', 'OYWWYO', 'OYWWYO', 'rOYYOr', '.rOOr.'];
  makeSheet(scene, 'ebullet', [e0, e1]);

  const b0 = [
    '..pPPp..',
    '.pPMMPp.',
    'pPMWWMPp',
    'PMWWWWMP',
    'PMWWWWMP',
    'pPMWWMPp',
    '.pPMMPp.',
    '..pPPp..',
  ];
  makeSheet(scene, 'bbullet', [b0, swap(b0, { M: 'W', W: 'M' })]);

  // vertical laser beam tile (tileable)
  const beamRows = [];
  for (let y = 0; y < 8; y++) {
    const r = 'rRROYWWWWYORRr';
    beamRows.push(y % 4 === 0 ? r.replace(/r/g, '.') : y % 4 === 2 ? swap([r], { W: 'Y', Y: 'W' })[0] : r);
  }
  makeSheet(scene, 'beam', [beamRows], { outlined: false });

  makeSheet(scene, 'px', [['WW', 'WW']], { outlined: false });
  makeSheet(scene, 'px1', [['W']], { outlined: false });
}

// -------------------------------------------------------------- pickups / ui

function pickups(scene) {
  const heartGlyph = ['.#.#.', '#####', '#####', '.###.', '..#..'];
  const defs = [
    ['pick_power', 'O', 'r', GLYPHS.P],
    ['pick_heal', 'R', 'r', heartGlyph],
    ['pick_shield', 'C', 'D', GLYPHS.S],
  ];
  for (const [key, col, dark, glyph] of defs) {
    const frame = (f) =>
      gridFromFn(13, 13, (x, y) => {
        const corner = (x === 0 || x === 12) && (y === 0 || y === 12);
        if (corner) return null;
        const edge = x === 0 || y === 0 || x === 12 || y === 12;
        if (edge) return f === 1 ? 'W' : col;
        const ring = x === 1 || y === 1 || x === 11 || y === 11;
        if (ring) return dark;
        const gx = x - 4;
        const gy = y - 4;
        if (gx >= 0 && gx < 5 && gy >= 0 && gy < 5 && glyph[gy][gx] === '#') return f === 1 ? col : 'W';
        return 'K';
      });
    makeSheet(scene, key, [frame(0), frame(1)]);
  }

  const g0 = ['..W..', '.YWY.', 'YYWYO', 'OYYOO', '.OYO.', '..O..'];
  const g1 = ['..Y..', '.YYW.', 'YYYWO', 'OYYOO', '.OYO.', '..O..'];
  makeSheet(scene, 'gem', [g0, g1]);

  const heart = ['.RR.RR.', 'RWRRRRR', 'RRRRRRR', '.RRRRR.', '..RRR..', '...R...'];
  makeSheet(scene, 'heart', [heart, swap(heart, { R: 'g', W: 'G' })]);

  const pip = ['OOO', 'OYO', 'OOO'];
  makeSheet(scene, 'pip', [pip, swap(pip, { O: 'g', Y: 'g' })]);

  // rotating dithered shield bubble
  const shield = (f) =>
    gridFromFn(21, 21, (x, y) => {
      const d = Math.hypot(x - 10, y - 10);
      if (d > 10.4 || d < 8.2) return null;
      const k = (x + y + f * 2) % 4;
      if (d > 9.4) return k === 0 ? 'W' : k === 2 ? 'C' : null;
      return k === 1 ? 'C' : k === 3 ? 'B' : null;
    });
  makeSheet(scene, 'shield', [shield(0), shield(1)], { outlined: false });
}

function explosion(scene) {
  const N = 8;
  const S = 26;
  const c = (S - 1) / 2;
  const frames = [];
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1);
    frames.push(
      gridFromFn(S, S, (x, y) => {
        const d = Math.hypot(x - c, y - c);
        const h = hash2(x, y, 7);
        const outer = 3 + i * 1.6 + (h - 0.5) * 3;
        if (d > outer) return null;
        if (i >= 3 && d < (i - 2) * 2.1 + hash2(x, y, 3) * 2) return null;
        if (t > 0.6 && hash2(x, y, i) > 0.72) return null;
        const rel = d / outer;
        if (t < 0.3) return rel < 0.5 ? 'W' : rel < 0.8 ? 'Y' : 'O';
        if (t < 0.65) return rel < 0.45 ? 'Y' : rel < 0.75 ? 'O' : 'R';
        return rel > 0.8 ? 'g' : (x + y) % 2 ? 'r' : 'R';
      }),
    );
  }
  makeSheet(scene, 'explosion', frames, { outlined: false });
}

// --------------------------------------------------------------- backgrounds

function backgrounds(scene) {
  const W = GAME_W;
  const H = GAME_H;

  // far star layer
  {
    const tex = scene.textures.createCanvas('stars_far', W, H);
    const ctx = tex.getContext();
    const rnd = mulberry32(11);
    const cols = ['#2a2f55', '#3a3f6b', '#5a6488'];
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = cols[Math.floor(rnd() * cols.length)];
      ctx.fillRect(Math.floor(rnd() * W), Math.floor(rnd() * H), 1, 1);
    }
    tex.refresh();
  }
  // near star layer with a few "plus" sparkles
  {
    const tex = scene.textures.createCanvas('stars_near', W, H);
    const ctx = tex.getContext();
    const rnd = mulberry32(42);
    for (let i = 0; i < 45; i++) {
      ctx.fillStyle = rnd() > 0.5 ? PAL.W : PAL.C;
      ctx.fillRect(Math.floor(rnd() * W), Math.floor(rnd() * H), 1, 1);
    }
    for (let i = 0; i < 9; i++) {
      const x = 2 + Math.floor(rnd() * (W - 4));
      const y = 2 + Math.floor(rnd() * (H - 4));
      ctx.fillStyle = rnd() > 0.5 ? PAL.B : PAL.P;
      ctx.fillRect(x - 1, y, 3, 1);
      ctx.fillRect(x, y - 1, 1, 3);
      ctx.fillStyle = PAL.W;
      ctx.fillRect(x, y, 1, 1);
    }
    tex.refresh();
  }
  // dithered, seamlessly tiling nebula (Bayer 4x4 ordered dither)
  {
    const tex = scene.textures.createCanvas('nebula', W, H);
    const ctx = tex.getContext();
    const bayer = [
      [0, 8, 2, 10],
      [12, 4, 14, 6],
      [3, 11, 1, 9],
      [15, 7, 13, 5],
    ];
    const cols = [null, '#120a2b', '#1f0f45', '#2e1866', '#3b1f7a'];
    const TAU = Math.PI * 2;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const u = x / W;
        const v = y / H;
        let n =
          0.5 * Math.sin(TAU * (u * 1 + v * 1) + 1.3) +
          0.35 * Math.sin(TAU * (u * 2 - v * 1) + 0.4) +
          0.25 * Math.sin(TAU * (u * 1 + v * 3) + 2.1) +
          0.15 * Math.sin(TAU * (u * 3 + v * 2) + 4.0);
        n = (n + 1.25) / 2.5; // ~0..1
        n = Math.max(0, n - 0.38) / 0.62;
        const level = n * (cols.length - 1) + (bayer[y % 4][x % 4] / 16 - 0.5);
        const idx = Math.max(0, Math.min(cols.length - 1, Math.round(level)));
        if (!cols[idx]) continue;
        ctx.fillStyle = cols[idx];
        ctx.fillRect(x, y, 1, 1);
      }
    }
    tex.refresh();
  }
}

// ----------------------------------------------------------------- animations

function animations(scene) {
  const a = scene.anims;
  const mk = (key, tex, frames, frameRate, repeat = -1) => {
    if (a.exists(key)) return;
    a.create({ key, frames: frames.map((f) => ({ key: tex, frame: f })), frameRate, repeat });
  };
  mk('player-idle', 'player', [0, 1], 14);
  mk('dart-idle', 'dart', [0, 1], 8);
  mk('gunner-idle', 'gunner', [0, 1], 4);
  mk('gunner-charge', 'gunner', [2, 0], 16);
  mk('brute-idle', 'brute', [0, 1], 3);
  mk('brute-charge', 'brute', [2, 0], 14);
  mk('kamikaze-idle', 'kamikaze', [0, 1], 6);
  mk('kamikaze-charge', 'kamikaze', [2, 1], 18);
  mk('boss-idle', 'boss', [0, 1], 2);
  mk('boss-charge', 'boss', [2, 0], 14);
  mk('ebullet-spin', 'ebullet', [0, 1], 10);
  mk('bbullet-spin', 'bbullet', [0, 1], 10);
  mk('gem-spin', 'gem', [0, 1], 6);
  mk('pick_power-blink', 'pick_power', [0, 1], 5);
  mk('pick_heal-blink', 'pick_heal', [0, 1], 5);
  mk('pick_shield-blink', 'pick_shield', [0, 1], 5);
  mk('shield-spin', 'shield', [0, 1], 8);
  mk('explode', 'explosion', [0, 1, 2, 3, 4, 5, 6, 7], 20, 0);
}

export function generateTextures(scene) {
  playerShip(scene);
  dart(scene);
  gunner(scene);
  brute(scene);
  kamikaze(scene);
  boss(scene);
  projectiles(scene);
  pickups(scene);
  explosion(scene);
  backgrounds(scene);
  animations(scene);
}
