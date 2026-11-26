import Phaser from 'phaser';
import { GAME_W } from '../utils/constants.js';

/**
 * Enemy archetypes. Each enemy's mutable gameplay state lives in a plain
 * object `d` kept in the scene's `enemyData` Map — never on the sprite.
 *
 *  init(scene, sprite, d, opts)   — set up behaviour parameters
 *  update(scene, sprite, d, dt)   — per-frame behaviour
 */
export const ENEMY_TYPES = {
  // Fast sine-wave diver. Fragile, comes in streams.
  dart: {
    tex: 'dart',
    anim: 'dart-idle',
    hp: 1,
    score: 100,
    body: [7, 6],
    gems: 1,
    init(s, e, d, o) {
      d.baseX = e.x;
      d.amp = o.amp ?? 30;
      d.freq = o.freq ?? 2.2;
      d.speed = o.speed ?? 70;
      d.phase = o.phase ?? 0;
    },
    update(s, e, d, dt) {
      e.y += d.speed * dt;
      e.x = d.baseX + Math.sin(d.t * d.freq + d.phase) * d.amp;
    },
  },

  // Drops in, strafes, and fires telegraphed aimed shots.
  gunner: {
    tex: 'gunner',
    anim: 'gunner-idle',
    hp: 5,
    score: 250,
    body: [11, 9],
    gems: 2,
    drop: 0.18,
    init(s, e, d, o) {
      d.targetY = o.targetY ?? Phaser.Math.Between(40, 100);
      d.baseX = e.x;
      d.fireTimer = o.firstShot ?? Phaser.Math.FloatBetween(1.0, 1.6);
      d.interval = o.interval ?? 1.8;
      d.life = o.life ?? 9;
      d.charging = false;
      d.shots = o.shots ?? 1;
    },
    update(s, e, d, dt) {
      if (e.y < d.targetY && d.t < d.life) {
        e.y += (d.targetY - e.y + 6) * dt * 2.2;
      } else if (d.t >= d.life) {
        e.y += 60 * dt; // retreat off the bottom
      }
      e.x = Phaser.Math.Clamp(d.baseX + Math.sin(d.t * 0.9) * 40, 10, GAME_W - 10);

      if (d.t >= d.life || e.y < 10) return;
      d.fireTimer -= dt;
      if (!d.charging && d.fireTimer <= 0.45) {
        d.charging = true;
        e.play('gunner-charge'); // telegraph
      }
      if (d.fireTimer <= 0) {
        d.charging = false;
        d.fireTimer = d.interval;
        e.play('gunner-idle');
        const a = s.angleToPlayer(e.x, e.y + 6);
        if (d.shots === 1) s.fireEnemyBullet(e.x, e.y + 6, a, 95);
        else for (let i = -1; i <= 1; i++) s.fireEnemyBullet(e.x, e.y + 6, a + i * 0.22, 95);
        s.audioPlay('enemyShoot', 60);
      }
    },
  },

  // Slow, tanky, fires radial rings. Always drops a power-up.
  brute: {
    tex: 'brute',
    anim: 'brute-idle',
    hp: 16,
    score: 600,
    body: [13, 11],
    gems: 5,
    drop: 1,
    heavy: true,
    init(s, e, d, o) {
      d.targetY = o.targetY ?? 70;
      d.baseX = e.x;
      d.fireTimer = 1.6;
      d.interval = o.interval ?? 2.6;
      d.life = o.life ?? 15;
      d.charging = false;
      d.ring = o.ring ?? 10;
      d.ringOffset = 0;
    },
    update(s, e, d, dt) {
      if (d.t < d.life) {
        e.y += (d.targetY - e.y) * dt * 1.2;
        e.x = d.baseX + Math.sin(d.t * 0.6) * 25;
      } else {
        e.y += 40 * dt;
      }
      if (d.t >= d.life || e.y < 15) return;
      d.fireTimer -= dt;
      if (!d.charging && d.fireTimer <= 0.6) {
        d.charging = true;
        e.play('brute-charge');
        s.audioPlay('charge', 200);
      }
      if (d.fireTimer <= 0) {
        d.charging = false;
        d.fireTimer = d.interval;
        e.play('brute-idle');
        d.ringOffset += 0.3;
        for (let i = 0; i < d.ring; i++) {
          s.fireEnemyBullet(e.x, e.y, d.ringOffset + (i / d.ring) * Math.PI * 2, 70);
        }
        s.audioPlay('enemyShoot', 60);
        s.shake(80, 0.004);
      }
    },
  },

  // Hovers, flashes a lock-on warning, then charges at the player.
  kamikaze: {
    tex: 'kamikaze',
    anim: 'kamikaze-idle',
    hp: 2,
    score: 150,
    body: [8, 8],
    gems: 1,
    drop: 0.06,
    init(s, e, d, o) {
      d.hoverY = o.hoverY ?? Phaser.Math.Between(40, 120);
      d.hover = o.hover ?? 1.0;
      d.mode = 'enter';
      d.vx = 0;
      d.vy = 0;
      d.speed = o.speed ?? 200;
    },
    update(s, e, d, dt) {
      if (d.mode === 'enter') {
        e.y += (d.hoverY - e.y) * dt * 3;
        e.x += Math.sin(d.t * 8) * 0.4;
        if (Math.abs(d.hoverY - e.y) < 2) {
          d.mode = 'lock';
          d.timer = d.hover;
        }
      } else if (d.mode === 'lock') {
        d.timer -= dt;
        e.x += Math.sin(d.t * 30) * 0.6; // nervous jitter
        if (d.timer <= 0.5 && e.anims.currentAnim?.key !== 'kamikaze-charge') {
          e.play('kamikaze-charge'); // telegraph
          s.showLockOn(e);
        }
        if (d.timer <= 0) {
          d.mode = 'dive';
          const a = s.angleToPlayer(e.x, e.y);
          d.vx = Math.cos(a) * d.speed;
          d.vy = Math.sin(a) * d.speed;
          s.audioPlay('dash', 120);
        }
      } else {
        e.x += d.vx * dt;
        e.y += d.vy * dt;
        if (Math.floor(d.t * 40) % 2 === 0) s.trail(e.x, e.y, 0xff3b5c);
      }
    },
  },
};
