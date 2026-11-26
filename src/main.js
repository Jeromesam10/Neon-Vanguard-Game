import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene.js';
import { TitleScene } from './scenes/TitleScene.js';
import { GameScene } from './scenes/GameScene.js';
import { GameOverScene } from './scenes/GameOverScene.js';
import { audio } from './utils/audio.js';
import { GAME_W, GAME_H } from './utils/constants.js';

const config = {
  type: Phaser.AUTO,
  parent: 'game',
  width: GAME_W,
  height: GAME_H,
  backgroundColor: '#05040f',
  pixelArt: true,
  roundPixels: true,
  antialias: false,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  physics: {
    default: 'arcade',
    arcade: { debug: false },
  },
  // All sound is produced by our own Web Audio synth (utils/audio.js).
  audio: { noAudio: true },
  banner: false,
  scene: [BootScene, TitleScene, GameScene, GameOverScene],
};

const game = new Phaser.Game(config);

// Browsers only allow audio after a user gesture: unlock on first input.
const unlock = () => audio.unlock();
window.addEventListener('pointerdown', unlock);
window.addEventListener('keydown', (e) => {
  unlock();
  if (e.code === 'KeyM' && !e.repeat) {
    const muted = audio.toggleMute();
    game.events.emit('mute-changed', muted);
  }
});

// Handy for debugging from the console.
window.__NEON_VANGUARD__ = game;
