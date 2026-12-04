# AURORA DRIFT — Chart the Silent Expanse

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/LewisZhang02/aurora-drift/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/LewisZhang02/aurora-drift/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

Entered in the make.fun bounty ["Make the best space exploration
game"](https://make.fun/bounty/best-space-exploration-game-20261204-1200).

A complete, original space exploration game built for the make.fun bounty
"Make the best space exploration game". It plays offline in a desktop
browser from its own static files: no install, no network request, no
library. MIT licensed.

The Aurora Beacon went dark a century ago, and the star lanes faded with
it. You are the cartographer sent to relight them: scan uncharted worlds,
gather what the dark still holds, upgrade your ship, recover the three
Star Keys — and bring the Beacon home.

## How to play

- **Fly** with WASD / arrow keys; **Shift** boosts (burns extra fuel).
- **Scan**: hold **Space** near a planet to chart it (+100 score).
- **Land**: press **E** on a charted planet — gather ore/ice/tech, explore
  the far side at some risk, or run a full survey for bonus score.
- **Dock**: press **E** at a station to refuel, repair, sell cargo and buy
  upgrades (engine, fuel tank, hull, scanner, cargo hold, cannon, shield —
  seven tracks, three levels each).
- **Fight**: **F** or mouse click fires the pulse cannon toward the cursor.
  Guardian drones defend the three anomalies; destroy them, press **E**,
  take the Star Key.
- **Win**: with 3 Star Keys, reach the Aurora Beacon and press **E**.
  **Lose**: hull reaches zero. Run dry far from a station and a rescue tug
  will tow you home — for a price.
- **M** star chart · **P** pause · **H** help. Progress autosaves; the
  title screen offers Continue.

The galaxy is seeded: 18 planets of 8 kinds (terran, desert, ice,
volcanic, ocean, ruins, crystal, gas giant), 4 stations, 3 anomalies,
asteroid belts, nebulae that slow you down, and random deep-space events
(a drifting escape pod, a wandering market, a solar flare, an ancient
vault). A nine-step objective chain, an edge-of-screen direction arrow, a
minimap and a full star chart keep the mission readable; the captain's
log records everything you find. A run takes roughly 10–20 minutes and
ends with a score breakdown and a rank from Cadet Cartographer to
Legendary Cartographer.

Sound is synthesized live with WebAudio (engine hum, scan pings,
discovery chimes, cannon fire, an ambient pad) — no audio files. The
SOUND button toggles it.

## Run it

```sh
node serve.ts            # then open http://localhost:8080
```

Hand-in check (writes the judge's dossier exactly as the scorer rebuilds
it):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `main.ts` — Node 22 hand-in program: copies `game/` and `screenshots/`
  to the output directory and writes `dossier.json` via the vendored
  library.
- `vendor/makefun-game.ts` — make.fun's dossier library, copied unchanged
  from the bounty kit (sha256 dc671875…6129).
- `game/index.html`, `game/style.css` — page shell and the glass
  HUD/panels.
- `game/src/world.js` — seeded galaxy generation (planets, stations,
  anomalies, belts, nebulae, stars).
- `game/src/ship.js` — ship physics, upgrades, drones, cannon,
  collisions.
- `game/src/render.js` — canvas rendering: parallax starfield, glowing
  planets, stations, anomalies, particles, minimap, star chart.
- `game/src/events.js` — planet landings, space events, objectives,
  scoring.
- `game/src/ui.js` — HUD, captain's log, dialogs, station shop, end
  screen.
- `game/src/audio.js` — WebAudio synthesis.
- `game/src/save.js` — localStorage autosave/continue.
- `game/src/shots.js` — deterministic screenshot staging (`?shot=…`).
- `game/src/main.js` — game state, input, main loop, win/lose flow.
- `screenshots/` — 4 JPEG renders of the game itself (1280×800).
- `shots.json` — the screenshot staging queries, for re-shooting.
- `serve.ts` — tiny local static server for play-testing.

## Screenshots

All four are real renders of the game's own code in Chrome, staged
through `game/src/shots.js` with seed 7 (the same states a player
reaches):

1. `1-cover.jpg` — mid-voyage: scanning a ringed world, drones closing
   in, full resource HUD, objective list, cargo manifest and captain's
   log on screen.
2. `2-title.jpg` — title screen with the story and the four-step how-to
   (Explore / Gather / Upgrade / Relight).
3. `3-station.jpg` — docked at Farlight Depot: refuel/repair, cargo
   trade prices and the seven upgrade tracks with levels and costs.
4. `4-victory.jpg` — mission complete: score breakdown (worlds, bonuses,
   drones, keys, relics, credits, hull, Beacon) and the final rank.
