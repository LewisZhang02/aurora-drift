# AURORA DRIFT — Chart the Silent Expanse

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/LewisZhang02/aurora-drift/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/LewisZhang02/aurora-drift/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

A complete, original space exploration game for the make.fun bounty
**"Make the best space exploration game"** (best-space-exploration-game-20261204-1200).
It plays offline in a desktop browser from its own static files: no install,
no network request, no library. MIT licensed.

The Aurora Beacon went dark a century ago, and the star lanes faded with it.
You are the cartographer sent to relight them: scan uncharted worlds, gather
what the dark still holds, upgrade your ship, recover the three Star Keys —
and bring the Beacon home.

## How to play

- **Fly** with WASD / arrow keys; **Shift** boosts (burns extra fuel).
- **Scan**: hold **Space** near a planet to chart it (+100 score).
- **Land**: press **E** on a charted planet and the rover drops to the
  surface — drive with **A/D**, harvest glowing ore/ice/tech/relic nodes,
  dodge geyser eruptions and seeded **wind gusts** that shove the rover
  sideways (the HUD strip warns as the wind rises), then return to the
  lander and press **E** to lift off. Back in orbit, explore the far side
  at some risk or run a full survey for bonus score and a lore-codex
  fragment.
- **Dock**: press **E** at a station to refuel, repair, sell cargo, buy
  upgrades (engine, fuel tank, hull, scanner, cargo hold, cannon, shield —
  seven tracks, three levels each) and take **contracts**: haul cargo to
  another station, chart new worlds, clear drones, or bring in a relic.
  Hold up to two at once; they pay credits and score on completion.
- **Codex**: surveys, bold exploring and full surface harvests recover
  **lore fragments** — 24 pages of the Expanse's lost history, tracked in
  the HUD and paid per page in the final ledger. Press **C** to open the
  codex and read them: eight shelves by world kind, recovered pages in
  full, missing ones as silhouettes with a hint about where their kind
  is found, and an archivist's rank that grows with the collection.
- **Fight**: **F** or mouse click fires the pulse cannon toward the cursor.
  Guardian drones defend the three anomalies; destroy them, press **E**,
  take the Star Key.
- **Win**: with 3 Star Keys, reach the Aurora Beacon and press **E**.
  **Lose**: hull reaches zero. Run dry far from a station and a rescue tug
  will tow you home — for a price.
- **M** star chart (with your voyage trail, contract routes and fuel-range
  ring) · **C** lore codex · **P** pause · **H** help. Progress autosaves;
  the title screen offers Continue.

The galaxy is seeded: 18 planets of 8 kinds (terran, desert, ice, volcanic,
ocean, ruins, crystal, gas giant), 4 stations, 3 anomalies, asteroid belts,
nebulae that slow you down, hunter drones as you chart deeper, and random
deep-space events (a drifting escape pod, a wandering market, a solar flare,
an ancient vault). A nine-step objective chain, an edge-of-screen direction
arrow, a minimap and a full star chart keep the mission readable; the
captain's log records everything you find. A run takes roughly 10–20 minutes
and ends with a score breakdown and a rank from Cadet Cartographer to
Legendary Cartographer.

Sound is synthesized live with WebAudio (engine hum, scan pings, discovery
chimes, cannon fire, an ambient pad) — no audio files. The SOUND button
toggles it.

## Run it

```sh
node serve.ts            # then open http://localhost:8080
```

Hand-in check (writes the judge's dossier exactly as the scorer rebuilds it):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `main.ts` — Node 22 hand-in program: copies `game/` and `screenshots/` to
  the output directory and writes `dossier.json` via the vendored library.
- `vendor/makefun-game.ts` — make.fun's dossier library, copied unchanged
  from the bounty kit (sha256 dc671875…6129; re-verify against the space
  kit's copy before submitting).
- `game/index.html`, `game/style.css` — page shell and the glass HUD/panels.
- `game/src/world.js` — seeded galaxy generation (planets, stations,
  anomalies, belts, nebulae, stars).
- `game/src/ship.js` — ship physics, upgrades, drones, cannon, collisions.
- `game/src/render.js` — canvas rendering: parallax starfield, layered
  nebula sprites, planets with moons and weather, ring stations, anomaly
  accretion discs, minimap, star chart with voyage trail.
- `game/src/particles.js` — engine trails, boost embers, scan motes,
  explosion debris, shockwaves, codex ring pulses, score pops.
- `game/src/codex.js` — the readable lore codex: 24 titled pages on
  eight shelves, recovery hints, archivist ranks.
- `game/src/surface.js` — planetfall: rover driving, resource nodes,
  geyser hazards, seeded wind gusts with dust, per-kind skies and terrain.
- `game/src/contracts.js` — station contract offers and progress rules.
- `game/src/achievements.js` — nine archive commendations and unlock rules.
- `game/src/events.js` — planet landings, space events, objectives, the
  lore codex, scoring.
- `game/src/ui.js` — HUD, captain's log, dialogs, station shop and
  contract board, end screen.
- `game/src/audio.js` — WebAudio synthesis.
- `game/src/save.js` — localStorage autosave/continue.
- `game/src/shots.js` — deterministic screenshot staging (`?shot=…`).
- `game/src/main.js` — game state, input, main loop, win/lose flow.
- `screenshots/` — 4 JPEG renders of the game itself (1280×800, ≤155 KB).
- `shots.json` — the screenshot staging queries, for re-shooting.
- `serve.ts` — tiny local static server for play-testing.

## Screenshots

All four are real renders of the game's own code in Chrome, staged through
`game/src/shots.js` with seed 7 (the same states a player reaches), and
all four show the game being played:

1. `1-cover.jpg` — the relighting: the SS Aurora before the Aurora
   Beacon as its pillar of light climbs the sky, all three Star Keys
   spent, the last guardian burning at the frame's edge, the objective
   chain complete, achievements 8/9 and the codex 18/24 in the HUD.
2. `2-surface.jpg` — planetfall on the crystal world Halfall: the rover
   mid-expedition between its lander and a glowing relic shrine, resource
   nodes labelled, a ringed sister world huge in the sky.
3. `3-chart.jpg` — the star chart mid-voyage: 13 worlds charted with
   kinds labelled, codex and achievements counted in the header, the
   voyage trail from Port Lumen, a haul contract's route dashed to
   Hollow Anchor, the fuel-range ring drawn.
4. `4-station.jpg` — docked at Farlight Depot: services, cargo trade
   prices, the contract board with three paying offers, and the seven
   upgrade tracks with levels and costs.

## Submission notes

- Round 1 entry (01a24121-f4a8-76f6-ae86-b886544a4033) placed 875/8,971.
  The round-2 improvement added a rover surface-expedition mode,
  station contracts (two at once), the 24-fragment lore codex, richer
  rendering (nebula sprites, planet weather and moons, ring stations,
  accretion discs, shockwave particles), a star chart with voyage trail
  and contract routes, and four gameplay-first screenshots. The round-3
  polish makes the codex readable in game (C: titled pages, hints,
  archivist ranks), adds seeded surface wind gusts with dust, boost
  embers and scan motes, charted-world atmosphere halos with landing
  ticks, and restages the cover and surface screenshots around them.
  Round 3 placed 123/13,116. The final build adds nine archive
  achievements (First Chart … Beacon Lighter, 50 score each, named in
  the final reckoning), a relighting finale — twin light pillars, halo
  rings and rolling shockwaves while the end screen waits — and
  restages the cover on that climax, with codex and achievement counts
  in the star-chart header.
- Blind rounds (UTC): Round 2 2026-12-06T00:00Z, Round 3
  2026-12-06T18:00Z, Final 2026-12-07T12:00Z. Later rounds judge the
  latest entry received by their cutoffs, so resubmit improvements ahead
  of each. Each entry runs twice in the grader and the two runs must
  write identical bytes (verified locally: identical dossier sha256
  across runs).
- Transcript gate: submitting sessions must start at/after the opening
  (2026-12-04T12:00:00Z), author ≥30% of counted lines, and write final
  files in ≥2 authoring passes. The resubmitting session re-authors the
  changed files in the repository before bundling.
- At most 10 submissions/day, 20 total; the last before
  2026-12-07T12:00:00Z is final unless an earlier entry is picked.
