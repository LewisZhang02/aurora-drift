// main.js — the conductor. Owns game state and the frame loop, and
// wires input to the simulation (ship.js), the painting (render.js),
// the story beats (events.js) and the panels (ui.js). Scanning,
// landings, docking, keys, rescue, victory and defeat all start here.

import { generateGalaxy, nearestSites, makeRng } from './world.js';
import { newShip, shipStats, stepShip, stepDrones, stepBullets, fireCannon, damageShip, spawnDrones, UPGRADES, addCargo } from './ship.js';
import { makeCamera, followCamera, drawFrame, drawStarChart } from './render.js';
import { makeParticles, burst, shockwave, debris, stepParticles, sparkleBurst, popText, ringPulse, moteSwirl } from './particles.js';
import { createSurface, stepSurface, drawSurface, atLander } from './surface.js';
import { makeContractOffers, advanceContract } from './contracts.js';
import { planetLanding, SPACE_EVENTS, currentObjective, objectiveTarget, finalScore, PRICES, recoverLore } from './events.js';
import { show, hide, showHud, updateHud, addLog, toast, banner, announce, openDialog, closeDialog, renderStation, renderEnd, renderCodex } from './ui.js';
import { initAudio, sfx, setEngineLevel, setAudioEnabled, audioEnabled } from './audio.js';
import { saveGame, loadSave, clearSave, applySave } from './save.js';
import { checkAchievements } from './achievements.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const SEED = Number(params.get('seed') || 20261204);
let game = null;
let mode = 'title'; // title | playing | surface | dialog | station | chart | codex | pause | end | help
let keys = new Set();
let mouse = { x: 0, y: 0, down: false };
let lastTime = performance.now();
let eventTimer = 55, hunterTimer = 100, saveTimer = 0, endTimer = -1;
let lastObjectiveId = null, lastEventId = null, helpReturn = 'title', pauseReturn = 'playing';

function newGame(seed) {
  const galaxy = generateGalaxy(seed);
  const ship = newShip(galaxy.home);
  const cam = makeCamera(); cam.w = canvas.width; cam.h = canvas.height;
  const g = {
    galaxy, ship, cam, drones: spawnDrones(galaxy), bullets: [], particles: makeParticles(),
    time: 0, chartedCount: 0, soldOnce: false, log: [], nearest: null, dockedAt: null,
    contracts: [], contractsDone: 0, offers: [], surface: null, codex: [], achievements: [], trail: [], trailTimer: 0,
    frozenCamera: false, finished: false, won: false, rng: makeRng(seed ^ 0x9e3779b9),
  };
  cam.x = ship.x - cam.w / 2; cam.y = ship.y - cam.h / 2;
  return g;
}
function resize() {
  canvas.width = window.innerWidth; canvas.height = window.innerHeight;
  if (game) { game.cam.w = canvas.width; game.cam.h = canvas.height; }
}
window.addEventListener('resize', resize); resize();
function totalScore(g) {
  return g.ship.score + g.chartedCount * 100 + g.ship.kills * 60 + g.ship.keys * 300
    + (g.codex ? g.codex.length * 40 : 0) + (g.contractsDone || 0) * 50 + (g.achievements ? g.achievements.length * 50 : 0);
}
// Commendations: unlock, celebrate in the log, pay 50 score each.
function awardCheck() {
  for (const a of checkAchievements(game)) {
    toast('ACHIEVEMENT — ' + a.name + ': ' + a.note + '. +50 score.', 3400);
    addLog(game, '<b>Achievement — ' + a.name + '.</b> ' + a.note + '. (' + game.achievements.length + '/9)', 'gold');
    popText(game.particles, game.ship.x, game.ship.y - 54, a.name.toUpperCase(), '#ffd166');
    announce('Achievement unlocked: ' + a.name + '.');
  }
}
function startRun(seed, save) {
  game = newGame(seed);
  if (save) applySave(game, save);
  hide('screen-title'); hide('screen-how'); hide('screen-end'); hide('screen-pause');
  showHud(true); mode = 'playing';
  eventTimer = 55; hunterTimer = 110; endTimer = -1; lastObjectiveId = null;
  if (!save) {
    addLog(game, 'Left <b>Port Lumen</b>. The Expanse is dark, but the charts are ours to draw.', '');
    addLog(game, 'Mission: chart worlds, recover <b>3 Star Keys</b>, light the <b>Aurora Beacon</b>.', 'gold');
    if (!SHOT) banner('CHART THE SILENT EXPANSE', 2800);
  } else addLog(game, 'Voyage resumed. The stars kept our place.', 'good');
  updateHud(game);
  announce('Mission started. Scan your first planet by holding Space nearby.');
}
function endRun(won, reason) {
  if (game.finished && mode === 'end') return;
  game.finished = true; game.won = won; mode = 'end'; clearSave();
  renderEnd(won, finalScore(game, won), reason); show('screen-end');
  sfx(won ? 'win' : 'lose');
  announce(won ? 'Mission complete. The Beacon burns again.' : 'Mission lost.');
}
function hurt(amount, source) {
  const ship = game.ship;
  const before = ship.hull;
  const died = damageShip(ship, amount);
  burst(game.particles, ship.x, ship.y, '#ff6b7a', 10, 120, 0.6, 3); sfx('hit');
  if (ship.hull < before) addLog(game, 'Hull hit by ' + source + ' (-' + Math.round(before - ship.hull) + '). Hull ' + Math.round(ship.hull) + '.', 'bad');
  if (ship.hull <= 25 && !died) sfx('alarm');
  if (died) {
    burst(game.particles, ship.x, ship.y, '#ffb35c', 70, 220, 1.4, 4);
    debris(game.particles, ship.x, ship.y, '#9db4d8', 22);
    shockwave(game.particles, ship.x, ship.y, '#ffb35c', 190, 1.1);
    sfx('explosion'); endTimer = 1.5;
    game.loseReason = 'The SS Aurora broke apart under ' + source + ' fire. The charts you drew survive in the archive — the next cartographer will start from your stars.';
  }
}
function scanStep(dt) {
  const ship = game.ship;
  const st = shipStats(ship);
  if (!keys.has(' ')) return;
  let best = null;
  for (const p of game.galaxy.planets) {
    if (p.charted) continue;
    const d = Math.hypot(p.x - ship.x, p.y - ship.y);
    if (d < st.scanRange + p.r && (!best || d < best.d)) best = { p, d };
  }
  if (!best) return;
  const p = best.p;
  p.scan = Math.min(1, p.scan + st.scanRate * dt);
  // Motes spiral in from the scan ring while the chart fills.
  if (Math.random() < dt * 14) moteSwirl(game.particles, p.x, p.y, p.r + 44);
  if (Math.random() < dt * 3) burst(game.particles, p.x, p.y, '#5ee7ff', 2, 60, 0.7, 2.4);
  if (p.scan >= 1) {
    p.charted = true; game.chartedCount++;
    sparkleBurst(game.particles, p.x, p.y, '#7bed9f', 26);
    popText(game.particles, p.x, p.y - p.r - 58, 'CHARTED +100', '#7bed9f');
    burst(game.particles, p.x, p.y, '#7bed9f', 34, 130, 1.2, 3.2);
    shockwave(game.particles, p.x, p.y, '#7bed9f', 120, 0.9);
    sfx('charted'); banner('WORLD CHARTED: ' + p.name.toUpperCase(), 2400);
    // Milestone fanfares at half and full chart.
    if (game.chartedCount === 9) {
      setTimeout(() => banner('HALF THE EXPANSE CHARTED — 9 OF 18 WORLDS', 3200), 2500);
      addLog(game, '<b>Half the Expanse charted.</b> The archive sends its regards — and a reminder that the Beacon still waits.', 'gold');
    }
    if (game.chartedCount === 18) {
      setTimeout(() => banner('EVERY WORLD CHARTED — THE FULL SKY IS YOURS', 3600), 2500);
      addLog(game, '<b>All 18 worlds charted.</b> No cartographer has done this since the lanes went dark.', 'gold');
      sfx('key');
    }
    addLog(game, 'Charted <b>' + p.name + '</b> (' + game.chartedCount + '/18). +100 score. Press E nearby to land.', 'good');
    announce(p.name + ' charted.'); contractEvent({ type: 'charted' }); awardCheck();
  } else if (Math.random() < dt * 0.8) sfx('scan');
}
function interact() {
  const near = game.nearest;
  if (!near || mode !== 'playing') return;
  if (near.kind === 'planet' && near.d < near.ref.r + 110) {
    if (!near.ref.charted) { toast('Uncharted — hold SPACE to scan ' + near.ref.name + ' first.'); return; }
    openLanding(near.ref);
  } else if (near.kind === 'station' && near.d < 130) dock(near.ref);
  else if (near.kind === 'anomaly' && near.d < 150) enterAnomaly(near.ref);
  else if (near.kind === 'beacon' && near.d < 150) touchBeacon();
}
// Contracts: up to two open at once; events advance them all.
function contractEvent(event) {
  let lastResult = null;
  for (const c of game.contracts.slice()) {
    const result = advanceContract(c, event);
    if (result === 'complete') completeContract(c);
    if (result) lastResult = result;
  }
  return lastResult;
}
function completeContract(c) {
  if (c.kind === 'haul') game.ship.cargo[c.cargoKind] -= c.amount;
  game.ship.credits += c.reward; game.ship.score += c.score;
  game.contracts = game.contracts.filter((x) => x !== c); game.contractsDone++;
  banner('CONTRACT COMPLETE — +' + c.reward + ' CREDITS', 3000);
  addLog(game, '<b>Contract complete:</b> ' + c.text + '. Paid ' + c.reward + ' credits, +' + c.score + ' score.', 'gold');
  sfx('upgrade'); announce('Contract complete. ' + c.reward + ' credits paid.'); awardCheck(); saveGame(game);
}
// Surface expeditions: rover down, haul up, then the orbit choices.
function openLanding(planet) {
  shipStop();
  if (planet.kind === 'gas') {
    // Gas giants have no ground: scoop drones work the clouds instead.
    mode = 'dialog';
    openDialog(planetLanding(planet), (choice) => finishLandingChoice(planet, choice));
    return;
  }
  mode = 'surface'; game.surface = createSurface(planet); sfx('dock');
  addLog(game, 'Touchdown on <b>' + planet.name + '</b>. Rover deployed.', '');
  toast('Drive the rover with A/D. Harvest the glowing nodes, then return to the lander.', 3600);
  announce('Landed on ' + planet.name + '. Drive the rover to harvest resource nodes.');
}
function stepSurfaceMode(dt) {
  const surf = game.surface;
  if (!surf) return;
  const input = { ax: (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0) };
  for (const ev of stepSurface(surf, input, dt)) {
    if (ev.type === 'collect') { sfx('pickup'); toast('Harvested +' + ev.amount + ' ' + ev.kind + '.', 1800); }
    else if (ev.type === 'hazard') { hurt(ev.amount, 'a geyser eruption'); toast('Geyser eruption! Hull damaged — watch for the warning marks.', 2400); }
    else if (ev.type === 'gust') toast('Wind gust ' + (ev.dir > 0 ? 'from the west' : 'from the east') + ' — the rover leans into it.', 2000);
    else if (ev.type === 'all-collected' && !surf.fullHarvest) {
      surf.fullHarvest = true;
      toast('Every node harvested — full survey bonus on lift-off!', 2800); sfx('charted');
    }
  }
  if (game.ship.hull <= 0) { game.surface = null; mode = 'playing'; }
}
function endSurface() {
  const surf = game.surface;
  if (!surf) return;
  const planet = surf.planet, ship = game.ship, loaded = [];
  for (const [kind, amount] of Object.entries(surf.collected)) {
    const added = addCargo(ship, kind, amount);
    if (added > 0) loaded.push(added + ' ' + kind);
  }
  ship.score += (loaded.length ? 25 : 0) + (surf.fullHarvest ? 60 : 0);
  const lore = surf.fullHarvest ? recoverLore(game, planet) : '';
  game.surface = null;
  addLog(game, '<b>' + planet.name + '</b> surface haul: ' + (loaded.length ? loaded.join(', ') : 'nothing the hold could take') + (surf.fullHarvest ? ' — full harvest!' : '') + '.' + lore, loaded.length ? 'good' : '');
  sfx(lore ? 'lore' : 'pickup');
  // Back in orbit, the away-team choices remain: explore, survey, leave.
  mode = 'dialog';
  const dialog = planetLanding(planet);
  dialog.choices = dialog.choices.filter((c) => c.id !== 'gather');
  dialog.body = 'The rover is stowed and the haul is in the hold. ' + dialog.body;
  planet.visited++; ship.landings++;
  openDialog(dialog, (choice) => finishLandingChoice(planet, choice, true));
  saveGame(game);
}
function finishLandingChoice(planet, choice, alreadyCounted) {
  const codexBefore = game.codex.length;
  const text = choice.outcome(game.ship, game.rng, game);
  if (!alreadyCounted) { planet.visited++; game.ship.landings++; }
  closeDialog(); mode = 'playing';
  addLog(game, '<b>' + planet.name + '</b>: ' + text, choice.id === 'leave' ? '' : 'good');
  toast(text, 3400);
  if (game.codex.length > codexBefore) {
    // A new page gets its name in lights: gold pop, ring pulse.
    popText(game.particles, planet.x, planet.y - planet.r - 46, 'CODEX ' + game.codex.length + '/24', '#ffd166');
    ringPulse(game.particles, planet.x, planet.y, '#ffd166', planet.r + 30);
    announce('Codex fragment recovered. ' + game.codex.length + ' of 24 pages. Press C to read the codex.');
  }
  sfx(game.codex.length > codexBefore ? 'lore' : choice.id === 'leave' ? 'click' : 'pickup');
  awardCheck();
  if (game.ship.hull <= 0) hurt(0, 'the expedition');
  saveGame(game);
}
function shipStop() {
  game.ship.vx *= 0.2; game.ship.vy *= 0.2;
  game.ship.thrusting = false; game.ship.boosting = false; setEngineLevel(0.05);
}
function dock(station) {
  mode = 'station'; game.dockedAt = station; shipStop(); sfx('dock');
  addLog(game, 'Docked at <b>' + station.name + '</b>.', '');
  // A haul contract pays out the moment you dock at its destination.
  for (const c of game.contracts.slice()) {
    if (c.kind !== 'haul') continue;
    const result = contractEvent({ type: 'dock', station: station.name, cargo: game.ship.cargo });
    if (result === 'short' && c.destId === station.name) toast('Contract cargo short: ' + c.text + ' — you carry ' + game.ship.cargo[c.cargoKind] + '.', 3200);
  }
  if (game.contracts.length < 2) game.offers = makeContractOffers(station, game.galaxy, game.rng);
  renderStation(game, station, stationAction); show('screen-station');
}
function stationAction(act) {
  const ship = game.ship;
  const st = shipStats(ship);
  if (act === 'refuel') {
    const pay = Math.min(Math.ceil(st.maxFuel - ship.fuel), ship.credits);
    ship.credits -= pay; ship.fuel += pay;
    sfx('credits'); addLog(game, 'Refuelled +' + pay + ' at ' + game.dockedAt.name + '.', '');
  } else if (act === 'repair') {
    const pay = Math.min(Math.ceil(st.maxHull - ship.hull) * 2, ship.credits);
    ship.credits -= pay; ship.hull += Math.floor(pay / 2);
    sfx('credits'); addLog(game, 'Hull repaired to ' + Math.round(ship.hull) + '.', 'good');
  } else if (act.startsWith('sell-')) {
    const kind = act.slice(5);
    const gain = ship.cargo[kind] * PRICES[kind];
    ship.credits += gain; ship.cargo[kind] = 0; game.soldOnce = true;
    sfx('credits'); addLog(game, 'Sold ' + kind + ' for ' + gain + ' credits.', 'gold');
    if (kind === 'relic' && gain > 0) contractEvent({ type: 'sell-relic' });
  } else if (act.startsWith('contract-')) {
    const offer = game.offers.find((o) => o.id === act.slice(9));
    if (offer && game.contracts.length < 2) {
      game.contracts.push(offer);
      game.offers = game.offers.filter((o) => o !== offer);
      sfx('charted');
      addLog(game, '<b>Contract accepted:</b> ' + offer.text + ' — pays ' + offer.reward + ' credits.', 'gold');
      toast('Contract accepted: ' + offer.text, 3200);
    }
  } else if (act.startsWith('buy-')) {
    const key = act.slice(4), lvl = ship.upgrades[key], cost = UPGRADES[key].costs[lvl];
    if (ship.credits >= cost && lvl < 3) {
      ship.credits -= cost; ship.upgrades[key]++;
      if (key === 'shield') ship.shield = shipStats(ship).maxShield;
      if (key === 'tank') ship.fuel += 45;
      if (key === 'hull') ship.hull += 35;
      sfx('upgrade');
      addLog(game, '<b>' + UPGRADES[key].label + '</b> upgraded to Mk ' + (lvl + 1) + '.', 'good');
      toast(UPGRADES[key].label + ' Mk ' + (lvl + 1) + ' installed!');
    }
  }
  renderStation(game, game.dockedAt, stationAction); updateHud(game); saveGame(game);
}
function enterAnomaly(anomaly) {
  const ship = game.ship;
  if (anomaly.keyTaken) { toast(anomaly.name + ' is quiet now. Its key is already yours.'); return; }
  const guards = game.drones.filter((d) => d.homeAnomaly === anomaly.id && d.alive);
  if (guards.length > 0) {
    toast(guards.length + ' guardian drone(s) defend ' + anomaly.name + ' — destroy them with F / click!', 3200);
    sfx('alarm'); return;
  }
  anomaly.keyTaken = true; ship.keys++;
  burst(game.particles, anomaly.x, anomaly.y, '#c39bff', 46, 160, 1.4, 3.4);
  popText(game.particles, anomaly.x, anomaly.y - 70, 'STAR KEY ' + ship.keys + '/3', '#e8ddff');
  shockwave(game.particles, anomaly.x, anomaly.y, '#c39bff', 170, 1.2);
  sfx('key'); banner('STAR KEY RECOVERED (' + ship.keys + '/3)', 3200);
  addLog(game, '<b>STAR KEY recovered</b> from ' + anomaly.name + '! (' + ship.keys + '/3)', 'gold');
  announce('Star Key recovered. ' + ship.keys + ' of 3.'); awardCheck(); saveGame(game);
}
function touchBeacon() {
  const ship = game.ship;
  if (ship.keys < 3) {
    toast('The Beacon is cold. It needs 3 Star Keys — you carry ' + ship.keys + '.', 3200);
    addLog(game, 'Touched the Beacon with ' + ship.keys + '/3 keys. It hums, but will not wake.', '');
    return;
  }
  game.galaxy.beacon.lit = true;
  const bx = game.galaxy.beacon.x, by = game.galaxy.beacon.y;
  burst(game.particles, bx, by, '#ffffff', 110, 280, 2.2, 4);
  burst(game.particles, bx, by, '#5ee7ff', 70, 190, 1.9, 3.4);
  burst(game.particles, bx, by, '#ffd166', 40, 140, 2.4, 3);
  shockwave(game.particles, bx, by, '#ffffff', 420, 2);
  shockwave(game.particles, bx, by, '#5ee7ff', 260, 1.6);
  ringPulse(game.particles, bx, by, '#ffffff', 60);
  popText(game.particles, bx, by - 120, 'THE LANES BURN AGAIN', '#ffffff');
  banner('THE AURORA BEACON BURNS AGAIN', 4200);
  addLog(game, '<b>THE AURORA BEACON BURNS AGAIN.</b> Light rolls down the lanes, world to world.', 'gold');
  awardCheck(); sfx('win');
  endTimer = 3.4; game.wonPending = true; game.finaleFx = 0.3;
}
function fireSpaceEvent() {
  const pool = SPACE_EVENTS.filter((e) => e.id !== lastEventId);
  const ev = pool[Math.floor(game.rng() * pool.length)];
  lastEventId = ev.id; mode = 'dialog'; shipStop(); sfx('scan');
  openDialog(ev, (choice) => {
    const text = choice.outcome(game.ship, game.rng);
    closeDialog(); mode = 'playing';
    addLog(game, '<b>' + ev.title + '</b>: ' + text, 'gold');
    toast(text, 3600); sfx('pickup'); saveGame(game);
  });
}
function rescueCheck() {
  const ship = game.ship;
  if (ship.fuel > 0 || mode !== 'playing' || ship.dead) return;
  const speed = Math.hypot(ship.vx, ship.vy);
  const nearestStation = Math.min(...game.galaxy.stations.map((s) => Math.hypot(s.x - ship.x, s.y - ship.y)));
  if (speed > 25 || nearestStation < 260) return;
  mode = 'dialog'; sfx('alarm');
  openDialog({
    kicker: 'EMERGENCY', title: 'Stranded in the Dark',
    body: 'The tanks are dry and the nearest station is far beyond drifting range. A rescue tug answers your beacon — for a price.',
    choices: [{ id: 'tow', label: 'Accept the tow (80 credits)', note: 'If you cannot pay, the tug takes cargo instead.',
      outcome: (s) => {
        const paid = Math.min(80, s.credits); s.credits -= paid;
        if (paid < 80) { s.cargo.ore = 0; s.cargo.ice = 0; }
        const st = game.galaxy.stations.slice().sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y))[0];
        s.x = st.x + 90; s.y = st.y; s.vx = 0; s.vy = 0; s.fuel = 35;
        return 'The tug hauls you to ' + st.name + ' with 35 fuel aboard. Expensive lesson: watch the gauge.';
      } }],
  }, (choice) => {
    const text = choice.outcome(game.ship, game.rng);
    closeDialog(); mode = 'playing';
    addLog(game, text, 'bad'); toast(text, 3600); saveGame(game);
  });
}
function hunterCheck(dt) {
  hunterTimer -= dt;
  if (hunterTimer > 0 || game.chartedCount < 6) return;
  hunterTimer = 95 + game.rng() * 40;
  if (game.drones.filter((d) => d.alive && !d.homeAnomaly).length >= 2) return;
  const ship = game.ship, ang = game.rng() * Math.PI * 2;
  game.drones.push({
    id: 1000 + Math.floor(game.rng() * 100000), homeAnomaly: null,
    x: ship.x + Math.cos(ang) * 520, y: ship.y + Math.sin(ang) * 520,
    vx: 0, vy: 0, hp: 4, angle: 0, fireTimer: 1.4, alive: true,
  });
  addLog(game, 'A hunter drone has picked up our trail. Weapons free (F).', 'bad');
  toast('Hunter drone inbound!', 2400); sfx('alarm');
}
function objectiveCheck() {
  const obj = currentObjective(game);
  const id = obj ? obj.id : 'done';
  if (lastObjectiveId && id !== lastObjectiveId) {
    toast('Objective complete! Next: ' + (obj ? obj.text : 'the Expanse is yours.'), 3000);
    sfx('charted');
  }
  lastObjectiveId = id;
}
function stepGame(dt) {
  const ship = game.ship;
  game.time += dt;
  // Voyage trail for the star chart: a breadcrumb every two seconds.
  game.trailTimer -= dt;
  if (game.trailTimer <= 0) {
    game.trailTimer = 2;
    game.trail.push({ x: Math.round(ship.x), y: Math.round(ship.y) });
    if (game.trail.length > 500) game.trail.shift();
  }
  const input = {
    ax: (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0),
    ay: (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0),
    boost: keys.has('shift'), scan: keys.has(' '),
  };
  const len = Math.hypot(input.ax, input.ay) || 1;
  input.ax /= len; input.ay /= len;
  for (const ev of stepShip(ship, input, dt, game.galaxy)) {
    if (ev.type === 'damage') hurt(ev.amount, ev.source);
    if (ev.type === 'fuel-empty') { addLog(game, 'Fuel exhausted! Drift toward a station or call rescue.', 'bad'); sfx('alarm'); }
  }
  setEngineLevel(ship.thrusting ? (ship.boosting ? 1 : 0.55) : 0.12);
  if ((keys.has('f') || mouse.down) && !ship.dead) {
    if (fireCannon(ship, mouse.x + game.cam.x, mouse.y + game.cam.y, game.bullets)) {
      sfx('fire');
      burst(game.particles, ship.x + Math.cos(ship.angle) * 24, ship.y + Math.sin(ship.angle) * 24, '#aef3ff', 3, 50, 0.25, 2.2);
    }
  }
  for (const ev of stepDrones(game.drones, ship, dt, game.bullets)) if (ev.type === 'damage') hurt(ev.amount, ev.source);
  for (const ev of stepBullets(game.bullets, ship, game.drones, dt)) {
    if (ev.type === 'damage') hurt(ev.amount, ev.source);
    if (ev.type === 'drone-hit') {
      burst(game.particles, ev.x, ev.y, ev.killed ? '#ffb35c' : '#ff6b7a', ev.killed ? 30 : 8, 140, 0.7, 3);
      if (ev.killed) {
        debris(game.particles, ev.x, ev.y, '#ff8c42', 12);
        shockwave(game.particles, ev.x, ev.y, '#ffb35c', 95, 0.7);
        addLog(game, 'Drone destroyed. +60 score (' + ship.kills + ' total).', 'good');
        contractEvent({ type: 'kill' }); awardCheck();
      }
      sfx(ev.killed ? 'explosion' : 'hit');
    }
  }
  for (const a of game.galaxy.asteroids) {
    a.x += a.vx * dt; a.y += a.vy * dt;
    if (a.x < 40 || a.x > 4560) a.vx *= -1;
    if (a.y < 40 || a.y > 3160) a.vy *= -1;
  }
  scanStep(dt); rescueCheck(); hunterCheck(dt);
  eventTimer -= dt;
  if (eventTimer <= 0 && mode === 'playing' && !ship.dead) {
    eventTimer = 80 + game.rng() * 45; fireSpaceEvent();
  }
  objectiveCheck();
  saveTimer -= dt;
  if (saveTimer <= 0) { saveTimer = 5; saveGame(game); }
  if (endTimer > 0) {
    endTimer -= dt;
    // The relighting演出: waves of light roll out while the end
    // screen waits — the voyage's last, brightest seconds.
    if (game.wonPending) {
      game.finaleFx = (game.finaleFx || 0) - dt;
      if (game.finaleFx <= 0) {
        game.finaleFx = 0.38;
        const bx = game.galaxy.beacon.x, by = game.galaxy.beacon.y;
        shockwave(game.particles, bx, by, '#5ee7ff', 300 + Math.random() * 180, 1.5);
        burst(game.particles, bx, by, '#ffffff', 22, 200, 1.4, 3);
        sparkleBurst(game.particles, bx, by, '#ffd166', 12);
      }
    }
    if (endTimer <= 0) endRun(!!game.wonPending, game.loseReason || '');
  }
}
function refreshScore() {
  game.ship.scoreDisplay = totalScore(game);
  updateHud(game);
  document.getElementById('score-num').textContent = totalScore(game);
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  const time = now / 1000;
  if (!game) return;
  if (mode === 'surface') {
    if (!SHOT) stepSurfaceMode(dt);
    else if (game.surface) game.surface.time += dt;
    if (game.surface) drawSurface(ctx, game.surface, game.ship, time);
    refreshScore(); return;
  }
  if (mode === 'playing' && !SHOT) stepGame(dt);
  stepParticles(game.particles, (mode === 'playing' || SHOT) ? dt : 0);
  if (SHOT === 'cover' && mode === 'playing') {
    // Keep the staged Beacon relighting alive for the camera:
    // engines lit, light waves rolling out of the pillar.
    game.ship.thrusting = true; game.ship.scanPulse = 0.85;
    game.shotFx = (game.shotFx || 0) - dt;
    if (game.shotFx <= 0) {
      game.shotFx = 0.42;
      const bx = game.galaxy.beacon.x, by = game.galaxy.beacon.y;
      shockwave(game.particles, bx, by, '#5ee7ff', 300 + Math.random() * 160, 1.4);
      burst(game.particles, bx, by, '#ffffff', 18, 190, 1.3, 3);
      sparkleBurst(game.particles, bx, by, '#ffd166', 10);
      const wreck = game.drones.find((d) => d.alive && d.hp === 1);
      if (wreck) { burst(game.particles, wreck.x, wreck.y, '#ffb35c', 14, 130, 0.9, 3.4); debris(game.particles, wreck.x, wreck.y, '#ff8c42', 5); }
      burst(game.particles, game.ship.x - 18, game.ship.y + 6, '#ffb35c', 8, 60, 0.7, 2.8);
    }
  }
  game.nearest = nearestSites(game.galaxy, game.ship)[0] || null;
  if (!game.frozenCamera) {
    if (mode === 'title') {
      game.cam.x = (game.titleCamX || game.cam.x) + Math.sin(time * 0.07) * 46;
      game.cam.y = (game.titleCamY || game.cam.y) + Math.cos(time * 0.05) * 26;
    } else followCamera(game.cam, game.ship, dt);
  }
  const view = mode === 'title' ? { hideMinimap: true } : objectiveTarget(game);
  drawFrame(ctx, game.cam, game.galaxy, game.ship, game.drones, game.bullets, game.particles, time, (mode === 'playing' || SHOT) ? dt : 0, view);
  if (mode !== 'title') refreshScore();
}
// Input: keys drive flight, modes, dialogs and panels.
window.addEventListener('keydown', (e) => {
  initAudio();
  const k = e.key.toLowerCase();
  keys.add(k === ' ' ? ' ' : k);
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
  if (!game) return;
  if (mode === 'surface') {
    if (k === 'e' && game.surface && atLander(game.surface)) endSurface();
    if (k === 'p') { pauseReturn = 'surface'; mode = 'pause'; document.getElementById('pause-stats').textContent = 'Surface expedition on ' + (game.surface ? game.surface.planet.name : 'a world') + ' · Score ' + totalScore(game); show('screen-pause'); }
    return;
  }
  if (mode === 'playing') {
    if (k === 'e') interact();
    if (k === 'm') { mode = 'chart'; drawStarChart(document.getElementById('chart-canvas').getContext('2d'), game.galaxy, game.ship, game.contracts, game.trail, game); show('screen-chart'); }
    if (k === 'c') { mode = 'codex'; renderCodex(game); show('screen-codex'); sfx('click'); }
    if (k === 'p') { pauseReturn = 'playing'; mode = 'pause'; document.getElementById('pause-stats').textContent = 'Score ' + totalScore(game) + ' · Worlds ' + game.chartedCount + '/18 · Star Keys ' + game.ship.keys + '/3 · Time ' + Math.floor(game.time / 60) + ' min'; show('screen-pause'); }
    if (k === 'h') { helpReturn = 'playing'; mode = 'help'; show('screen-how'); }
  } else if (mode === 'chart' && (k === 'm' || k === 'escape')) { mode = 'playing'; hide('screen-chart'); }
  else if (mode === 'codex' && (k === 'c' || k === 'escape')) { mode = 'playing'; hide('screen-codex'); }
  else if (mode === 'pause' && (k === 'p' || k === 'escape')) { mode = pauseReturn; hide('screen-pause'); }
  else if (mode === 'station' && (k === 'e' || k === 'escape')) { mode = 'playing'; hide('screen-station'); game.dockedAt = null; }
  else if (mode === 'dialog' && ['1', '2', '3', '4'].includes(k)) {
    const btn = document.querySelectorAll('#dialog-choices button')[Number(k) - 1];
    if (btn) btn.click();
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase() === ' ' ? ' ' : e.key.toLowerCase()));
canvas.addEventListener('mousemove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; });
canvas.addEventListener('mousedown', (e) => { initAudio(); mouse.down = true; mouse.x = e.clientX; mouse.y = e.clientY; });
window.addEventListener('mouseup', () => { mouse.down = false; });
// Buttons: title, station, chart, codex, pause and end screens.
function on(id, fn) { document.getElementById(id).addEventListener('click', fn); }
function freshRun() { return SEED + Math.floor(Math.random() * 100000); }
function toTitle(fromId) { hide(fromId); showHud(false); show('screen-title'); mode = 'title'; refreshContinue(); }
on('btn-start', () => { initAudio(); sfx('click'); clearSave(); startRun(freshRun()); });
on('btn-continue', () => { initAudio(); const save = loadSave(); if (save) startRun(save.seed, save); });
on('btn-how', () => { helpReturn = 'title'; mode = 'help'; hide('screen-title'); show('screen-how'); });
on('btn-how-back', () => {
  hide('screen-how');
  if (helpReturn === 'playing' && game) mode = 'playing';
  else { mode = 'title'; show('screen-title'); }
});
on('btn-undock', () => { mode = 'playing'; hide('screen-station'); game.dockedAt = null; sfx('click'); });
on('btn-chart-close', () => { mode = 'playing'; hide('screen-chart'); });
on('btn-codex-close', () => { mode = 'playing'; hide('screen-codex'); sfx('click'); });
on('btn-resume', () => { mode = pauseReturn; hide('screen-pause'); });
on('btn-restart', () => { clearSave(); startRun(freshRun()); });
on('btn-quit-title', () => toTitle('screen-pause'));
on('btn-again', () => startRun(freshRun()));
on('btn-end-title', () => toTitle('screen-end'));
on('btn-sound', (e) => {
  initAudio(); setAudioEnabled(!audioEnabled());
  e.target.textContent = audioEnabled() ? 'SOUND ON' : 'SOUND OFF';
});
function refreshContinue() {
  document.getElementById('btn-continue').classList.toggle('hidden', !loadSave());
}
// Boot. A small console door for curious captains (and automated
// play-tests): window.auroraDrift() returns the live game state.
window.auroraDrift = () => game;
game = newGame(SEED);
// Title backdrop: frame the nearest world and the ship above the
// title card, so the backdrop already shows the game in motion.
(function frameTitle() {
  const home = game.galaxy.home;
  const near = game.galaxy.planets.slice().sort((a, b) => Math.hypot(a.x - home.x, a.y - home.y) - Math.hypot(b.x - home.x, b.y - home.y))[0];
  game.cam.x = near.x - game.cam.w * 0.66; game.cam.y = near.y - 112;
  game.titleCamX = game.cam.x; game.titleCamY = game.cam.y;
  game.ship.x = near.x - 310; game.ship.y = near.y - 24;
  game.ship.angle = Math.atan2(near.y - game.ship.y, near.x - game.ship.x);
  game.ship.thrusting = true;
})();
refreshContinue();
requestAnimationFrame(frame);
if (SHOT && SHOT !== 'title') {
  startRun(SEED); stageShot(game, SHOT);
  if (SHOT === 'station' && game.dockedAt) {
    mode = 'station'; renderStation(game, game.dockedAt, stationAction); show('screen-station');
  }
  if (SHOT === 'surface') mode = 'surface';
  if (SHOT === 'chart') {
    mode = 'chart';
    drawStarChart(document.getElementById('chart-canvas').getContext('2d'), game.galaxy, game.ship, game.contracts, game.trail, game);
    show('screen-chart');
  }
  if (SHOT === 'victory') { mode = 'end'; renderEnd(true, finalScore(game, true), ''); show('screen-end'); }
  refreshScore();
}
