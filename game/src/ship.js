// ship.js — the SS Aurora and everything that can hurt it. Flight
// physics, seven upgrade tracks, guardian drones and cannon fire
// are pure functions of state and time: no canvas, no DOM, so the
// same code drives the game and its automated play-tests.

import { WORLD_W, WORLD_H } from './world.js';

// Seven upgrade tracks, three levels each, priced in credits.
export const UPGRADES = {
  engine: { label: 'Ion Engine', costs: [60, 120, 220], note: '+18% thrust & top speed' },
  tank: { label: 'Fuel Tank', costs: [50, 110, 200], note: '+45 max fuel' },
  hull: { label: 'Hull Plating', costs: [55, 115, 210], note: '+35 max hull' },
  scanner: { label: 'Scanner Array', costs: [45, 100, 190], note: 'faster scans, longer range' },
  cargo: { label: 'Cargo Hold', costs: [40, 90, 170], note: '+8 cargo space' },
  cannon: { label: 'Pulse Cannon', costs: [65, 130, 240], note: '+1 damage, faster fire' },
  shield: { label: 'Aegis Shield', costs: [70, 140, 250], note: '+30 shield, regenerates' },
};
export function newShip(home) {
  return {
    x: home.x + 90, y: home.y - 60, vx: 0, vy: 0, angle: -0.6,
    fuel: 100, hull: 100, shield: 0, shieldTimer: 0,
    credits: 120, cargo: { ore: 0, ice: 0, tech: 0, relic: 0 },
    keys: 0, score: 0, kills: 0, landings: 0,
    upgrades: { engine: 0, tank: 0, hull: 0, scanner: 0, cargo: 0, cannon: 0, shield: 0 },
    fireTimer: 0, invuln: 0, thrusting: false, boosting: false, scanPulse: 0, dead: false,
  };
}
// Every derived number in one place: HUD, shop, physics and the
// star chart's fuel ring all read the same stats.
export function shipStats(ship) {
  const u = ship.upgrades;
  return {
    maxFuel: 100 + u.tank * 45, maxHull: 100 + u.hull * 35, maxShield: u.shield * 30,
    cargoCap: 10 + u.cargo * 8, thrust: 260 * (1 + u.engine * 0.18), topSpeed: 300 * (1 + u.engine * 0.18),
    scanRate: 0.34 * (1 + u.scanner * 0.45), scanRange: 210 + u.scanner * 55,
    cannonDamage: 1 + u.cannon, fireRate: 0.26 - u.cannon * 0.045,
  };
}
export function cargoUsed(ship) {
  const c = ship.cargo;
  return c.ore + c.ice + c.tech + c.relic;
}
// Add cargo up to capacity; returns how many units actually fit.
export function addCargo(ship, kind, amount) {
  const added = Math.max(0, Math.min(amount, shipStats(ship).cargoCap - cargoUsed(ship)));
  ship.cargo[kind] += added;
  return added;
}
// One flight step. input is {ax, ay, boost, scan} with axes in
// -1..1. Returns events (fuel-empty, damage) for the caller.
export function stepShip(ship, input, dt, galaxy) {
  const events = [], st = shipStats(ship);
  const drag = galaxy.nebulae.some((n) => Math.hypot(n.x - ship.x, n.y - ship.y) < n.r) ? 0.55 : 0.22;
  ship.thrusting = (input.ax !== 0 || input.ay !== 0) && ship.fuel > 0;
  ship.boosting = ship.thrusting && input.boost && ship.fuel > 0;
  if (ship.thrusting) {
    const boostMul = ship.boosting ? 2.1 : 1;
    ship.vx += input.ax * st.thrust * boostMul * dt;
    ship.vy += input.ay * st.thrust * boostMul * dt;
    ship.angle = Math.atan2(input.ay, input.ax);
    ship.fuel = Math.max(0, ship.fuel - dt * (ship.boosting ? 5.2 : 1.35));
    if (ship.fuel === 0) events.push({ type: 'fuel-empty' });
  }
  const speed = Math.hypot(ship.vx, ship.vy), cap = st.topSpeed * (ship.boosting ? 1.9 : 1);
  if (speed > cap) { ship.vx *= cap / speed; ship.vy *= cap / speed; }
  const keep = Math.exp(-drag * dt);
  ship.vx *= keep; ship.vy *= keep;
  ship.x = Math.max(30, Math.min(WORLD_W - 30, ship.x + ship.vx * dt));
  ship.y = Math.max(30, Math.min(WORLD_H - 30, ship.y + ship.vy * dt));
  // Shields regrow after four quiet seconds.
  ship.shieldTimer += dt;
  if (ship.shieldTimer > 4 && ship.shield < st.maxShield) ship.shield = Math.min(st.maxShield, ship.shield + dt * 7);
  ship.fireTimer = Math.max(0, ship.fireTimer - dt);
  ship.invuln = Math.max(0, ship.invuln - dt);
  ship.scanPulse = input.scan ? Math.min(1, ship.scanPulse + dt * 2.2) : Math.max(0, ship.scanPulse - dt * 3);
  // Asteroid bumps: damage scales with speed, plus a shove away so
  // one rock cannot grind the hull down.
  for (const a of galaxy.asteroids) {
    const d = Math.hypot(a.x - ship.x, a.y - ship.y);
    if (d < a.r + 14 && ship.invuln <= 0) {
      events.push({ type: 'damage', amount: Math.round(4 + speed * 0.05), source: 'asteroid' });
      const push = Math.max(1, d);
      ship.vx += ((ship.x - a.x) / push) * 120; ship.vy += ((ship.y - a.y) / push) * 120;
      ship.invuln = 0.7;
    }
  }
  return events;
}
// Damage lands on the shield first. Returns true if the ship died.
export function damageShip(ship, amount) {
  if (ship.dead) return true;
  ship.shieldTimer = 0;
  const absorbed = Math.min(ship.shield, amount);
  ship.shield -= absorbed; ship.hull -= amount - absorbed;
  if (ship.hull <= 0) { ship.hull = 0; ship.dead = true; return true; }
  return false;
}
// Guards spawn in a ring around their anomaly; the first is its
// warden. Deep-space hunters are spawned by main.js on a timer.
export function spawnDrones(galaxy) {
  const drones = [];
  let id = 0;
  for (const an of galaxy.anomalies) {
    for (let i = 0; i < an.guard; i++) {
      const ang = (i / an.guard) * Math.PI * 2;
      drones.push({
        id: id++, homeAnomaly: an.id, x: an.x + Math.cos(ang) * 130, y: an.y + Math.sin(ang) * 130,
        vx: 0, vy: 0, hp: 3 + an.guard, angle: 0, fireTimer: 1 + i * 0.4, alive: true, warden: i === 0,
      });
    }
  }
  return drones;
}
// Drones close to firing range, back off when crowded, and strafe
// in between — shots stay dodgeable, retreat stays an option.
export function stepDrones(drones, ship, dt, bullets) {
  const events = [];
  for (const d of drones) {
    if (!d.alive) continue;
    const dx = ship.x - d.x, dy = ship.y - d.y, dist = Math.hypot(dx, dy);
    d.angle = Math.atan2(dy, dx);
    if (dist < 560 && !ship.dead) {
      const want = dist > 210 ? 1 : dist < 140 ? -0.7 : 0.15;
      const accel = d.homeAnomaly ? 190 : 225; // hunters press harder
      d.vx += (dx / Math.max(1, dist)) * accel * want * dt;
      d.vy += (dy / Math.max(1, dist)) * accel * want * dt;
      d.fireTimer -= dt;
      if (d.fireTimer <= 0 && dist < 430) {
        d.fireTimer = 1.15 + Math.random() * 0.5;
        bullets.push({ x: d.x, y: d.y, vx: (dx / dist) * 330, vy: (dy / dist) * 330, hostile: true, life: 1.6, dmg: 6 });
        events.push({ type: 'drone-fire', x: d.x, y: d.y });
      }
    } else {
      const keep = Math.exp(-0.8 * dt);
      d.vx *= keep; d.vy *= keep;
    }
    const sp = Math.hypot(d.vx, d.vy), cap = d.homeAnomaly ? 215 : 245;
    if (sp > cap) { d.vx *= cap / sp; d.vy *= cap / sp; }
    d.x += d.vx * dt; d.y += d.vy * dt;
    if (dist < 30 && ship.invuln <= 0) {
      events.push({ type: 'damage', amount: 8, source: 'drone ram' });
      ship.invuln = 0.8;
    }
  }
  return events;
}
// Bullets both ways; returns hit events for effects and scoring.
export function stepBullets(bullets, ship, drones, dt) {
  const events = [];
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    let dead = b.life <= 0;
    if (!dead && b.hostile) {
      if (Math.hypot(b.x - ship.x, b.y - ship.y) < 16 && ship.invuln <= 0) {
        events.push({ type: 'damage', amount: b.dmg, source: 'drone fire' });
        ship.invuln = 0.25; dead = true;
      }
    } else if (!dead) {
      for (const d of drones) {
        if (d.alive && Math.hypot(b.x - d.x, b.y - d.y) < 18) {
          d.hp -= b.dmg;
          events.push({ type: 'drone-hit', x: d.x, y: d.y, killed: d.hp <= 0, drone: d });
          if (d.hp <= 0) { d.alive = false; ship.kills++; }
          dead = true; break;
        }
      }
    }
    if (dead) bullets.splice(i, 1);
  }
  return events;
}
export function fireCannon(ship, aimX, aimY, bullets) {
  const st = shipStats(ship);
  if (ship.fireTimer > 0 || ship.dead) return false;
  ship.fireTimer = st.fireRate;
  const dx = aimX - ship.x, dy = aimY - ship.y, d = Math.max(1, Math.hypot(dx, dy));
  bullets.push({
    x: ship.x + (dx / d) * 20, y: ship.y + (dy / d) * 20,
    vx: (dx / d) * 620 + ship.vx * 0.4, vy: (dy / d) * 620 + ship.vy * 0.4,
    hostile: false, life: 0.9, dmg: st.cannonDamage,
  });
  return true;
}
