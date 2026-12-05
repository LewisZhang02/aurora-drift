// ship.js — the SS Aurora and everything that can hurt it.
// Flight physics, the seven upgrade tracks, guardian drones and
// cannon fire live here as pure simulation: no canvas, no DOM.
// Callers receive small event objects and turn them into log lines,
// sounds and particle bursts. The drone wing has grown teeth since
// the first voyage: fast strikers strafe the second anomaly, and a
// heavy warden — burst fire, thick hull, a wider silhouette — holds
// the third, so each Star Key asks a different question of the
// cannon and the shield.

import { WORLD_W, WORLD_H } from './world.js';

// Seven tracks, three marks each; costs are credits per mark.
export const UPGRADES = {
  engine: { label: 'Ion Engine', costs: [60, 120, 220], note: '+18% thrust & top speed' },
  tank: { label: 'Fuel Tank', costs: [50, 110, 200], note: '+45 max fuel' },
  hull: { label: 'Hull Plating', costs: [55, 115, 210], note: '+35 max hull' },
  scanner: { label: 'Scanner Array', costs: [45, 100, 190], note: 'faster scans, longer range' },
  cargo: { label: 'Cargo Hold', costs: [40, 90, 170], note: '+8 cargo space' },
  cannon: { label: 'Pulse Cannon', costs: [65, 130, 240], note: '+1 damage, faster fire' },
  shield: { label: 'Aegis Shield', costs: [70, 140, 250], note: '+30 shield, regenerates' },
};

// A fresh ship undocks beside the home station with a starter purse.
export function newShip(home) {
  return {
    x: home.x + 90,
    y: home.y - 60,
    vx: 0,
    vy: 0,
    angle: -0.6,
    fuel: 100,
    hull: 100,
    shield: 0,
    shieldTimer: 0,
    credits: 120,
    cargo: { ore: 0, ice: 0, tech: 0, relic: 0 },
    keys: 0,
    score: 0,
    kills: 0,
    landings: 0,
    upgrades: { engine: 0, tank: 0, hull: 0, scanner: 0, cargo: 0, cannon: 0, shield: 0 },
    fireTimer: 0,
    invuln: 0,
    thrusting: false,
    boosting: false,
    scanPulse: 0,
    dead: false,
  };
}

// Every derived number the game needs, computed from upgrade marks
// in exactly one place so HUD, physics and shop can never disagree.
export function shipStats(ship) {
  const marks = ship.upgrades;
  return {
    maxFuel: 100 + marks.tank * 45,
    maxHull: 100 + marks.hull * 35,
    maxShield: marks.shield * 30,
    cargoCap: 10 + marks.cargo * 8,
    thrust: 260 * (1 + marks.engine * 0.18),
    topSpeed: 300 * (1 + marks.engine * 0.18),
    scanRate: 0.34 * (1 + marks.scanner * 0.45),
    scanRange: 210 + marks.scanner * 55,
    cannonDamage: 1 + marks.cannon,
    fireRate: 0.26 - marks.cannon * 0.045,
  };
}

export function cargoUsed(ship) {
  const hold = ship.cargo;
  return hold.ore + hold.ice + hold.tech + hold.relic;
}

// Load cargo up to capacity; returns the amount that actually fit.
export function addCargo(ship, kind, amount) {
  const room = shipStats(ship).cargoCap - cargoUsed(ship);
  const loaded = Math.max(0, Math.min(amount, room));
  ship.cargo[kind] += loaded;
  return loaded;
}

function insideNebula(ship, galaxy) {
  return galaxy.nebulae.some((cloud) => Math.hypot(cloud.x - ship.x, cloud.y - ship.y) < cloud.r);
}

// Advance the ship one step. input carries ax/ay in -1..1 plus the
// boost and scan flags. Returns events: damage and fuel-empty.
export function stepShip(ship, input, dt, galaxy) {
  const events = [];
  const stats = shipStats(ship);
  const drag = insideNebula(ship, galaxy) ? 0.55 : 0.22;

  const wantsThrust = input.ax !== 0 || input.ay !== 0;
  ship.thrusting = wantsThrust && ship.fuel > 0;
  ship.boosting = ship.thrusting && input.boost;
  if (ship.thrusting) {
    const boostFactor = ship.boosting ? 2.1 : 1;
    ship.vx += input.ax * stats.thrust * boostFactor * dt;
    ship.vy += input.ay * stats.thrust * boostFactor * dt;
    ship.angle = Math.atan2(input.ay, input.ax);
    const burn = ship.boosting ? 5.2 : 1.35;
    ship.fuel = Math.max(0, ship.fuel - burn * dt);
    if (ship.fuel === 0) events.push({ type: 'fuel-empty' });
  }

  const speed = Math.hypot(ship.vx, ship.vy);
  const speedCap = stats.topSpeed * (ship.boosting ? 1.9 : 1);
  if (speed > speedCap) {
    ship.vx *= speedCap / speed;
    ship.vy *= speedCap / speed;
  }
  const decay = Math.exp(-drag * dt);
  ship.vx *= decay;
  ship.vy *= decay;
  ship.x = Math.max(30, Math.min(WORLD_W - 30, ship.x + ship.vx * dt));
  ship.y = Math.max(30, Math.min(WORLD_H - 30, ship.y + ship.vy * dt));

  // The shield refills only after four seconds without a hit.
  ship.shieldTimer += dt;
  if (ship.shieldTimer > 4 && ship.shield < stats.maxShield) {
    ship.shield = Math.min(stats.maxShield, ship.shield + 7 * dt);
  }
  ship.fireTimer = Math.max(0, ship.fireTimer - dt);
  ship.invuln = Math.max(0, ship.invuln - dt);
  ship.scanPulse = input.scan
    ? Math.min(1, ship.scanPulse + 2.2 * dt)
    : Math.max(0, ship.scanPulse - 3 * dt);

  // Rock bumps: circle overlap, damage grows with impact speed,
  // and a short grace window stops a belt from shredding the hull.
  for (const rock of galaxy.asteroids) {
    const gap = Math.hypot(rock.x - ship.x, rock.y - ship.y);
    if (gap < rock.r + 14 && ship.invuln <= 0) {
      events.push({ type: 'damage', amount: Math.round(4 + speed * 0.05), source: 'asteroid' });
      const push = Math.max(1, gap);
      ship.vx += ((ship.x - rock.x) / push) * 120;
      ship.vy += ((ship.y - rock.y) / push) * 120;
      ship.invuln = 0.7;
    }
  }
  return events;
}

// Route damage through the shield first. True means the ship is lost.
export function damageShip(ship, amount) {
  if (ship.dead) return true;
  ship.shieldTimer = 0;
  const absorbed = Math.min(ship.shield, amount);
  ship.shield -= absorbed;
  ship.hull -= amount - absorbed;
  if (ship.hull <= 0) {
    ship.hull = 0;
    ship.dead = true;
    return true;
  }
  return false;
}

// ---- Guardian drones ----

// One ring of guards per anomaly, tougher where the guard is larger.
// The second anomaly fields a striker — quick, fragile, always
// strafing sideways. The third is held by a warden: slow, armoured,
// firing three-bolt bursts, worth a fat score bonus when it falls.
export function spawnDrones(galaxy) {
  const drones = [];
  let nextId = 0;
  galaxy.anomalies.forEach((anomaly, anomalyIndex) => {
    for (let i = 0; i < anomaly.guard; i++) {
      const angle = (i / anomaly.guard) * Math.PI * 2;
      let kind = 'guardian';
      let hp = 3 + anomaly.guard;
      if (anomalyIndex === 1 && i === 0) {
        kind = 'striker';
        hp = 4;
      }
      if (anomalyIndex === 2 && i === 0) {
        kind = 'warden';
        hp = 14;
      }
      drones.push({
        id: nextId++,
        kind,
        homeAnomaly: anomaly.id,
        x: anomaly.x + Math.cos(angle) * 130,
        y: anomaly.y + Math.sin(angle) * 130,
        vx: 0,
        vy: 0,
        hp,
        maxHp: hp,
        angle: 0,
        fireTimer: 1 + i * 0.4,
        strafeDir: i % 2 === 0 ? 1 : -1,
        alive: true,
      });
    }
  });
  return drones;
}

// How wide a drone is to incoming fire, and what its wreck is worth
// beyond the flat per-kill tally.
export function droneRadius(drone) {
  return drone.kind === 'warden' ? 27 : drone.kind === 'striker' ? 15 : 18;
}

export function droneBonus(drone) {
  return drone.kind === 'warden' ? 150 : drone.kind === 'striker' ? 40 : 0;
}

export function droneLabel(drone) {
  return drone.kind === 'warden' ? 'Warden' : drone.kind === 'striker' ? 'Striker' : 'Drone';
}

// Drones wake inside 560 units: close to a standoff ring, strafe,
// and fire on a loose cadence. Ramming range hurts both ways once.
export function stepDrones(drones, ship, dt, bullets) {
  const events = [];
  for (const drone of drones) {
    if (!drone.alive) continue;
    const dx = ship.x - drone.x;
    const dy = ship.y - drone.y;
    const dist = Math.hypot(dx, dy);
    drone.angle = Math.atan2(dy, dx);
    if (dist < 560 && !ship.dead) {
      const radial = dist > 210 ? 1 : dist < 140 ? -0.7 : 0.15;
      const reach = Math.max(1, dist);
      const thrust = drone.kind === 'warden' ? 120 : drone.kind === 'striker' ? 260 : 190;
      drone.vx += (dx / reach) * thrust * radial * dt;
      drone.vy += (dy / reach) * thrust * radial * dt;
      // Strikers never fly straight: a constant sideways strafe makes
      // leading them a skill, and flips when they cross the ship.
      if (drone.kind === 'striker') {
        drone.vx += (-dy / reach) * 150 * (drone.strafeDir || 1) * dt;
        drone.vy += (dx / reach) * 150 * (drone.strafeDir || 1) * dt;
        if (dist < 170) drone.strafeDir = -(drone.strafeDir || 1);
      }
      drone.fireTimer -= dt;
      if (drone.fireTimer <= 0 && dist < 430) {
        if (drone.kind === 'warden') {
          // Three-bolt fan: dodge the spread or eat the middle bolt.
          drone.fireTimer = 1.9 + Math.random() * 0.5;
          const base = Math.atan2(dy, dx);
          for (const spread of [-0.16, 0, 0.16]) {
            bullets.push({
              x: drone.x,
              y: drone.y,
              vx: Math.cos(base + spread) * 300,
              vy: Math.sin(base + spread) * 300,
              hostile: true,
              life: 1.7,
              dmg: 5,
            });
          }
        } else {
          drone.fireTimer = (drone.kind === 'striker' ? 0.85 : 1.15) + Math.random() * 0.5;
          bullets.push({
            x: drone.x,
            y: drone.y,
            vx: (dx / dist) * 330,
            vy: (dy / dist) * 330,
            hostile: true,
            life: 1.6,
            dmg: 6,
          });
        }
        events.push({ type: 'drone-fire', x: drone.x, y: drone.y });
      }
    } else {
      const settle = Math.exp(-0.8 * dt);
      drone.vx *= settle;
      drone.vy *= settle;
    }
    const droneSpeed = Math.hypot(drone.vx, drone.vy);
    const speedCap = drone.kind === 'warden' ? 130 : drone.kind === 'striker' ? 280 : 215;
    if (droneSpeed > speedCap) {
      drone.vx *= speedCap / droneSpeed;
      drone.vy *= speedCap / droneSpeed;
    }
    drone.x += drone.vx * dt;
    drone.y += drone.vy * dt;
    if (dist < 30 && ship.invuln <= 0) {
      events.push({ type: 'damage', amount: 8, source: 'drone ram' });
      ship.invuln = 0.8;
    }
  }
  return events;
}

// Move every bolt and resolve hits. Friendly bolts test drones;
// hostile bolts test the ship, honoring its brief invulnerability.
export function stepBullets(bullets, ship, drones, dt) {
  const events = [];
  for (let i = bullets.length - 1; i >= 0; i--) {
    const bolt = bullets[i];
    bolt.x += bolt.vx * dt;
    bolt.y += bolt.vy * dt;
    bolt.life -= dt;
    let spent = bolt.life <= 0;
    if (!spent && bolt.hostile) {
      if (Math.hypot(bolt.x - ship.x, bolt.y - ship.y) < 16 && ship.invuln <= 0) {
        events.push({ type: 'damage', amount: bolt.dmg, source: 'drone fire' });
        ship.invuln = 0.25;
        spent = true;
      }
    } else if (!spent) {
      for (const drone of drones) {
        if (drone.alive && Math.hypot(bolt.x - drone.x, bolt.y - drone.y) < droneRadius(drone)) {
          drone.hp -= bolt.dmg;
          const killed = drone.hp <= 0;
          events.push({ type: 'drone-hit', x: drone.x, y: drone.y, killed, drone });
          if (killed) {
            drone.alive = false;
            ship.kills++;
            ship.score += droneBonus(drone);
          }
          spent = true;
          break;
        }
      }
    }
    if (spent) bullets.splice(i, 1);
  }
  return events;
}

// Fire toward an aim point if the cannon has cooled down.
export function fireCannon(ship, aimX, aimY, bullets) {
  const stats = shipStats(ship);
  if (ship.fireTimer > 0 || ship.dead) return false;
  ship.fireTimer = stats.fireRate;
  const dx = aimX - ship.x;
  const dy = aimY - ship.y;
  const dist = Math.max(1, Math.hypot(dx, dy));
  bullets.push({
    x: ship.x + (dx / dist) * 20,
    y: ship.y + (dy / dist) * 20,
    vx: (dx / dist) * 620 + ship.vx * 0.4,
    vy: (dy / dist) * 620 + ship.vy * 0.4,
    hostile: false,
    life: 0.9,
    dmg: stats.cannonDamage,
  });
  return true;
}
