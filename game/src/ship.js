// ship.js — the SS Aurora and everything that can hurt it. Flight
// physics, the seven upgrade tracks, guardian drones and cannon fire
// are simulated here as pure functions of state and time: no canvas,
// no DOM, so the same code drives play and automated tests alike.

import { WORLD_W, WORLD_H } from './world.js';

// Seven upgrade tracks, three levels each. Costs are in credits.
export const UPGRADES = {
  engine:  { label: 'Ion Engine',    costs: [60, 120, 220], note: '+18% thrust & top speed' },
  tank:    { label: 'Fuel Tank',     costs: [50, 110, 200], note: '+45 max fuel' },
  hull:    { label: 'Hull Plating',  costs: [55, 115, 210], note: '+35 max hull' },
  scanner: { label: 'Scanner Array', costs: [45, 100, 190], note: 'faster scans, longer range' },
  cargo:   { label: 'Cargo Hold',    costs: [40, 90, 170],  note: '+8 cargo space' },
  cannon:  { label: 'Pulse Cannon',  costs: [65, 130, 240], note: '+1 damage, faster fire' },
  shield:  { label: 'Aegis Shield',  costs: [70, 140, 250], note: '+30 shield, regenerates' },
};

export function newShip(home) {
  return {
    x: home.x + 90, y: home.y - 60, vx: 0, vy: 0, angle: -0.6,
    fuel: 100, hull: 100, shield: 0, shieldTimer: 0,
    credits: 120, cargo: { ore: 0, ice: 0, tech: 0, relic: 0 },
    keys: 0, score: 0, kills: 0, landings: 0,
    upgrades: { engine: 0, tank: 0, hull: 0, scanner: 0, cargo: 0, cannon: 0, shield: 0 },
    fireTimer: 0, invuln: 0, thrusting: false, boosting: false,
    scanPulse: 0, dead: false,
  };
}

// Derived stats from upgrade levels — one place, used everywhere.
export function shipStats(ship) {
  const u = ship.upgrades;
  return {
    maxFuel: 100 + u.tank * 45,
    maxHull: 100 + u.hull * 35,
    maxShield: u.shield * 30,
    cargoCap: 10 + u.cargo * 8,
    thrust: 260 * (1 + u.engine * 0.18),
    topSpeed: 300 * (1 + u.engine * 0.18),
    scanRate: 0.34 * (1 + u.scanner * 0.45),
    scanRange: 210 + u.scanner * 55,
    cannonDamage: 1 + u.cannon,
    fireRate: 0.26 - u.cannon * 0.045,
  };
}

export function cargoUsed(ship) {
  return ship.cargo.ore + ship.cargo.ice + ship.cargo.tech + ship.cargo.relic;
}

// Add cargo respecting capacity; returns how many actually fit.
export function addCargo(ship, kind, amount) {
  const room = shipStats(ship).cargoCap - cargoUsed(ship);
  const added = Math.max(0, Math.min(amount, room));
  ship.cargo[kind] += added;
  return added;
}

// One simulation step for the ship. input: {ax, ay, boost, scan} in -1..1.
// Returns events the caller turns into log lines, sounds and particles.
export function stepShip(ship, input, dt, galaxy) {
  const events = [];
  const st = shipStats(ship);
  const inNebula = galaxy.nebulae.some((n) => Math.hypot(n.x - ship.x, n.y - ship.y) < n.r);
  const drag = inNebula ? 0.55 : 0.22;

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
  const speed = Math.hypot(ship.vx, ship.vy);
  const cap = st.topSpeed * (ship.boosting ? 1.9 : 1);
  if (speed > cap) { ship.vx *= cap / speed; ship.vy *= cap / speed; }
  ship.vx *= Math.exp(-drag * dt);
  ship.vy *= Math.exp(-drag * dt);
  ship.x = Math.max(30, Math.min(WORLD_W - 30, ship.x + ship.vx * dt));
  ship.y = Math.max(30, Math.min(WORLD_H - 30, ship.y + ship.vy * dt));

  // Shield regenerates after 4 quiet seconds.
  ship.shieldTimer += dt;
  if (ship.shieldTimer > 4 && ship.shield < st.maxShield) {
    ship.shield = Math.min(st.maxShield, ship.shield + dt * 7);
  }
  ship.fireTimer = Math.max(0, ship.fireTimer - dt);
  ship.invuln = Math.max(0, ship.invuln - dt);
  ship.scanPulse = input.scan ? Math.min(1, ship.scanPulse + dt * 2.2) : Math.max(0, ship.scanPulse - dt * 3);

  // Asteroid bumps: cheap circle collision, damage scales with speed.
  for (const a of galaxy.asteroids) {
    const d = Math.hypot(a.x - ship.x, a.y - ship.y);
    if (d < a.r + 14 && ship.invuln <= 0) {
      const dmg = Math.round(4 + speed * 0.05);
      events.push({ type: 'damage', amount: dmg, source: 'asteroid' });
      const push = Math.max(1, d);
      ship.vx += ((ship.x - a.x) / push) * 120;
      ship.vy += ((ship.y - a.y) / push) * 120;
      ship.invuln = 0.7;
    }
  }
  return events;
}

// Apply damage through the shield first. Returns true if the ship died.
export function damageShip(ship, amount) {
  if (ship.dead) return true;
  ship.shieldTimer = 0;
  const absorbed = Math.min(ship.shield, amount);
  ship.shield -= absorbed;
  ship.hull -= amount - absorbed;
  if (ship.hull <= 0) { ship.hull = 0; ship.dead = true; return true; }
  return false;
}

// ---- Drones: anomaly guards and occasional deep-space hunters ----
export function spawnDrones(galaxy) {
  const drones = [];
  let id = 0;
  for (const an of galaxy.anomalies) {
    for (let i = 0; i < an.guard; i++) {
      const ang = (i / an.guard) * Math.PI * 2;
      drones.push({
        id: id++, homeAnomaly: an.id, x: an.x + Math.cos(ang) * 130, y: an.y + Math.sin(ang) * 130,
        vx: 0, vy: 0, hp: 3 + an.guard, angle: 0, fireTimer: 1 + i * 0.4, alive: true,
      });
    }
  }
  return drones;
}

export function stepDrones(drones, ship, dt, bullets) {
  const events = [];
  // Drones fight at a standoff ring instead of ramming: they close to
  // firing range, back off when crowded, and strafe slowly in between.
  // That keeps fights readable — the player can always see the shot
  // coming and has room to break away toward a station.
  for (const d of drones) {
    if (!d.alive) continue;
    const dx = ship.x - d.x, dy = ship.y - d.y;
    const dist = Math.hypot(dx, dy);
    d.angle = Math.atan2(dy, dx);
    if (dist < 560 && !ship.dead) {
      // Chase to a standoff ring, then strafe and shoot.
      const want = dist > 210 ? 1 : dist < 140 ? -0.7 : 0.15;
      d.vx += (dx / Math.max(1, dist)) * 190 * want * dt;
      d.vy += (dy / Math.max(1, dist)) * 190 * want * dt;
      d.fireTimer -= dt;
      if (d.fireTimer <= 0 && dist < 430) {
        d.fireTimer = 1.15 + Math.random() * 0.5;
        bullets.push({ x: d.x, y: d.y, vx: (dx / dist) * 330, vy: (dy / dist) * 330, hostile: true, life: 1.6, dmg: 6 });
        events.push({ type: 'drone-fire', x: d.x, y: d.y });
      }
    } else {
      d.vx *= Math.exp(-0.8 * dt); d.vy *= Math.exp(-0.8 * dt);
    }
    const sp = Math.hypot(d.vx, d.vy);
    if (sp > 215) { d.vx *= 215 / sp; d.vy *= 215 / sp; }
    d.x += d.vx * dt; d.y += d.vy * dt;
    if (dist < 30 && ship.invuln <= 0) {
      events.push({ type: 'damage', amount: 8, source: 'drone ram' });
      ship.invuln = 0.8;
    }
  }
  return events;
}

// Bullets both ways. Returns hit events for effects and scoring.
export function stepBullets(bullets, ship, drones, dt) {
  const events = [];
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    let dead = b.life <= 0;
    if (!dead && b.hostile) {
      if (Math.hypot(b.x - ship.x, b.y - ship.y) < 16 && ship.invuln <= 0) {
        events.push({ type: 'damage', amount: b.dmg, source: 'drone fire' });
        ship.invuln = 0.25;
        dead = true;
      }
    } else if (!dead) {
      for (const d of drones) {
        if (d.alive && Math.hypot(b.x - d.x, b.y - d.y) < 18) {
          d.hp -= b.dmg;
          events.push({ type: 'drone-hit', x: d.x, y: d.y, killed: d.hp <= 0, drone: d });
          if (d.hp <= 0) { d.alive = false; ship.kills++; }
          dead = true;
          break;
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
  const dx = aimX - ship.x, dy = aimY - ship.y;
  const d = Math.max(1, Math.hypot(dx, dy));
  bullets.push({
    x: ship.x + (dx / d) * 20, y: ship.y + (dy / d) * 20,
    vx: (dx / d) * 620 + ship.vx * 0.4, vy: (dy / d) * 620 + ship.vy * 0.4,
    hostile: false, life: 0.9, dmg: st.cannonDamage,
  });
  return true;
}
