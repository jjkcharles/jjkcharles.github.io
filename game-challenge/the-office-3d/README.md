# The Office 3D

A first-person 3D narrative puzzle game built with **Babylon.js 9** — the
dream-office remake of the 2D Phaser original in this repo (`src/the-office/`).

## About this game

You are a software engineer who uses too much AI. You fall asleep at your desk
and wake inside a dream-version of your empty office building. A cryptic voice
tells you that you're about to find "something mankind has been seeking for
years."

Explore the 5th and 6th floors in any order, read everything, solve four
puzzles whose clues are scattered through both floors, put their four words in
order on a magnetic whiteboard, then step through to the Server Floor: take
your tokens back from the AI monster and cut its four feeders. Find out what
you were really seeking. (~25 minutes.)

**Controls**
- **WASD / arrows** — move · **Shift** — sprint · mouse — look (click to lock)
- **E** — interact · **H** — hint · **V** — narrator voice · **S** — skip intro
- **Tab / J** — notebook · **Esc / P** — pause & settings
- Server Floor: **Q** think (stun, 10 tokens) · **hold E** at a feeder (15 tokens)
- Debug: open with `?debug` and **B** jumps straight to the boss

**Run locally** (from the repo root):

```sh
npx serve src/the-office-3d
```

## Status

Playable end-to-end (v0.2): cinematic → both floors → four world-bound puzzles
(logic grid, Mastermind terminal, 6F-sourced fridge code, fuse + wire-rotation
panel) → whiteboard word order → token-hunt boss (`js/tokenhunt.js`) → bedroom ending → replay. Floor
plans and the boss word rules are still extracted verbatim from the 2D game
(`js/data/content.js`, `js/data/words.js`); the 3D-only puzzle chain, clues
and hints live in `js/data/story3d.js`. See `docs/games/the-office-3d.md`. All 3D art is procedural (primitives + DynamicTextures,
zero downloaded assets); audio is procedural Web Audio + Web Speech, like the
original.

## Engine & licensing

- Babylon.js 9.38.0, vendored at `assets/vendor/babylon.js` (MIT) — the game
  is fully self-contained and served from relative paths, per the repo's
  Jekyll constraints. Plain ES modules, no build step.
- No third-party art: the office, boss and bedroom are built from primitives
  and canvas-generated textures.
- No media files: ambience, SFX and the narrator voice are generated at
  runtime (Web Audio API / Web Speech API).
