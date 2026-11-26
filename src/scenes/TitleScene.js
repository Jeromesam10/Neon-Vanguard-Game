import Phaser from 'phaser';
import { GAME_W, GAME_H, DEPTH, COLORS } from '../utils/constants.js';
import { createStarfield } from '../utils/background.js';
import { txt, padScore } from '../utils/ui.js';
import { loadHiScore } from '../utils/storage.js';
import { audio } from '../utils/audio.js';
import { HelpOverlay } from '../ui/HelpOverlay.js';

const LOGO_COLORS = [COLORS.magenta, COLORS.purple, COLORS.blue, COLORS.cyan, COLORS.lime, COLORS.yellow, COLORS.orange];

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('Title');
  }

  create() {
    this.cameras.main.fadeIn(350, 0, 0, 0);
    this.stars = createStarfield(this);
    this.t = 0;
    this.leaving = false;

    // --- logo
    this.logoTop = txt(this, GAME_W / 2, 38, 'NEON', { big: true, tint: COLORS.magenta });
    this.logoBottom = txt(this, GAME_W / 2, 62, 'VANGUARD', { big: true, tint: COLORS.cyan });
    txt(this, GAME_W / 2, 82, '- A RETRO SHMUP -', { tint: COLORS.grey });

    // --- animated attract-mode preview
    this.ship = this.add.sprite(GAME_W / 2, 182, 'player', 0).play('player-idle');
    this.darts = [];
    for (let i = 0; i < 5; i++) {
      const d = this.add.sprite(0, 0, 'dart', 0).play('dart-idle');
      this.darts.push({ s: d, phase: i * 1.25, y: 104 + (i % 2) * 10 });
    }
    this.previewShots = [];
    this.shotTimer = 0;
    this.boomTimer = 1.2;

    // --- instructions
    const y0 = 214;
    const rows = [
      ['MOVE', 'WASD / ARROWS'],
      ['FIRE', 'SPACE / Z  (HOLD)'],
      ['DASH', 'X / SHIFT'],
      ['PAUSE', 'P / ESC   MUTE  M'],
    ];
    rows.forEach(([k, v], i) => {
      txt(this, 58, y0 + i * 10, k, { tint: COLORS.orange, ox: 1 });
      txt(this, 66, y0 + i * 10, v, { tint: COLORS.white, ox: 0 });
    });

    this.prompt = txt(this, GAME_W / 2, 266, 'PRESS ENTER TO START', { tint: COLORS.yellow });
    this.hi = loadHiScore();
    txt(this, GAME_W / 2, 284, `HI-SCORE ${padScore(this.hi)}`, { tint: COLORS.lime });
    this.helpBtn = txt(this, GAME_W / 2, 298, 'H: HELP + HOW TO PLAY', { tint: COLORS.cyan }).setInteractive({ useHandCursor: true });
    this.helpBtn.on('pointerover', () => this.helpBtn.setTint(COLORS.white));
    this.helpBtn.on('pointerout', () => this.helpBtn.setTint(COLORS.cyan));
    this.helpBtn.on('pointerdown', () => this.openHelp());
    txt(this, GAME_W / 2, 311, 'DEBUG: B = JUMP TO BOSS', { tint: 0x5a6488 });
    this.muteLabel = txt(this, GAME_W - 4, 6, '', { tint: COLORS.red, ox: 1, oy: 0 });

    // --- input
    this.help = null;
    this.input.keyboard.on('keydown', (e) => {
      if (this.help) return;
      if (e.code === 'KeyH') this.openHelp();
      else if (['Enter', 'Space', 'KeyZ'].includes(e.code)) this.startGame();
    });
    this.input.on('pointerdown', (_p, over) => {
      if (!this.help && !over.includes(this.helpBtn)) this.startGame();
    });

    audio.music('title');
  }

  openHelp() {
    if (this.help || this.leaving) return;
    audio.unlock();
    this.help = new HelpOverlay(this, { onClose: () => (this.help = null) });
  }

  startGame() {
    if (this.leaving || this.help) return;
    this.leaving = true;
    audio.unlock();
    audio.play('select');
    this.cameras.main.flash(120, 255, 255, 255);
    this.cameras.main.fadeOut(350, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.start('Game');
    });
  }

  update(_time, delta) {
    const dt = Math.min(delta, 50) / 1000;
    this.t += dt;
    this.stars.update(dt, 1.2, Math.sin(this.t * 0.5) * 0.5);

    // cycling rainbow logo
    const ci = Math.floor(this.t * 6);
    for (let i = 0; i < 4; i++) {
      this.logoTop.setCharacterTint(i, 1, false, LOGO_COLORS[(ci + i) % LOGO_COLORS.length]);
    }
    for (let i = 0; i < 8; i++) {
      this.logoBottom.setCharacterTint(i, 1, false, LOGO_COLORS[(ci + i + 3) % LOGO_COLORS.length]);
    }
    this.logoTop.y = 38 + Math.round(Math.sin(this.t * 2.2) * 2);
    this.logoBottom.y = 62 + Math.round(Math.sin(this.t * 2.2 + 0.6) * 2);

    this.prompt.setVisible(Math.floor(this.t * 2.5) % 2 === 0 || this.leaving);
    this.helpBtn.setVisible(!this.help);
    this.muteLabel.setText(audio.muted ? 'MUTED' : '');

    // preview ship weaves and fires
    this.ship.x = GAME_W / 2 + Math.sin(this.t * 1.3) * 70;
    this.ship.y = 184 + Math.sin(this.t * 2.6) * 6;
    this.shotTimer -= dt;
    if (this.shotTimer <= 0) {
      this.shotTimer = 0.16;
      this.previewShots.push(this.add.image(this.ship.x, this.ship.y - 8, 'pbullet'));
    }
    for (let i = this.previewShots.length - 1; i >= 0; i--) {
      const s = this.previewShots[i];
      s.y -= 260 * dt;
      if (s.y < 92) {
        s.destroy();
        this.previewShots.splice(i, 1);
      }
    }
    for (const d of this.darts) {
      d.s.x = GAME_W / 2 + Math.sin(this.t * 1.1 + d.phase) * 95;
      d.s.y = d.y + Math.sin(this.t * 3 + d.phase) * 8;
    }
    this.boomTimer -= dt;
    if (this.boomTimer <= 0) {
      this.boomTimer = 0.9 + Math.random() * 0.8;
      const d = Phaser.Utils.Array.GetRandom(this.darts);
      const boom = this.add.sprite(d.s.x, d.s.y, 'explosion', 0).play('explode');
      boom.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => boom.destroy());
      d.phase += Math.PI * 0.8;
    }
  }
}
