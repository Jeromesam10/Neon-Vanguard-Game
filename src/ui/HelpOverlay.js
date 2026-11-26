import { GAME_W, GAME_H, DEPTH, COLORS } from '../utils/constants.js';
import { txt } from '../utils/ui.js';
import { audio } from '../utils/audio.js';

const D = DEPTH.OVERLAY + 20;

const PAGES = [
  {
    title: 'CONTROLS',
    build(o) {
      const rows = [
        ['MOVE', 'WASD / ARROWS'],
        ['FIRE', 'SPACE / Z  (HOLD)'],
        ['DASH', 'X / SHIFT'],
        ['PAUSE MENU', 'P / ESC'],
        ['MUTE SOUND', 'M'],
        ['RESTART', 'R / ENTER (GAME OVER)'],
        ['DEBUG BOSS', 'B'],
      ];
      rows.forEach(([k, v], i) => {
        o.add(txt(o.scene, 14, 66 + i * 14, k, { ox: 0, tint: COLORS.orange, depth: D }));
        o.add(txt(o.scene, 92, 66 + i * 14, v, { ox: 0, tint: COLORS.white, depth: D }));
      });
      const tips = [
        ['DASH = BRIEF INVINCIBILITY.', COLORS.cyan],
        ['USE IT TO SLIP THROUGH BULLETS.', COLORS.cyan],
        ['ONLY THE WHITE DOT ON YOUR', COLORS.lime],
        ['SHIP IS YOUR HITBOX.', COLORS.lime],
        ['MOUSE: CLICK MENU ITEMS OR', COLORS.grey],
        ['THE II BUTTON TO PAUSE.', COLORS.grey],
      ];
      tips.forEach(([t, c], i) => o.add(txt(o.scene, GAME_W / 2, 178 + i * 11 + Math.floor(i / 2) * 6, t, { tint: c, depth: D })));
    },
  },
  {
    title: 'ENEMIES',
    build(o) {
      const rows = [
        ['dart', 'DART', 'FAST DIVER IN SINE WAVES.', 'ONE HIT KILLS IT.', COLORS.magenta],
        ['gunner', 'GUNNER', 'GLOWS WHITE, THEN FIRES', 'SHOTS AIMED AT YOU.', COLORS.orange],
        ['brute', 'BRUTE', 'TANKY. CHARGES UP, THEN', 'FIRES A RING. DROPS POWER.', COLORS.purple],
        ['kamikaze', 'KAMIKAZE', 'RED BOX = LOCKED ON.', 'DODGE ITS STRAIGHT DIVE!', COLORS.red],
      ];
      rows.forEach(([tex, name, a, b, c], i) => {
        const y = 62 + i * 34;
        o.add(o.scene.add.sprite(24, y + 6, tex, 0).setDepth(D));
        o.add(txt(o.scene, 46, y, name, { ox: 0, tint: c, depth: D }));
        o.add(txt(o.scene, 46, y + 9, a, { ox: 0, depth: D }));
        o.add(txt(o.scene, 46, y + 18, b, { ox: 0, tint: COLORS.grey, depth: D }));
      });
      const y = 200;
      o.add(o.scene.add.sprite(GAME_W / 2, y + 18, 'boss', 0).setDepth(D));
      o.add(txt(o.scene, GAME_W / 2, y + 46, 'BOSS: OVERMIND  (3 PHASES)', { tint: COLORS.magenta, depth: D }));
      o.add(txt(o.scene, GAME_W / 2, y + 56, 'CHARGE RING = ATTACK COMING', { depth: D }));
      o.add(txt(o.scene, GAME_W / 2, y + 66, 'RED LINE = LASER! MOVE AWAY', { tint: COLORS.red, depth: D }));
    },
  },
  {
    title: 'ITEMS + SCORING',
    build(o) {
      const rows = [
        ['pick_power', 'POWER', 'WEAPON +1 LEVEL (MAX 4)', COLORS.orange],
        ['pick_heal', 'HEART', 'RESTORES 1 HP (MAX 5)', COLORS.red],
        ['pick_shield', 'SHIELD', 'BLOCKS ONE HIT FOR 8 SEC', COLORS.cyan],
        ['gem', 'GEM', 'POINTS. PULLED TO YOU NEARBY', COLORS.yellow],
      ];
      rows.forEach(([tex, name, a, c], i) => {
        const y = 60 + i * 22;
        o.add(o.scene.add.sprite(24, y + 4, tex, 0).setDepth(D));
        o.add(txt(o.scene, 42, y, name, { ox: 0, tint: c, depth: D }));
        o.add(txt(o.scene, 42, y + 9, a, { ox: 0, depth: D }));
      });
      const lines = [
        ['SCORING', COLORS.orange],
        ['KILL QUICKLY TO BUILD A CHAIN.', COLORS.white],
        ['EVERY 6 CHAIN = +1 MULTIPLIER', COLORS.white],
        ['(UP TO X8). CHAIN ENDS AFTER', COLORS.white],
        ['2 SECONDS WITHOUT A KILL.', COLORS.white],
        ['GETTING HIT: -1 HP, -1 POWER,', COLORS.red],
        ['AND YOUR CHAIN RESETS.', COLORS.red],
        ['5 WAVES, THEN THE BOSS.', COLORS.cyan],
        ['HIGH SCORE IS SAVED.', COLORS.lime],
      ];
      lines.forEach(([t, c], i) => o.add(txt(o.scene, GAME_W / 2, 156 + i * 11, t, { tint: c, depth: D })));
    },
  },
];

/**
 * Paged help screen usable from any scene.
 * Keys: LEFT/RIGHT (A/D) change page, ESC/ENTER/H/BACKSPACE close.
 * Mouse: click the arrows or BACK.
 */
export class HelpOverlay {
  constructor(scene, { onClose, startPage = 0 } = {}) {
    this.scene = scene;
    this.onClose = onClose;
    this.page = startPage;
    this.items = [];
    this.open = true;

    this.shade = scene.add.rectangle(0, 0, GAME_W, GAME_H, 0x05040f, 1).setOrigin(0).setDepth(D - 1).setInteractive();
    this.frame = scene.add.graphics().setDepth(D - 0.5);
    this.frame.lineStyle(1, 0x5ef2ff, 0.8).strokeRect(4.5, 4.5, GAME_W - 9, GAME_H - 9);
    this.frame.lineStyle(1, 0x2a7bff, 0.6).strokeRect(7.5, 7.5, GAME_W - 15, GAME_H - 15);
    this.header = txt(scene, GAME_W / 2, 20, 'HOW TO PLAY', { tint: COLORS.yellow, depth: D });
    this.pageTitle = txt(scene, GAME_W / 2, 38, '', { big: true, tint: COLORS.cyan, depth: D });

    const btn = (x, y, label, cb, tint = COLORS.white) => {
      const t = txt(scene, x, y, label, { tint, depth: D }).setInteractive({ useHandCursor: true });
      t.on('pointerover', () => t.setTint(COLORS.yellow));
      t.on('pointerout', () => t.setTint(tint));
      t.on('pointerdown', (_p, _x, _y, ev) => {
        ev?.stopPropagation?.();
        cb();
      });
      return t;
    };
    this.prev = btn(30, GAME_H - 34, '< PREV', () => this.turn(-1));
    this.next = btn(GAME_W - 30, GAME_H - 34, 'NEXT >', () => this.turn(1));
    this.counter = txt(scene, GAME_W / 2, GAME_H - 34, '', { tint: COLORS.grey, depth: D });
    this.back = btn(GAME_W / 2, GAME_H - 18, 'ESC / ENTER: BACK', () => this.close(), COLORS.lime);

    this.keyHandler = (e) => this.onKey(e);
    scene.input.keyboard.on('keydown', this.keyHandler);
    this.render();
  }

  /** used by page builders */
  add(obj) {
    this.items.push(obj);
    return obj;
  }

  render() {
    this.items.forEach((i) => i.destroy());
    this.items = [];
    const p = PAGES[this.page];
    this.pageTitle.setText(p.title);
    this.counter.setText(`${this.page + 1}/${PAGES.length}`);
    p.build(this);
  }

  turn(dir) {
    this.page = (this.page + dir + PAGES.length) % PAGES.length;
    audio.play('select');
    this.render();
  }

  onKey(e) {
    if (!this.open) return;
    const k = e.code;
    if (k === 'ArrowLeft' || k === 'KeyA') this.turn(-1);
    else if (k === 'ArrowRight' || k === 'KeyD' || k === 'Tab') this.turn(1);
    else if (['Escape', 'Enter', 'KeyH', 'Backspace', 'Space'].includes(k)) this.close();
  }

  close() {
    if (!this.open) return;
    this.open = false;
    this.scene.input.keyboard.off('keydown', this.keyHandler);
    [this.shade, this.frame, this.header, this.pageTitle, this.prev, this.next, this.counter, this.back, ...this.items].forEach(
      (o) => o.destroy(),
    );
    audio.play('select');
    // defer so the closing key/click isn't also handled by the scene underneath
    setTimeout(() => this.onClose?.(), 0);
  }
}
