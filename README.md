# NEON VANGUARD

A retro vertical arcade shooter built with Phaser 3 + Vite. It loads no image or audio files:
every sprite, font, background and sound is generated at runtime.

## Run

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # static build in dist/
```

## Controls

| Action | Keys |
| --- | --- |
| Move | WASD / Arrow keys |
| Fire (hold) | Space / Z |
| Dash (i-frames) | X / Shift |
| Pause menu (Resume / Help / Restart / Quit) | P / Esc, or click the II button |
| Mute | M |
| Restart | R / Enter on the Game Over screen |
| Help (title screen) | H |
| **Debug: jump to boss** | **B** |

## Features

- 5 escalating waves, 4 enemy types, power-ups, and a 3-phase boss with telegraphed attacks
- Hit-stop, screen shake, particles, score popups, invincibility frames, dash after-images
- Chain combos with up to an x8 multiplier; high score saved in localStorage
- Pause menu, in-game help, and auto-pause when the window loses focus

## Structure

```
index.html
src/main.js                 Phaser config, global mute key
src/scenes/BootScene.js     builds textures, fonts, animations
src/scenes/TitleScene.js    title + attract-mode preview
src/scenes/GameScene.js     gameplay, HUD, juice, waves, scoring
src/scenes/GameOverScene.js game over / victory, high score
src/game/enemies.js         Dart, Gunner, Brute, Kamikaze behaviours
src/game/waves.js           5 escalating waves
src/game/boss.js            OVERMIND boss: 3 phases, telegraphed attacks
src/utils/textures.js       procedural pixel art (grids + per-pixel fns)
src/utils/font.js           5x5 pixel font → RetroFont
src/utils/audio.js          Web Audio chiptune SFX + music loop
src/utils/background.js     3-layer parallax starfield
src/ui/HelpOverlay.js       paged help: controls, enemies, items + scoring
src/utils/storage.js        localStorage high score
```
