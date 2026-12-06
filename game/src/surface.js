// surface.js — planetfall. Touchdown puts the rover on living ground:
// drive the hills, harvest glowing resource nodes, dodge geyser
// eruptions, ride out wind gusts, and haul everything back to the
// lander. Each world kind paints its own sky, terrain and hazards.

import { PLANET_KINDS, makeRng } from './world.js';

export const SURFACE_W = 2600;
const TAU = Math.PI * 2;
const FONT = '"Segoe UI", system-ui, sans-serif';
const GROUND = {
  terran: ['#3f8a54', '#1d4a2a', '#7bed9f'], desert: ['#c47a3d', '#7c421d', '#ffd166'],
  ice: ['#b8e4f4', '#5f9db8', '#eafcff'], volcanic: ['#554a54', '#241e24', '#ff7b4d'],
  ocean: ['#2b8fb2', '#124a63', '#5ee7ff'], ruins: ['#a8926c', '#5f5138', '#e8ddff'],
  crystal: ['#6a55a8', '#2e2450', '#c39bff'], gas: ['#9c743d', '#54401f', '#ffe3a3'],
};
const NODE_COLORS = { ore: '#ffb35c', ice: '#aef3ff', tech: '#c39bff', relic: '#ffd166' };
const NODE_LABELS = { ore: 'Ore vein', ice: 'Ice crystal', tech: 'Tech wreck', relic: 'Relic shrine' };
function circle(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); }
function label(ctx, text, x, y, font, color) {
  ctx.font = font; ctx.textAlign = 'center'; ctx.fillStyle = color;
  ctx.shadowColor = '#000'; ctx.shadowBlur = 5; ctx.fillText(text, x, y); ctx.shadowBlur = 0;
}

// Build one landing site: seeded terrain, nodes, geysers, weather.
// Exposed kinds (desert, volcanic, ice) blow harder and oftener.
export function createSurface(planet) {
  const kind = PLANET_KINDS[planet.kind];
  const rng = makeRng(planet.seed ^ 0x51ab);
  const hills = [];
  for (let i = 0; i < 7; i++) hills.push({ x: rng() * SURFACE_W, w: 240 + rng() * 420, h: 42 + rng() * 72 });
  const nodes = [], yields = Object.entries(kind.yields);
  const nodeCount = 5 + Math.floor(rng() * 3);
  for (let i = 0; i < nodeCount; i++) {
    const [cargoKind, amount] = yields[Math.floor(rng() * yields.length)];
    nodes.push({ x: 420 + i * ((SURFACE_W - 700) / nodeCount) + rng() * 160, kind: cargoKind, amount, taken: false, phase: rng() * TAU });
  }
  if (rng() < 0.55) nodes.push({ x: 600 + rng() * (SURFACE_W - 1000), kind: 'relic', amount: 1, taken: false, phase: rng() * TAU });
  const geysers = [];
  for (let i = 0, n = Math.round(kind.danger * 6); i < n; i++) {
    geysers.push({ x: 520 + rng() * (SURFACE_W - 900), period: 3.2 + rng() * 2.4, phase: rng() * 5 });
  }
  const exposure = { desert: 1, volcanic: 0.9, ice: 0.85, crystal: 0.5, ruins: 0.45, terran: 0.35, ocean: 0.4, gas: 0.6 }[planet.kind] || 0.4;
  const weather = {
    period: 11 - exposure * 4 + rng() * 3, phase: rng() * 8,
    dir: rng() < 0.5 ? -1 : 1, power: 40 + exposure * 85,
    dust: GROUND[planet.kind][2], gusting: false,
  };
  return {
    planet, kind, hills, nodes, geysers, weather, landerX: 190,
    rover: { x: 280, vx: 0, wheel: 0, tilt: 0 },
    collected: { ore: 0, ice: 0, tech: 0, relic: 0 },
    camX: 0, time: 0, hurtCooldown: 0, done: false,
  };
}
export function groundHeight(surf, x) {
  let y = 0;
  for (const h of surf.hills) { const d = (x - h.x) / h.w; y += h.h * Math.exp(-d * d * 2.2); }
  return y + Math.sin(x * 0.011) * 5;
}
function geyserState(g, time) {
  const t = (time + g.phase) % g.period;
  if (t < 0.9) return 'erupt';
  if (t > g.period - 0.7) return 'warn';
  return 'idle';
}
// Gust cycle: 'gust' shoves for 2.4 s, 'warn' is the breath before
// it, so a careful driver can brace instead of blaming the rover.
export function gustState(surf) {
  const w = surf.weather;
  if (!w) return 'calm';
  const t = (surf.time + w.phase) % w.period;
  if (t < 2.4) return 'gust';
  if (t > w.period - 1.1) return 'warn';
  return 'calm';
}
export function gustStrength(surf) {
  const w = surf.weather;
  if (!w || gustState(surf) !== 'gust') return 0;
  const t = (surf.time + w.phase) % w.period;
  // Ease in and out so the shove feels like weather, not a teleport.
  return w.dir * w.power * Math.sin(Math.min(1, t / 2.4) * Math.PI);
}
// Drive the rover, harvest nodes, take hazard hits. Returns events.
export function stepSurface(surf, input, dt) {
  const events = [];
  surf.time += dt; surf.hurtCooldown = Math.max(0, surf.hurtCooldown - dt);
  const rover = surf.rover;
  if (input.ax !== 0) rover.vx += input.ax * 340 * dt;
  // A gust adds its shove on top of the driver's input; the first
  // frame of each gust raises an event for the toast.
  const gust = gustStrength(surf);
  if (gust !== 0) rover.vx += gust * dt;
  const gusting = gustState(surf) === 'gust';
  if (gusting && surf.weather && !surf.weather.gusting) {
    events.push({ type: 'gust', dir: surf.weather.dir, power: Math.round(surf.weather.power) });
  }
  if (surf.weather) surf.weather.gusting = gusting;
  rover.vx *= Math.exp(-2.4 * dt);
  rover.vx = Math.max(-230, Math.min(230, rover.vx));
  rover.x = Math.max(60, Math.min(SURFACE_W - 60, rover.x + rover.vx * dt));
  rover.wheel += rover.vx * dt * 0.09;
  const slope = (groundHeight(surf, rover.x + 14) - groundHeight(surf, rover.x - 14)) / 28;
  rover.tilt += ((-slope * 0.55) - rover.tilt) * Math.min(1, dt * 8);
  for (const node of surf.nodes) {
    if (!node.taken && Math.abs(node.x - rover.x) < 34) {
      node.taken = true; surf.collected[node.kind] += node.amount;
      events.push({ type: 'collect', kind: node.kind, amount: node.amount, x: node.x });
    }
  }
  for (const g of surf.geysers) {
    if (geyserState(g, surf.time) === 'erupt' && Math.abs(g.x - rover.x) < 30 && surf.hurtCooldown <= 0) {
      surf.hurtCooldown = 1.1; events.push({ type: 'hazard', amount: 6, x: g.x });
    }
  }
  const camTarget = Math.max(0, Math.min(SURFACE_W - 1280, rover.x - 520));
  surf.camX += (camTarget - surf.camX) * Math.min(1, dt * 4);
  if (surf.nodes.every((n) => n.taken)) events.push({ type: 'all-collected' });
  return events;
}
export function atLander(surf) { return Math.abs(surf.rover.x - surf.landerX) < 90; }

function drawSky(ctx, surf, w, h, time) {
  const [deep, , accent] = GROUND[surf.planet.kind];
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#05081a'); sky.addColorStop(0.45, deep + '55');
  sky.addColorStop(0.78, accent + '33'); sky.addColorStop(1, deep + '88');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
  // Stars fading toward the horizon.
  const rng = makeRng(surf.planet.seed ^ 0x77);
  ctx.fillStyle = '#eaf2ff';
  for (let i = 0; i < 130; i++) {
    const sx = (rng() * w - surf.camX * 0.08 % w + w) % w, sy = rng() * h * 0.5;
    ctx.globalAlpha = (0.3 + rng() * 0.7) * (1 - sy / (h * 0.55));
    circle(ctx, sx, sy, rng() < 0.12 ? 2 : 1.1); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // A giant sister world hangs in the sky, ring and all.
  const px = w * 0.74 - surf.camX * 0.04, py = h * 0.2, pr = 74, hues = surf.kind.hues;
  for (const front of [false, true]) {
    if (front) {
      const body = ctx.createRadialGradient(px - 26, py - 26, 12, px, py, pr);
      body.addColorStop(0, hues[2]); body.addColorStop(0.5, hues[0]); body.addColorStop(1, hues[1]);
      ctx.fillStyle = body; circle(ctx, px, py, pr); ctx.fill();
    }
    ctx.save(); ctx.translate(px, py); ctx.rotate(-0.3); ctx.scale(1, 0.3);
    ctx.strokeStyle = front ? 'rgba(255,227,163,0.85)' : 'rgba(255,227,163,0.5)'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(0, 0, pr * 1.5, front ? 0 : Math.PI, front ? Math.PI : TAU); ctx.stroke(); ctx.restore();
  }
  // A slow shooting star crosses now and then, trailing pale fire.
  const cycle = (time * 0.07 + surf.planet.seed % 7) % 1;
  if (cycle < 0.16) {
    const t = cycle / 0.16, sx = w * (0.15 + t * 0.55), sy = h * (0.08 + t * 0.16);
    const tail = ctx.createLinearGradient(sx, sy, sx - 90, sy - 26);
    tail.addColorStop(0, 'rgba(255,255,255,0.95)'); tail.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = tail; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - 90, sy - 26); ctx.stroke();
    ctx.fillStyle = '#ffffff'; circle(ctx, sx, sy, 2.6); ctx.fill();
  }
}
function drawTerrain(ctx, surf, w, h) {
  const [top, deep, accent] = GROUND[surf.planet.kind];
  const baseY = h - 150;
  // Far ridge silhouette in the world's own deep colour.
  ctx.fillStyle = deep + 'b3';
  ctx.beginPath(); ctx.moveTo(0, baseY);
  for (let sx = 0; sx <= w; sx += 26) {
    const wx = sx + surf.camX * 0.4;
    ctx.lineTo(sx, baseY - 46 - Math.abs(Math.sin(wx * 0.004)) * 64 - Math.sin(wx * 0.013) * 12);
  }
  ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath(); ctx.fill();
  // Near ground with a sunlit rim so it reads as a place.
  const grad = ctx.createLinearGradient(0, h * 0.52, 0, h);
  grad.addColorStop(0, top); grad.addColorStop(0.55, top); grad.addColorStop(1, deep);
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.moveTo(0, h);
  for (let sx = 0; sx <= w; sx += 10) ctx.lineTo(sx, baseY - groundHeight(surf, sx + surf.camX));
  ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = accent; ctx.globalAlpha = 0.85; ctx.lineWidth = 2.4;
  ctx.shadowColor = accent; ctx.shadowBlur = 7;
  ctx.beginPath();
  for (let sx = 0; sx <= w; sx += 10) {
    const gy = baseY - groundHeight(surf, sx + surf.camX);
    if (sx === 0) ctx.moveTo(sx, gy); else ctx.lineTo(sx, gy);
  }
  ctx.stroke(); ctx.shadowBlur = 0; ctx.globalAlpha = 1;
  // Ground sparkle: mineral glints in the soil.
  const rng = makeRng(surf.planet.seed ^ 0x31);
  ctx.fillStyle = accent;
  for (let i = 0; i < 90; i++) {
    const wx = rng() * SURFACE_W, sx = wx - surf.camX;
    if (sx < -10 || sx > w + 10) continue;
    ctx.globalAlpha = 0.25 + rng() * 0.5;
    ctx.fillRect(sx, baseY - groundHeight(surf, wx) + 8 + rng() * 40, 2.4, 2.4);
  }
  ctx.globalAlpha = 1;
  return baseY;
}
function drawNode(ctx, surf, node, baseY, time) {
  const sx = node.x - surf.camX;
  if (sx < -70 || sx > 1350) return;
  const gy = baseY - groundHeight(surf, node.x);
  const color = NODE_COLORS[node.kind];
  const pulse = 0.75 + 0.25 * Math.sin(time * 3 + node.phase), relic = node.kind === 'relic';
  ctx.save(); ctx.translate(sx, gy);
  const glow = ctx.createRadialGradient(0, -16, 2, 0, -16, relic ? 72 : 44);
  glow.addColorStop(0, color + (relic ? '99' : '66')); glow.addColorStop(1, color + '00');
  ctx.fillStyle = glow; circle(ctx, 0, -16, relic ? 72 : 44); ctx.fill();
  ctx.fillStyle = color; ctx.shadowColor = color; ctx.shadowBlur = (relic ? 22 : 12) * pulse;
  // Crystal cluster: three shards.
  for (const [dx, hh, lean] of [[-11, 26, -0.3], [0, 40, 0], [11, 30, 0.3]]) {
    ctx.save(); ctx.translate(dx, 0); ctx.rotate(lean);
    ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(0, -hh); ctx.lineTo(6, 0); ctx.closePath(); ctx.fill(); ctx.restore();
  }
  ctx.restore();
  label(ctx, NODE_LABELS[node.kind] + ' +' + node.amount, sx, gy - 52, '700 11px ' + FONT, '#ffffff');
}
function drawGeyser(ctx, surf, g, baseY, time) {
  const sx = g.x - surf.camX;
  if (sx < -80 || sx > 1360) return;
  const gy = baseY - groundHeight(surf, g.x), state = geyserState(g, surf.time);
  ctx.save(); ctx.translate(sx, gy);
  ctx.fillStyle = '#241e24';
  ctx.beginPath(); ctx.ellipse(0, 2, 20, 6, 0, 0, TAU); ctx.fill();
  if (state === 'warn') {
    ctx.fillStyle = 'rgba(255,209,102,0.85)'; ctx.font = '800 16px ' + FONT; ctx.textAlign = 'center';
    ctx.fillText('!', 0, -22 - Math.sin(time * 10) * 2);
  }
  if (state === 'erupt') {
    const plume = ctx.createLinearGradient(0, 0, 0, -130);
    plume.addColorStop(0, 'rgba(255,180,90,0.95)'); plume.addColorStop(0.6, 'rgba(255,107,122,0.55)'); plume.addColorStop(1, 'rgba(255,107,122,0)');
    ctx.fillStyle = plume;
    ctx.beginPath(); ctx.moveTo(-9, 0); ctx.lineTo(-4, -128); ctx.lineTo(4, -128); ctx.lineTo(9, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,227,163,0.9)';
    for (let i = 0; i < 6; i++) { circle(ctx, Math.sin(time * 13 + i * 2.4) * 12, -30 - ((time * 160 + i * 37) % 110), 3); ctx.fill(); }
  }
  ctx.restore();
}
function drawLander(ctx, surf, baseY, time) {
  const sx = surf.landerX - surf.camX;
  if (sx < -160 || sx > 1440) return;
  const gy = baseY - groundHeight(surf, surf.landerX);
  ctx.save(); ctx.translate(sx, gy);
  ctx.strokeStyle = '#9db4d8'; ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-16, -26); ctx.lineTo(-30, 0); ctx.moveTo(16, -26); ctx.lineTo(30, 0);
  ctx.moveTo(0, -26); ctx.lineTo(0, 0); ctx.stroke();
  const hull = ctx.createLinearGradient(0, -78, 0, -24);
  hull.addColorStop(0, '#eaf2ff'); hull.addColorStop(1, '#7fa6cc');
  ctx.fillStyle = hull; ctx.shadowColor = '#5ee7ff'; ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.moveTo(-24, -26); ctx.lineTo(-16, -58); ctx.lineTo(0, -76); ctx.lineTo(16, -58); ctx.lineTo(24, -26); ctx.closePath(); ctx.fill(); ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffd166'; circle(ctx, 0, -52, 7); ctx.fill();
  if (Math.sin(time * 4) > 0) { ctx.fillStyle = '#ff6b7a'; circle(ctx, 0, -80, 3.4); ctx.fill(); }
  ctx.fillStyle = '#7bed9f'; ctx.fillRect(20, -30, 4, 4); ctx.restore();
  label(ctx, 'SS AURORA — LANDER', sx, gy - 94, '700 12px ' + FONT, '#ffffff');
}
function drawRover(ctx, surf, baseY) {
  const rover = surf.rover, sx = rover.x - surf.camX, gy = baseY - groundHeight(surf, rover.x);
  ctx.save(); ctx.translate(sx, gy - 14); ctx.scale(1.6, 1.6); ctx.rotate(rover.tilt);
  // Dust kicked up behind the wheels, trailing the drive direction.
  if (Math.abs(rover.vx) > 30) {
    const back = rover.vx > 0 ? -1 : 1;
    ctx.fillStyle = '#d8c9a8';
    for (let i = 0; i < 8; i++) {
      const ph = (rover.wheel * 2 + i * 0.9) % 3;
      ctx.globalAlpha = 0.62 - ph * 0.16;
      circle(ctx, back * (20 + ph * 14), 10 - ph * 4, 4 + ph * 4.2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  for (const wx of [-17, 0, 17]) {
    ctx.save(); ctx.translate(wx, 8); ctx.rotate(rover.wheel + wx);
    ctx.fillStyle = '#1b2740'; ctx.strokeStyle = '#9db4d8'; ctx.lineWidth = 2;
    circle(ctx, 0, 0, 8); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(8, 0); ctx.moveTo(0, -8); ctx.lineTo(0, 8); ctx.stroke(); ctx.restore();
  }
  ctx.fillStyle = '#eaf2ff'; ctx.shadowColor = '#5ee7ff'; ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.moveTo(-24, 2); ctx.lineTo(-20, -12); ctx.lineTo(14, -12); ctx.lineTo(24, -4); ctx.lineTo(24, 2); ctx.closePath(); ctx.fill(); ctx.shadowBlur = 0;
  ctx.fillStyle = '#1d7fb8'; ctx.fillRect(-18, -11, 20, 7);
  ctx.strokeStyle = '#eaf2ff'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(12, -12); ctx.lineTo(16, -30); ctx.stroke();
  ctx.fillStyle = '#ffd166'; ctx.shadowColor = '#ffd166'; ctx.shadowBlur = 12;
  circle(ctx, 17, -32, 4); ctx.fill(); ctx.shadowBlur = 0;
  // Headlight cone in the drive direction.
  const dir = rover.vx < -4 ? -1 : 1;
  const cone = ctx.createLinearGradient(dir * 20, -8, dir * 130, 6);
  cone.addColorStop(0, 'rgba(255,227,163,0.30)'); cone.addColorStop(1, 'rgba(255,227,163,0)');
  ctx.fillStyle = cone;
  ctx.beginPath(); ctx.moveTo(dir * 20, -10); ctx.lineTo(dir * 135, -26); ctx.lineTo(dir * 135, 14); ctx.closePath(); ctx.fill(); ctx.restore();
  label(ctx, 'ROVER', sx, gy - 80, '700 11px ' + FONT, '#ffffff');
}
// Wind-blown dust in the world's accent colour: dense streaks while
// a gust runs, a faint drift otherwise so the air never looks still.
function drawDust(ctx, surf, w, h, time) {
  const state = gustState(surf), dir = surf.weather ? surf.weather.dir : 1;
  const streaks = state === 'gust' ? 46 : state === 'warn' ? 20 : 8;
  const speed = state === 'gust' ? 320 : 70;
  ctx.strokeStyle = surf.weather ? surf.weather.dust : '#eaf2ff'; ctx.lineCap = 'round';
  for (let i = 0; i < streaks; i++) {
    const seed = i * 173.3 + surf.planet.seed % 97, lane = (seed * 37.7) % 1;
    const y = h * 0.42 + lane * h * 0.5 + Math.sin(time * 1.3 + seed) * 5;
    const travel = (time * speed * (0.6 + lane * 0.7) + seed * 91) % (w + 160);
    const x = dir > 0 ? travel - 80 : w + 80 - travel;
    const len = state === 'gust' ? 26 + lane * 34 : 10 + lane * 12;
    ctx.globalAlpha = state === 'gust' ? 0.16 + lane * 0.3 : 0.05 + lane * 0.08;
    ctx.lineWidth = 1.4 + lane * 1.6;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + dir * len, y - 2); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  if (state === 'warn') {
    ctx.font = '700 12px ' + FONT; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,209,102,0.9)';
    ctx.fillText(dir > 0 ? 'Wind rising — gust from the west…' : 'Wind rising — gust from the east…', w / 2, 128);
  }
}
// The whole surface frame, with its own compact HUD strip.
export function drawSurface(ctx, surf, ship, time) {
  const w = ctx.canvas.width, h = ctx.canvas.height;
  drawSky(ctx, surf, w, h, time);
  const baseY = drawTerrain(ctx, surf, w, h);
  drawLander(ctx, surf, baseY, time);
  for (const g of surf.geysers) drawGeyser(ctx, surf, g, baseY, time);
  for (const n of surf.nodes) if (!n.taken) drawNode(ctx, surf, n, baseY, time);
  drawRover(ctx, surf, baseY); drawDust(ctx, surf, w, h, time);
  ctx.fillStyle = 'rgba(6,12,26,0.88)'; ctx.strokeStyle = 'rgba(94,231,255,0.4)';
  ctx.beginPath(); ctx.roundRect(w / 2 - 330, 52, 660, 54, 12); ctx.fill(); ctx.stroke();
  ctx.textAlign = 'center'; ctx.font = '800 15px ' + FONT; ctx.fillStyle = '#ffffff';
  const c = surf.collected, left = surf.nodes.filter((n) => !n.taken).length;
  ctx.fillText(surf.planet.name.toUpperCase() + ' — SURFACE EXPEDITION', w / 2, 74);
  ctx.font = '600 13px ' + FONT; ctx.fillStyle = '#bcd6ff';
  const wind = gustState(surf) === 'gust' ? (surf.weather.dir > 0 ? '→ gusting' : '← gusting') : gustState(surf) === 'warn' ? 'rising…' : 'calm';
  ctx.fillText('Collected: ' + c.ore + ' ore · ' + c.ice + ' ice · ' + c.tech + ' tech · ' + c.relic + ' relic   |   Nodes left: ' + left + '   |   Hull ' + Math.round(ship.hull) + '   |   Wind ' + wind, w / 2, 96);
  ctx.font = '600 12px ' + FONT; ctx.fillStyle = '#ffd166';
  ctx.fillText(atLander(surf) ? 'Press E to lift off with your haul' : 'Drive with A/D — return to the lander and press E to lift off', w / 2, h - 18);
}
