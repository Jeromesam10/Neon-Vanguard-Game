import { GAME_W, GAME_H, DEPTH } from './constants.js';

/** Three-layer parallax starfield built from the procedural tile textures. */
export function createStarfield(scene) {
  const nebula = scene.add.tileSprite(0, 0, GAME_W, GAME_H, 'nebula').setOrigin(0).setDepth(DEPTH.BG);
  const far = scene.add.tileSprite(0, 0, GAME_W, GAME_H, 'stars_far').setOrigin(0).setDepth(DEPTH.BG + 1);
  const near = scene.add.tileSprite(0, 0, GAME_W, GAME_H, 'stars_near').setOrigin(0).setDepth(DEPTH.BG + 2);
  let y = 0;
  return {
    /** dt in seconds; speed multiplier; px = horizontal parallax (-1..1) */
    update(dt, speed = 1, px = 0) {
      y += dt * 60 * speed;
      nebula.tilePositionY = -y * 0.12;
      far.tilePositionY = -y * 0.35;
      near.tilePositionY = -y * 1.0;
      nebula.tilePositionX = px * 3;
      far.tilePositionX = px * 6;
      near.tilePositionX = px * 12;
    },
  };
}
