// shots.js — deterministic screenshot staging. Opening the game with
// ?shot=cover (or title / station / victory) arranges a real, playable
// scene from the game's own systems so the maker can photograph it.
// These are the same states a player reaches; nothing is faked or drawn
// specially for the camera.

import { burst } from './render.js';
import { addLog } from './ui.js';

function richShip(game, overrides) {
  const ship = game.ship;
  ship.upgrades = { engine: 1, tank: 1, hull: 1, scanner: 2, cargo: 1, cannon: 1, shield: 1 };
  ship.fuel = 96; ship.hull = 118; ship.shield = 24;
  ship.credits = 486;
  ship.cargo = { ore: 5, ice: 3, tech: 2, relic: 1 };
  ship.keys = 1; ship.kills = 4; ship.landings = 6; ship.score = 1840;
  Object.assign(ship, overrides || {});
  game.soldOnce = true;
  game.time = 462; // 07:42 on the mission clock
}

function chartSome(game, n) {
  game.galaxy.planets.slice(0, n).forEach((p, i) => {
    p.charted = true; p.scan = 1; p.visited = i % 3;
  });
  game.chartedCount = n;
}

function seedLog(game) {
  const entries = [
    [14, 'Left Port Lumen. The Expanse is dark, but the charts are ours to draw.', ''],
    [97, 'Charted <b>' + game.galaxy.planets[0].name + '</b> — first world of the voyage. +100', 'good'],
    [183, 'Landed on <b>' + game.galaxy.planets[1].name + '</b>: loaded 3 ore, 1 tech.', ''],
    [261, 'Sold cargo at Kestrel Dock for 212 credits. Refuelled and repaired.', 'gold'],
    [344, 'Drone ambush near Anomaly Vigil — destroyed 2 drones. Hull holding.', 'bad'],
    [408, '<b>STAR KEY recovered</b> from Anomaly Vigil! (1/3)', 'gold'],
    [455, 'Scanner Array upgraded to Mk II at Farlight Depot.', 'good'],
  ];
  for (const [t, text, tone] of entries) { game.time = t; addLog(game, text, tone); }
  game.time = 462;
}

// Cover: mid-voyage action — scanning a ringed world, drones closing in,
// full HUD, objective and log all telling the story at a glance.
export function stageCover(game) {
  richShip(game);
  chartSome(game, 7);
  seedLog(game);
  // Pick the ringed world with the richest neighbourhood, so the frame
  // holds more than one destination: other worlds, a station, a belt.
  const neighbours = (p) => {
    let n = 0;
    for (const q of game.galaxy.planets) if (q !== p && Math.hypot(q.x - p.x, q.y - p.y) < 760) n += 2;
    for (const s of game.galaxy.stations) if (Math.hypot(s.x - p.x, s.y - p.y) < 760) n += 3;
    for (const a of game.galaxy.anomalies) if (Math.hypot(a.x - p.x, a.y - p.y) < 760) n += 2;
    for (const a of game.galaxy.asteroids) if (Math.hypot(a.x - p.x, a.y - p.y) < 520) n += 0.4;
    return n;
  };
  const planet = game.galaxy.planets
    .filter((p) => p.ring && !p.charted)
    .sort((a, b) => neighbours(b) - neighbours(a))[0] || game.galaxy.planets[8];
  planet.charted = false; planet.scan = 0.68;
  const ship = game.ship;
  ship.x = planet.x - 205; ship.y = planet.y + 165;
  ship.angle = Math.atan2(planet.y - ship.y, planet.x - ship.x);
  ship.vx = 40; ship.vy = -18;
  ship.thrusting = true; ship.scanPulse = 0.85;
  // Two drones in frame, one already hit; cannon fire in flight.
  const drones = game.drones.filter((d) => d.alive);
  if (drones[0]) { drones[0].x = planet.x + 235; drones[0].y = planet.y - 105; drones[0].hp = 2; drones[0].angle = Math.atan2(ship.y - drones[0].y, ship.x - drones[0].x); }
  if (drones[1]) { drones[1].x = planet.x + 300; drones[1].y = planet.y + 95; drones[1].angle = Math.atan2(ship.y - drones[1].y, ship.x - drones[1].x); }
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

// Station: docked, mid-upgrade, credits and cargo on display.
export function stageStation(game) {
  richShip(game, { credits: 642, fuel: 58, hull: 96 });
  chartSome(game, 9);
  seedLog(game);
  addLog(game, 'Docked at <b>Farlight Depot</b>. The dock crew waves us in.', '');
  const station = game.galaxy.stations[3] || game.galaxy.stations[0];
  game.ship.x = station.x + 70; game.ship.y = station.y - 40;
  game.cam.x = game.ship.x - game.cam.w / 2;
  game.cam.y = game.ship.y - game.cam.h / 2;
  game.frozenCamera = true;
  game.dockedAt = station;
}

// Victory: the Beacon lit, final score on screen.
export function stageVictory(game) {
  richShip(game, { keys: 3, kills: 9, landings: 14, score: 2650, credits: 388, hull: 121, fuel: 74 });
  chartSome(game, 16);
  game.galaxy.anomalies.forEach((a) => { a.keyTaken = true; });
  game.galaxy.beacon.lit = true;
  seedLog(game);
  addLog(game, '<b>THE AURORA BEACON BURNS AGAIN.</b> The lanes are lit.', 'gold');
  const b = game.galaxy.beacon;
  game.ship.x = b.x - 190; game.ship.y = b.y + 130;
  game.ship.angle = Math.atan2(b.y - game.ship.y, b.x - game.ship.x);
  burst(game.particles, b.x, b.y, '#ffffff', 60, 180, 1.6, 3.4);
  burst(game.particles, b.x, b.y, '#5ee7ff', 40, 120, 1.4, 3);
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
