// main.js — conductor of Aurora Drift.
// Owns the game state and the frame loop, and wires together the
// simulation (ship.js), the painting (render.js), the narration
// (events.js), the panels (ui.js), sound (audio.js) and saving
// (save.js). Modes: title, playing, dialog, station, chart,
// pause, help, end. The second voyage conducts more instruments:
// station contracts advance on charts, sales and kills; difficulty
// scales drone fire and the final ledger; the title screen rolls a
// fresh Expanse seed on demand; and touch captains fly with a stick
// and three buttons where keyboard captains use WASD and Space.

import { generateGalaxy, nearestSites, makeRng } from './world.js';
import {
  newShip, shipStats, stepShip, stepDrones, stepBullets, fireCannon,
  damageShip, spawnDrones, UPGRADES, droneLabel,
} from './ship.js';
import { makeCamera, followCamera, drawFrame, drawStarChart, makeParticles, burst } from './render.js';
import {
  planetLanding, SPACE_EVENTS, currentObjective, objectiveTarget, finalScore,
  stationPrice, DIFFICULTIES, difficultyOf, makeContractBoard, advanceContracts,
  acceptContract, refreshContracts,
} from './events.js';
import {
  show, hide, showHud, updateHud, addLog, toast, banner, announce,
  openDialog, closeDialog, renderStation, renderEnd,
} from './ui.js';
import { initAudio, sfx, setEngineLevel, setAudioEnabled, audioEnabled } from './audio.js';
import { saveGame, loadSave, clearSave, applySave } from './save.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const SEED = Number(params.get('seed') || 20261204);

let game = null;
let mode = 'title';
let chosenDifficulty = 'cartographer';
let nextSeed = SEED;
const heldKeys = new Set();
const mouse = { x: 0, y: 0, down: false };
// Touch flight: stick vector plus held SCAN/FIRE flags, merged into
// the same input the keyboard produces so simulation never branches.
const touch = { active: false, ax: 0, ay: 0, scan: false, fire: false };
let lastFrameAt = performance.now();
let eventTimer = 55;
let hunterTimer = 100;
let saveTimer = 0;
let endTimer = -1;
let lastObjectiveId = null;
let lastEventId = null;
let helpReturn = 'title';

function buildGame(seed) {
  const galaxy = generateGalaxy(seed);
  const ship = newShip(galaxy.home);
  const cam = makeCamera();
  cam.w = canvas.width;
  cam.h = canvas.height;
  cam.x = ship.x - cam.w / 2;
  cam.y = ship.y - cam.h / 2;
  const rng = makeRng(seed ^ 0x9e3779b9);
  return {
    galaxy,
    ship,
    cam,
    drones: spawnDrones(galaxy),
    bullets: [],
    particles: makeParticles(),
    time: 0,
    chartedCount: 0,
    soldOnce: false,
    log: [],
    nearest: null,
    dockedAt: null,
    frozenCamera: false,
    finished: false,
    won: false,
    difficulty: chosenDifficulty,
    codex: [],
    contracts: makeContractBoard(rng, 1, 0),
    contractsDone: 0,
    contractSerial: 3,
    rng,
  };
}

function resizeCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  if (game) {
    game.cam.w = canvas.width;
    game.cam.h = canvas.height;
  }
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// Score as the HUD shows it: exploration points plus the tallies.
function totalScore(g) {
  return g.ship.score + g.chartedCount * 100 + g.ship.kills * 60 + g.ship.keys * 300;
}

function startRun(seed, save) {
  game = buildGame(seed);
  if (save) {
    applySave(game, save);
  } else {
    game.ship.credits = difficultyOf(game).startCredits;
  }
  hide('screen-title');
  hide('screen-how');
  hide('screen-end');
  hide('screen-pause');
  showHud(true);
  mode = 'playing';
  eventTimer = 55;
  hunterTimer = 110;
  endTimer = -1;
  lastObjectiveId = null;
  if (save) {
    addLog(game, 'Voyage resumed. The stars kept our place.', 'good');
  } else {
    addLog(game, 'Left <b>Port Lumen</b>. The Expanse is dark, but the charts are ours to draw.', '');
    addLog(game, 'Mission: chart worlds, recover <b>3 Star Keys</b>, light the <b>Aurora Beacon</b>.', 'gold');
    if (!SHOT) banner('CHART THE SILENT EXPANSE', 2800);
  }
  updateHud(game);
  announce('Mission started. Scan your first planet by holding Space nearby.');
}

function endRun(won, reason) {
  if (game.finished && mode === 'end') return;
  game.finished = true;
  game.won = won;
  mode = 'end';
  clearSave();
  renderEnd(won, finalScore(game, won), reason);
  show('screen-end');
  sfx(won ? 'win' : 'lose');
  announce(won ? 'Mission complete. The Beacon burns again.' : 'Mission lost.');
}

// One deed, checked against every open contract. Completions pay
// at once and refill the board, so the next dock always has work.
function deed(kind) {
  const completed = advanceContracts(game, kind);
  for (const contract of completed) {
    addLog(game, '<b>Contract complete:</b> ' + contract.title + ' — +' + contract.pay + ' credits, +' + contract.score + ' score.', 'gold');
    toast('Contract complete! +' + contract.pay + ' credits', 3200);
    sfx('contract');
  }
  if (completed.length) refreshContracts(game);
}

// Apply hull damage with its feedback: sparks, sound, log, alarm,
// and the slow fuse to the defeat screen when the hull gives out.
// Difficulty scales every incoming hit before the shield sees it.
function hurt(amount, source) {
  const ship = game.ship;
  const hullBefore = ship.hull;
  const scaled = Math.max(1, Math.round(amount * difficultyOf(game).dmgMul));
  const died = damageShip(ship, amount > 0 ? scaled : 0);
  burst(game.particles, ship.x, ship.y, '#ff6b7a', 10, 120, 0.6, 3);
  sfx('hit');
  if (ship.hull < hullBefore) {
    addLog(game, 'Hull hit by ' + source + ' (-' + Math.round(hullBefore - ship.hull) + '). Hull ' + Math.round(ship.hull) + '.', 'bad');
  }
  if (ship.hull <= 25 && !died) sfx('alarm');
  if (died) {
    burst(game.particles, ship.x, ship.y, '#ffb35c', 70, 220, 1.4, 4);
    sfx('explosion');
    endTimer = 1.5;
    game.loseReason = 'The SS Aurora broke apart under ' + source + ' fire. The charts you drew survive in the archive — the next cartographer will start from your stars.';
  }
}

// Holding Space (or the touch SCAN button) sweeps the nearest
// uncharted world inside scan range.
function scanStep(dt) {
  const ship = game.ship;
  if (!heldKeys.has(' ') && !touch.scan) return;
  const stats = shipStats(ship);
  let target = null;
  let targetDist = Infinity;
  for (const planet of game.galaxy.planets) {
    if (planet.charted) continue;
    const dist = Math.hypot(planet.x - ship.x, planet.y - ship.y);
    if (dist < stats.scanRange + planet.r && dist < targetDist) {
      target = planet;
      targetDist = dist;
    }
  }
  if (!target) return;
  target.scan = Math.min(1, target.scan + stats.scanRate * dt);
  if (Math.random() < dt * 6) burst(game.particles, target.x, target.y, '#5ee7ff', 2, 60, 0.7, 2.4);
  if (target.scan >= 1) {
    target.charted = true;
    game.chartedCount++;
    burst(game.particles, target.x, target.y, '#7bed9f', 34, 130, 1.2, 3.2);
    sfx('charted');
    banner('WORLD CHARTED: ' + target.name.toUpperCase(), 2400);
    addLog(game, 'Charted <b>' + target.name + '</b> (' + game.chartedCount + '/18). +100 score. Press E nearby to land.', 'good');
    announce(target.name + ' charted.');
    deed('chart');
  } else if (Math.random() < dt * 0.8) {
    sfx('scan');
  }
}

function brakeShip() {
  game.ship.vx *= 0.2;
  game.ship.vy *= 0.2;
  game.ship.thrusting = false;
  game.ship.boosting = false;
  setEngineLevel(0.05);
}

// The E key: land, dock, claim a key, or wake the Beacon.
function interact() {
  const near = game.nearest;
  if (!near || mode !== 'playing') return;
  if (near.kind === 'planet' && near.d < near.ref.r + 110) {
    if (!near.ref.charted) {
      toast('Uncharted — hold SPACE to scan ' + near.ref.name + ' first.');
      return;
    }
    openLanding(near.ref);
  } else if (near.kind === 'station' && near.d < 130) {
    dockAt(near.ref);
  } else if (near.kind === 'anomaly' && near.d < 150) {
    enterAnomaly(near.ref);
  } else if (near.kind === 'beacon' && near.d < 150) {
    touchBeacon();
  }
}

function openLanding(planet) {
  mode = 'dialog';
  brakeShip();
  openDialog(planetLanding(planet), (choice) => {
    const codexBefore = game.codex.length;
    const text = choice.outcome(game.ship, game.rng, game);
    planet.visited++;
    game.ship.landings++;
    closeDialog();
    mode = 'playing';
    addLog(game, '<b>' + planet.name + '</b>: ' + text, choice.id === 'leave' ? '' : 'good');
    toast(text, 3400);
    sfx(game.codex.length > codexBefore ? 'lore' : choice.id === 'leave' ? 'click' : 'pickup');
    if (game.ship.hull <= 0) hurt(0, 'the expedition');
    saveGame(game);
  });
}

function dockAt(station) {
  mode = 'station';
  game.dockedAt = station;
  brakeShip();
  sfx('dock');
  addLog(game, 'Docked at <b>' + station.name + '</b>.', '');
  renderStation(game, station, stationAction);
  show('screen-station');
}

// One dock transaction, then the shop repaints with fresh numbers.
function stationAction(act) {
  const ship = game.ship;
  const stats = shipStats(ship);
  if (act === 'refuel') {
    const need = Math.ceil(stats.maxFuel - ship.fuel);
    const pay = Math.min(need, ship.credits);
    ship.credits -= pay;
    ship.fuel += pay;
    sfx('credits');
    addLog(game, 'Refuelled +' + pay + ' at ' + game.dockedAt.name + '.', '');
  } else if (act === 'repair') {
    const need = Math.ceil(stats.maxHull - ship.hull);
    const pay = Math.min(need * 2, ship.credits);
    ship.credits -= pay;
    ship.hull += Math.floor(pay / 2);
    sfx('credits');
    addLog(game, 'Hull repaired to ' + Math.round(ship.hull) + '.', 'good');
  } else if (act.startsWith('sell-')) {
    const kind = act.slice(5);
    const units = ship.cargo[kind];
    const unit = stationPrice(game.dockedAt, kind);
    const gain = units * unit;
    ship.credits += gain;
    ship.cargo[kind] = 0;
    game.soldOnce = true;
    sfx('credits');
    addLog(game, 'Sold ' + units + ' ' + kind + ' at ' + unit + ' cr for ' + gain + ' credits.', 'gold');
    for (let i = 0; i < units; i++) deed('sell:' + kind);
  } else if (act.startsWith('contract-')) {
    const verdict = acceptContract(game, act.slice('contract-'.length));
    toast(verdict, 3200);
    addLog(game, verdict, 'gold');
    sfx('click');
  } else if (act.startsWith('buy-')) {
    const key = act.slice(4);
    const level = ship.upgrades[key];
    const cost = UPGRADES[key].costs[level];
    if (ship.credits >= cost && level < 3) {
      ship.credits -= cost;
      ship.upgrades[key]++;
      if (key === 'shield') ship.shield = shipStats(ship).maxShield;
      if (key === 'tank') ship.fuel += 45;
      if (key === 'hull') ship.hull += 35;
      sfx('upgrade');
      addLog(game, '<b>' + UPGRADES[key].label + '</b> upgraded to Mk ' + (level + 1) + '.', 'good');
      toast(UPGRADES[key].label + ' Mk ' + (level + 1) + ' installed!');
    }
  }
  renderStation(game, game.dockedAt, stationAction);
  updateHud(game);
  saveGame(game);
}

function enterAnomaly(anomaly) {
  const ship = game.ship;
  if (anomaly.keyTaken) {
    toast(anomaly.name + ' is quiet now. Its key is already yours.');
    return;
  }
  const guards = game.drones.filter((drone) => drone.homeAnomaly === anomaly.id && drone.alive);
  if (guards.length > 0) {
    const warden = guards.find((drone) => drone.kind === 'warden');
    toast(guards.length + ' guardian drone(s) defend ' + anomaly.name + ' — destroy them with F / click!' +
      (warden ? ' The WARDEN holds the centre: burst fire, thick hull.' : ''), 3600);
    sfx(warden ? 'warden' : 'alarm');
    return;
  }
  anomaly.keyTaken = true;
  ship.keys++;
  burst(game.particles, anomaly.x, anomaly.y, '#c39bff', 46, 160, 1.4, 3.4);
  sfx('key');
  banner('STAR KEY RECOVERED (' + ship.keys + '/3)', 3200);
  addLog(game, '<b>STAR KEY recovered</b> from ' + anomaly.name + '! (' + ship.keys + '/3)', 'gold');
  announce('Star Key recovered. ' + ship.keys + ' of 3.');
  saveGame(game);
}

function touchBeacon() {
  const ship = game.ship;
  if (ship.keys < 3) {
    toast('The Beacon is cold. It needs 3 Star Keys — you carry ' + ship.keys + '.', 3200);
    addLog(game, 'Touched the Beacon with ' + ship.keys + '/3 keys. It hums, but will not wake.', '');
    return;
  }
  game.galaxy.beacon.lit = true;
  burst(game.particles, game.galaxy.beacon.x, game.galaxy.beacon.y, '#ffffff', 80, 240, 1.8, 3.6);
  burst(game.particles, game.galaxy.beacon.x, game.galaxy.beacon.y, '#5ee7ff', 50, 150, 1.5, 3);
  banner('THE AURORA BEACON BURNS AGAIN', 4000);
  addLog(game, '<b>THE AURORA BEACON BURNS AGAIN.</b> The lanes are lit.', 'gold');
  endTimer = 2.2;
  game.wonPending = true;
}

// A random encounter interrupts the cruise; never the same one twice
// in a row.
function fireSpaceEvent() {
  const pool = SPACE_EVENTS.filter((event) => event.id !== lastEventId);
  const event = pool[Math.floor(game.rng() * pool.length)];
  lastEventId = event.id;
  mode = 'dialog';
  brakeShip();
  sfx('scan');
  openDialog(event, (choice) => {
    const text = choice.outcome(game.ship, game.rng, game);
    closeDialog();
    mode = 'playing';
    addLog(game, '<b>' + event.title + '</b>: ' + text, 'gold');
    toast(text, 3600);
    sfx('pickup');
    saveGame(game);
  });
}

// Dry tanks far from help: the rescue tug answers, for a price.
function rescueCheck() {
  const ship = game.ship;
  if (ship.fuel > 0 || mode !== 'playing' || ship.dead) return;
  const speed = Math.hypot(ship.vx, ship.vy);
  const stationDist = Math.min(...game.galaxy.stations.map((s) => Math.hypot(s.x - ship.x, s.y - ship.y)));
  if (speed > 25 || stationDist < 260) return;
  mode = 'dialog';
  sfx('alarm');
  openDialog({
    kicker: 'EMERGENCY',
    title: 'Stranded in the Dark',
    body: 'The tanks are dry and the nearest station is far beyond drifting range. A rescue tug answers your beacon — for a price.',
    choices: [
      {
        id: 'tow',
        label: 'Accept the tow (80 credits)',
        note: 'If you cannot pay, the tug takes cargo instead.',
        outcome: (s) => {
          const paid = Math.min(80, s.credits);
          s.credits -= paid;
          if (paid < 80) {
            s.cargo.ore = 0;
            s.cargo.ice = 0;
          }
          const station = game.galaxy.stations
            .slice()
            .sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y))[0];
          s.x = station.x + 90;
          s.y = station.y;
          s.vx = 0;
          s.vy = 0;
          s.fuel = 35;
          return 'The tug hauls you to ' + station.name + ' with 35 fuel aboard. Expensive lesson: watch the gauge.';
        },
      },
    ],
  }, (choice) => {
    const text = choice.outcome(game.ship, game.rng);
    closeDialog();
    mode = 'playing';
    addLog(game, text, 'bad');
    toast(text, 3600);
    saveGame(game);
  });
}

// Once the chart deepens, lone hunters start shadowing the ship.
// Difficulty sets how early they come; deep charts draw tougher ones.
function hunterCheck(dt) {
  hunterTimer -= dt;
  if (hunterTimer > 0 || game.chartedCount < difficultyOf(game).hunterAt) return;
  hunterTimer = 95 + game.rng() * 40;
  const huntersAlive = game.drones.filter((drone) => drone.alive && !drone.homeAnomaly).length;
  if (huntersAlive >= 2) return;
  const ship = game.ship;
  const angle = game.rng() * Math.PI * 2;
  const hp = game.chartedCount >= 12 ? 6 : 4;
  game.drones.push({
    id: 1000 + Math.floor(game.rng() * 100000),
    kind: 'guardian',
    homeAnomaly: null,
    x: ship.x + Math.cos(angle) * 520,
    y: ship.y + Math.sin(angle) * 520,
    vx: 0,
    vy: 0,
    hp,
    maxHp: hp,
    angle: 0,
    fireTimer: 1.4,
    strafeDir: 1,
    alive: true,
  });
  addLog(game, 'A hunter drone has picked up our trail. Weapons free (F).', 'bad');
  toast('Hunter drone inbound!', 2400);
  sfx('alarm');
}

function objectiveCheck() {
  const objective = currentObjective(game);
  const id = objective ? objective.id : 'done';
  if (lastObjectiveId && id !== lastObjectiveId) {
    toast('Objective complete! Next: ' + (objective ? objective.text : 'the Expanse is yours.'), 3000);
    sfx('charted');
  }
  lastObjectiveId = id;
}

// One simulation tick while flying: input, ship, drones, bolts,
// rocks, scanning, encounters, hunters, saving, and the end fuse.
function stepGame(dt) {
  const ship = game.ship;
  game.time += dt;
  const input = {
    ax: (heldKeys.has('d') || heldKeys.has('arrowright') ? 1 : 0) - (heldKeys.has('a') || heldKeys.has('arrowleft') ? 1 : 0) + touch.ax,
    ay: (heldKeys.has('s') || heldKeys.has('arrowdown') ? 1 : 0) - (heldKeys.has('w') || heldKeys.has('arrowup') ? 1 : 0) + touch.ay,
    boost: heldKeys.has('shift') || Math.hypot(touch.ax, touch.ay) > 0.92,
    scan: heldKeys.has(' ') || touch.scan,
  };
  const length = Math.hypot(input.ax, input.ay) || 1;
  if (length > 1) {
    input.ax /= length;
    input.ay /= length;
  }

  for (const event of stepShip(ship, input, dt, game.galaxy)) {
    if (event.type === 'damage') hurt(event.amount, event.source);
    if (event.type === 'fuel-empty') {
      addLog(game, 'Fuel exhausted! Drift toward a station or call rescue.', 'bad');
      sfx('alarm');
    }
  }
  setEngineLevel(ship.thrusting ? (ship.boosting ? 1 : 0.55) : 0.12);

  if ((heldKeys.has('f') || mouse.down || touch.fire) && !ship.dead) {
    const aimX = mouse.x + game.cam.x;
    const aimY = mouse.y + game.cam.y;
    if (fireCannon(ship, aimX, aimY, game.bullets)) sfx('fire');
  }
  for (const event of stepDrones(game.drones, ship, dt, game.bullets)) {
    if (event.type === 'damage') hurt(event.amount, event.source);
  }
  for (const event of stepBullets(game.bullets, ship, game.drones, dt)) {
    if (event.type === 'damage') hurt(event.amount, event.source);
    if (event.type === 'drone-hit') {
      burst(game.particles, event.x, event.y, event.killed ? '#ffb35c' : '#ff6b7a', event.killed ? 30 : 8, 140, 0.7, 3);
      sfx(event.killed ? 'explosion' : 'hit');
      if (event.killed) {
        const label = event.drone ? droneLabel(event.drone) : 'Drone';
        addLog(game, label + ' destroyed. +60 score (' + ship.kills + ' total).', 'good');
        deed('kill');
      }
    }
  }
  for (const rock of game.galaxy.asteroids) {
    rock.x += rock.vx * dt;
    rock.y += rock.vy * dt;
    if (rock.x < 40 || rock.x > 4560) rock.vx *= -1;
    if (rock.y < 40 || rock.y > 3160) rock.vy *= -1;
  }
  scanStep(dt);
  rescueCheck();
  hunterCheck(dt);
  eventTimer -= dt;
  if (eventTimer <= 0 && mode === 'playing' && !ship.dead) {
    eventTimer = 80 + game.rng() * 45;
    fireSpaceEvent();
  }
  objectiveCheck();
  saveTimer -= dt;
  if (saveTimer <= 0) {
    saveTimer = 5;
    saveGame(game);
  }
  if (endTimer > 0) {
    endTimer -= dt;
    if (endTimer <= 0) endRun(Boolean(game.wonPending), game.loseReason || '');
  }
}

// The render loop: simulate when flying, keep the staged cover
// scene breathing for its photograph, then paint.
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - lastFrameAt) / 1000);
  lastFrameAt = now;
  const time = now / 1000;
  if (!game) return;

  if (mode === 'playing' && !SHOT) stepGame(dt);
  if (SHOT === 'cover' && mode === 'playing') {
    game.ship.thrusting = true;
    game.ship.scanPulse = 0.85;
    game.shotFx = (game.shotFx || 0) - dt;
    if (game.shotFx <= 0) {
      game.shotFx = 0.9;
      const scanning = game.galaxy.planets.find((planet) => !planet.charted && planet.scan > 0);
      if (scanning) burst(game.particles, scanning.x - 40, scanning.y - 30, '#5ee7ff', 14, 80, 1.0, 2.8);
      burst(game.particles, game.ship.x - 18, game.ship.y + 6, '#ffb35c', 10, 60, 0.7, 2.8);
    }
  }
  game.nearest = nearestSites(game.galaxy, game.ship)[0] || null;
  if (!game.frozenCamera) {
    if (mode === 'title') {
      game.cam.x = (game.titleCamX || game.cam.x) + Math.sin(time * 0.07) * 46;
      game.cam.y = (game.titleCamY || game.cam.y) + Math.cos(time * 0.05) * 26;
    } else {
      followCamera(game.cam, game.ship, dt);
    }
  }
  const view = mode === 'title' ? { hideMinimap: true } : objectiveTarget(game);
  drawFrame(ctx, game.cam, game.galaxy, game.ship, game.drones, game.bullets, game.particles, time, mode === 'playing' || SHOT ? dt : 0, view);
  if (mode !== 'title') {
    updateHud(game);
    document.getElementById('score-num').textContent = totalScore(game);
  }
}

// ---- input wiring ----
function normalizeKey(event) {
  const key = event.key.toLowerCase();
  return key === ' ' ? ' ' : key;
}

window.addEventListener('keydown', (event) => {
  initAudio();
  const key = normalizeKey(event);
  heldKeys.add(key);
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) event.preventDefault();
  if (!game) return;
  if (mode === 'playing') {
    if (key === 'e') interact();
    if (key === 'm') {
      mode = 'chart';
      drawStarChart(document.getElementById('chart-canvas').getContext('2d'), game.galaxy, game.ship);
      show('screen-chart');
    }
    if (key === 'p') {
      mode = 'pause';
      document.getElementById('pause-stats').textContent =
        'Score ' + totalScore(game) + ' · Worlds ' + game.chartedCount + '/18 · Star Keys ' +
        game.ship.keys + '/3 · Codex ' + game.codex.length + '/24 · Contracts ' + game.contractsDone +
        ' · ' + difficultyOf(game).label + ' · Seed ' + game.galaxy.seed +
        ' · Time ' + Math.floor(game.time / 60) + ' min';
      show('screen-pause');
    }
    if (key === 'h') {
      helpReturn = 'playing';
      mode = 'help';
      show('screen-how');
    }
  } else if (mode === 'chart' && (key === 'm' || key === 'escape')) {
    mode = 'playing';
    hide('screen-chart');
  } else if (mode === 'pause' && (key === 'p' || key === 'escape')) {
    mode = 'playing';
    hide('screen-pause');
  } else if (mode === 'station' && (key === 'e' || key === 'escape')) {
    mode = 'playing';
    hide('screen-station');
    game.dockedAt = null;
  } else if (mode === 'dialog' && ['1', '2', '3', '4'].includes(key)) {
    const buttons = document.querySelectorAll('#dialog-choices button');
    const button = buttons[Number(key) - 1];
    if (button) button.click();
  }
});
window.addEventListener('keyup', (event) => heldKeys.delete(normalizeKey(event)));
canvas.addEventListener('mousemove', (event) => {
  mouse.x = event.clientX;
  mouse.y = event.clientY;
});
canvas.addEventListener('mousedown', (event) => {
  initAudio();
  mouse.down = true;
  mouse.x = event.clientX;
  mouse.y = event.clientY;
});
window.addEventListener('mouseup', () => {
  mouse.down = false;
});

// ---- touch flight controls ----
// A left thumb-stick plus SCAN / ACT / FIRE buttons, shown only
// where a coarse pointer or a real touch shows up. The stick writes
// the same ax/ay the keys write; dragging on the sky aims the cannon
// exactly where a mouse would.
(function wireTouch() {
  const box = document.getElementById('touch-controls');
  const stick = document.getElementById('touch-stick');
  const knob = document.getElementById('touch-knob');
  if (!box || !stick || !knob) return;
  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const reveal = () => {
    touch.active = true;
    box.classList.remove('hidden');
  };
  if (coarse) reveal();
  window.addEventListener('touchstart', reveal, { once: true, passive: true });

  let stickPointer = null;
  const setStick = (event) => {
    const rect = stick.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = (event.clientX - cx) / (rect.width / 2);
    let dy = (event.clientY - cy) / (rect.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      dx /= len;
      dy /= len;
    }
    if (len < 0.18) {
      dx = 0;
      dy = 0;
    }
    touch.ax = dx;
    touch.ay = dy;
    knob.style.transform = 'translate(calc(-50% + ' + dx * 34 + 'px), calc(-50% + ' + dy * 34 + 'px))';
  };
  stick.addEventListener('pointerdown', (event) => {
    initAudio();
    stickPointer = event.pointerId;
    stick.setPointerCapture(event.pointerId);
    setStick(event);
    event.preventDefault();
  });
  stick.addEventListener('pointermove', (event) => {
    if (event.pointerId === stickPointer) setStick(event);
  });
  const releaseStick = (event) => {
    if (event.pointerId !== stickPointer) return;
    stickPointer = null;
    touch.ax = 0;
    touch.ay = 0;
    knob.style.transform = 'translate(-50%, -50%)';
  };
  stick.addEventListener('pointerup', releaseStick);
  stick.addEventListener('pointercancel', releaseStick);

  const hold = (id, on, off) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('pointerdown', (event) => {
      initAudio();
      el.classList.add('held');
      on();
      event.preventDefault();
    });
    const end = () => {
      el.classList.remove('held');
      off();
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('pointerleave', end);
  };
  hold('touch-scan', () => { touch.scan = true; }, () => { touch.scan = false; });
  hold('touch-fire', () => { touch.fire = true; }, () => { touch.fire = false; });
  const act = document.getElementById('touch-act');
  if (act) {
    act.addEventListener('pointerdown', (event) => {
      initAudio();
      event.preventDefault();
      if (!game) return;
      if (mode === 'playing') interact();
      else if (mode === 'station') {
        mode = 'playing';
        hide('screen-station');
        game.dockedAt = null;
      } else if (mode === 'chart') {
        mode = 'playing';
        hide('screen-chart');
      }
    });
  }
  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch') {
      mouse.x = event.clientX;
      mouse.y = event.clientY;
    }
  });
})();

// ---- buttons ----
function onClick(id, handler) {
  document.getElementById(id).addEventListener('click', handler);
}

function rollNextSeed() {
  nextSeed = 100000 + Math.floor(Math.random() * 899999999);
  const line = document.getElementById('seed-line');
  if (line) line.textContent = 'Expanse seed ' + nextSeed;
  return nextSeed;
}

for (const id of Object.keys(DIFFICULTIES)) {
  onClick('diff-' + id, () => {
    chosenDifficulty = id;
    for (const other of Object.keys(DIFFICULTIES)) {
      document.getElementById('diff-' + other).classList.toggle('selected', other === id);
    }
    document.getElementById('diff-note').textContent = DIFFICULTIES[id].note;
    initAudio();
    sfx('click');
  });
}

onClick('btn-seed', () => {
  initAudio();
  sfx('click');
  rollNextSeed();
});

onClick('btn-start', () => {
  initAudio();
  sfx('click');
  clearSave();
  startRun(nextSeed);
  rollNextSeed();
});
onClick('btn-continue', () => {
  initAudio();
  const save = loadSave();
  if (save) startRun(save.seed, save);
});
onClick('btn-how', () => {
  helpReturn = 'title';
  mode = 'help';
  hide('screen-title');
  show('screen-how');
});
onClick('btn-how-back', () => {
  hide('screen-how');
  if (helpReturn === 'playing' && game) {
    mode = 'playing';
  } else {
    mode = 'title';
    show('screen-title');
  }
});
onClick('btn-undock', () => {
  mode = 'playing';
  hide('screen-station');
  game.dockedAt = null;
  sfx('click');
});
onClick('btn-chart-close', () => {
  mode = 'playing';
  hide('screen-chart');
});
onClick('btn-resume', () => {
  mode = 'playing';
  hide('screen-pause');
});
onClick('btn-restart', () => {
  clearSave();
  startRun(rollNextSeed());
});
onClick('btn-quit-title', () => {
  hide('screen-pause');
  showHud(false);
  show('screen-title');
  mode = 'title';
  refreshContinue();
});
onClick('btn-again', () => {
  startRun(rollNextSeed());
});
onClick('btn-end-title', () => {
  hide('screen-end');
  showHud(false);
  show('screen-title');
  mode = 'title';
  refreshContinue();
});
onClick('btn-sound', (event) => {
  initAudio();
  setAudioEnabled(!audioEnabled());
  event.target.textContent = audioEnabled() ? 'SOUND ON' : 'SOUND OFF';
});

function refreshContinue() {
  document.getElementById('btn-continue').classList.toggle('hidden', !loadSave());
}

// ---- boot ----
// A console door for curious captains and automated play-tests:
// window.auroraDrift() hands back the live game state.
window.auroraDrift = () => game;
game = buildGame(SEED);

// Title backdrop: the nearest world and the ship framed above the
// title card, drifting gently while the player reads.
(function frameTitleBackdrop() {
  const home = game.galaxy.home;
  const nearest = game.galaxy.planets
    .slice()
    .sort((a, b) => Math.hypot(a.x - home.x, a.y - home.y) - Math.hypot(b.x - home.x, b.y - home.y))[0];
  game.cam.x = nearest.x - game.cam.w * 0.66;
  game.cam.y = nearest.y - 112;
  game.titleCamX = game.cam.x;
  game.titleCamY = game.cam.y;
  game.ship.x = nearest.x - 310;
  game.ship.y = nearest.y - 24;
  game.ship.angle = Math.atan2(nearest.y - game.ship.y, nearest.x - game.ship.x);
  game.ship.thrusting = true;
})();
refreshContinue();
{
  const line = document.getElementById('seed-line');
  if (line) line.textContent = 'Expanse seed ' + nextSeed;
}
requestAnimationFrame(frame);

// Screenshot staging: jump straight into the arranged scene.
if (SHOT && SHOT !== 'title') {
  startRun(SEED);
  stageShot(game, SHOT);
  if (game.bannerText) banner(game.bannerText, 60000);
  if (SHOT === 'station' && game.dockedAt) {
    mode = 'station';
    renderStation(game, game.dockedAt, stationAction);
    show('screen-station');
  }
  if (SHOT === 'chart') {
    mode = 'chart';
    drawStarChart(document.getElementById('chart-canvas').getContext('2d'), game.galaxy, game.ship);
    show('screen-chart');
  }
  if (SHOT === 'victory') {
    mode = 'end';
    renderEnd(true, finalScore(game, true), '');
    show('screen-end');
  }
  updateHud(game);
  document.getElementById('score-num').textContent = totalScore(game);
}
