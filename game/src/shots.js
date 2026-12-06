// shots.js — deterministic screenshot staging. ?shot=cover (or surface /
// chart / station) arranges a real, playable scene from the game's own
// systems so the maker can photograph it: the same states a player
// reaches, nothing faked for the camera.

import { burst, shockwave, debris, sparkleBurst, popText } from './particles.js';
import { createSurface } from './surface.js';
import { makeContractOffers } from './contracts.js';
import { addLog } from './ui.js';

const CODEX_9 = ['terran-0', 'desert-1', 'ice-2', 'ocean-0', 'ruins-1', 'crystal-2', 'gas-0', 'volcanic-1', 'terran-2'];
function richShip(game, overrides) {
  const ship = game.ship;
  ship.upgrades = { engine: 1, tank: 1, hull: 1, scanner: 2, cargo: 1, cannon: 1, shield: 1 };
  ship.fuel = 96; ship.hull = 118; ship.shield = 24; ship.credits = 486;
  ship.cargo = { ore: 5, ice: 3, tech: 2, relic: 1 };
  ship.keys = 1; ship.kills = 4; ship.landings = 6; ship.score = 1840;
  Object.assign(ship, overrides || {});
  game.soldOnce = true; game.time = 462; // 07:42 on the mission clock
}
function chartSome(game, n) {
  game.galaxy.planets.slice(0, n).forEach((p, i) => { p.charted = true; p.scan = 1; p.visited = i % 3; });
  game.chartedCount = n;
}
function seedLog(game) {
  const entries = [
    [14, 'Left Port Lumen. The Expanse is dark, but the charts are ours to draw.', ''],
    [97, 'Charted <b>' + game.galaxy.planets[0].name + '</b> — first world of the voyage. +100', 'good'],
    [183, 'Landed on <b>' + game.galaxy.planets[1].name + '</b>: rover harvested 3 ore, 1 tech.', ''],
    [261, 'Sold cargo at Kestrel Dock for 212 credits. Refuelled and repaired.', 'gold'],
    [330, '<b>Contract accepted:</b> Chart 3 new worlds for the archive — pays 175 credits.', 'gold'],
    [344, 'Drone ambush near Anomaly Vigil — destroyed 2 drones. Hull holding.', 'bad'],
    [408, '<b>STAR KEY recovered</b> from Anomaly Vigil! (1/3)', 'gold'],
    [455, 'Scanner Array upgraded to Mk II at Farlight Depot.', 'good'],
  ];
  for (const [t, text, tone] of entries) { game.time = t; addLog(game, text, tone); }
  game.time = 462;
}
function richNeighbourhood(game, cx, cy) {
  let n = 0;
  for (const q of game.galaxy.planets) if (Math.hypot(q.x - cx, q.y - cy) < 780) n += 2;
  for (const s of game.galaxy.stations) if (Math.hypot(s.x - cx, s.y - cy) < 780) n += 3;
  for (const a of game.galaxy.asteroids) if (Math.hypot(a.x - cx, a.y - cy) < 520) n += 0.4;
  return n;
}
// Cover: the fight for a Star Key — ship firing, a warden exploding,
// the anomaly's accretion disc spinning, worlds and a station in frame.
export function stageCover(game) {
  richShip(game, { keys: 1, kills: 6, score: 2210 }); chartSome(game, 8); seedLog(game);
  addLog(game, 'Guardian drones engaging at <b>Anomaly Vigil</b> — weapons free!', 'bad');
  addLog(game, '<b>Distress call:</b> a hauler is stranded off the lane — detour costs 40 fuel. Marked on the chart.', 'bad');
  game.contracts = [{
    id: 'shot-contract', title: 'Survey commission', kind: 'chart', amount: 3, progress: 2,
    reward: 175, score: 140, from: 'Kestrel Dock', text: 'Chart 3 new worlds for the archive',
  }, {
    id: 'shot-haul-2', title: 'Cargo run', kind: 'haul', cargoKind: 'ore', amount: 4,
    destId: game.galaxy.stations[1].name, progress: 0, reward: 164, score: 120,
    from: 'Kestrel Dock', text: 'Deliver 4 ore to ' + game.galaxy.stations[1].name,
  }];
  game.codex = CODEX_9.slice(); game.contractsDone = 2;
  // Pick the anomaly whose nearest planet can share the frame, then
  // place the ship between them so all three read at a glance.
  let anomaly = null, backdrop = null, bestScore = -1;
  for (const a of game.galaxy.anomalies) {
    const p = game.galaxy.planets.slice().sort((x, y) => Math.hypot(x.x - a.x, x.y - a.y) - Math.hypot(y.x - a.x, y.y - a.y))[0];
    const d = Math.hypot(p.x - a.x, p.y - a.y);
    const score = richNeighbourhood(game, a.x, a.y) + (p.ring ? 16 : 0) + p.r / 4 - Math.max(0, d - 480) / 18;
    if (score > bestScore) { bestScore = score; anomaly = a; backdrop = p; }
  }
  backdrop.charted = false; backdrop.scan = 0.97;
  const ship = game.ship;
  const mx = (anomaly.x + backdrop.x) / 2, my = (anomaly.y + backdrop.y) / 2;
  const dx = backdrop.x - anomaly.x, dy = backdrop.y - anomaly.y, dl = Math.hypot(dx, dy) || 1;
  ship.x = mx - (dy / dl) * 118 - (dx / dl) * 12;
  ship.y = my + (dx / dl) * 118 - (dy / dl) * 12;
  ship.angle = Math.atan2(anomaly.y - ship.y, anomaly.x - ship.x);
  ship.vx = 46; ship.vy = -22; ship.thrusting = true; ship.scanPulse = 0.8;
  // The anomaly's own guardians, mid-battle: one exploding, one closing.
  const guards = game.drones.filter((d) => d.alive && d.homeAnomaly === anomaly.id);
  const others = game.drones.filter((d) => d.alive && d.homeAnomaly !== anomaly.id);
  const warden = guards[0] || others[0], wing = guards[1] || others[1];
  if (warden) {
    warden.x = anomaly.x - 30; warden.y = anomaly.y + 72; warden.hp = 1;
    warden.angle = Math.atan2(ship.y - warden.y, ship.x - warden.x);
    burst(game.particles, warden.x, warden.y, '#ffb35c', 84, 205, 1.3, 5);
    burst(game.particles, warden.x, warden.y, '#ffffff', 30, 120, 0.8, 3.6);
    burst(game.particles, warden.x, warden.y, '#ff6b7a', 26, 150, 1.1, 4);
    debris(game.particles, warden.x, warden.y, '#ff8c42', 30);
    shockwave(game.particles, warden.x, warden.y, '#ffb35c', 215, 1.15);
    shockwave(game.particles, warden.x, warden.y, '#ffffff', 130, 0.9);
  }
  const face = (d, x, y) => { d.x = x; d.y = y; d.angle = Math.atan2(ship.y - y, ship.x - x); };
  if (wing) face(wing, anomaly.x + 155, anomaly.y - 150);
  if (others[2]) face(others[2], anomaly.x - 175, anomaly.y + 45);
  game.bullets.push(
    { x: ship.x + 95, y: ship.y - 52, vx: 560, vy: -330, hostile: false, life: 0.8, dmg: 2 },
    { x: ship.x + 150, y: ship.y - 84, vx: 560, vy: -330, hostile: false, life: 0.8, dmg: 2 },
    { x: anomaly.x + 90, y: anomaly.y - 96, vx: -380, vy: 200, hostile: true, life: 1.2, dmg: 6 });
  burst(game.particles, ship.x - 20, ship.y + 8, '#ffb35c', 14, 70, 0.8, 3);
  // The backdrop world completes its scan this instant: sparkles and
  // the score pop land together, the pop clear of the name label.
  sparkleBurst(game.particles, backdrop.x, backdrop.y, '#7bed9f', 30);
  popText(game.particles, backdrop.x, backdrop.y - backdrop.r - 74, 'CHARTED +100', '#7bed9f');
  // Fit ship, anomaly and planet into the open centre of the frame.
  const xs = [ship.x, anomaly.x, backdrop.x], ys = [ship.y, anomaly.y, backdrop.y];
  game.cam.x = (Math.min(...xs) + Math.max(...xs)) / 2 - game.cam.w * 0.5 - 95;
  game.cam.y = (Math.min(...ys) + Math.max(...ys)) / 2 - game.cam.h * 0.5 + 35;
  game.frozenCamera = true;
}
// Surface: rover mid-expedition on a crystal world, lander behind,
// a relic shrine glowing ahead, the sister world huge in the sky.
export function stageSurface(game) {
  richShip(game, { keys: 1, score: 1980 }); chartSome(game, 8);
  game.codex = CODEX_9.slice(); // same voyage as the cover: 9 pages in
  seedLog(game);
  const planet = game.galaxy.planets.find((p) => p.kind === 'crystal')
    || game.galaxy.planets.find((p) => p.kind === 'terran') || game.galaxy.planets[0];
  if (!planet.charted) { planet.charted = true; planet.scan = 1; game.chartedCount++; }
  const surf = createSurface(planet);
  surf.collected = { ore: 3, ice: 2, tech: 1, relic: 0 };
  // Stage the frame: lander left, rover centre, relic shrine ahead.
  let relic = surf.nodes.find((n) => n.kind === 'relic');
  if (!relic) { relic = surf.nodes[surf.nodes.length - 1]; relic.kind = 'relic'; relic.amount = 1; }
  surf.landerX = 480; relic.x = 945; surf.rover.x = 715;
  // Keep node labels from colliding with the lander and shrine labels.
  for (const n of surf.nodes) {
    if (n === relic) continue;
    if (Math.abs(n.x - relic.x) < 130) n.x = relic.x + 300;
    if (Math.abs(n.x - surf.landerX) < 100) n.x = surf.landerX - 120;
  }
  surf.rover.vx = 120; surf.rover.wheel = 2.2; surf.camX = 0; surf.time = 1.4;
  // Stage the weather too: a west gust mid-blow, dust streaking past
  // the rover toward the shrine, wind readout live in the HUD.
  if (surf.weather) {
    surf.weather.dir = 1;
    surf.weather.phase = (surf.weather.period - surf.time + 0.8) % surf.weather.period;
    surf.weather.gusting = true;
  }
  game.surface = surf;
  game.ship.x = planet.x + 90; game.ship.y = planet.y - 60;
  addLog(game, 'Touchdown on <b>' + planet.name + '</b>. Rover deployed.', '');
  addLog(game, 'Harvested +2 ice. A relic shrine glitters ahead.', 'gold');
}
// Chart: the star chart mid-voyage — 13 worlds charted, fuel ring
// drawn, a haul contract's route dashed to its destination station.
export function stageChart(game) {
  richShip(game, { keys: 2, kills: 7, score: 2960, fuel: 88 }); chartSome(game, 13); seedLog(game);
  const dest = game.galaxy.stations[2] || game.galaxy.stations[0];
  game.contracts = [{
    id: 'shot-haul', title: 'Cargo run', kind: 'haul', cargoKind: 'ore', amount: 4,
    destId: dest.name, progress: 0, reward: 164, score: 120,
    from: game.galaxy.stations[0].name, text: 'Deliver 4 ore to ' + dest.name,
  }];
  game.codex = ['terran-0', 'terran-2', 'desert-1', 'ice-2', 'ocean-0', 'ocean-1', 'ruins-1', 'ruins-2', 'crystal-2', 'gas-0', 'gas-2', 'volcanic-1', 'volcanic-2', 'desert-0', 'ice-0', 'crystal-0', 'ruins-0', 'ocean-2'];
  game.contractsDone = 4;
  // A voyage trail winding from home port toward the ship.
  game.trail = [];
  const home0 = game.galaxy.home, anchor = game.galaxy.planets[6];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    game.trail.push({
      x: home0.x + (anchor.x + 120 - home0.x) * t + Math.sin(t * 9) * 130,
      y: home0.y + (anchor.y + 80 - home0.y) * t + Math.cos(t * 7) * 90,
    });
  }
  game.ship.cargo = { ore: 5, ice: 3, tech: 2, relic: 1 };
  game.ship.x = anchor.x + 120; game.ship.y = anchor.y + 80;
  game.ship.angle = Math.atan2(dest.y - game.ship.y, dest.x - game.ship.x);
  game.cam.x = game.ship.x - game.cam.w / 2; game.cam.y = game.ship.y - game.cam.h / 2;
  game.frozenCamera = true;
}
// Station: docked at a ring station, contract board posted, upgrades
// and trade on display, the station turning behind the panel.
export function stageStation(game) {
  richShip(game, { credits: 642, fuel: 58, hull: 96 }); chartSome(game, 9); seedLog(game);
  addLog(game, 'Docked at <b>Farlight Depot</b>. The dock crew waves us in.', '');
  const station = game.galaxy.stations[3] || game.galaxy.stations[0];
  game.ship.x = station.x + 120; game.ship.y = station.y - 150;
  game.ship.angle = Math.atan2(station.y - game.ship.y, station.x - game.ship.x);
  game.offers = makeContractOffers(station, game.galaxy, game.rng);
  game.cam.x = station.x - game.cam.w * 0.5; game.cam.y = station.y - game.cam.h * 0.42;
  game.frozenCamera = true; game.dockedAt = station;
}
export function stageShot(game, name) {
  if (name === 'cover') stageCover(game);
  else if (name === 'surface') stageSurface(game);
  else if (name === 'chart') stageChart(game);
  else if (name === 'station') stageStation(game);
}
