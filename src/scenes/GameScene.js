import Phaser from 'phaser';
import { GAME_W, GAME_H, DEPTH, COLORS } from '../utils/constants.js';
import { createStarfield } from '../utils/background.js';
import { txt, padScore } from '../utils/ui.js';
import { audio } from '../utils/audio.js';
import { loadHiScore } from '../utils/storage.js';
import { ENEMY_TYPES } from '../game/enemies.js';
import { WAVES } from '../game/waves.js';
import { Boss } from '../game/boss.js';
import { HelpOverlay } from '../ui/HelpOverlay.js';

const PLAYER_SPEED = 110;
const DASH_SPEED = 380;
const DASH_TIME = 0.16;
const DASH_COOLDOWN = 0.9;
const FIRE_INTERVAL = 0.1;
const INVULN_TIME = 1.6;
const SHIELD_TIME = 8;
const COMBO_WINDOW = 2.2;
const MAX_WEAPON = 4;

export class GameScene extends Phaser.Scene {
  constructor() {
    super('Game');
  }

  init() {
    // ------------------------------------------------------------------
    // ALL gameplay state lives here, never on sprite properties.
    // ------------------------------------------------------------------
    this.state = {
      time: 0,
      hp: 5,
      maxHp: 5,
      score: 0,
      hiScore: loadHiScore(),
      combo: 0,
      maxCombo: 0,
      comboTimer: 0,
      multiplier: 1,
      kills: 0,
      wave: 0,
      waveActive: false,
      spawnsPending: 0,
      weaponLevel: 1,
      fireCooldown: 0,
      shieldTime: 0,
      invulnTime: 0,
      dashTime: 0,
      dashCooldown: 0,
      dashDir: { x: 0, y: -1 },
      afterimageTimer: 0,
      bossIncoming: false,
      bossActive: false,
      bossHp: 0,
      bossMaxHp: 0,
      bossHpTrail: 0,
      bossPhase: 1,
      bossDefeated: false,
      playerAlive: true,
      gameOver: false,
      paused: false,
      hitstopUntil: 0,
      usedDebug: false,
    };
    this.enemyData = new Map(); // sprite -> per-enemy state object
    this.queue = []; // scheduled callbacks, driven by state.time (freezes with hit-stop/pause)
    this.boss = null;
    this.pickupData = new Map();
  }

  // ====================================================================
  // CREATE
  // ====================================================================
  create() {
    this.cameras.main.fadeIn(300, 0, 0, 0);
    this.stars = createStarfield(this);

    // groups
    this.playerBullets = this.physics.add.group({ maxSize: 120 });
    this.enemyBullets = this.physics.add.group({ maxSize: 500 });
    this.enemies = this.physics.add.group();
    this.pickups = this.physics.add.group();
    this.gems = this.physics.add.group();

    // player
    this.player = this.physics.add.sprite(GAME_W / 2, GAME_H - 46, 'player', 0).setDepth(DEPTH.PLAYER);
    this.player.play('player-idle');
    this.player.setCollideWorldBounds(true);
    this.player.body.setCircle(2, this.player.width / 2 - 2, 6); // tiny shmup hitbox
    this.shieldSprite = this.add.sprite(0, 0, 'shield', 0).play('shield-spin').setDepth(DEPTH.PLAYER + 0.5).setVisible(false);
    this.hitboxDot = this.add.rectangle(0, 0, 2, 2, 0xffffff).setDepth(DEPTH.PLAYER + 0.6);

    // particles
    const mkEmitter = (key, cfg) => this.add.particles(0, 0, key, { emitting: false, ...cfg }).setDepth(DEPTH.FX);
    this.sparkEmitter = mkEmitter('px1', {
      speed: { min: 30, max: 140 },
      lifespan: { min: 150, max: 380 },
      alpha: { start: 1, end: 0 },
    });
    this.burstEmitter = mkEmitter('px', {
      speed: { min: 40, max: 160 },
      lifespan: { min: 250, max: 650 },
      scale: { start: 1, end: 0 },
      alpha: { start: 1, end: 0.2 },
    });
    this.trailEmitter = mkEmitter('px1', {
      speed: { min: 0, max: 15 },
      lifespan: 260,
      alpha: { start: 0.9, end: 0 },
    });
    this.thrusterEmitter = mkEmitter('px1', {
      speedY: { min: 30, max: 70 },
      speedX: { min: -8, max: 8 },
      lifespan: { min: 100, max: 220 },
      alpha: { start: 1, end: 0 },
      tint: [0xffe14d, 0xff9a1f, 0xff3b5c],
    });

    // collisions
    this.physics.add.overlap(this.playerBullets, this.enemies, (b, e) => this.onBulletHitsEnemy(b, e));
    this.physics.add.overlap(this.player, this.enemyBullets, (_p, b) => this.onEnemyBulletHitsPlayer(b));
    this.physics.add.overlap(this.player, this.enemies, (_p, e) => this.onEnemyTouchesPlayer(e));
    this.physics.add.overlap(this.player, this.pickups, (_p, k) => this.collectPickup(k));
    this.physics.add.overlap(this.player, this.gems, (_p, g) => this.collectGem(g));

    // input
    this.keys = this.input.keyboard.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,SPACE,Z,X,SHIFT,B,P,ESC,R,ENTER');
    this.keys.B.on('down', () => this.debugJumpToBoss());
    this.help = null;
    this.input.keyboard.on('keydown', (e) => this.onMenuKey(e));

    // auto-pause when the tab / window loses focus
    const onBlur = () => {
      if (!this.state.paused && !this.state.gameOver) this.pauseGame();
    };
    this.game.events.on(Phaser.Core.Events.BLUR, onBlur);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.game.events.off(Phaser.Core.Events.BLUR, onBlur));

    this.createHUD();
    this.telegraphGfx = this.add.graphics().setDepth(DEPTH.TELEGRAPH);

    // kick off
    audio.music('stage');
    this.banner('STAGE 1', 'GET READY!', COLORS.cyan);
    const hint = txt(this, GAME_W / 2, GAME_H - 40, 'P / ESC: PAUSE + HELP', { tint: COLORS.lime });
    this.tweens.add({ targets: hint, alpha: 0.25, yoyo: true, repeat: 5, duration: 450 });
    this.time.delayedCall(6000, () => hint.destroy());
    this.schedule(2.0, () => this.startWave(1));

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.queue = [];
      this.enemyData.clear();
    });
  }

  // ====================================================================
  // HUD
  // ====================================================================
  createHUD() {
    const d = DEPTH.HUD;
    this.add.rectangle(0, 0, GAME_W, 22, 0x05040f, 0.75).setOrigin(0).setDepth(d - 1);
    txt(this, 4, 4, 'SCORE', { ox: 0, oy: 0, tint: COLORS.orange });
    this.hudScore = txt(this, 4, 12, '0000000', { ox: 0, oy: 0 });
    txt(this, GAME_W - 4, 4, 'HI', { ox: 1, oy: 0, tint: COLORS.lime });
    this.hudHi = txt(this, GAME_W - 4, 12, padScore(this.state.hiScore), { ox: 1, oy: 0 });
    this.hudWave = txt(this, GAME_W / 2, 4, '', { oy: 0, tint: COLORS.cyan });
    this.hudMult = txt(this, GAME_W / 2, 12, '', { oy: 0, tint: COLORS.yellow });

    this.hearts = [];
    for (let i = 0; i < this.state.maxHp; i++) {
      this.hearts.push(this.add.image(8 + i * 9, GAME_H - 10, 'heart', 0).setDepth(d));
    }
    txt(this, GAME_W - 46, GAME_H - 10, 'PWR', { ox: 1, tint: COLORS.orange });
    this.pips = [];
    for (let i = 0; i < MAX_WEAPON; i++) {
      this.pips.push(this.add.image(GAME_W - 40 + i * 7, GAME_H - 10, 'pip', 0).setDepth(d));
    }
    this.hudGfx = this.add.graphics().setDepth(d);
    this.comboText = txt(this, GAME_W / 2, GAME_H - 26, '', { tint: COLORS.yellow });
    this.bossName = txt(this, GAME_W / 2, 28, 'OVERMIND', { tint: COLORS.magenta }).setVisible(false);
    this.muteLabel = txt(this, 4, 26, '', { ox: 0, oy: 0, tint: COLORS.red });

    // clickable pause button (top-right, under HI)
    this.pauseBtn = this.add.container(GAME_W - 10, 30).setDepth(d);
    const pbg = this.add.rectangle(0, 0, 13, 11, 0x0b0b1a, 0.9).setStrokeStyle(1, 0x5ef2ff);
    const bars = this.add.graphics();
    bars.fillStyle(0xffffff, 1).fillRect(-3, -3, 2, 6).fillRect(1, -3, 2, 6);
    this.pauseBtn.add([pbg, bars]);
    pbg.setInteractive({ useHandCursor: true });
    pbg.on('pointerover', () => pbg.setStrokeStyle(1, 0xffe14d));
    pbg.on('pointerout', () => pbg.setStrokeStyle(1, 0x5ef2ff));
    pbg.on('pointerdown', () => {
      if (!this.state.paused) this.pauseGame();
    });

    this.createPauseMenu();
  }

  // ====================================================================
  // PAUSE MENU
  // ====================================================================
  createPauseMenu() {
    const D = DEPTH.OVERLAY + 5;
    const cx = GAME_W / 2;
    const cy = GAME_H / 2;
    this.pauseMenu = this.add.container(0, 0).setDepth(D).setVisible(false);
    const shade = this.add.rectangle(0, 0, GAME_W, GAME_H, 0x000000, 0.7).setOrigin(0).setInteractive();
    const panel = this.add.rectangle(cx, cy + 6, 170, 132, 0x0b0b1a, 1).setStrokeStyle(1, 0x5ef2ff);
    const inner = this.add.rectangle(cx, cy + 6, 164, 126).setStrokeStyle(1, 0x2a7bff, 0.6);
    const title = txt(this, cx, cy - 44, 'PAUSED', { big: true, tint: COLORS.cyan });
    this.pauseMenu.add([shade, panel, inner, title]);

    this.menuDefs = [
      { label: 'RESUME', action: () => this.resumeGame() },
      { label: 'HELP / CONTROLS', action: () => this.openHelp() },
      { label: 'RESTART', action: () => this.restartGame() },
      { label: 'QUIT TO TITLE', action: () => this.quitToTitle() },
    ];
    this.menuIndex = 0;
    this.menuItems = this.menuDefs.map((def, i) => {
      const t = txt(this, cx, cy - 16 + i * 16, def.label, { tint: COLORS.white });
      t.setInteractive({ useHandCursor: true });
      t.on('pointerover', () => this.selectMenu(i, true));
      t.on('pointerdown', () => {
        if (!this.help) this.activateMenu(i);
      });
      this.pauseMenu.add(t);
      return t;
    });
    this.menuCursorL = txt(this, 0, 0, '>', { tint: COLORS.yellow });
    this.menuCursorR = txt(this, 0, 0, '<', { tint: COLORS.yellow });
    this.menuFooter = txt(this, cx, cy + 56, 'ENTER SELECT / P RESUME', { tint: COLORS.grey });
    this.menuStats = txt(this, cx, cy + 64 + 18, '', { tint: COLORS.lime });
    this.pauseMenu.add([this.menuCursorL, this.menuCursorR, this.menuFooter, this.menuStats]);
    this.selectMenu(0, false);
  }

  selectMenu(i, sound) {
    if (this.help) return;
    if (sound && i !== this.menuIndex) audio.play('hit');
    this.menuIndex = (i + this.menuItems.length) % this.menuItems.length;
    this.menuItems.forEach((t, j) => t.setTint(j === this.menuIndex ? COLORS.yellow : COLORS.white));
    const t = this.menuItems[this.menuIndex];
    const half = t.width / 2;
    this.menuCursorL.setPosition(GAME_W / 2 - half - 8, t.y);
    this.menuCursorR.setPosition(GAME_W / 2 + half + 8, t.y);
  }

  activateMenu(i) {
    audio.play('select');
    this.menuDefs[i].action();
  }

  onMenuKey(e) {
    const st = this.state;
    if (this.help || st.gameOver) return; // help overlay handles its own keys
    const k = e.code;
    if (!st.paused) {
      if (k === 'KeyP' || k === 'Escape') this.pauseGame();
      return;
    }
    if (k === 'KeyP' || k === 'Escape') this.resumeGame();
    else if (k === 'ArrowUp' || k === 'KeyW') this.selectMenu(this.menuIndex - 1, true);
    else if (k === 'ArrowDown' || k === 'KeyS') this.selectMenu(this.menuIndex + 1, true);
    else if (k === 'Enter' || k === 'Space' || k === 'KeyZ') this.activateMenu(this.menuIndex);
    else if (k === 'KeyH') this.openHelp();
    else if (k === 'KeyR') this.restartGame();
  }

  openHelp() {
    if (this.help) return;
    this.pauseMenu.setVisible(false);
    this.help = new HelpOverlay(this, {
      onClose: () => {
        this.help = null;
        if (this.state.paused) this.pauseMenu.setVisible(true);
      },
    });
  }

  updateHUD() {
    const st = this.state;
    this.hudScore.setText(padScore(st.score));
    if (st.score > st.hiScore) {
      st.hiScore = st.score;
    }
    this.hudHi.setText(padScore(st.hiScore));
    this.hudWave.setText(st.bossActive ? '' : st.wave ? `WAVE ${st.wave}/${WAVES.length}` : '');
    this.hudMult.setText(st.multiplier > 1 ? `X${st.multiplier}` : '');
    this.hearts.forEach((h, i) => h.setFrame(i < st.hp ? 0 : 1));
    this.pips.forEach((p, i) => p.setFrame(i < st.weaponLevel ? 0 : 1));
    this.muteLabel.setText(audio.muted ? 'MUTED' : '');

    const g = this.hudGfx;
    g.clear();
    // dash meter
    const ready = st.dashCooldown <= 0;
    const frac = ready ? 1 : 1 - st.dashCooldown / DASH_COOLDOWN;
    g.fillStyle(0x0b0b1a, 1).fillRect(56, GAME_H - 13, 42, 6);
    g.fillStyle(ready ? 0x5ef2ff : 0x2a7bff, 1).fillRect(57, GAME_H - 12, Math.round(40 * frac), 4);
    if (ready && Math.floor(st.time * 6) % 2 === 0) g.fillStyle(0xffffff, 1).fillRect(57, GAME_H - 12, 40, 1);

    // combo timer
    if (st.combo >= 2) {
      this.comboText.setText(`${st.combo} CHAIN`);
      const w = Math.round(50 * (st.comboTimer / COMBO_WINDOW));
      g.fillStyle(0xffe14d, 1).fillRect(GAME_W / 2 - 25, GAME_H - 20, w, 1);
    } else {
      this.comboText.setText('');
    }

    // boss bar
    this.bossName.setVisible(st.bossActive && !st.bossDefeated);
    if (st.bossActive && !st.bossDefeated) {
      const bw = 180;
      const bx = (GAME_W - bw) / 2;
      const by = 34;
      const r = st.bossHp / st.bossMaxHp;
      st.bossHpTrail = Math.max(r, st.bossHpTrail - 0.4 * (1 / 60));
      g.fillStyle(0x0b0b1a, 1).fillRect(bx - 1, by - 1, bw + 2, 6);
      g.fillStyle(0xffffff, 1).fillRect(bx, by, Math.round(bw * st.bossHpTrail), 4);
      const col = st.bossPhase === 3 ? 0xff3b5c : st.bossPhase === 2 ? 0xff9a1f : 0xff4dd8;
      g.fillStyle(col, 1).fillRect(bx, by, Math.round(bw * r), 4);
      g.fillStyle(0xffffff, 0.35).fillRect(bx, by, Math.round(bw * r), 1);
      // phase notches
      g.fillStyle(0x0b0b1a, 1).fillRect(bx + Math.round(bw * 0.33), by, 1, 4).fillRect(bx + Math.round(bw * 0.66), by, 1, 4);
    }
  }

  // ====================================================================
  // UPDATE
  // ====================================================================
  update(time, delta) {
    const st = this.state;
    if (st.paused) return;

    // hit-stop: freeze everything for a few frames on heavy impacts
    if (time < st.hitstopUntil) {
      if (!this.physics.world.isPaused) this.physics.pause();
      return;
    }
    if (this.physics.world.isPaused) this.physics.resume();

    const dt = Math.min(delta, 50) / 1000;
    st.time += dt;
    this.runQueue();

    this.updatePlayer(dt);
    this.updateEnemies(dt);
    if (this.boss) this.boss.update(dt);
    this.updateBullets();
    this.updatePickups(dt);
    this.updateCombo(dt);
    this.checkWaveClear();

    this.stars.update(dt, st.dashTime > 0 ? 3 : 1.4, (this.player.x - GAME_W / 2) / (GAME_W / 2));
    this.updateHUD();
  }

  // -------------------------------------------------------------- scheduler
  schedule(delay, fn) {
    this.queue.push({ at: this.state.time + delay, fn });
  }

  runQueue() {
    const now = this.state.time;
    const due = this.queue.filter((q) => q.at <= now);
    if (!due.length) return;
    this.queue = this.queue.filter((q) => q.at > now);
    due.forEach((q) => q.fn());
  }

  // ---------------------------------------------------------------- player
  updatePlayer(dt) {
    const st = this.state;
    const p = this.player;
    const k = this.keys;

    st.invulnTime = Math.max(0, st.invulnTime - dt);
    st.shieldTime = Math.max(0, st.shieldTime - dt);
    st.dashCooldown = Math.max(0, st.dashCooldown - dt);
    st.fireCooldown = Math.max(0, st.fireCooldown - dt);

    if (!st.playerAlive) {
      p.setVelocity(0, 0);
      this.shieldSprite.setVisible(false);
      this.hitboxDot.setVisible(false);
      return;
    }

    let ix = 0;
    let iy = 0;
    if (k.LEFT.isDown || k.A.isDown) ix -= 1;
    if (k.RIGHT.isDown || k.D.isDown) ix += 1;
    if (k.UP.isDown || k.W.isDown) iy -= 1;
    if (k.DOWN.isDown || k.S.isDown) iy += 1;
    const len = Math.hypot(ix, iy) || 1;
    ix /= len;
    iy /= len;

    // dash
    const dashPressed = Phaser.Input.Keyboard.JustDown(k.X) || Phaser.Input.Keyboard.JustDown(k.SHIFT);
    if (dashPressed && st.dashCooldown <= 0 && !st.gameOver) {
      st.dashTime = DASH_TIME;
      st.dashCooldown = DASH_COOLDOWN;
      st.dashDir = ix || iy ? { x: ix, y: iy } : { x: 0, y: -1 };
      audio.play('dash');
      this.burst(p.x, p.y + 6, 10, [0x5ef2ff, 0xffffff], 20, 90);
    }

    if (st.dashTime > 0) {
      st.dashTime -= dt;
      p.setVelocity(st.dashDir.x * DASH_SPEED, st.dashDir.y * DASH_SPEED);
      st.afterimageTimer -= dt;
      if (st.afterimageTimer <= 0) {
        st.afterimageTimer = 0.022;
        const ghost = this.add
          .image(p.x, p.y, 'player', p.frame.name)
          .setTintFill(0x5ef2ff)
          .setAlpha(0.7)
          .setDepth(DEPTH.PLAYER - 0.5);
        this.tweens.add({ targets: ghost, alpha: 0, duration: 220, onComplete: () => ghost.destroy() });
      }
    } else {
      p.setVelocity(ix * PLAYER_SPEED, iy * PLAYER_SPEED);
    }

    // fire
    if ((k.SPACE.isDown || k.Z.isDown) && st.fireCooldown <= 0 && !st.gameOver) {
      st.fireCooldown = FIRE_INTERVAL;
      this.firePlayerWeapon();
    }

    // invulnerability blink frames
    const blinking = st.invulnTime > 0 && Math.floor(st.invulnTime * 18) % 2 === 0;
    p.setAlpha(blinking ? 0.2 : 1);
    if (st.dashTime > 0) p.setTint(0x9ff8ff);
    else p.clearTint();

    this.shieldSprite.setVisible(st.shieldTime > 0 && (st.shieldTime > 1.5 || Math.floor(st.shieldTime * 10) % 2 === 0));
    this.shieldSprite.setPosition(p.x, p.y + 1);
    this.hitboxDot.setPosition(p.x, p.y + 1).setVisible(true);

    this.thrusterEmitter.emitParticleAt(p.x - 3 + Phaser.Math.Between(0, 1) * 6, p.y + 7, 1);
  }

  firePlayerWeapon() {
    const p = this.player;
    const lv = this.state.weaponLevel;
    const shots = [];
    if (lv === 1) shots.push([0, 0, 'pbullet']);
    if (lv >= 2) shots.push([-3, 0, 'pbullet'], [3, 0, 'pbullet']);
    if (lv >= 3) shots.push([-5, -12, 'pbullet2'], [5, 12, 'pbullet2']);
    if (lv >= 4) shots.push([0, 0, 'pbullet'], [-6, -26, 'pbullet2'], [6, 26, 'pbullet2']);
    for (const [ox, deg, tex] of shots) {
      const b = this.playerBullets.get(p.x + ox, p.y - 8, tex, 0);
      if (!b) continue;
      b.enableBody(true, p.x + ox, p.y - 8, true, true);
      b.setTexture(tex, 0).setDepth(DEPTH.PLAYER_BULLET);
      b.body.setSize(b.width, b.height);
      const a = Phaser.Math.DegToRad(deg);
      b.setVelocity(Math.sin(a) * 330, -Math.cos(a) * 330);
      b.setRotation(a);
    }
    audio.play('shoot', 90);
  }

  damagePlayer() {
    const st = this.state;
    if (!st.playerAlive || st.invulnTime > 0 || st.dashTime > 0 || st.gameOver) return;
    const p = this.player;

    if (st.shieldTime > 0) {
      st.shieldTime = 0;
      st.invulnTime = 1.0;
      audio.play('shieldBreak');
      this.burst(p.x, p.y, 24, [0x5ef2ff, 0xffffff, 0x2a7bff], 40, 160);
      this.clearBulletsNear(p.x, p.y, 40);
      this.shake(120, 0.006);
      return;
    }

    st.hp -= 1;
    st.combo = 0;
    st.comboTimer = 0;
    st.multiplier = 1;
    st.weaponLevel = Math.max(1, st.weaponLevel - 1);
    st.invulnTime = INVULN_TIME;
    audio.play('hurt');
    this.hitstop(110);
    this.shake(250, 0.016);
    this.cameras.main.flash(120, 255, 40, 80);
    this.burst(p.x, p.y, 20, [0xff3b5c, 0xffffff, 0xff9a1f], 40, 160);
    this.clearBulletsNear(p.x, p.y, 30);
    this.popup(p.x, p.y - 12, '-1', COLORS.red);

    if (st.hp <= 0) this.killPlayer();
  }

  killPlayer() {
    const st = this.state;
    st.playerAlive = false;
    st.hp = 0;
    const p = this.player;
    p.setVisible(false);
    p.body.enable = false;
    this.hitstop(220);
    this.shake(600, 0.02);
    audio.music(null);
    audio.play('bigExplosion');
    for (let i = 0; i < 5; i++) {
      this.schedule(i * 0.12, () =>
        this.explosionAt(p.x + Phaser.Math.Between(-10, 10), p.y + Phaser.Math.Between(-10, 10), i === 0 ? 2 : 1),
      );
    }
    this.burst(p.x, p.y, 50, [0x5ef2ff, 0xffffff, 0x2a7bff, 0xffe14d], 30, 200);
    this.schedule(0.8, () => audio.play('gameOver'));
    this.schedule(2.2, () => this.endGame(false));
  }

  // --------------------------------------------------------------- enemies
  spawnAt(delay, type, x, opts = {}) {
    this.state.spawnsPending++;
    this.schedule(delay, () => {
      this.state.spawnsPending--;
      this.spawnEnemy(type, x, opts.y ?? -14, opts);
    });
  }

  spawnEnemy(type, x, y, opts = {}) {
    const def = ENEMY_TYPES[type];
    const e = this.enemies.create(x, y, def.tex, 0);
    e.setDepth(DEPTH.ENEMY).play(def.anim);
    e.body.setSize(def.body[0], def.body[1]);
    const d = { type, hp: def.hp, maxHp: def.hp, t: 0, flash: 0, entered: false };
    def.init(this, e, d, opts);
    this.enemyData.set(e, d);
    return e;
  }

  updateEnemies(dt) {
    for (const e of [...this.enemies.getChildren()]) {
      const d = this.enemyData.get(e);
      if (!d || !e.active) continue;
      d.t += dt;
      ENEMY_TYPES[d.type].update(this, e, d, dt);
      if (d.flash > 0) {
        d.flash -= dt;
        if (d.flash <= 0) e.clearTint();
      }
      if (e.y > 0) d.entered = true;
      const out = e.y > GAME_H + 24 || e.x < -40 || e.x > GAME_W + 40 || (d.entered && e.y < -40);
      if (out) this.removeEnemy(e);
    }
  }

  removeEnemy(e) {
    this.enemyData.delete(e);
    e.destroy();
  }

  damageEnemy(e, dmg) {
    const d = this.enemyData.get(e);
    if (!d) return;
    d.hp -= dmg;
    d.flash = 0.05;
    e.setTintFill(0xffffff);
    audio.play('hit', 45);
    if (d.hp <= 0) this.killEnemy(e, d);
  }

  killEnemy(e, d) {
    const st = this.state;
    const def = ENEMY_TYPES[d.type];
    const { x, y } = e;

    st.kills++;
    st.combo++;
    st.maxCombo = Math.max(st.maxCombo, st.combo);
    st.comboTimer = COMBO_WINDOW;
    st.multiplier = Math.min(8, 1 + Math.floor(st.combo / 6));
    const pts = def.score * st.multiplier;
    st.score += pts;
    this.popup(x, y - 6, String(pts), st.multiplier > 1 ? COLORS.yellow : COLORS.white);

    this.explosionAt(x, y, def.heavy ? 2 : 1);
    this.burst(x, y, def.heavy ? 30 : 12, [0xffffff, 0xffe14d, 0xff9a1f, 0xff4dd8], 30, def.heavy ? 180 : 120);
    if (def.heavy) {
      this.hitstop(70);
      this.shake(200, 0.012);
    } else {
      this.shake(60, 0.003);
    }

    for (let i = 0; i < def.gems; i++) this.spawnGem(x, y);
    if (def.drop && Math.random() < def.drop) this.spawnPickup(x, y, def.heavy);

    this.removeEnemy(e);
  }

  onBulletHitsEnemy(b, e) {
    if (!b.active || !e.active) return;
    b.disableBody(true, true);
    this.sparkEmitter.setParticleTint(0xffffff);
    this.sparkEmitter.explode(3, b.x, b.y);
    this.damageEnemy(e, 1);
  }

  onEnemyTouchesPlayer(e) {
    if (!e.active) return;
    const d = this.enemyData.get(e);
    if (!d) return;
    if (this.state.invulnTime > 0 || this.state.dashTime > 0) return;
    this.damagePlayer();
    // ramming hurts the enemy a lot too
    this.damageEnemy(e, 4);
  }

  // --------------------------------------------------------------- bullets
  angleToPlayer(x, y) {
    return Phaser.Math.Angle.Between(x, y, this.player.x, this.player.y);
  }

  fireEnemyBullet(x, y, angle, speed, kind = 'small') {
    if (this.state.bossDefeated) return null;
    const tex = kind === 'big' ? 'bbullet' : 'ebullet';
    const b = this.enemyBullets.get(x, y, tex, 0);
    if (!b) return null;
    b.enableBody(true, x, y, true, true);
    b.setTexture(tex, 0).setDepth(DEPTH.ENEMY_BULLET);
    b.play(kind === 'big' ? 'bbullet-spin' : 'ebullet-spin');
    const r = kind === 'big' ? 3 : 2;
    b.body.setCircle(r, b.width / 2 - r, b.height / 2 - r);
    b.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
    return b;
  }

  onEnemyBulletHitsPlayer(b) {
    if (!b.active) return;
    const st = this.state;
    if (st.invulnTime > 0 || st.dashTime > 0 || !st.playerAlive) return;
    b.disableBody(true, true);
    this.damagePlayer();
  }

  updateBullets() {
    for (const b of this.playerBullets.getChildren()) {
      if (b.active && (b.y < -10 || b.x < -10 || b.x > GAME_W + 10)) b.disableBody(true, true);
    }
    for (const b of this.enemyBullets.getChildren()) {
      if (b.active && (b.y < -20 || b.y > GAME_H + 20 || b.x < -20 || b.x > GAME_W + 20)) b.disableBody(true, true);
    }
  }

  clearBulletsNear(x, y, r) {
    for (const b of this.enemyBullets.getChildren()) {
      if (b.active && Phaser.Math.Distance.Between(x, y, b.x, b.y) < r) {
        this.sparkEmitter.setParticleTint(0xff3b5c);
        this.sparkEmitter.explode(2, b.x, b.y);
        b.disableBody(true, true);
      }
    }
  }

  /** turns every enemy bullet on screen into a score gem */
  bulletsToGems() {
    for (const b of this.enemyBullets.getChildren()) {
      if (!b.active) continue;
      if (Math.random() < 0.35) this.spawnGem(b.x, b.y, true);
      b.disableBody(true, true);
    }
  }

  // --------------------------------------------------------------- pickups
  spawnPickup(x, y, heavy) {
    const st = this.state;
    let type;
    if (heavy) type = st.weaponLevel < MAX_WEAPON ? 'power' : st.hp < st.maxHp ? 'heal' : 'shield';
    else type = Phaser.Utils.Array.GetRandom(['power', 'heal', 'shield']);
    const k = this.pickups.create(x, y, `pick_${type}`, 0).setDepth(DEPTH.PICKUP);
    k.play(`pick_${type}-blink`);
    k.setVelocity(Phaser.Math.Between(-20, 20), -40);
    this.pickupData.set(k, { type, t: 0 });
  }

  spawnGem(x, y, quiet = false) {
    const g = this.gems.create(x, y, 'gem', 0).setDepth(DEPTH.PICKUP);
    g.play('gem-spin');
    const a = Math.random() * Math.PI * 2;
    const s = quiet ? 10 : Phaser.Math.Between(30, 80);
    g.setVelocity(Math.cos(a) * s, Math.sin(a) * s - 20);
  }

  updatePickups(dt) {
    const p = this.player;
    for (const k of [...this.pickups.getChildren()]) {
      const d = this.pickupData.get(k);
      if (!d) continue;
      d.t += dt;
      // drift down with a gentle bob, slowing the initial pop
      k.body.velocity.x *= 0.98;
      k.body.velocity.y = Math.min(35, k.body.velocity.y + 90 * dt);
      k.x += Math.sin(d.t * 3) * 0.3;
      if (k.y > GAME_H + 12) {
        this.pickupData.delete(k);
        k.destroy();
      }
    }
    for (const g of [...this.gems.getChildren()]) {
      const dist = Phaser.Math.Distance.Between(g.x, g.y, p.x, p.y);
      if (this.state.playerAlive && (dist < 56 || this.state.bossDefeated)) {
        const a = Phaser.Math.Angle.Between(g.x, g.y, p.x, p.y);
        const s = 260;
        g.setVelocity(Math.cos(a) * s, Math.sin(a) * s);
      } else {
        g.body.velocity.x *= 0.95;
        g.body.velocity.y = Math.min(45, g.body.velocity.y + 80 * dt);
      }
      if (g.y > GAME_H + 10) g.destroy();
    }
  }

  collectPickup(k) {
    if (!k.active || !this.state.playerAlive) return;
    const st = this.state;
    const d = this.pickupData.get(k);
    this.pickupData.delete(k);
    k.destroy();
    let label = '';
    if (d.type === 'power') {
      if (st.weaponLevel < MAX_WEAPON) {
        st.weaponLevel++;
        label = st.weaponLevel === MAX_WEAPON ? 'MAX POWER!' : 'POWER UP!';
      } else {
        st.score += 1000;
        label = '+1000';
      }
      audio.play('powerup');
    } else if (d.type === 'heal') {
      if (st.hp < st.maxHp) {
        st.hp++;
        label = '+1 HP';
      } else {
        st.score += 500;
        label = '+500';
      }
      audio.play('pickup');
    } else {
      st.shieldTime = SHIELD_TIME;
      label = 'SHIELD!';
      audio.play('powerup');
    }
    const col = d.type === 'power' ? COLORS.orange : d.type === 'heal' ? COLORS.red : COLORS.cyan;
    this.popup(this.player.x, this.player.y - 14, label, col);
    this.burst(this.player.x, this.player.y, 16, [col, 0xffffff], 30, 110);
  }

  collectGem(g) {
    if (!g.active || !this.state.playerAlive) return;
    g.destroy();
    const pts = 50 * this.state.multiplier;
    this.state.score += pts;
    audio.play('pickup', 70);
    this.sparkEmitter.setParticleTint(0xffe14d);
    this.sparkEmitter.explode(3, g.x, g.y);
  }

  // ----------------------------------------------------------------- combo
  updateCombo(dt) {
    const st = this.state;
    if (st.comboTimer > 0) {
      st.comboTimer -= dt;
      if (st.comboTimer <= 0) {
        st.combo = 0;
        st.multiplier = 1;
      }
    }
  }

  // ----------------------------------------------------------------- waves
  startWave(n) {
    const st = this.state;
    if (st.bossIncoming || st.bossActive || st.gameOver) return;
    st.wave = n;
    st.waveActive = true;
    this.banner(WAVES[n - 1].name, n === WAVES.length ? 'FINAL WAVE' : '', COLORS.cyan);
    // spawn calls are registered immediately (offset by the banner time) so
    // the wave can't be considered "clear" before anything appears
    const original = this.spawnAt.bind(this);
    WAVES[n - 1].build({
      spawnAt: (delay, type, x, opts) => original(delay + 1.2, type, x, opts),
    });
  }

  checkWaveClear() {
    const st = this.state;
    if (!st.waveActive || st.spawnsPending > 0 || this.enemies.countActive(true) > 0) return;
    st.waveActive = false;
    const bonus = 500 * st.wave;
    st.score += bonus;
    audio.play('waveClear');
    this.banner('WAVE CLEAR', `BONUS ${bonus}`, COLORS.lime);
    if (st.wave < WAVES.length) this.schedule(2.4, () => this.startWave(st.wave + 1));
    else this.schedule(2.4, () => this.startBoss());
  }

  // ------------------------------------------------------------------ boss
  debugJumpToBoss() {
    const st = this.state;
    if (st.bossIncoming || st.bossActive || st.gameOver || st.paused) return;
    st.usedDebug = true;
    this.queue = [];
    st.spawnsPending = 0;
    st.waveActive = false;
    st.wave = WAVES.length;
    for (const e of [...this.enemies.getChildren()]) {
      this.explosionAt(e.x, e.y, 1);
      this.removeEnemy(e);
    }
    this.enemyBullets.getChildren().forEach((b) => b.active && b.disableBody(true, true));
    this.popup(GAME_W / 2, GAME_H / 2 + 30, 'DEBUG: BOSS', COLORS.grey);
    this.startBoss();
  }

  startBoss() {
    const st = this.state;
    if (st.bossIncoming || st.bossActive || st.gameOver) return;
    st.bossIncoming = true;
    audio.music(null);
    audio.play('bossWarning');

    // flashing WARNING banner with hazard stripes
    const stripes = this.add.graphics().setDepth(DEPTH.OVERLAY - 2);
    const warn = txt(this, GAME_W / 2, GAME_H / 2 - 20, 'WARNING', { big: true, tint: COLORS.red, depth: DEPTH.OVERLAY });
    const sub = txt(this, GAME_W / 2, GAME_H / 2 + 2, 'HUGE ENERGY APPROACHING', { tint: COLORS.yellow, depth: DEPTH.OVERLAY });
    let t = 0;
    const ev = this.time.addEvent({
      delay: 50,
      loop: true,
      callback: () => {
        t += 0.05;
        stripes.clear();
        const on = Math.floor(t * 6) % 2 === 0;
        warn.setVisible(on);
        stripes.fillStyle(0xff3b5c, 0.85);
        for (let x = -20; x < GAME_W + 20; x += 16) {
          const o = (t * 40) % 16;
          stripes.fillTriangle(x + o, GAME_H / 2 - 40, x + o + 8, GAME_H / 2 - 40, x + o, GAME_H / 2 - 34);
          stripes.fillTriangle(x - o, GAME_H / 2 + 14, x - o + 8, GAME_H / 2 + 14, x - o + 8, GAME_H / 2 + 20);
        }
        stripes.fillRect(0, GAME_H / 2 - 41, GAME_W, 1).fillRect(0, GAME_H / 2 + 20, GAME_W, 1);
      },
    });
    this.cameras.main.shake(2600, 0.003);

    this.schedule(2.8, () => {
      ev.remove();
      stripes.destroy();
      warn.destroy();
      sub.destroy();
      st.bossIncoming = false;
      this.boss = new Boss(this);
      st.bossHpTrail = 1;
      this.bossCollider = this.physics.add.overlap(this.boss.sprite, this.playerBullets, (_s, b) => this.onBulletHitsBoss(b));
      this.bossTouch = this.physics.add.overlap(this.boss.sprite, this.player, () => this.damagePlayer());
      audio.music('boss');
    });
  }

  onBulletHitsBoss(b) {
    if (!b.active || !this.boss) return;
    b.disableBody(true, true);
    if (!this.boss.vulnerable) {
      this.sparkEmitter.setParticleTint(0x9aa7c7);
      this.sparkEmitter.explode(2, b.x, b.y);
      return;
    }
    this.sparkEmitter.setParticleTint(0xffe14d);
    this.sparkEmitter.explode(3, b.x, b.y);
    audio.play('hit', 50);
    this.state.score += 10;
    this.boss.takeDamage(1);
  }

  onBossPhaseChange(phase) {
    this.hitstop(160);
    this.shake(400, 0.015);
    this.cameras.main.flash(200, 255, 255, 255);
    audio.play('phase');
    this.bulletsToGems();
    this.popup(this.boss.sprite.x, this.boss.sprite.y + 26, phase === 3 ? 'ENRAGED!' : 'PHASE 2', COLORS.red);
  }

  onBossDying() {
    this.hitstop(200);
    this.bulletsToGems();
    if (this.bossCollider) this.bossCollider.destroy();
    if (this.bossTouch) this.bossTouch.destroy();
    for (const e of [...this.enemies.getChildren()]) {
      this.explosionAt(e.x, e.y, 1);
      this.removeEnemy(e);
    }
    this.queue = [];
    audio.music(null);
    audio.play('bigExplosion');
  }

  onBossDefeated(x, y) {
    const st = this.state;
    st.bossDefeated = true;
    this.hitstop(260);
    this.shake(700, 0.025);
    this.cameras.main.flash(400, 255, 255, 255);
    audio.play('bigExplosion');
    const bonus = 10000 + st.hp * 2000;
    st.score += bonus;
    this.popup(x, y, `+${bonus}`, COLORS.yellow, true);
    for (let i = 0; i < 20; i++) this.spawnGem(x + Phaser.Math.Between(-20, 20), y + Phaser.Math.Between(-10, 10));
    this.schedule(1.0, () => {
      audio.play('victory');
      this.banner('STAGE CLEAR!', `HP BONUS ${st.hp} X 2000`, COLORS.yellow, 3);
    });
    this.schedule(4.6, () => this.endGame(true));
  }

  // ------------------------------------------------------------------- fx
  hitstop(ms) {
    this.state.hitstopUntil = Math.max(this.state.hitstopUntil, this.game.loop.time + ms);
  }

  shake(duration, intensity) {
    this.cameras.main.shake(duration, intensity, false);
  }

  audioPlay(name, throttle = 0) {
    audio.play(name, throttle);
  }

  burst(x, y, n, tints, minSpeed = 40, maxSpeed = 160) {
    this.burstEmitter.setParticleSpeed(minSpeed, maxSpeed);
    const per = Math.ceil(n / tints.length);
    for (const t of tints) {
      this.burstEmitter.setParticleTint(t);
      this.burstEmitter.explode(per, x, y);
    }
  }

  trail(x, y, tint) {
    this.trailEmitter.setParticleTint(tint);
    this.trailEmitter.explode(1, x, y);
  }

  explosionAt(x, y, scale = 1) {
    const boom = this.add.sprite(x, y, 'explosion', 0).setDepth(DEPTH.FX).setScale(scale).play('explode');
    boom.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => boom.destroy());
    audio.play('explosion', 60);
  }

  showLockOn(e) {
    const g = this.add.graphics().setDepth(DEPTH.TELEGRAPH);
    let t = 0;
    const ev = this.time.addEvent({
      delay: 30,
      repeat: 16,
      callback: () => {
        t += 0.03;
        g.clear();
        if (!e.active) return;
        const r = 14 - t * 16;
        g.lineStyle(1, 0xff3b5c, Math.floor(t * 30) % 2 ? 1 : 0.4);
        g.strokeRect(e.x - r, e.y - r, r * 2, r * 2);
        // aim line toward the player
        g.lineStyle(1, 0xff3b5c, 0.35);
        g.lineBetween(e.x, e.y, this.player.x, this.player.y);
      },
    });
    this.time.delayedCall(560, () => {
      ev.remove();
      g.destroy();
    });
  }

  popup(x, y, text, tint = 0xffffff, big = false) {
    const t = txt(this, Math.round(x), Math.round(y), text, { tint, big, depth: DEPTH.FX + 1 });
    this.tweens.add({
      targets: t,
      y: y - (big ? 24 : 14),
      duration: big ? 1400 : 650,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        this.tweens.add({ targets: t, alpha: 0, duration: 200, onComplete: () => t.destroy() });
      },
    });
  }

  banner(title, sub = '', tint = COLORS.white, seconds = 1.6) {
    const a = txt(this, GAME_W / 2, GAME_H / 2 - 30, title, { big: true, tint, depth: DEPTH.OVERLAY });
    const b = sub ? txt(this, GAME_W / 2, GAME_H / 2 - 10, sub, { tint: COLORS.white, depth: DEPTH.OVERLAY }) : null;
    const items = [a, b].filter(Boolean);
    a.setScale(0.2, 2);
    this.tweens.add({ targets: a, scaleX: 1, scaleY: 1, duration: 260, ease: 'Back.easeOut' });
    this.time.delayedCall(seconds * 1000, () => {
      this.tweens.add({
        targets: items,
        alpha: 0,
        duration: 300,
        onComplete: () => items.forEach((i) => i.destroy()),
      });
    });
  }

  // ---------------------------------------------------------- pause / end
  togglePause() {
    if (this.state.paused) this.resumeGame();
    else this.pauseGame();
  }

  pauseGame() {
    const st = this.state;
    if (st.gameOver || st.paused) return;
    st.paused = true;
    this.physics.pause();
    this.tweens.pauseAll();
    this.time.paused = true;
    this.anims.pauseAll();
    this.pausedSong = audio.song;
    audio.music(null);
    this.menuStats.setText(st.wave ? `WAVE ${st.wave}/${WAVES.length}   HP ${st.hp}/${st.maxHp}` : '');
    this.selectMenu(0, false);
    this.pauseMenu.setVisible(true);
    audio.play('select');
  }

  resumeGame() {
    const st = this.state;
    if (!st.paused || this.help) return;
    st.paused = false;
    this.unfreeze();
    if (this.pausedSong) audio.music(this.pausedSong);
    this.pauseMenu.setVisible(false);
    audio.play('select');
  }

  unfreeze() {
    this.physics.resume();
    this.tweens.resumeAll();
    this.time.paused = false;
    this.anims.resumeAll();
  }

  restartGame() {
    this.unfreeze();
    audio.music(null);
    this.scene.restart();
  }

  quitToTitle() {
    this.unfreeze();
    audio.music(null);
    this.scene.start('Title');
  }

  endGame(victory) {
    const st = this.state;
    if (st.gameOver) return;
    st.gameOver = true;
    audio.music(null);
    this.cameras.main.fadeOut(500, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.start('GameOver', {
        victory,
        score: st.score,
        maxCombo: st.maxCombo,
        wave: st.wave,
        kills: st.kills,
        time: st.time,
        usedDebug: st.usedDebug,
      });
    });
  }
}
