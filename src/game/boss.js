import Phaser from 'phaser';
import { GAME_W, GAME_H, DEPTH } from '../utils/constants.js';

const EYE = { x: -0.5, y: -3.5 };
const CANNON_L = { x: -17, y: 12 };
const CANNON_R = { x: 16, y: 12 };
const BEAM_W = 14;

/**
 * OVERMIND — end-of-stage boss.
 * HP / phase live in scene.state; this class only holds its AI timers.
 * Every attack has a telegraph window (charge frame, warning lines, sound)
 * before it fires.
 */
export class Boss {
  constructor(scene) {
    this.scene = scene;
    const st = scene.state;
    st.bossActive = true;
    st.bossMaxHp = 460;
    st.bossHp = st.bossMaxHp;
    st.bossPhase = 1;

    this.sprite = scene.physics.add.sprite(GAME_W / 2, -40, 'boss', 0).setDepth(DEPTH.BOSS).play('boss-idle');
    this.sprite.body.setSize(40, 22);

    this.ai = {
      mode: 'enter',
      t: 0,
      x: GAME_W / 2,
      y: -40,
      timer: 0,
      attack: null,
      cycle: 0,
      flash: 0,
      lockMove: false,
      deathTimer: 0,
      boomTimer: 0,
    };
    this.gfx = scene.add.graphics().setDepth(DEPTH.TELEGRAPH);
    this.beam = null;
  }

  get vulnerable() {
    return this.ai.mode !== 'enter' && this.ai.mode !== 'dying' && this.ai.mode !== 'dead';
  }

  pos(off) {
    return { x: this.sprite.x + off.x, y: this.sprite.y + off.y };
  }

  // ------------------------------------------------------------ attacks

  nextAttack() {
    const p = this.scene.state.bossPhase;
    const lists = {
      1: ['fan', 'spiral', 'fan', 'laser'],
      2: ['laser', 'rain', 'fan', 'summon', 'spiral'],
      3: ['laser', 'spiral', 'rain', 'fan', 'summon', 'laser'],
    };
    const list = lists[p];
    return list[this.ai.cycle++ % list.length];
  }

  startAttack(name) {
    const p = this.scene.state.bossPhase;
    const a = { name, t: 0, next: 0, count: 0, angle: Math.random() * Math.PI * 2 };
    const tele = { fan: 0.7, spiral: 0.6, laser: 1.0, rain: 0.6, summon: 0.6 }[name] * (p === 3 ? 0.8 : 1);
    this.ai.attack = a;
    this.ai.mode = 'telegraph';
    this.ai.timer = tele;
    this.sprite.play('boss-charge');

    if (name === 'laser') {
      // lock onto where the player is right now — and in phase 3, also either side
      const px = this.scene.player.x;
      a.beams = p === 3 ? [px, Phaser.Math.Clamp(px + (px < GAME_W / 2 ? 70 : -70), 10, GAME_W - 10)] : [px];
      this.ai.lockMove = true;
      this.scene.audioPlay('charge');
    } else {
      this.scene.audioPlay('charge', 150);
    }
  }

  runAttack(a, dt) {
    const s = this.scene;
    const p = s.state.bossPhase;
    a.t += dt;
    const eye = this.pos(EYE);

    switch (a.name) {
      case 'fan': {
        const volleys = p === 3 ? 4 : 3;
        const n = p === 1 ? 7 : 9;
        if (a.t >= a.next) {
          a.next += 0.3;
          a.count++;
          const aim = s.angleToPlayer(eye.x, eye.y);
          const spread = Phaser.Math.DegToRad(75);
          for (let i = 0; i < n; i++) {
            const ang = aim - spread / 2 + (spread * i) / (n - 1) + (a.count % 2 ? 0.05 : -0.05);
            s.fireEnemyBullet(eye.x, eye.y, ang, 85 + p * 10, 'big');
          }
          s.audioPlay('enemyShoot');
        }
        return a.count >= volleys;
      }
      case 'spiral': {
        const arms = p === 1 ? 2 : 3;
        const dur = 2.4;
        if (a.t >= a.next) {
          a.next += p === 3 ? 0.07 : 0.09;
          a.angle += 0.33;
          for (let i = 0; i < arms; i++) {
            s.fireEnemyBullet(eye.x, eye.y, a.angle + (i * Math.PI * 2) / arms, 75);
          }
          s.audioPlay('enemyShoot', 90);
        }
        return a.t >= dur;
      }
      case 'laser': {
        if (!this.beam) {
          s.audioPlay('laser');
          s.shake(900, 0.006);
          this.beam = a.beams.map((bx) =>
            s.add
              .tileSprite(bx, eye.y, BEAM_W, GAME_H, 'beam')
              .setOrigin(0.5, 0)
              .setDepth(DEPTH.ENEMY_BULLET),
          );
        }
        for (const b of this.beam) {
          b.tilePositionY -= dt * 400;
          b.scaleX = 1 + Math.sin(a.t * 60) * 0.15;
          b.y = eye.y;
          const pl = s.player;
          if (Math.abs(pl.x - b.x) < BEAM_W / 2 - 2 && pl.y > eye.y) s.damagePlayer();
          if (Math.random() < 0.6) s.trail(b.x + Phaser.Math.Between(-6, 6), pl.y + Phaser.Math.Between(-30, 30), 0xffe14d);
        }
        if (a.t >= 0.95) {
          this.beam.forEach((b) => b.destroy());
          this.beam = null;
          this.ai.lockMove = false;
          return true;
        }
        return false;
      }
      case 'rain': {
        if (a.t >= a.next) {
          a.next += p === 3 ? 0.11 : 0.15;
          a.count++;
          const c = this.pos(a.count % 2 ? CANNON_L : CANNON_R);
          const ang = Math.PI / 2 + Phaser.Math.FloatBetween(-0.35, 0.35);
          s.fireEnemyBullet(c.x, c.y, ang, 120);
          s.audioPlay('enemyShoot', 70);
        }
        return a.t >= 2.2;
      }
      case 'summon': {
        if (a.count === 0) {
          a.count = 1;
          const l = this.pos(CANNON_L);
          const r = this.pos(CANNON_R);
          for (let i = 0; i < 3; i++) {
            s.spawnEnemy('dart', l.x, l.y + i * 4, { amp: 30, speed: 80, phase: i });
            s.spawnEnemy('dart', r.x, r.y + i * 4, { amp: 30, speed: 80, phase: i + Math.PI });
          }
          if (p === 3) {
            s.spawnEnemy('kamikaze', 30, -10, { hoverY: 90, speed: 230 });
            s.spawnEnemy('kamikaze', GAME_W - 30, -10, { hoverY: 90, speed: 230 });
          }
        }
        return a.t >= 0.8;
      }
      default:
        return true;
    }
  }

  // ------------------------------------------------------------ telegraphs

  drawTelegraph() {
    const g = this.gfx;
    g.clear();
    const ai = this.ai;
    if (ai.mode !== 'telegraph' || !ai.attack) return;
    const blink = Math.floor(ai.t * 20) % 2 === 0;
    const eye = this.pos(EYE);

    if (ai.attack.name === 'laser') {
      for (const bx of ai.attack.beams) {
        // thin flickering warning line + hazard edges
        g.fillStyle(0xff3b5c, blink ? 0.9 : 0.35);
        g.fillRect(Math.round(bx) - 1, eye.y, 2, GAME_H);
        g.fillStyle(0xff3b5c, 0.12);
        g.fillRect(Math.round(bx - BEAM_W / 2), eye.y, BEAM_W, GAME_H);
        if (blink) {
          g.fillStyle(0xffe14d, 1);
          for (let y = eye.y + 20; y < GAME_H; y += 40) {
            g.fillTriangle(bx - 4, y, bx + 4, y, bx, y + 6);
          }
        }
      }
    } else {
      // converging charge ring around the eye
      const r = 4 + ai.timer * 26;
      g.lineStyle(1, ai.attack.name === 'rain' ? 0xff9a1f : 0xff4dd8, blink ? 1 : 0.5);
      if (ai.attack.name === 'rain') {
        const l = this.pos(CANNON_L);
        const rr = this.pos(CANNON_R);
        g.strokeCircle(l.x, l.y, r * 0.5);
        g.strokeCircle(rr.x, rr.y, r * 0.5);
      } else {
        g.strokeCircle(eye.x, eye.y, r);
      }
    }
  }

  // ------------------------------------------------------------ main update

  update(dt) {
    const s = this.scene;
    const ai = this.ai;
    ai.t += dt;
    const p = s.state.bossPhase;

    // hit flash
    if (ai.flash > 0) {
      ai.flash -= dt;
      if (ai.flash <= 0) this.sprite.clearTint();
    }

    if (ai.mode === 'dead') return;

    if (ai.mode === 'dying') {
      ai.deathTimer -= dt;
      ai.boomTimer -= dt;
      this.sprite.x = ai.x + Phaser.Math.Between(-2, 2);
      this.sprite.y = ai.y + Phaser.Math.Between(-1, 1);
      if (ai.boomTimer <= 0) {
        ai.boomTimer = 0.11;
        s.explosionAt(
          this.sprite.x + Phaser.Math.Between(-22, 22),
          this.sprite.y + Phaser.Math.Between(-14, 14),
          Math.random() < 0.3 ? 2 : 1,
        );
        s.shake(100, 0.008);
      }
      if (ai.deathTimer <= 0) this.finalExplosion();
      return;
    }

    // movement
    if (ai.mode === 'enter') {
      ai.y += (58 - ai.y) * dt * 1.4;
      if (Math.abs(58 - ai.y) < 1) {
        ai.mode = 'rest';
        ai.timer = 0.6;
      }
    } else if (!ai.lockMove) {
      const spd = p === 3 ? 1.0 : p === 2 ? 0.8 : 0.6;
      const amp = p === 3 ? 75 : 60;
      const tx = GAME_W / 2 + Math.sin(ai.t * spd) * amp;
      ai.x += (tx - ai.x) * dt * 2;
      ai.y = 58 + Math.sin(ai.t * 1.3) * 5;
    }
    this.sprite.setPosition(ai.x, ai.y);

    // attack state machine
    if (ai.mode === 'rest') {
      ai.timer -= dt;
      if (ai.timer <= 0) this.startAttack(this.nextAttack());
    } else if (ai.mode === 'telegraph') {
      ai.timer -= dt;
      if (ai.timer <= 0) {
        ai.mode = 'attack';
        this.sprite.play('boss-idle');
      }
    } else if (ai.mode === 'attack') {
      if (this.runAttack(ai.attack, dt)) {
        ai.mode = 'rest';
        ai.attack = null;
        ai.timer = p === 3 ? 0.45 : p === 2 ? 0.7 : 0.95;
      }
    }
    this.drawTelegraph();
  }

  /** returns true if this hit killed the boss */
  takeDamage(amount) {
    const s = this.scene;
    const st = s.state;
    if (!this.vulnerable) return false;
    st.bossHp = Math.max(0, st.bossHp - amount);
    this.ai.flash = 0.04;
    this.sprite.setTintFill(0xffffff);

    const ratio = st.bossHp / st.bossMaxHp;
    const phase = ratio > 0.66 ? 1 : ratio > 0.33 ? 2 : 3;
    if (phase > st.bossPhase && st.bossHp > 0) {
      st.bossPhase = phase;
      s.onBossPhaseChange(phase);
    }
    if (st.bossHp <= 0) {
      this.die();
      return true;
    }
    return false;
  }

  die() {
    const ai = this.ai;
    ai.mode = 'dying';
    ai.deathTimer = 2.2;
    ai.boomTimer = 0;
    ai.lockMove = true;
    if (this.beam) {
      this.beam.forEach((b) => b.destroy());
      this.beam = null;
    }
    this.gfx.clear();
    this.sprite.play('boss-charge');
    this.scene.onBossDying();
  }

  finalExplosion() {
    const s = this.scene;
    this.ai.mode = 'dead';
    const { x, y } = this.sprite;
    for (let i = 0; i < 8; i++) {
      s.explosionAt(x + Phaser.Math.Between(-24, 24), y + Phaser.Math.Between(-16, 16), 2);
    }
    s.burst(x, y, 80, [0xffffff, 0xffe14d, 0xff4dd8, 0x5ef2ff], 40, 220);
    this.sprite.destroy();
    this.gfx.destroy();
    s.onBossDefeated(x, y);
  }

  destroy() {
    if (this.beam) this.beam.forEach((b) => b.destroy());
    if (this.sprite.active) this.sprite.destroy();
    this.gfx.destroy();
  }
}
