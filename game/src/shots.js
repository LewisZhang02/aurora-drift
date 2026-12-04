// shots.js — staging the four screenshots from real game states.
// Opening the page with ?shot=cover (or station / victory) arranges
// a scene the game's own systems produce in play — a rich mid-voyage
// ship, charted worlds, a written log — so the maker can photograph
// it. Nothing is drawn specially for the camera.

import { burst } from './render.js';
import { addLog } from './ui.js';

// A ship deep into its voyage: upgrades bought, cargo aboard, one
// Star Key already in hand, mission clock at 07:42.
function outfitVeteranShip(game, overrides) {
  const ship = game.ship;
  ship.upgrades = { engine: 1, tank: 1, hull: 1, scanner: 2, cargo: 1, cannon: 1, shield: 1 };
  ship.fuel = 96;
  ship.hull = 118;
  ship.shield = 24;
  ship.credits = 486;
  ship.cargo = { ore: 5, ice: 3, tech: 2, relic: 1 };
  ship.keys = 1;
  ship.kills = 4;
  ship.landings = 6;
  ship.score = 1840;
  Object.assign(ship, overrides || {});
  game.soldOnce = true;
  game.time = 462;
}

function chartFirstWorlds(game, count) {
  game.galaxy.planets.slice(0, count).forEach((planet, i) => {
    planet.charted = true;
    planet.scan = 1;
    planet.visited = i % 3;
  });
  game.chartedCount = count;
}

// Replay a believable voyage into the captain's log, timestamps and all.
function replayVoyageLog(game) {
  const planets = game.galaxy.planets;
  const entries = [
    [14, 'Left Port Lumen. The Expanse is dark, but the charts are ours to draw.', ''],
    [97, 'Charted <b>' + planets[0].name + '</b> — first world of the voyage. +100', 'good'],
    [183, 'Landed on <b>' + planets[1].name + '</b>: loaded 3 ore, 1 tech.', ''],
    [261, 'Sold cargo at Kestrel Dock for 212 credits. Refuelled and repaired.', 'gold'],
    [344, 'Drone ambush near Anomaly Vigil — destroyed 2 drones. Hull holding.', 'bad'],
    [408, '<b>STAR KEY recovered</b> from Anomaly Vigil! (1/3)', 'gold'],
    [455, 'Scanner Array upgraded to Mk II at Farlight Depot.', 'good'],
  ];
  for (const [at, text, tone] of entries) {
    game.time = at;
    addLog(game, text, tone);
  }
  game.time = 462;
}

// How much company a planet keeps: worlds, stations, anomalies and
// rocks nearby. The cover wants a busy frame, not empty space.
function neighborhoodScore(game, planet) {
  let score = 0;
  for (const other of game.galaxy.planets) {
    if (other !== planet && Math.hypot(other.x - planet.x, other.y - planet.y) < 760) score += 2;
  }
  for (const station of game.galaxy.stations) {
    if (Math.hypot(station.x - planet.x, station.y - planet.y) < 760) score += 3;
  }
  for (const anomaly of game.galaxy.anomalies) {
    if (Math.hypot(anomaly.x - planet.x, anomaly.y - planet.y) < 760) score += 2;
  }
  for (const rock of game.galaxy.asteroids) {
    if (Math.hypot(rock.x - planet.x, rock.y - planet.y) < 520) score += 0.4;
  }
  return score;
}

// Cover scene: mid-scan of a ringed world, drones closing in,
// cannon fire in flight, the whole HUD telling the story.
export function stageCover(game) {
  outfitVeteranShip(game);
  chartFirstWorlds(game, 7);
  replayVoyageLog(game);
  const candidates = game.galaxy.planets.filter((planet) => planet.ring && !planet.charted);
  candidates.sort((a, b) => neighborhoodScore(game, b) - neighborhoodScore(game, a));
  const planet = candidates[0] || game.galaxy.planets[8];
  planet.charted = false;
  planet.scan = 0.68;

  const ship = game.ship;
  ship.x = planet.x - 205;
  ship.y = planet.y + 165;
  ship.angle = Math.atan2(planet.y - ship.y, planet.x - ship.x);
  ship.vx = 40;
  ship.vy = -18;
  ship.thrusting = true;
  ship.scanPulse = 0.85;

  const drones = game.drones.filter((drone) => drone.alive);
  if (drones[0]) {
    drones[0].x = planet.x + 235;
    drones[0].y = planet.y - 105;
    drones[0].hp = 2;
    drones[0].angle = Math.atan2(ship.y - drones[0].y, ship.x - drones[0].x);
  }
  if (drones[1]) {
    drones[1].x = planet.x + 300;
    drones[1].y = planet.y + 95;
    drones[1].angle = Math.atan2(ship.y - drones[1].y, ship.x - drones[1].x);
  }
  game.bullets.push(
    { x: ship.x + 120, y: ship.y - 40, vx: 620, vy: -160, hostile: false, life: 0.8, dmg: 2 },
    { x: ship.x + 190, y: ship.y - 58, vx: 620, vy: -160, hostile: false, life: 0.8, dmg: 2 },
    { x: planet.x + 180, y: planet.y - 90, vx: -330, vy: 90, hostile: true, life: 1.2, dmg: 6 },
  );
  burst(game.particles, planet.x - 60, planet.y - 40, '#5ee7ff', 26, 90, 1.1, 3);
  burst(game.particles, ship.x - 20, ship.y + 8, '#ffb35c', 16, 70, 0.8, 3);
  game.cam.x = ship.x - game.cam.w * 0.37;
  game.cam.y = ship.y - game.cam.h * 0.58;
  game.frozenCamera = true;
  game.bannerText = 'CHARTING ' + planet.name.toUpperCase() + '…';
}

// Station scene: docked at Farlight Depot, mid-shopping.
export function stageStation(game) {
  outfitVeteranShip(game, { credits: 642, fuel: 58, hull: 96 });
  chartFirstWorlds(game, 9);
  replayVoyageLog(game);
  addLog(game, 'Docked at <b>Farlight Depot</b>. The dock crew waves us in.', '');
  const station = game.galaxy.stations[3] || game.galaxy.stations[0];
  game.ship.x = station.x + 70;
  game.ship.y = station.y - 40;
  game.cam.x = game.ship.x - game.cam.w / 2;
  game.cam.y = game.ship.y - game.cam.h / 2;
  game.frozenCamera = true;
  game.dockedAt = station;
}

// Victory scene: all keys spent, the Beacon lit, score on screen.
export function stageVictory(game) {
  outfitVeteranShip(game, { keys: 3, kills: 9, landings: 14, score: 2650, credits: 388, hull: 121, fuel: 74 });
  chartFirstWorlds(game, 16);
  for (const anomaly of game.galaxy.anomalies) anomaly.keyTaken = true;
  game.galaxy.beacon.lit = true;
  replayVoyageLog(game);
  addLog(game, '<b>THE AURORA BEACON BURNS AGAIN.</b> The lanes are lit.', 'gold');
  const beacon = game.galaxy.beacon;
  game.ship.x = beacon.x - 190;
  game.ship.y = beacon.y + 130;
  game.ship.angle = Math.atan2(beacon.y - game.ship.y, beacon.x - game.ship.x);
  burst(game.particles, beacon.x, beacon.y, '#ffffff', 60, 180, 1.6, 3.4);
  burst(game.particles, beacon.x, beacon.y, '#5ee7ff', 40, 120, 1.4, 3);
  game.cam.x = game.ship.x - game.cam.w * 0.42;
  game.cam.y = game.ship.y - game.cam.h * 0.5;
  game.frozenCamera = true;
  game.finished = true;
  game.won = true;
}

export function stageShot(game, name) {
  if (name === 'cover') stageCover(game);
  else if (name === 'station') stageStation(game);
  else if (name === 'victory') stageVictory(game);
}
