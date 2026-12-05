// render.js — painting the Expanse, one canvas frame at a time.
// A still frame has to tell the story at a glance, so the drawing
// favors bright subjects, labeled destinations and visible effects:
// parallax stars, glowing worlds, scan rings, tracer fire, a
// minimap and an arrow toward the current objective. Worlds now
// wear their kind on their faces — lava cracks, ice fractures,
// crystal sparkle, drowned streets — nebulae layer three deep, the
// warden looms larger than its wingmates, and a lit Beacon throws
// visible lanes of light back down the chart it saved.

import { PLANET_KINDS, WORLD_W, WORLD_H, makeRng } from './world.js';

export function makeCamera() {
  return { x: 0, y: 0, w: 1280, h: 800 };
}

// Ease the camera toward the ship, clamped to the world plus a margin.
export function followCamera(cam, ship, dt) {
  const blend = Math.min(1, dt * 4);
  cam.x += (ship.x - cam.w / 2 - cam.x) * blend;
  cam.y += (ship.y - cam.h / 2 - cam.y) * blend;
  cam.x = Math.max(-80, Math.min(WORLD_W - cam.w + 80, cam.x));
  cam.y = Math.max(-80, Math.min(WORLD_H - cam.h + 80, cam.y));
}

// ---- particles: engine sparks, scan motes, explosion debris ----
export function makeParticles() {
  return [];
}

export function burst(particles, x, y, color, n, speed, life, size) {
  for (let i = 0; i < n; i++) {
    const angle = Math.random() * Math.PI * 2;
    const velocity = speed * (0.3 + Math.random() * 0.7);
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * velocity,
      vy: Math.sin(angle) * velocity,
      life: life * (0.5 + Math.random() * 0.7),
      maxLife: life,
      color,
      size: size * (0.6 + Math.random() * 0.8),
    });
  }
}

function advanceParticles(particles, dt) {
  const drag = Math.exp(-1.6 * dt);
  for (let i = particles.length - 1; i >= 0; i--) {
    const mote = particles[i];
    mote.x += mote.vx * dt;
    mote.y += mote.vy * dt;
    mote.vx *= drag;
    mote.vy *= drag;
    mote.life -= dt;
    if (mote.life <= 0) particles.splice(i, 1);
  }
}

// ---- small drawing helpers ----

function radial(ctx, x, y, innerR, outerR, stops) {
  const gradient = ctx.createRadialGradient(x, y, innerR, x, y, outerR);
  for (const [offset, color] of stops) gradient.addColorStop(offset, color);
  return gradient;
}

function label(ctx, text, x, y, font, color) {
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.fillStyle = color;
  ctx.shadowColor = '#000';
  ctx.shadowBlur = 6;
  ctx.fillText(text, x, y);
  ctx.shadowBlur = 0;
}

function disc(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function ring(ctx, x, y, r, from, to) {
  ctx.beginPath();
  ctx.arc(x, y, r, from, to);
  ctx.stroke();
}

function onScreen(cam, x, y, margin) {
  return x >= -margin && y >= -margin && x <= cam.w + margin && y <= cam.h + margin;
}

// ---- backdrop layers ----

const PARALLAX = [0.25, 0.5, 0.8];

function paintStars(ctx, cam, galaxy, time) {
  for (const star of galaxy.stars) {
    const depth = PARALLAX[star.layer];
    const spanX = cam.w + 40;
    const spanY = cam.h + 40;
    const sx = (((star.x - cam.x * depth) % spanX) + spanX) % spanX - 20;
    const sy = (((star.y - cam.y * depth) % spanY) + spanY) % spanY - 20;
    const twinkle = 0.55 + 0.45 * Math.sin(time * (1 + star.s * 2) + star.x);
    ctx.globalAlpha = (0.35 + star.s * 0.6) * twinkle;
    ctx.fillStyle = star.layer === 2 ? '#ffffff' : '#bcd6ff';
    disc(ctx, sx, sy, star.layer === 2 ? 1.8 : 1.1);
  }
  ctx.globalAlpha = 1;
}

function paintNebulae(ctx, cam, galaxy) {
  for (const cloud of galaxy.nebulae) {
    const x = cloud.x - cam.x;
    const y = cloud.y - cam.y;
    if (!onScreen(cam, x, y, cloud.r)) continue;
    // Three offset layers give the cloud depth: a broad wash, a
    // brighter heart, and a small hot core the eye can rest on.
    ctx.fillStyle = radial(ctx, x, y, 0, cloud.r, [
      [0, cloud.hue + '30'],
      [0.6, cloud.hue + '16'],
      [1, cloud.hue + '00'],
    ]);
    disc(ctx, x, y, cloud.r);
    ctx.fillStyle = radial(ctx, x - cloud.r * 0.22, y + cloud.r * 0.14, 0, cloud.r * 0.62, [
      [0, cloud.hue + '42'],
      [1, cloud.hue + '00'],
    ]);
    disc(ctx, x - cloud.r * 0.22, y + cloud.r * 0.14, cloud.r * 0.62);
    ctx.fillStyle = radial(ctx, x + cloud.r * 0.18, y - cloud.r * 0.1, 0, cloud.r * 0.3, [
      [0, '#ffffff26'],
      [1, cloud.hue + '00'],
    ]);
    disc(ctx, x + cloud.r * 0.18, y - cloud.r * 0.1, cloud.r * 0.3);
  }
}

// ---- destinations ----

function paintRingHalf(ctx, x, y, r, front) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.35);
  ctx.scale(1, 0.32);
  ctx.strokeStyle = front ? 'rgba(255,227,163,0.9)' : 'rgba(255,227,163,0.75)';
  ctx.lineWidth = 7;
  ring(ctx, 0, 0, r * 1.55, front ? 0 : Math.PI, front ? Math.PI : Math.PI * 2);
  ctx.restore();
}

function paintPlanetSurface(ctx, x, y, planet) {
  const rng = makeRng(planet.seed);
  const r = planet.r;
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.globalAlpha = 0.22;
  for (let band = 0; band < 5; band++) {
    ctx.fillStyle = band % 2 ? '#ffffff' : '#0a1a33';
    const top = y - r + (band + rng() * 0.7) * ((r * 2) / 5);
    ctx.fillRect(x - r, top, r * 2, 4 + rng() * 7);
  }
  ctx.globalAlpha = 0.3;
  ctx.fillStyle = '#0a1a33';
  for (let crater = 0; crater < 7; crater++) {
    disc(ctx, x + (rng() - 0.5) * r * 1.4, y + (rng() - 0.5) * r * 1.4, 2 + rng() * 5);
  }
  // Each kind signs its face differently, so a captain learns the
  // chart by sight: green continents, lava seams, ice fractures,
  // dune arcs, wave lines, ruin grids, crystal glints, storm bands.
  ctx.globalAlpha = 0.55;
  if (planet.kind === 'terran') {
    ctx.fillStyle = '#37d67a';
    for (let i = 0; i < 4; i++) disc(ctx, x + (rng() - 0.5) * r * 1.2, y + (rng() - 0.5) * r * 1.2, 5 + rng() * 9);
  } else if (planet.kind === 'volcanic') {
    ctx.strokeStyle = '#ffb35c';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      let px = x + (rng() - 0.5) * r;
      let py = y + (rng() - 0.5) * r;
      ctx.moveTo(px, py);
      for (let seg = 0; seg < 3; seg++) {
        px += (rng() - 0.5) * r * 0.7;
        py += (rng() - 0.5) * r * 0.7;
        ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
  } else if (planet.kind === 'ice') {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(x + (rng() - 0.5) * r * 1.4, y + (rng() - 0.5) * r * 1.4);
      ctx.lineTo(x + (rng() - 0.5) * r * 1.4, y + (rng() - 0.5) * r * 1.4);
      ctx.stroke();
    }
  } else if (planet.kind === 'desert') {
    ctx.strokeStyle = '#ffe3a3';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(x + (rng() - 0.5) * r, y + (rng() - 0.5) * r, 8 + rng() * 14, rng() * 3, rng() * 3 + 2);
      ctx.stroke();
    }
  } else if (planet.kind === 'ocean') {
    ctx.strokeStyle = '#b3fff2';
    ctx.lineWidth = 1.8;
    for (let i = 0; i < 4; i++) {
      const wy = y + (rng() - 0.5) * r * 1.3;
      ctx.beginPath();
      ctx.moveTo(x - r * 0.7, wy);
      ctx.quadraticCurveTo(x, wy - 6, x + r * 0.7, wy);
      ctx.stroke();
    }
  } else if (planet.kind === 'ruins') {
    ctx.fillStyle = '#e8ddff';
    for (let i = 0; i < 9; i++) {
      ctx.fillRect(x + (rng() - 0.5) * r * 1.3, y + (rng() - 0.5) * r * 1.3, 3.5, 3.5);
    }
  } else if (planet.kind === 'crystal') {
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 10; i++) {
      const sx = x + (rng() - 0.5) * r * 1.4;
      const sy = y + (rng() - 0.5) * r * 1.4;
      ctx.beginPath();
      ctx.moveTo(sx, sy - 4);
      ctx.lineTo(sx + 2.4, sy);
      ctx.lineTo(sx, sy + 4);
      ctx.lineTo(sx - 2.4, sy);
      ctx.closePath();
      ctx.fill();
    }
  } else if (planet.kind === 'gas') {
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#ffffff';
    disc(ctx, x + r * 0.25, y + r * 0.15, r * 0.22);
    ctx.fillStyle = '#ff9ff3';
    disc(ctx, x - r * 0.3, y - r * 0.2, r * 0.16);
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

function paintPlanet(ctx, cam, planet, time) {
  const x = planet.x - cam.x;
  const y = planet.y - cam.y;
  if (!onScreen(cam, x, y, 160)) return;
  const kind = PLANET_KINDS[planet.kind];

  ctx.fillStyle = radial(ctx, x, y, planet.r * 0.7, planet.r * 1.9, [
    [0, kind.hues[0] + '55'],
    [1, kind.hues[0] + '00'],
  ]);
  disc(ctx, x, y, planet.r * 1.9);

  if (planet.ring) paintRingHalf(ctx, x, y, planet.r, false);

  ctx.fillStyle = radial(ctx, x - planet.r * 0.35, y - planet.r * 0.35, planet.r * 0.15, planet.r, [
    [0, kind.hues[2]],
    [0.45, kind.hues[0]],
    [1, kind.hues[1]],
  ]);
  disc(ctx, x, y, planet.r);
  paintPlanetSurface(ctx, x, y, planet);

  ctx.fillStyle = radial(ctx, x + planet.r * 0.5, y + planet.r * 0.4, planet.r * 0.3, planet.r * 1.05, [
    [0, 'rgba(2,4,12,0.55)'],
    [1, 'rgba(2,4,12,0)'],
  ]);
  disc(ctx, x, y, planet.r);

  if (planet.ring) paintRingHalf(ctx, x, y, planet.r, true);

  if (planet.scan > 0 && !planet.charted) {
    ctx.strokeStyle = '#5ee7ff';
    ctx.lineWidth = 4;
    ring(ctx, x, y, planet.r + 12, -Math.PI / 2, -Math.PI / 2 + planet.scan * Math.PI * 2);
  }
  if (planet.charted) {
    ctx.strokeStyle = 'rgba(123,237,159,0.8)';
    ctx.lineWidth = 2;
    ring(ctx, x, y, planet.r + 9, 0, Math.PI * 2);
  }

  label(ctx, planet.charted ? planet.name + ' ✓' : planet.name + ' ?', x, y - planet.r - 16,
    '700 15px "Segoe UI", system-ui, sans-serif', planet.charted ? '#b9f5c9' : '#eaf2ff');
  label(ctx, planet.charted ? kind.label : 'UNCHARTED — hold SPACE to scan', x, y + planet.r + 22,
    '600 11px "Segoe UI", system-ui, sans-serif', '#9db4d8');
  void time;
}

function paintStation(ctx, cam, station, time) {
  const x = station.x - cam.x;
  const y = station.y - cam.y;
  if (!onScreen(cam, x, y, 140)) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 3;
  ctx.shadowColor = '#ffd166';
  ctx.shadowBlur = 10;
  const spin = time * 0.3;
  ring(ctx, 0, 0, 26, spin, spin + Math.PI * 1.5);
  ring(ctx, 0, 0, 26, spin + Math.PI, spin + Math.PI * 2.2);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffe3a3';
  ctx.beginPath();
  ctx.moveTo(0, -13);
  ctx.lineTo(10, 0);
  ctx.lineTo(0, 13);
  ctx.lineTo(-10, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  label(ctx, '◆ ' + station.name, x, y - 40, '700 14px "Segoe UI", system-ui, sans-serif', '#ffd166');
  label(ctx, 'STATION — press E to dock', x, y + 46, '600 11px "Segoe UI", system-ui, sans-serif', '#9db4d8');
}

function paintAnomaly(ctx, cam, anomaly, time) {
  const x = anomaly.x - cam.x;
  const y = anomaly.y - cam.y;
  if (!onScreen(cam, x, y, 160)) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = anomaly.keyTaken ? 'rgba(157,180,216,0.5)' : 'rgba(195,155,255,0.9)';
  ctx.lineWidth = 3;
  for (let arm = 0; arm < 3; arm++) {
    ctx.beginPath();
    for (let t = 0; t < 3.4; t += 0.15) {
      const radius = 6 + t * 13;
      const angle = t * 1.5 + arm * ((Math.PI * 2) / 3) + time * 0.8;
      const px = Math.cos(angle) * radius;
      const py = Math.sin(angle) * radius;
      if (t === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  ctx.fillStyle = anomaly.keyTaken ? '#9db4d8' : '#e8ddff';
  ctx.shadowColor = '#c39bff';
  ctx.shadowBlur = anomaly.keyTaken ? 0 : 16;
  disc(ctx, 0, 0, 7);
  ctx.shadowBlur = 0;
  // Orbiting shards: broken pieces of whatever the anomaly was,
  // still circling the key they guard.
  if (!anomaly.keyTaken) {
    ctx.fillStyle = '#c39bff';
    for (let shard = 0; shard < 5; shard++) {
      const angle = time * 0.9 + (shard / 5) * Math.PI * 2;
      const sx = Math.cos(angle) * 52;
      const sy = Math.sin(angle) * 52;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(angle + time);
      ctx.beginPath();
      ctx.moveTo(6, 0);
      ctx.lineTo(-4, 3.4);
      ctx.lineTo(-4, -3.4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.strokeStyle = 'rgba(195,155,255,' + (0.25 + 0.2 * Math.sin(time * 2.4)) + ')';
    ctx.lineWidth = 2;
    ring(ctx, 0, 0, 52, 0, Math.PI * 2);
  }
  ctx.restore();
  label(ctx, anomaly.keyTaken ? anomaly.name + ' (key taken)' : anomaly.name + ' — STAR KEY',
    x, y - 58, '700 14px "Segoe UI", system-ui, sans-serif', anomaly.keyTaken ? '#9db4d8' : '#e8ddff');
}

function paintBeacon(ctx, cam, beacon, time, galaxy) {
  const x = beacon.x - cam.x;
  const y = beacon.y - cam.y;
  // A lit Beacon reaches down its lanes: faint lines of light to
  // every charted world, drawn even when the Beacon itself is just
  // off-frame, so the victory moment fills the whole sky.
  if (beacon.lit && galaxy) {
    ctx.save();
    ctx.strokeStyle = 'rgba(94,231,255,0.16)';
    ctx.lineWidth = 2;
    for (const planet of galaxy.planets) {
      if (!planet.charted) continue;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(planet.x - cam.x, planet.y - cam.y);
      ctx.stroke();
    }
    ctx.restore();
  }
  if (!onScreen(cam, x, y, 200)) return;
  const pulse = 0.5 + 0.5 * Math.sin(time * 2);
  ctx.save();
  ctx.translate(x, y);
  if (beacon.lit) {
    const beam = ctx.createLinearGradient(0, 0, 0, -320);
    beam.addColorStop(0, 'rgba(255,255,255,0.85)');
    beam.addColorStop(1, 'rgba(94,231,255,0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(-9, 0);
    ctx.lineTo(9, 0);
    ctx.lineTo(34, -320);
    ctx.lineTo(-34, -320);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = beacon.lit ? '#ffffff' : '#9db4d8';
  ctx.lineWidth = 3;
  ctx.shadowColor = '#5ee7ff';
  ctx.shadowBlur = beacon.lit ? 22 : 6 + pulse * 6;
  ring(ctx, 0, 0, 20 + pulse * 3, 0, Math.PI * 2);
  ctx.fillStyle = beacon.lit ? '#ffffff' : '#5ee7ff';
  disc(ctx, 0, 0, 7);
  ctx.restore();
  label(ctx, beacon.lit ? 'AURORA BEACON — LIT' : 'AURORA BEACON', x, y - 44,
    '800 15px "Segoe UI", system-ui, sans-serif', '#ffffff');
  label(ctx, beacon.lit ? 'the lanes burn again' : 'needs 3 Star Keys', x, y + 44,
    '600 11px "Segoe UI", system-ui, sans-serif', '#9db4d8');
}

function paintAsteroids(ctx, cam, asteroids, time) {
  for (const rock of asteroids) {
    const x = rock.x - cam.x;
    const y = rock.y - cam.y;
    if (!onScreen(cam, x, y, 60)) continue;
    const rng = makeRng(rock.seed);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rock.rot + time * rock.spin);
    ctx.fillStyle = '#6b5a4a';
    ctx.strokeStyle = '#a08b74';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let vertex = 0; vertex < 8; vertex++) {
      const angle = (vertex / 8) * Math.PI * 2;
      const radius = rock.r * (0.7 + rng() * 0.45);
      const px = Math.cos(angle) * radius;
      const py = Math.sin(angle) * radius;
      if (vertex === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    disc(ctx, rock.r * 0.2, rock.r * 0.1, rock.r * 0.22);
    ctx.restore();
  }
}

// ---- ships and fire ----

function paintDrone(ctx, cam, drone, time) {
  const x = drone.x - cam.x;
  const y = drone.y - cam.y;
  if (!onScreen(cam, x, y, 60)) return;
  const warden = drone.kind === 'warden';
  const striker = drone.kind === 'striker';
  const hunter = !drone.homeAnomaly;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(drone.angle);
  if (warden) ctx.scale(1.6, 1.6);
  if (striker) ctx.scale(0.85, 1.15);
  ctx.fillStyle = warden ? '#b23cff' : striker ? '#ff2e88' : hunter ? '#ff8c42' : '#ff4757';
  ctx.shadowColor = ctx.fillStyle;
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.moveTo(15, 0);
  ctx.lineTo(-11, 10);
  ctx.lineTo(-6, 0);
  ctx.lineTo(-11, -10);
  ctx.closePath();
  ctx.fill();
  if (warden) {
    ctx.beginPath();
    ctx.moveTo(-2, -8);
    ctx.lineTo(2, -15);
    ctx.lineTo(6, -7);
    ctx.moveTo(-2, 8);
    ctx.lineTo(2, 15);
    ctx.lineTo(6, 7);
    ctx.strokeStyle = '#e8ddff';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffe3e3';
  disc(ctx, 3, 0, 3.2);
  ctx.restore();
  // Health pips scale with the hull: the warden's long bar is its
  // own warning label, and its name rides above it.
  const maxHp = drone.maxHp || drone.hp;
  const pipCount = Math.min(14, maxHp);
  const pipW = warden ? 3.2 : 4.5;
  ctx.fillStyle = 'rgba(255,107,122,0.9)';
  for (let i = 0; i < Math.min(pipCount, drone.hp); i++) {
    ctx.fillRect(x - (pipCount * (pipW + 1)) / 2 + i * (pipW + 1), y - (warden ? 34 : 22), pipW, 4);
  }
  if (warden) {
    label(ctx, 'WARDEN', x, y - 42, '800 11px "Segoe UI", system-ui, sans-serif', '#e8ddff');
  } else if (striker) {
    label(ctx, 'STRIKER', x, y - 30, '800 10px "Segoe UI", system-ui, sans-serif', '#ffb3d9');
  }
  void time;
}

function paintEngineFlame(ctx, ship, time) {
  if (!ship.thrusting) return;
  const length = (ship.boosting ? 30 : 18) + Math.sin(time * 40) * 4;
  const flame = ctx.createLinearGradient(-12, 0, -12 - length, 0);
  flame.addColorStop(0, '#ffffff');
  flame.addColorStop(0.4, ship.boosting ? '#5ee7ff' : '#ffb35c');
  flame.addColorStop(1, 'rgba(255,107,122,0)');
  ctx.fillStyle = flame;
  ctx.beginPath();
  ctx.moveTo(-11, 5);
  ctx.lineTo(-12 - length, 0);
  ctx.lineTo(-11, -5);
  ctx.closePath();
  ctx.fill();
}

function paintShipHull(ctx) {
  ctx.fillStyle = '#eaf2ff';
  ctx.shadowColor = '#5ee7ff';
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(-4, 6);
  ctx.lineTo(-13, 14);
  ctx.lineTo(-9, 3);
  ctx.lineTo(-9, -3);
  ctx.lineTo(-13, -14);
  ctx.lineTo(-4, -6);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#1d7fb8';
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(2, 4);
  ctx.lineTo(2, -4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffd166';
  disc(ctx, 6, 0, 3.4);
}

function paintScanRings(ctx, x, y, ship, time) {
  if (ship.scanPulse <= 0.05) return;
  const radius = 34 + ship.scanPulse * 128;
  ctx.strokeStyle = 'rgba(94,231,255,' + 0.5 * ship.scanPulse + ')';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 8]);
  ring(ctx, x, y, radius, 0, Math.PI * 2);
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(94,231,255,' + 0.85 * ship.scanPulse + ')';
  ctx.lineWidth = 3.5;
  ring(ctx, x, y, radius, time * 1.6, time * 1.6 + 1.5);
  ring(ctx, x, y, radius * 0.62, -time * 2.2, -time * 2.2 + 1.1);
}

function paintShip(ctx, cam, ship, time, particles, dt) {
  const x = ship.x - cam.x;
  const y = ship.y - cam.y;
  // A wounded ship smokes: the hull gauge made visible in the world.
  if (ship.hull < 32 && dt > 0 && Math.random() < dt * 14) {
    burst(particles, ship.x - 6, ship.y - 4, '#8a93a6', 1, 26, 0.9, 3.4);
  }
  if (ship.thrusting && dt > 0) {
    const tailX = ship.x - Math.cos(ship.angle) * 16;
    const tailY = ship.y - Math.sin(ship.angle) * 16;
    burst(particles, tailX, tailY, ship.boosting ? '#5ee7ff' : '#ffb35c', ship.boosting ? 4 : 2, 60, 0.45, 3);
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ship.angle);
  ctx.scale(1.25, 1.25);
  if (ship.invuln > 0 && Math.floor(time * 14) % 2 === 0) ctx.globalAlpha = 0.45;
  paintEngineFlame(ctx, ship, time);
  paintShipHull(ctx);
  ctx.restore();
  if (ship.shield > 0) {
    ctx.strokeStyle = 'rgba(94,231,255,0.55)';
    ctx.lineWidth = 2;
    ring(ctx, x, y, 26 + Math.sin(time * 3) * 1.5, 0, Math.PI * 2);
  }
  paintScanRings(ctx, x, y, ship, time);
  label(ctx, 'SS AURORA', x, y - 30, '700 12px "Segoe UI", system-ui, sans-serif', '#ffffff');
}

function paintBullets(ctx, cam, bullets) {
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  for (const bolt of bullets) {
    const x = bolt.x - cam.x;
    const y = bolt.y - cam.y;
    ctx.strokeStyle = bolt.hostile ? '#ff6b7a' : '#aef3ff';
    ctx.shadowColor = ctx.strokeStyle;
    ctx.shadowBlur = 9;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - bolt.vx * 0.045, y - bolt.vy * 0.045);
    ctx.stroke();
  }
  ctx.shadowBlur = 0;
}

// Gold arrow pinned to a circle around screen center, pointing at the
// objective whenever it sits off-screen.
function paintObjectiveArrow(ctx, cam, target, text) {
  if (!target) return;
  const tx = target.x - cam.x;
  const ty = target.y - cam.y;
  if (tx > 30 && tx < cam.w - 30 && ty > 60 && ty < cam.h - 30) return;
  const centerX = cam.w / 2;
  const centerY = cam.h / 2;
  const angle = Math.atan2(ty - centerY, tx - centerX);
  const orbit = Math.min(cam.w, cam.h) / 2 - 90;
  const ax = centerX + Math.cos(angle) * orbit;
  const ay = centerY + Math.sin(angle) * orbit;
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(angle);
  ctx.fillStyle = '#ffd166';
  ctx.shadowColor = '#ffd166';
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.moveTo(16, 0);
  ctx.lineTo(-10, 9);
  ctx.lineTo(-10, -9);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  label(ctx, text, ax, ay - 18, '700 12px "Segoe UI", system-ui, sans-serif', '#ffd166');
}

// ---- minimap and full chart ----

export function drawMinimap(ctx, cam, galaxy, ship, drones) {
  const w = 196;
  const h = 136;
  const x0 = cam.w - w - 12;
  const y0 = cam.h - h - 46;
  ctx.fillStyle = 'rgba(6,12,26,0.88)';
  ctx.strokeStyle = 'rgba(94,231,255,0.4)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x0, y0, w, h, 10);
  ctx.fill();
  ctx.stroke();
  ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = '#5ee7ff';
  ctx.textAlign = 'left';
  ctx.fillText('MINIMAP', x0 + 8, y0 + 14);
  const mapX = (wx) => x0 + 6 + (wx / WORLD_W) * (w - 12);
  const mapY = (wy) => y0 + 18 + (wy / WORLD_H) * (h - 24);
  for (const planet of galaxy.planets) {
    ctx.fillStyle = planet.charted ? '#7bed9f' : '#5b729e';
    disc(ctx, mapX(planet.x), mapY(planet.y), planet.charted ? 3 : 2.2);
  }
  ctx.fillStyle = '#ffd166';
  for (const station of galaxy.stations) {
    ctx.fillRect(mapX(station.x) - 2.5, mapY(station.y) - 2.5, 5, 5);
  }
  for (const anomaly of galaxy.anomalies) {
    ctx.fillStyle = anomaly.keyTaken ? '#5b729e' : '#c39bff';
    disc(ctx, mapX(anomaly.x), mapY(anomaly.y), 3.4);
  }
  ctx.fillStyle = '#ffffff';
  disc(ctx, mapX(galaxy.beacon.x), mapY(galaxy.beacon.y), 3.6);
  ctx.fillStyle = '#ff4757';
  for (const drone of drones) {
    if (drone.alive) ctx.fillRect(mapX(drone.x) - 1.6, mapY(drone.y) - 1.6, 3.2, 3.2);
  }
  ctx.save();
  ctx.translate(mapX(ship.x), mapY(ship.y));
  ctx.rotate(ship.angle);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(6, 0);
  ctx.lineTo(-4, 3.4);
  ctx.lineTo(-4, -3.4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// One composed frame. `view` carries the objective arrow target and
// may ask to hide the minimap (the title backdrop does).
export function drawFrame(ctx, cam, galaxy, ship, drones, bullets, particles, time, dt, view) {
  advanceParticles(particles, dt);
  const sky = ctx.createLinearGradient(0, 0, 0, cam.h);
  sky.addColorStop(0, '#060a1c');
  sky.addColorStop(0.55, '#04060f');
  sky.addColorStop(1, '#0a0618');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, cam.w, cam.h);

  paintNebulae(ctx, cam, galaxy);
  paintStars(ctx, cam, galaxy, time);
  paintAsteroids(ctx, cam, galaxy.asteroids, time);
  for (const planet of galaxy.planets) paintPlanet(ctx, cam, planet, time);
  for (const station of galaxy.stations) paintStation(ctx, cam, station, time);
  for (const anomaly of galaxy.anomalies) paintAnomaly(ctx, cam, anomaly, time);
  paintBeacon(ctx, cam, galaxy.beacon, time, galaxy);
  for (const drone of drones) {
    if (drone.alive) paintDrone(ctx, cam, drone, time);
  }
  paintBullets(ctx, cam, bullets);
  for (const mote of particles) {
    ctx.globalAlpha = Math.max(0, mote.life / mote.maxLife);
    ctx.fillStyle = mote.color;
    disc(ctx, mote.x - cam.x, mote.y - cam.y, mote.size);
  }
  ctx.globalAlpha = 1;
  if (!ship.dead) paintShip(ctx, cam, ship, time, particles, dt);
  paintObjectiveArrow(ctx, cam, view && view.target, view ? view.label : '');
  if (!view || !view.hideMinimap) drawMinimap(ctx, cam, galaxy, ship, drones);

  const vignette = radial(ctx, cam.w / 2, cam.h / 2, cam.h * 0.42, cam.h * 0.95, [
    [0, 'rgba(0,0,0,0)'],
    [1, 'rgba(0,0,0,0.42)'],
  ]);
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, cam.w, cam.h);
}

// The M-key star chart: whole Expanse on one canvas, with a dashed
// ring showing how far the current fuel load can reach.
export function drawStarChart(ctx, galaxy, ship) {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  ctx.fillStyle = '#050a18';
  ctx.fillRect(0, 0, W, H);
  const chartX = (wx) => 30 + (wx / WORLD_W) * (W - 60);
  const chartY = (wy) => 24 + (wy / WORLD_H) * (H - 48);

  ctx.strokeStyle = 'rgba(94,231,255,0.14)';
  for (let i = 1; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(chartX((WORLD_W * i) / 6), 20);
    ctx.lineTo(chartX((WORLD_W * i) / 6), H - 20);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(24, chartY((WORLD_H * i) / 6));
    ctx.lineTo(W - 24, chartY((WORLD_H * i) / 6));
    ctx.stroke();
  }
  for (const cloud of galaxy.nebulae) {
    ctx.fillStyle = radial(ctx, chartX(cloud.x), chartY(cloud.y), 0, 46, [
      [0, cloud.hue + '40'],
      [1, cloud.hue + '00'],
    ]);
    disc(ctx, chartX(cloud.x), chartY(cloud.y), 46);
  }

  // Trade lanes stitch the stations together; a lit Beacon draws
  // its own lanes to every charted world in brighter thread.
  ctx.strokeStyle = 'rgba(255,209,102,0.22)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < galaxy.stations.length; i++) {
    for (let j = i + 1; j < galaxy.stations.length; j++) {
      ctx.beginPath();
      ctx.moveTo(chartX(galaxy.stations[i].x), chartY(galaxy.stations[i].y));
      ctx.lineTo(chartX(galaxy.stations[j].x), chartY(galaxy.stations[j].y));
      ctx.stroke();
    }
  }
  if (galaxy.beacon.lit) {
    ctx.strokeStyle = 'rgba(94,231,255,0.4)';
    for (const planet of galaxy.planets) {
      if (!planet.charted) continue;
      ctx.beginPath();
      ctx.moveTo(chartX(galaxy.beacon.x), chartY(galaxy.beacon.y));
      ctx.lineTo(chartX(planet.x), chartY(planet.y));
      ctx.stroke();
    }
  }

  ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const planet of galaxy.planets) {
    ctx.fillStyle = planet.charted ? PLANET_KINDS[planet.kind].hues[0] : '#33476b';
    disc(ctx, chartX(planet.x), chartY(planet.y), planet.charted ? 7 : 5);
    ctx.fillStyle = planet.charted ? '#eaf2ff' : '#5b729e';
    ctx.fillText(planet.charted ? planet.name : '?', chartX(planet.x), chartY(planet.y) - 11);
  }
  for (const station of galaxy.stations) {
    ctx.fillStyle = '#ffd166';
    ctx.save();
    ctx.translate(chartX(station.x), chartY(station.y));
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-5, -5, 10, 10);
    ctx.restore();
    ctx.fillText(station.name, chartX(station.x), chartY(station.y) - 12);
  }
  for (const anomaly of galaxy.anomalies) {
    ctx.fillStyle = anomaly.keyTaken ? '#5b729e' : '#c39bff';
    disc(ctx, chartX(anomaly.x), chartY(anomaly.y), 7);
    ctx.fillStyle = '#e8ddff';
    ctx.fillText(anomaly.keyTaken ? anomaly.name : anomaly.name + ' ★', chartX(anomaly.x), chartY(anomaly.y) - 12);
  }
  ctx.fillStyle = '#ffffff';
  disc(ctx, chartX(galaxy.beacon.x), chartY(galaxy.beacon.y), 8);
  ctx.fillText('AURORA BEACON', chartX(galaxy.beacon.x), chartY(galaxy.beacon.y) - 14);

  const reach = ship.fuel * 26;
  ctx.strokeStyle = 'rgba(255,209,102,0.55)';
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.ellipse(chartX(ship.x), chartY(ship.y), (reach / WORLD_W) * (W - 60), (reach / WORLD_H) * (H - 48), 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#ffd166';
  ctx.fillText('FUEL RANGE', chartX(ship.x), chartY(ship.y) - (reach / WORLD_H) * (H - 48) - 6);

  ctx.save();
  ctx.translate(chartX(ship.x), chartY(ship.y));
  ctx.rotate(ship.angle);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(11, 0);
  ctx.lineTo(-7, 6);
  ctx.lineTo(-7, -6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#ffffff';
  ctx.fillText('YOU', chartX(ship.x), chartY(ship.y) + 20);
}
