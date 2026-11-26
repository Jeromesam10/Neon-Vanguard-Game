/**
 * Tiny Web Audio chiptune synthesizer. Every sound effect (and the little
 * background loop) is synthesized on the fly from oscillators and a noise
 * buffer — no audio files.
 */

const MUTE_KEY = 'neonvanguard.muted';

let ctx = null;
let master = null;
let sfxBus = null;
let musicBus = null;
let noiseBuffer = null;
let muted = false;
const lastPlayed = {};

try {
  muted = window.localStorage.getItem(MUTE_KEY) === '1';
} catch {
  muted = false;
}

function ensure() {
  if (ctx) return true;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.55;
  master.connect(ctx.destination);
  sfxBus = ctx.createGain();
  sfxBus.gain.value = 0.9;
  sfxBus.connect(master);
  musicBus = ctx.createGain();
  musicBus.gain.value = 0.22;
  musicBus.connect(master);

  const len = ctx.sampleRate * 1.0;
  noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  return true;
}

/** Oscillator voice with a pitch slide and a percussive envelope. */
function tone({
  type = 'square',
  f0 = 440,
  f1 = null,
  dur = 0.1,
  vol = 0.2,
  delay = 0,
  attack = 0.004,
  bus = sfxBus,
}) {
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(f0, t);
  if (f1 !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g);
  g.connect(bus);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

/** Filtered white-noise burst (explosions, dashes, hits). */
function noise({ dur = 0.3, vol = 0.3, from = 3000, to = 200, type = 'lowpass', delay = 0, q = 1 }) {
  const t = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.Q.value = q;
  filter.frequency.setValueAtTime(from, t);
  filter.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filter);
  filter.connect(g);
  g.connect(sfxBus);
  src.start(t);
  src.stop(t + dur + 0.02);
}

const SFX = {
  shoot: () => tone({ f0: 1320, f1: 520, dur: 0.06, vol: 0.06 }),
  enemyShoot: () => tone({ type: 'triangle', f0: 700, f1: 260, dur: 0.09, vol: 0.12 }),
  hit: () => tone({ f0: 260, f1: 140, dur: 0.035, vol: 0.07 }),
  dash: () => {
    noise({ dur: 0.18, vol: 0.18, from: 600, to: 6000, type: 'bandpass', q: 2 });
    tone({ f0: 180, f1: 900, dur: 0.14, vol: 0.08 });
  },
  pickup: () => {
    [660, 880, 1320].forEach((f, i) => tone({ f0: f, dur: 0.06, vol: 0.12, delay: i * 0.05 }));
  },
  powerup: () => {
    [523, 659, 784, 1047, 1319].forEach((f, i) =>
      tone({ f0: f, dur: 0.08, vol: 0.12, delay: i * 0.05 }),
    );
  },
  shieldBreak: () => {
    noise({ dur: 0.25, vol: 0.25, from: 8000, to: 800, type: 'highpass' });
    tone({ type: 'triangle', f0: 1400, f1: 300, dur: 0.25, vol: 0.15 });
  },
  explosion: () => {
    noise({ dur: 0.35, vol: 0.35, from: 2400, to: 120 });
    tone({ f0: 140, f1: 40, dur: 0.25, vol: 0.12 });
  },
  bigExplosion: () => {
    noise({ dur: 0.9, vol: 0.5, from: 3000, to: 60 });
    tone({ type: 'sawtooth', f0: 110, f1: 30, dur: 0.8, vol: 0.18 });
  },
  hurt: () => {
    tone({ type: 'sawtooth', f0: 420, f1: 70, dur: 0.32, vol: 0.2 });
    noise({ dur: 0.2, vol: 0.25, from: 4000, to: 300 });
  },
  charge: () => tone({ f0: 160, f1: 1100, dur: 0.55, vol: 0.06, attack: 0.05 }),
  laser: () => {
    tone({ type: 'sawtooth', f0: 90, f1: 70, dur: 0.95, vol: 0.14, attack: 0.02 });
    noise({ dur: 0.95, vol: 0.12, from: 1800, to: 900, type: 'bandpass', q: 3 });
  },
  bossWarning: () => {
    for (let i = 0; i < 6; i++) {
      tone({ f0: i % 2 ? 330 : 440, dur: 0.24, vol: 0.14, delay: i * 0.26, attack: 0.01 });
    }
  },
  phase: () => {
    tone({ type: 'sawtooth', f0: 80, f1: 400, dur: 0.5, vol: 0.15 });
    noise({ dur: 0.5, vol: 0.25, from: 500, to: 5000, type: 'bandpass' });
  },
  select: () => {
    tone({ f0: 988, dur: 0.06, vol: 0.12 });
    tone({ f0: 1319, dur: 0.1, vol: 0.12, delay: 0.06 });
  },
  waveClear: () => {
    [784, 988, 1175, 1568].forEach((f, i) => tone({ f0: f, dur: 0.1, vol: 0.1, delay: i * 0.08 }));
  },
  gameOver: () => {
    [523, 440, 349, 262].forEach((f, i) =>
      tone({ type: 'triangle', f0: f, dur: 0.3, vol: 0.2, delay: i * 0.28 }),
    );
    tone({ type: 'square', f0: 196, f1: 98, dur: 1.0, vol: 0.12, delay: 1.12 });
  },
  victory: () => {
    const seq = [523, 659, 784, 1047, 784, 1047, 1319];
    seq.forEach((f, i) => tone({ f0: f, dur: 0.14, vol: 0.13, delay: i * 0.11 }));
    tone({ type: 'triangle', f0: 523, dur: 0.8, vol: 0.18, delay: seq.length * 0.11 });
  },
};

// ------------------------------------------------------------------ music loop

const SONGS = {
  stage: {
    bpm: 150,
    bass: [45, 45, 57, 45, 43, 43, 55, 43, 41, 41, 53, 41, 43, 43, 55, 47],
    arp: [69, 72, 76, 72, 67, 71, 74, 71, 65, 69, 72, 69, 67, 71, 74, 79],
  },
  boss: {
    bpm: 172,
    bass: [40, 40, 52, 40, 41, 41, 53, 41, 40, 40, 52, 40, 38, 38, 50, 39],
    arp: [64, 67, 71, 76, 65, 68, 72, 77, 64, 67, 71, 76, 62, 66, 69, 75],
  },
  title: {
    bpm: 112,
    bass: [45, 0, 52, 0, 41, 0, 48, 0, 43, 0, 50, 0, 40, 0, 47, 0],
    arp: [76, 0, 72, 0, 77, 0, 72, 0, 79, 0, 74, 0, 76, 0, 71, 0],
  },
};

const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
let music = { song: null, step: 0, nextTime: 0, timer: null };

function scheduleMusic() {
  if (!ctx || !music.song) return;
  const song = SONGS[music.song];
  const stepDur = 60 / song.bpm / 2; // 8th notes
  while (music.nextTime < ctx.currentTime + 0.12) {
    const i = music.step % 16;
    const delay = Math.max(0, music.nextTime - ctx.currentTime);
    const b = song.bass[i];
    const n = song.arp[i];
    if (b) tone({ type: 'triangle', f0: midi(b), dur: stepDur * 0.9, vol: 0.5, delay, bus: musicBus });
    if (n) tone({ type: 'square', f0: midi(n), dur: stepDur * 0.5, vol: 0.12, delay, bus: musicBus });
    if (i % 4 === 2) {
      // hi-hat tick
      const t = ctx.currentTime + delay;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      const f = ctx.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.value = 7000;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.15, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
      src.connect(f);
      f.connect(g);
      g.connect(musicBus);
      src.start(t);
      src.stop(t + 0.05);
    }
    music.step++;
    music.nextTime += stepDur;
  }
}

export const audio = {
  unlock() {
    if (!ensure()) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    if (music.song && !music.timer) this.music(music.song, true);
  },

  get song() {
    return music.song;
  },

  get muted() {
    return muted;
  },

  toggleMute() {
    muted = !muted;
    try {
      window.localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
    } catch {
      /* ignore */
    }
    if (master) master.gain.setTargetAtTime(muted ? 0 : 0.55, ctx.currentTime, 0.02);
    return muted;
  },

  /** Play a named effect. `throttleMs` avoids machine-gun stacking. */
  play(name, throttleMs = 0) {
    if (!ctx || muted || ctx.state !== 'running') return;
    const fx = SFX[name];
    if (!fx) return;
    const now = performance.now();
    if (throttleMs && lastPlayed[name] && now - lastPlayed[name] < throttleMs) return;
    lastPlayed[name] = now;
    fx();
  },

  /** Start ('stage' | 'boss' | 'title') or stop (null) the background loop. */
  music(name, force = false) {
    if (!force && music.song === name && music.timer) return;
    if (music.timer) {
      clearInterval(music.timer);
      music.timer = null;
    }
    music.song = name;
    if (!name || !ctx) return;
    music.step = 0;
    music.nextTime = ctx.currentTime + 0.05;
    music.timer = setInterval(scheduleMusic, 25);
  },
};
