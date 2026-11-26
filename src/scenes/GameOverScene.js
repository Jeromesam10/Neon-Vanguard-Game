import Phaser from 'phaser';
import { GAME_W, GAME_H, COLORS } from '../utils/constants.js';
import { createStarfield } from '../utils/background.js';
import { txt, padScore } from '../utils/ui.js';
import { submitScore, loadHiScore } from '../utils/storage.js';
import { audio } from '../utils/audio.js';

/** Shared Game Over / Victory screen with instant restart. */
export class GameOverScene extends Phaser.Scene {
  constructor() {
    super('GameOver');
  }

  init(data) {
    this.result = {
      victory: !!data.victory,
      score: data.score || 0,
      maxCombo: data.maxCombo || 0,
      wave: data.wave || 0,
      kills: data.kills || 0,
      time: data.time || 0,
      usedDebug: !!data.usedDebug,
    };
  }

  create() {
    const r = this.result;
    this.cameras.main.fadeIn(400, 0, 0, 0);
    this.stars = createStarfield(this);
    this.t = 0;
    this.ready = false;
    this.leaving = false;

    const prevHi = loadHiScore();
    this.isRecord = submitScore(r.score);

    const title = r.victory ? 'VICTORY!' : 'GAME OVER';
    this.title = txt(this, GAME_W / 2, 52, title, { big: true, tint: r.victory ? COLORS.yellow : COLORS.red });
    this.title.setScale(0.1);
    this.tweens.add({ targets: this.title, scale: 1, duration: 500, ease: 'Back.easeOut' });

    txt(this, GAME_W / 2, 74, r.victory ? 'THE OVERMIND HAS FALLEN' : 'YOUR SHIP WAS DESTROYED', {
      tint: COLORS.grey,
    });

    const mins = Math.floor(r.time / 60);
    const secs = String(Math.floor(r.time % 60)).padStart(2, '0');
    const rows = [
      ['SCORE', padScore(r.score), COLORS.white],
      ['HI-SCORE', padScore(Math.max(prevHi, r.score)), COLORS.lime],
      ['MAX CHAIN', String(r.maxCombo), COLORS.yellow],
      ['KILLS', String(r.kills), COLORS.white],
      ['REACHED', r.victory ? 'STAGE CLEAR' : r.wave >= 5 ? 'BOSS' : `WAVE ${r.wave}`, COLORS.cyan],
      ['TIME', `${mins}:${secs}`, COLORS.white],
    ];
    rows.forEach(([k, v, tint], i) => {
      const y = 104 + i * 14;
      const a = txt(this, 44, y, k, { ox: 0, tint: COLORS.orange }).setAlpha(0);
      const b = txt(this, GAME_W - 44, y, v, { ox: 1, tint }).setAlpha(0);
      this.tweens.add({ targets: [a, b], alpha: 1, delay: 300 + i * 120, duration: 150 });
    });

    this.recordText = txt(this, GAME_W / 2, 200, 'NEW HIGH SCORE!', { big: true, tint: COLORS.magenta }).setVisible(false);
    if (r.usedDebug) txt(this, GAME_W / 2, 220, '(DEBUG BOSS SKIP USED)', { tint: 0x5a6488 });

    this.prompt = txt(this, GAME_W / 2, 256, 'R / ENTER  PLAY AGAIN', { tint: COLORS.yellow });
    txt(this, GAME_W / 2, 270, 'ESC  TITLE SCREEN', { tint: COLORS.grey });

    // little fireworks on victory
    if (r.victory) {
      this.fireworks = this.add.particles(0, 0, 'px', {
        emitting: false,
        speed: { min: 30, max: 110 },
        lifespan: { min: 500, max: 1100 },
        gravityY: 60,
        scale: { start: 1, end: 0 },
        tint: [0xffe14d, 0xff4dd8, 0x5ef2ff, 0x7dff6b],
      });
      this.time.addEvent({
        delay: 450,
        loop: true,
        callback: () => this.fireworks.explode(24, Phaser.Math.Between(30, GAME_W - 30), Phaser.Math.Between(20, 120)),
      });
    }

    // brief input lockout so a held fire button doesn't skip the screen
    this.time.delayedCall(600, () => {
      this.ready = true;
    });
    const restart = () => this.go('Game');
    this.input.keyboard.on('keydown-R', restart);
    this.input.keyboard.on('keydown-ENTER', restart);
    this.input.keyboard.on('keydown-ESC', () => this.go('Title'));
    this.input.on('pointerdown', restart);
  }

  go(scene) {
    if (!this.ready || this.leaving) return;
    this.leaving = true;
    audio.unlock();
    audio.play('select');
    this.cameras.main.fadeOut(250, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start(scene));
  }

  update(_time, delta) {
    const dt = Math.min(delta, 50) / 1000;
    this.t += dt;
    this.stars.update(dt, 0.6, 0);
    this.prompt.setVisible(Math.floor(this.t * 2.5) % 2 === 0);
    if (this.isRecord) {
      this.recordText.setVisible(this.t > 1.2);
      const cols = [COLORS.magenta, COLORS.cyan, COLORS.yellow, COLORS.lime];
      this.recordText.setTint(cols[Math.floor(this.t * 8) % cols.length]);
    }
  }
}
