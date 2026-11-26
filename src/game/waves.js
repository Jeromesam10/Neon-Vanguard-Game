/**
 * Stage layout: five escalating waves, then the boss.
 * Each build() schedules spawns via scene.spawnAt(delaySeconds, type, x, opts).
 */
export const WAVES = [
  {
    name: 'WAVE 1',
    build(s) {
      for (let i = 0; i < 6; i++) {
        s.spawnAt(i * 0.4, 'dart', 70, { amp: 25 });
        s.spawnAt(2.6 + i * 0.4, 'dart', 170, { amp: 25, phase: Math.PI });
      }
      s.spawnAt(5.4, 'gunner', 60, { targetY: 60 });
      s.spawnAt(5.4, 'gunner', 180, { targetY: 60 });
      for (let i = 0; i < 8; i++) s.spawnAt(8 + i * 0.3, 'dart', 120, { amp: 80, freq: 1.6, speed: 80 });
    },
  },
  {
    name: 'WAVE 2',
    build(s) {
      // V formation
      for (let i = 0; i < 5; i++) {
        s.spawnAt(i * 0.22, 'dart', 120 - i * 18, { amp: 6, speed: 85 });
        if (i) s.spawnAt(i * 0.22, 'dart', 120 + i * 18, { amp: 6, speed: 85 });
      }
      s.spawnAt(2.5, 'kamikaze', 50);
      s.spawnAt(2.9, 'kamikaze', 190);
      s.spawnAt(3.3, 'kamikaze', 120);
      s.spawnAt(4.5, 'gunner', 90, { targetY: 50 });
      s.spawnAt(4.5, 'gunner', 150, { targetY: 80 });
      for (let i = 0; i < 6; i++) s.spawnAt(6.5 + i * 0.35, 'dart', 40 + i * 32, { amp: 18, speed: 90 });
      s.spawnAt(8.5, 'kamikaze', 80);
      s.spawnAt(8.8, 'kamikaze', 160);
    },
  },
  {
    name: 'WAVE 3',
    build(s) {
      s.spawnAt(0, 'brute', 120, { targetY: 60 });
      for (let i = 0; i < 6; i++) {
        s.spawnAt(1.5 + i * 0.35, 'dart', 30, { amp: 15, speed: 95 });
        s.spawnAt(1.5 + i * 0.35, 'dart', 210, { amp: 15, speed: 95, phase: Math.PI });
      }
      s.spawnAt(4.5, 'gunner', 50, { targetY: 100, shots: 3, interval: 2.2 });
      s.spawnAt(4.5, 'gunner', 190, { targetY: 100, shots: 3, interval: 2.2 });
      s.spawnAt(8, 'kamikaze', 60);
      s.spawnAt(8, 'kamikaze', 180);
      s.spawnAt(8.4, 'kamikaze', 120);
    },
  },
  {
    name: 'WAVE 4',
    build(s) {
      for (let i = 0; i < 8; i++) {
        s.spawnAt(i * 0.3, 'kamikaze', 20 + i * 28, { hoverY: 30 + (i % 3) * 25, hover: 0.8 + (i % 4) * 0.25, speed: 220 });
      }
      s.spawnAt(3.5, 'brute', 70, { targetY: 55, ring: 12 });
      s.spawnAt(3.5, 'brute', 170, { targetY: 85, ring: 12 });
      for (let i = 0; i < 10; i++) s.spawnAt(5 + i * 0.25, 'dart', 120, { amp: 100, freq: 2.4, speed: 100 });
    },
  },
  {
    name: 'WAVE 5',
    build(s) {
      s.spawnAt(0, 'brute', 60, { targetY: 50, ring: 12, interval: 2.2 });
      s.spawnAt(0, 'brute', 180, { targetY: 50, ring: 12, interval: 2.2 });
      for (let i = 0; i < 4; i++) {
        s.spawnAt(1.5 + i * 0.6, 'gunner', 40 + i * 53, { targetY: 90 + (i % 2) * 20, shots: 3, interval: 2 });
      }
      for (let i = 0; i < 10; i++) s.spawnAt(4 + i * 0.25, 'dart', i % 2 ? 60 : 180, { amp: 40, speed: 105 });
      for (let i = 0; i < 6; i++) s.spawnAt(7 + i * 0.4, 'kamikaze', 30 + i * 36, { speed: 240 });
    },
  },
];
