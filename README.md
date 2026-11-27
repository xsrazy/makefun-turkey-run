# Turkey Run — Thanksgiving Escape

[![make.fun · turkey-run-game-01](https://make.fun/badge/turkey-run-game-01.svg)](https://make.fun/bounty/turkey-run-game-01?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)
[![rank](https://make.fun/badge/turkey-run-game-01/xsrazy/makefun-turkey-run/rank.svg)](https://make.fun/bounty/turkey-run-game-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)
[![reward](https://make.fun/badge/turkey-run-game-01/xsrazy/makefun-turkey-run/reward.svg)](https://make.fun/bounty/turkey-run-game-01?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)

A make.fun entry for **turkey-run-game-01** — *"Make the best turkey escape game"* ($250 prize pool, 20 places, 1st $50).

## What it is

A complete side-scrolling turkey escape game that runs offline in a desktop browser from static files. Thanksgiving is coming and you are the main course: outrun the farmer, leap the hay bales, the fences and the glowing oven, dodge the falling carving knives, and grab corn, golden feathers and pumpkins on the way to freedom.

- A title screen, a run in play with a HUD (score, distance, corn, lives, level), and end screens for caught or escaped, with restart.
- A farmer who chases, searches and corners the turkey, with dangers and stages that grow harder from the farmyard to the kitchen.
- Original art, sounds and music, drawn and synthesized in code. No libraries, no network requests.
- Deterministic screenshot scenes (`game/src/shots.js`): the same seed always gives the same frame.

## How to play

- Move: A / D or arrow keys, or steer with the mouse.
- Jump: Space, Up, or click. Dash: Shift. Pause: P. Mute: M.
- Reach 1,200 m and you are free. Get caught and you are dinner.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080. Or serve `game/` with any static server and open `game/index.html`.

## Screenshots

![Title screen](screenshots/1-start.jpg)
![A run in play](screenshots/2-play.jpg)
![Golden feather](screenshots/3-power.jpg)
![Caught for dinner](screenshots/4-end.jpg)

## The entry

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json` with `buildDossier` from `vendor/makefun-game.ts`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/` — the playable game: `index.html` plus ES modules under `game/src/` (one clear job each: config, world, render, input, audio, random, shots).
- `screenshots/` — four real renders of the game's own code.
- `main.ts` — the hand-in program. `serve.ts` — a tiny static server for local play.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
