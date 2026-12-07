// shots.js — deterministic screenshot staging. ?shot=cover (or surface /
// chart / station) arranges a real, playable scene from the game's own
// systems so the maker can photograph it: the same states a player
// reaches, nothing faked for the camera.

import { burst, shockwave, debris, sparkleBurst, popText } from './particles.js';
import { createSurface } from './surface.js';
import { makeContractOffers } from './contracts.js';
import { addLog, banner } from './ui.js';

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
// Cover: the relighting — the SS Aurora before the Beacon as its
// pillar of light climbs the sky, all three Star Keys spent, a
// ringed world behind, the log recording the voyage's last minute.
export function stageCover(game) {
  richShip(game, { keys: 3, kills: 8, score: 3420, fuel: 74, hull: 104, credits: 618 });
  chartSome(game, 14); seedLog(game);
  game.codex = ['terran-0', 'terran-2', 'desert-1', 'ice-2', 'ocean-0', 'ocean-1', 'ruins-1', 'ruins-2', 'crystal-2', 'gas-0', 'gas-2', 'volcanic-1', 'volcanic-2', 'desert-0', 'ice-0', 'crystal-0', 'ruins-0', 'ocean-2'];
  game.contractsDone = 4;
  game.achievements = ['first-chart', 'half-sky', 'keybearer', 'lane-keeper', 'drone-hunter', 'archivist', 'contractor', 'beacon-lighter'];
  game.contracts = [{
    id: 'shot-haul-2', title: 'Cargo run', kind: 'haul', cargoKind: 'relic', amount: 1,
    destId: game.galaxy.stations[1].name, progress: 0, reward: 210, score: 150,
    from: 'Kestrel Dock', text: 'Deliver 1 relic to ' + game.galaxy.stations[1].name,
  }];
  addLog(game, '<b>Achievement — Lane Keeper.</b> Hold all 3 Star Keys. (7/9)', 'gold');
  addLog(game, '<b>STAR KEY recovered</b> from Anomaly Vigil! (3/3) — the Beacon awaits.', 'gold');
  addLog(game, '<b>THE AURORA BEACON BURNS AGAIN.</b> Light rolls down the lanes, world to world.', 'gold');
  const beacon = game.galaxy.beacon;
  beacon.lit = true;
  // No world shares this corner of the sky, so the frame is built
  // from the Beacon, the ship, and the last guardians' wreckage.
  const ship = game.ship;
  ship.x = beacon.x - 205; ship.y = beacon.y + 135;
  ship.angle = Math.atan2(beacon.y - ship.y, beacon.x - ship.x);
  ship.vx = 34; ship.vy = -16; ship.thrusting = true; ship.scanPulse = 0.8;
  // The relighting, mid-bloom: waves, sparks and the score pop.
  burst(game.particles, beacon.x, beacon.y, '#ffffff', 90, 260, 2, 3.8);
  burst(game.particles, beacon.x, beacon.y, '#5ee7ff', 60, 180, 1.8, 3.2);
  burst(game.particles, beacon.x, beacon.y, '#ffd166', 36, 130, 2.2, 2.8);
  shockwave(game.particles, beacon.x, beacon.y, '#ffffff', 400, 1.9);
  shockwave(game.particles, beacon.x, beacon.y, '#5ee7ff', 250, 1.5);
  sparkleBurst(game.particles, beacon.x, beacon.y, '#ffd166', 26);
  popText(game.particles, beacon.x, beacon.y - 150, 'THE LANES BURN AGAIN', '#ffffff');
  burst(game.particles, ship.x - 20, ship.y + 8, '#ffb35c', 14, 70, 0.8, 3);
  // The last guardians: one burning at the right, one closing high,
  // tracers still in the air — the price of the keys, on screen.
  const guards = game.drones.filter((d) => d.alive);
  const face = (d, x, y) => { d.x = x; d.y = y; d.angle = Math.atan2(ship.y - y, ship.x - x); };
  if (guards[0]) {
    face(guards[0], beacon.x + 225, beacon.y + 165); guards[0].hp = 1;
    burst(game.particles, guards[0].x, guards[0].y, '#ffb35c', 56, 180, 1.2, 4.4);
    burst(game.particles, guards[0].x, guards[0].y, '#ffffff', 20, 110, 0.8, 3.2);
    debris(game.particles, guards[0].x, guards[0].y, '#ff8c42', 22);
    shockwave(game.particles, guards[0].x, guards[0].y, '#ffb35c', 150, 1);
  }
  if (guards[1]) face(guards[1], beacon.x + 310, beacon.y - 130);
  game.bullets.push(
    { x: ship.x + 80, y: ship.y - 44, vx: 540, vy: -300, hostile: false, life: 0.8, dmg: 2 },
    { x: ship.x + 128, y: ship.y - 70, vx: 540, vy: -300, hostile: false, life: 0.8, dmg: 2 },
    { x: beacon.x + 260, y: beacon.y - 100, vx: -360, vy: 170, hostile: true, life: 1.2, dmg: 6 });
  // Frame it: Beacon centre, pillar climbing past the banner, ship
  // below-left, wreckage right, HUD panels clear of the action.
  game.cam.x = beacon.x - game.cam.w * 0.5;
  game.cam.y = beacon.y - game.cam.h * 0.56;
  game.frozenCamera = true;
  banner('THE AURORA BEACON BURNS AGAIN', 60000);
}
// Surface: rover mid-expedition on a crystal world, lander behind,
// a relic shrine glowing ahead, the sister world huge in the sky.
export function stageSurface(game) {
  richShip(game, { keys: 1, score: 1980 }); chartSome(game, 8);
  game.codex = CODEX_9.slice(); // same voyage as the cover: 9 pages in
  game.achievements = ['first-chart', 'keybearer'];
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
  game.achievements = ['first-chart', 'half-sky', 'keybearer', 'drone-hunter', 'archivist', 'contractor'];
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
  game.achievements = ['first-chart', 'half-sky', 'keybearer', 'drone-hunter', 'contractor'];
  game.codex = CODEX_9.slice(); game.contractsDone = 3;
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
