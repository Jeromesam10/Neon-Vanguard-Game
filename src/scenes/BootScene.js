import Phaser from 'phaser';
import { generateTextures } from '../utils/textures.js';
import { buildFonts } from '../utils/font.js';

/** Generates every texture, font and animation, then hands off to the title. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create() {
    buildFonts(this);
    generateTextures(this);
    this.scene.start('Title');
  }
}
