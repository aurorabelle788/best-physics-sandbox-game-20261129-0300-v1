# Tinker Yard — Physics Sandbox

[![make.fun bounty](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![make.fun rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/aurorabelle788/best-physics-sandbox-game-20261129-0300-v1/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![make.fun reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/aurorabelle788/best-physics-sandbox-game-20261129-0300-v1/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

An original 2D physics sandbox game for the [make.fun bounty "Make the best physics sandbox game"](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300). Build contraptions from planks, crates, balls, motor wheels, ropes and springs in a dusk-lit yard, then watch your hand-rolled physics engine drop them, swing them and snap them apart.

## Play

Serve `game/` with any static server and open `game/index.html` in a desktop browser — no network, no build step, no install:

```sh
node serve.ts   # serves game/ on http://localhost:8080
```

## The game

- **Build** with a toolbar of nine tools: planks and crates weld to whatever they overlap, motor wheels axle themselves to the body they touch, ropes and springs are dragged from one body to another, and a wrecking ball hangs from the crane.
- **Three challenges, plus free play:** bridge the pit and roll the golden cargo to the flag; bolt wheels onto a crate and drive the rover up the ramp to the beacon; swing the wrecking ball and knock the golden crown off its tower. Stars for fewer parts or less time.
- **A hand-rolled physics engine** (`game/src/physics.js`): circles and oriented boxes, SAT collisions, sequential-impulse contacts with friction and restitution, and rope / spring / weld / motor-axle joints. Welds snap under hard hits, with sparks, dust, screen shake and a synthesized thud.
- **Feel:** grid-snapped placement, rotate with Q/E, drag any body with the mouse, undo with Ctrl+Z, pause with Space, drive wheels with A/D. All sound is synthesized in code with WebAudio — no audio files.
- **Deterministic screenshots:** `?shot=build|collapse|flight|win&seed=1` stages a real scene and plays the real rules forward a fixed number of steps, so every screenshot is a reproducible render of the game's own code.

## Layout

- `main.ts` — the hand-in program (Node 22, standard library only): copies `game/` and `screenshots/` to `/output` and writes `dossier.json` with the vendored make.fun library.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
- `game/` — the playable game: `index.html` plus `src/` modules, one clear job each (`config`, `random`, `physics`, `world`, `parts`, `challenges`, `render`, `input`, `audio`, `shots`, `main`).
- `screenshots/` — four real renders of the game in headless Chromium.

## License

MIT — see [LICENSE](LICENSE).
