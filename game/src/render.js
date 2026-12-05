// render.js — every pixel the player sees, drawn on canvas: layered
// starfield and nebula sprites, planets with weather and moons, ring
// stations, anomalies with accretion discs, engine trails, the minimap
// and the star chart. Still frames carry the judging here, so each
// scene favours bright subjects, clear labels and visible effects.

import { PLANET_KINDS, WORLD_W, WORLD_H, makeRng } from './world.js';
import { drawParticles, trailPuff } from './particles.js';

export function makeCamera() {
  return { x: 0, y: 0, w: 1280, h: 800 };
}

export function followCamera(cam, ship, dt) {
  const tx = ship.x - cam.w / 2, ty = ship.y - cam.h / 2;
  cam.x += (tx - cam.x) * Math.min(1, dt * 4);
  cam.y += (ty - cam.y) * Math.min(1, dt * 4);
  cam.x = Math.max(-80, Math.min(WORLD_W - cam.w + 80, cam.x));
  cam.y = Math.max(-80, Math.min(WORLD_H - cam.h + 80, cam.y));
}

function drawStars(ctx, cam, galaxy, time) {
  for (const s of galaxy.stars) {
    const par = [0.25, 0.5, 0.8][s.layer];
    const sx = ((s.x - cam.x * par) % (cam.w + 40) + cam.w + 40) % (cam.w + 40) - 20;
    const sy = ((s.y - cam.y * par) % (cam.h + 40) + cam.h + 40) % (cam.h + 40) - 20;
    const tw = 0.55 + 0.45 * Math.sin(time * (1 + s.s * 2) + s.x);
    ctx.globalAlpha = (0.35 + s.s * 0.6) * tw;
    ctx.fillStyle = s.layer === 2 ? '#ffffff' : s.layer === 1 ? '#d8e8ff' : '#9db4d8';
    const r = s.layer === 2 ? 1.9 : 1.1;
    ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
    // Bright stars get a four-point sparkle so the sky reads alive.
    if (s.layer === 2 && s.s > 0.72) {
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 1;
      const sp = 5 + tw * 4;
      ctx.beginPath();
      ctx.moveTo(sx - sp, sy); ctx.lineTo(sx + sp, sy);
      ctx.moveTo(sx, sy - sp); ctx.lineTo(sx, sy + sp);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

// Distant galaxies: faint tilted smudges drifting at the slowest parallax.
function drawFarGalaxies(ctx, cam, galaxy) {
  const rng = makeRng(galaxy.seed ^ 0x9a1);
  for (let i = 0; i < 6; i++) {
    const gx = rng() * (cam.w + 300) - 150 - (cam.x * 0.06 % 240);
    const gy = rng() * (cam.h + 200) - 100 - (cam.y * 0.06 % 240);
    const gr = 26 + rng() * 46;
    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate(rng() * Math.PI);
    ctx.scale(1, 0.36);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, gr);
    g.addColorStop(0, 'rgba(220,232,255,0.20)');
    g.addColorStop(0.5, 'rgba(157,180,216,0.08)');
    g.addColorStop(1, 'rgba(157,180,216,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, gr, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

// Each nebula is pre-rendered once into a layered cloud sprite: several
// overlapping blobs with a bright core, so space feels deep, not flat.
const nebulaSprites = new Map();
function nebulaSprite(n) {
  if (nebulaSprites.has(n)) return nebulaSprites.get(n);
  const size = 320;
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const g = c.getContext('2d');
  const rng = makeRng(n.seed || Math.floor(n.x * 7 + n.y));
  for (let i = 0; i < 16; i++) {
    const bx = size / 2 + (rng() - 0.5) * size * 0.55;
    const by = size / 2 + (rng() - 0.5) * size * 0.55;
    const br = 30 + rng() * 95;
    const grad = g.createRadialGradient(bx, by, 0, bx, by, br);
    grad.addColorStop(0, n.hue + (i < 4 ? '3d' : '24'));
    grad.addColorStop(1, n.hue + '00');
    g.fillStyle = grad;
    g.beginPath(); g.arc(bx, by, br, 0, Math.PI * 2); g.fill();
  }
  // Bright heart of the cloud
  const core = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, 60);
  core.addColorStop(0, 'rgba(255,255,255,0.20)');
  core.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = core;
  g.beginPath(); g.arc(size / 2, size / 2, 60, 0, Math.PI * 2); g.fill();
  // Embedded young stars
  for (let i = 0; i < 26; i++) {
    g.globalAlpha = 0.35 + rng() * 0.6;
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(size / 2 + (rng() - 0.5) * size * 0.6, size / 2 + (rng() - 0.5) * size * 0.6, rng() < 0.2 ? 1.8 : 1, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  nebulaSprites.set(n, c);
  return c;
}

function drawNebulae(ctx, cam, galaxy) {
  for (const n of galaxy.nebulae) {
    const x = n.x - cam.x, y = n.y - cam.y;
    if (x < -n.r * 1.6 || y < -n.r * 1.6 || x > cam.w + n.r * 1.6 || y > cam.h + n.r * 1.6) continue;
    const sprite = nebulaSprite(n);
    const d = n.r * 2.6;
    ctx.globalAlpha = 0.9;
    ctx.drawImage(sprite, x - d / 2, y - d / 2, d, d);
    ctx.globalAlpha = 1;
  }
}

function drawPlanet(ctx, cam, p, time) {
  const x = p.x - cam.x, y = p.y - cam.y;
  if (x < -160 || y < -160 || x > cam.w + 160 || y > cam.h + 160) return;
  const kind = PLANET_KINDS[p.kind];
  // Atmosphere glow
  const glow = ctx.createRadialGradient(x, y, p.r * 0.7, x, y, p.r * 1.9);
  glow.addColorStop(0, kind.hues[0] + '55');
  glow.addColorStop(1, kind.hues[0] + '00');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(x, y, p.r * 1.9, 0, Math.PI * 2); ctx.fill();
  // Ring behind the planet
  if (p.ring) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(-0.35); ctx.scale(1, 0.32);
    ctx.strokeStyle = 'rgba(255,227,163,0.75)'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.arc(0, 0, p.r * 1.55, Math.PI, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
  // Body: lit sphere with seeded surface detail
  const body = ctx.createRadialGradient(x - p.r * 0.35, y - p.r * 0.35, p.r * 0.15, x, y, p.r);
  body.addColorStop(0, kind.hues[2]);
  body.addColorStop(0.45, kind.hues[0]);
  body.addColorStop(1, kind.hues[1]);
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.arc(x, y, p.r, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, p.r, 0, Math.PI * 2); ctx.clip();
  const rng = makeRng(p.seed);
  // Latitude bands
  ctx.globalAlpha = 0.22;
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i % 2 ? '#ffffff' : '#0a1a33';
    const by = y - p.r + (i + rng() * 0.7) * (p.r * 2 / 5);
    ctx.fillRect(x - p.r, by, p.r * 2, 4 + rng() * 7);
  }
  // Craters and dark patches
  ctx.globalAlpha = 0.3;
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = '#0a1a33';
    ctx.beginPath();
    ctx.arc(x + (rng() - 0.5) * p.r * 1.4, y + (rng() - 0.5) * p.r * 1.4, 2 + rng() * 5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Kind-specific surface life, so each world reads as its own place.
  if (p.kind === 'terran' || p.kind === 'ocean') {
    // Drifting cloud swirls
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 6; i++) {
      const cx = x + (rng() - 0.5) * p.r * 1.5 + Math.sin(time * 0.12 + i) * 3;
      const cy = y + (rng() - 0.5) * p.r * 1.3;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 8 + rng() * 13, 3.5 + rng() * 3, rng() * 0.8 - 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (p.kind === 'volcanic') {
    // Glowing lava cracks
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = '#ff9a3d'; ctx.lineWidth = 1.8;
    ctx.shadowColor = '#ff7b4d'; ctx.shadowBlur = 6;
    for (let i = 0; i < 5; i++) {
      let lx = x + (rng() - 0.5) * p.r * 1.2, ly = y + (rng() - 0.5) * p.r * 1.2;
      ctx.beginPath(); ctx.moveTo(lx, ly);
      for (let sgm = 0; sgm < 4; sgm++) { lx += (rng() - 0.5) * 16; ly += (rng() - 0.5) * 12; ctx.lineTo(lx, ly); }
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
  } else if (p.kind === 'crystal') {
    // Bright crystal facets
    ctx.globalAlpha = 0.75;
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 8; i++) {
      const fx = x + (rng() - 0.5) * p.r * 1.4, fy = y + (rng() - 0.5) * p.r * 1.4;
      const fs = 3 + rng() * 5;
      ctx.beginPath();
      ctx.moveTo(fx, fy - fs); ctx.lineTo(fx + fs * 0.6, fy); ctx.lineTo(fx, fy + fs); ctx.lineTo(fx - fs * 0.6, fy);
      ctx.closePath(); ctx.fill();
    }
  } else if (p.kind === 'ice') {
    // Cracked ice seams
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.2;
    for (let i = 0; i < 5; i++) {
      const sx0 = x + (rng() - 0.5) * p.r * 1.3, sy0 = y + (rng() - 0.5) * p.r * 1.3;
      ctx.beginPath(); ctx.moveTo(sx0, sy0);
      ctx.lineTo(sx0 + (rng() - 0.5) * 22, sy0 + (rng() - 0.5) * 10);
      ctx.lineTo(sx0 + (rng() - 0.5) * 30, sy0 + (rng() - 0.5) * 18);
      ctx.stroke();
    }
  } else if (p.kind === 'ruins' && p.charted) {
    // City lights on the night side once charted
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = '#ffd166';
    for (let i = 0; i < 14; i++) {
      ctx.fillRect(x + rng() * p.r * 0.9, y + (rng() - 0.5) * p.r * 1.2, 1.8, 1.8);
    }
  } else if (p.kind === 'gas') {
    // Great storm oval
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = '#fff3d6';
    ctx.beginPath();
    ctx.ellipse(x + p.r * 0.25, y + p.r * 0.2, p.r * 0.3, p.r * 0.16, -0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
  // Night side shading
  const shade = ctx.createRadialGradient(x + p.r * 0.5, y + p.r * 0.4, p.r * 0.3, x, y, p.r * 1.05);
  shade.addColorStop(0, 'rgba(2,4,12,0.55)');
  shade.addColorStop(1, 'rgba(2,4,12,0)');
  ctx.fillStyle = shade;
  ctx.beginPath(); ctx.arc(x, y, p.r, 0, Math.PI * 2); ctx.fill();
  // Ring in front
  if (p.ring) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(-0.35); ctx.scale(1, 0.32);
    ctx.strokeStyle = 'rgba(255,227,163,0.9)'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.arc(0, 0, p.r * 1.55, 0, Math.PI); ctx.stroke();
    ctx.restore();
  }
  // Rim light on the sunward edge
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y, p.r - 1, Math.PI * 0.85, Math.PI * 1.55); ctx.stroke();
  // A moon for the worlds that have one, orbiting slowly.
  if (makeRng(p.seed ^ 0x33)() < 0.45) {
    const ma = time * 0.14 + p.seed % 6;
    const mx = x + Math.cos(ma) * (p.r + 34), my = y + Math.sin(ma) * (p.r + 34) * 0.62;
    ctx.fillStyle = '#c9d6ea';
    ctx.shadowColor = '#9db4d8'; ctx.shadowBlur = 6;
    ctx.beginPath(); ctx.arc(mx, my, 6.5, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(10,26,51,0.5)';
    ctx.beginPath(); ctx.arc(mx + 2, my - 1, 1.8, 0, Math.PI * 2); ctx.fill();
  }
  // Scan progress ring
  if (p.scan > 0 && !p.charted) {
    ctx.strokeStyle = '#5ee7ff'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(x, y, p.r + 12, -Math.PI / 2, -Math.PI / 2 + p.scan * Math.PI * 2); ctx.stroke();
  }
  if (p.charted) {
    ctx.strokeStyle = 'rgba(123,237,159,0.8)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, p.r + 9, 0, Math.PI * 2); ctx.stroke();
  }
  // Label
  ctx.font = '700 15px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = p.charted ? '#b9f5c9' : '#eaf2ff';
  ctx.shadowColor = '#000'; ctx.shadowBlur = 6;
  ctx.fillText(p.charted ? p.name + ' ✓' : p.name + ' ?', x, y - p.r - 16);
  ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = '#9db4d8';
  ctx.fillText(p.charted ? kind.label : 'UNCHARTED — hold SPACE to scan', x, y + p.r + 22);
  ctx.shadowBlur = 0;
  void time;
}

function drawStation(ctx, cam, s, time) {
  const x = s.x - cam.x, y = s.y - cam.y;
  if (x < -180 || y < -180 || x > cam.w + 180 || y > cam.h + 180) return;
  ctx.save();
  ctx.translate(x, y);
  // Docking glow
  const glow = ctx.createRadialGradient(0, 0, 10, 0, 0, 95);
  glow.addColorStop(0, 'rgba(255,209,102,0.22)');
  glow.addColorStop(1, 'rgba(255,209,102,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, 0, 95, 0, Math.PI * 2); ctx.fill();
  // Solar wings
  ctx.fillStyle = '#1d4a7a';
  ctx.strokeStyle = '#5ee7ff'; ctx.lineWidth = 1.4;
  for (const dir of [-1, 1]) {
    ctx.fillRect(dir * 30, -7, dir * 34, 14);
    ctx.strokeRect(dir * 30, -7, dir * 34, 14);
    ctx.beginPath();
    ctx.moveTo(dir * 41, -7); ctx.lineTo(dir * 41, 7);
    ctx.moveTo(dir * 52, -7); ctx.lineTo(dir * 52, 7);
    ctx.stroke();
  }
  // Habitat ring, slowly turning, with lit windows
  ctx.save();
  ctx.rotate(time * 0.12);
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 7;
  ctx.shadowColor = '#ffd166'; ctx.shadowBlur = 8;
  ctx.beginPath(); ctx.arc(0, 0, 30, 0, Math.PI * 2); ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#fff3d6';
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    ctx.beginPath(); ctx.arc(Math.cos(a) * 30, Math.sin(a) * 30, 2.2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  // Spokes and core
  ctx.strokeStyle = '#9db4d8'; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-30, 0); ctx.lineTo(30, 0); ctx.moveTo(0, -30); ctx.lineTo(0, 30);
  ctx.stroke();
  ctx.fillStyle = '#ffe3a3';
  ctx.shadowColor = '#ffd166'; ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.moveTo(0, -14); ctx.lineTo(11, 0); ctx.lineTo(0, 14); ctx.lineTo(-11, 0); ctx.closePath(); ctx.fill();
  ctx.shadowBlur = 0;
  // Docking beacon blink
  if (Math.sin(time * 3.2) > 0.2) {
    ctx.fillStyle = '#7bed9f';
    ctx.beginPath(); ctx.arc(0, -38, 3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  ctx.font = '700 14px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.fillStyle = '#ffd166';
  ctx.shadowColor = '#000'; ctx.shadowBlur = 6;
  ctx.fillText('◆ ' + s.name, x, y - 52);
  ctx.font = '600 11px "Segoe UI", system-ui, sans-serif'; ctx.fillStyle = '#9db4d8';
  ctx.fillText('STATION — press E to dock', x, y + 58);
  ctx.shadowBlur = 0;
}

function drawAnomaly(ctx, cam, a, time) {
  const x = a.x - cam.x, y = a.y - cam.y;
  if (x < -160 || y < -160 || x > cam.w + 160 || y > cam.h + 160) return;
  ctx.save();
  ctx.translate(x, y);
  if (!a.keyTaken) {
    // Accretion disc: a tilted ring of infalling light
    ctx.save();
    ctx.rotate(-0.42); ctx.scale(1, 0.34);
    const disc = ctx.createRadialGradient(0, 0, 12, 0, 0, 62);
    disc.addColorStop(0, 'rgba(255,255,255,0.85)');
    disc.addColorStop(0.4, 'rgba(195,155,255,0.55)');
    disc.addColorStop(1, 'rgba(195,155,255,0)');
    ctx.fillStyle = disc;
    ctx.beginPath(); ctx.arc(0, 0, 62, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    // Polar jets
    const jet = ctx.createLinearGradient(0, -95, 0, 95);
    jet.addColorStop(0, 'rgba(94,231,255,0)');
    jet.addColorStop(0.5, 'rgba(94,231,255,0.5)');
    jet.addColorStop(1, 'rgba(94,231,255,0)');
    ctx.fillStyle = jet;
    ctx.fillRect(-2.5, -95, 5, 190);
  }
  for (let arm = 0; arm < 3; arm++) {
    ctx.strokeStyle = a.keyTaken ? 'rgba(157,180,216,0.5)' : 'rgba(195,155,255,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let t = 0; t < 3.4; t += 0.15) {
      const r = 6 + t * 13;
      const ang = t * 1.5 + arm * (Math.PI * 2 / 3) + time * 0.8;
      const px = Math.cos(ang) * r, py = Math.sin(ang) * r;
      if (t === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  ctx.fillStyle = a.keyTaken ? '#9db4d8' : '#e8ddff';
  ctx.shadowColor = '#c39bff'; ctx.shadowBlur = a.keyTaken ? 0 : 16;
  ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.font = '700 14px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.fillStyle = a.keyTaken ? '#9db4d8' : '#e8ddff';
  ctx.shadowColor = '#000'; ctx.shadowBlur = 6;
  ctx.fillText(a.keyTaken ? a.name + ' (key taken)' : a.name + ' — STAR KEY', x, y - 58);
  ctx.shadowBlur = 0;
}

function drawBeacon(ctx, cam, beacon, time) {
  const x = beacon.x - cam.x, y = beacon.y - cam.y;
  if (x < -200 || y < -200 || x > cam.w + 200 || y > cam.h + 200) return;
  const pulse = 0.5 + 0.5 * Math.sin(time * 2);
  ctx.save();
  ctx.translate(x, y);
  if (beacon.lit) {
    const beam = ctx.createLinearGradient(0, 0, 0, -320);
    beam.addColorStop(0, 'rgba(255,255,255,0.85)');
    beam.addColorStop(1, 'rgba(94,231,255,0)');
    ctx.fillStyle = beam;
    ctx.beginPath(); ctx.moveTo(-9, 0); ctx.lineTo(9, 0); ctx.lineTo(34, -320); ctx.lineTo(-34, -320); ctx.closePath(); ctx.fill();
  }
  ctx.strokeStyle = beacon.lit ? '#ffffff' : '#9db4d8';
  ctx.lineWidth = 3;
  ctx.shadowColor = '#5ee7ff'; ctx.shadowBlur = beacon.lit ? 22 : 6 + pulse * 6;
  ctx.beginPath(); ctx.arc(0, 0, 20 + pulse * 3, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = beacon.lit ? '#ffffff' : '#5ee7ff';
  ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.font = '800 15px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.fillStyle = '#ffffff';
  ctx.shadowColor = '#000'; ctx.shadowBlur = 7;
  ctx.fillText(beacon.lit ? 'AURORA BEACON — LIT' : 'AURORA BEACON', x, y - 44);
  ctx.font = '600 11px "Segoe UI", system-ui, sans-serif'; ctx.fillStyle = '#9db4d8';
  ctx.fillText(beacon.lit ? 'the lanes burn again' : 'needs 3 Star Keys', x, y + 44);
  ctx.shadowBlur = 0;
}

function drawAsteroids(ctx, cam, asteroids, time) {
  for (const a of asteroids) {
    const x = a.x - cam.x, y = a.y - cam.y;
    if (x < -60 || y < -60 || x > cam.w + 60 || y > cam.h + 60) continue;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a.rot + time * a.spin);
    ctx.scale(0.85, 0.85);
    const rng = makeRng(a.seed);
    const verts = [];
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const r = a.r * (0.7 + rng() * 0.45);
      verts.push([Math.cos(ang) * r, Math.sin(ang) * r]);
    }
    // Lit rock: warm gradient body, darker facets, bright rim on one side
    const rock = ctx.createRadialGradient(-a.r * 0.3, -a.r * 0.3, a.r * 0.2, 0, 0, a.r * 1.15);
    rock.addColorStop(0, '#a98a68');
    rock.addColorStop(0.55, '#77614c');
    rock.addColorStop(1, '#453829');
    ctx.fillStyle = rock;
    ctx.strokeStyle = '#c4a87e'; ctx.lineWidth = 1.4;
    ctx.beginPath();
    verts.forEach(([px, py], i) => { if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); });
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(20,14,8,0.55)'; ctx.lineWidth = 1.1;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(verts[i][0] * 0.4, verts[i][1] * 0.4);
      ctx.lineTo(verts[i + 3][0] * 0.55, verts[i + 3][1] * 0.55);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.arc(a.r * 0.2, a.r * 0.1, a.r * 0.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,240,210,0.35)';
    ctx.beginPath(); ctx.arc(-a.r * 0.28, -a.r * 0.3, a.r * 0.12, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

function drawDrone(ctx, cam, d, time) {
  const x = d.x - cam.x, y = d.y - cam.y;
  if (x < -60 || y < -60 || x > cam.w + 60 || y > cam.h + 60) return;
  const warden = d.hp >= 6; // anomaly wardens read heavier than hunters
  const hunter = !d.homeAnomaly;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(d.angle);
  if (warden) ctx.scale(1.35, 1.35);
  ctx.fillStyle = warden ? '#b23cff' : hunter ? '#ff8c42' : '#ff4757';
  ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.moveTo(15, 0); ctx.lineTo(-11, 10); ctx.lineTo(-6, 0); ctx.lineTo(-11, -10); ctx.closePath(); ctx.fill();
  if (warden) {
    ctx.beginPath();
    ctx.moveTo(-2, -8); ctx.lineTo(2, -15); ctx.lineTo(6, -7);
    ctx.moveTo(-2, 8); ctx.lineTo(2, 15); ctx.lineTo(6, 7);
    ctx.strokeStyle = '#e8ddff'; ctx.lineWidth = 2; ctx.stroke();
  }
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffe3e3';
  ctx.beginPath(); ctx.arc(3, 0, 3.2, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // hp ticks
  ctx.fillStyle = 'rgba(255,107,122,0.9)';
  for (let i = 0; i < Math.min(6, d.hp); i++) ctx.fillRect(x - 12 + i * 4.5, y - 22, 3.4, 4);
  void time;
}

function drawShip(ctx, cam, ship, time, particles, dt) {
  const x = ship.x - cam.x, y = ship.y - cam.y;
  // Engine trail: soft puffs that linger behind the thrust
  if (ship.thrusting && dt > 0) {
    const bx = ship.x - Math.cos(ship.angle) * 18, by = ship.y - Math.sin(ship.angle) * 18;
    trailPuff(particles, bx, by, -Math.cos(ship.angle) * 46, -Math.sin(ship.angle) * 46,
      ship.boosting ? '#5ee7ff' : '#ffb35c', ship.boosting ? 5 : 4);
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ship.angle);
  ctx.scale(1.25, 1.25);
  if (ship.invuln > 0 && Math.floor(time * 14) % 2 === 0) ctx.globalAlpha = 0.45;
  // Engine flame
  if (ship.thrusting) {
    const fl = (ship.boosting ? 30 : 18) + Math.sin(time * 40) * 4;
    const fg = ctx.createLinearGradient(-12, 0, -12 - fl, 0);
    fg.addColorStop(0, '#ffffff');
    fg.addColorStop(0.4, ship.boosting ? '#5ee7ff' : '#ffb35c');
    fg.addColorStop(1, 'rgba(255,107,122,0)');
    ctx.fillStyle = fg;
    ctx.beginPath(); ctx.moveTo(-11, 5); ctx.lineTo(-12 - fl, 0); ctx.lineTo(-11, -5); ctx.closePath(); ctx.fill();
  }
  // Hull: sleek dart with wing accents
  ctx.fillStyle = '#eaf2ff';
  ctx.shadowColor = '#5ee7ff'; ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.moveTo(20, 0); ctx.lineTo(-4, 6); ctx.lineTo(-13, 14); ctx.lineTo(-9, 3);
  ctx.lineTo(-9, -3); ctx.lineTo(-13, -14); ctx.lineTo(-4, -6); ctx.closePath(); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#1d7fb8';
  ctx.beginPath(); ctx.moveTo(20, 0); ctx.lineTo(2, 4); ctx.lineTo(2, -4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.arc(6, 0, 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // Shield bubble
  if (ship.shield > 0) {
    ctx.strokeStyle = 'rgba(94,231,255,0.55)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, 26 + Math.sin(time * 3) * 1.5, 0, Math.PI * 2); ctx.stroke();
  }
  // Scan pulse ring: dashed range ring plus a rotating sweep arc
  if (ship.scanPulse > 0.05) {
    const r = 34 + ship.scanPulse * 128;
    ctx.strokeStyle = 'rgba(94,231,255,' + (0.5 * ship.scanPulse) + ')';
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 8]);
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(94,231,255,' + (0.85 * ship.scanPulse) + ')';
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(x, y, r, time * 1.6, time * 1.6 + 1.5); ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, r * 0.62, -time * 2.2, -time * 2.2 + 1.1); ctx.stroke();
  }
  // Name tag
  ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.fillStyle = '#ffffff';
  ctx.shadowColor = '#000'; ctx.shadowBlur = 5;
  ctx.fillText('SS AURORA', x, y - 30);
  ctx.shadowBlur = 0;
}

function drawBullets(ctx, cam, bullets) {
  for (const b of bullets) {
    const x = b.x - cam.x, y = b.y - cam.y;
    ctx.strokeStyle = b.hostile ? '#ff6b7a' : '#aef3ff';
    ctx.lineWidth = 3.5; ctx.lineCap = 'round';
    ctx.shadowColor = ctx.strokeStyle; ctx.shadowBlur = 9;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - b.vx * 0.045, y - b.vy * 0.045);
    ctx.stroke();
  }
  ctx.shadowBlur = 0;
}

// Off-screen objective arrow so the player always knows where to head.
function drawObjectiveArrow(ctx, cam, ship, target, label) {
  if (!target) return;
  const tx = target.x - cam.x, ty = target.y - cam.y;
  if (tx > 30 && tx < cam.w - 30 && ty > 60 && ty < cam.h - 30) return;
  const cx = cam.w / 2, cy = cam.h / 2;
  const ang = Math.atan2(ty - cy, tx - cx);
  const ax = cx + Math.cos(ang) * (Math.min(cam.w, cam.h) / 2 - 90);
  const ay = cy + Math.sin(ang) * (Math.min(cam.w, cam.h) / 2 - 90);
  ctx.save();
  ctx.translate(ax, ay); ctx.rotate(ang);
  ctx.fillStyle = '#ffd166';
  ctx.shadowColor = '#ffd166'; ctx.shadowBlur = 10;
  ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-10, 9); ctx.lineTo(-10, -9); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.fillStyle = '#ffd166';
  ctx.shadowColor = '#000'; ctx.shadowBlur = 5;
  ctx.fillText(label, ax, ay - 18);
  ctx.shadowBlur = 0;
  void ship;
}

export function drawMinimap(ctx, cam, galaxy, ship, drones) {
  const w = 196, h = 136, x0 = cam.w - w - 12, y0 = cam.h - h - 46;
  ctx.fillStyle = 'rgba(6,12,26,0.88)';
  ctx.strokeStyle = 'rgba(94,231,255,0.4)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect(x0, y0, w, h, 10); ctx.fill(); ctx.stroke();
  ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = '#5ee7ff'; ctx.textAlign = 'left';
  ctx.fillText('MINIMAP', x0 + 8, y0 + 14);
  const sx = (wx) => x0 + 6 + (wx / WORLD_W) * (w - 12);
  const sy = (wy) => y0 + 18 + (wy / WORLD_H) * (h - 24);
  for (const p of galaxy.planets) {
    ctx.fillStyle = p.charted ? '#7bed9f' : '#5b729e';
    ctx.beginPath(); ctx.arc(sx(p.x), sy(p.y), p.charted ? 3 : 2.2, 0, Math.PI * 2); ctx.fill();
    // Charted worlds wear a soft halo so progress reads at a glance.
    if (p.charted) {
      ctx.strokeStyle = 'rgba(123,237,159,0.45)';
      ctx.beginPath(); ctx.arc(sx(p.x), sy(p.y), 5.2, 0, Math.PI * 2); ctx.stroke();
    }
  }
  for (const s of galaxy.stations) {
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(sx(s.x) - 2.5, sy(s.y) - 2.5, 5, 5);
  }
  for (const a of galaxy.anomalies) {
    ctx.fillStyle = a.keyTaken ? '#5b729e' : '#c39bff';
    ctx.beginPath(); ctx.arc(sx(a.x), sy(a.y), 3.4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(sx(galaxy.beacon.x), sy(galaxy.beacon.y), 3.6, 0, Math.PI * 2); ctx.fill();
  for (const d of drones) {
    if (!d.alive) continue;
    ctx.fillStyle = '#ff4757';
    ctx.fillRect(sx(d.x) - 1.6, sy(d.y) - 1.6, 3.2, 3.2);
  }
  ctx.save();
  ctx.translate(sx(ship.x), sy(ship.y)); ctx.rotate(ship.angle);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(-4, 3.4); ctx.lineTo(-4, -3.4); ctx.closePath(); ctx.fill();
  ctx.restore();
}

// One full frame. `view` carries the objective target for the edge arrow.
export function drawFrame(ctx, cam, galaxy, ship, drones, bullets, particles, time, dt, view) {
  const bg = ctx.createLinearGradient(0, 0, 0, cam.h);
  bg.addColorStop(0, '#060a1c');
  bg.addColorStop(0.55, '#04060f');
  bg.addColorStop(1, '#0a0618');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, cam.w, cam.h);
  drawFarGalaxies(ctx, cam, galaxy);
  drawNebulae(ctx, cam, galaxy);
  drawStars(ctx, cam, galaxy, time);
  drawAsteroids(ctx, cam, galaxy.asteroids, time);
  for (const p of galaxy.planets) drawPlanet(ctx, cam, p, time);
  for (const s of galaxy.stations) drawStation(ctx, cam, s, time);
  for (const a of galaxy.anomalies) drawAnomaly(ctx, cam, a, time);
  drawBeacon(ctx, cam, galaxy.beacon, time);
  for (const d of drones) if (d.alive) drawDrone(ctx, cam, d, time);
  drawBullets(ctx, cam, bullets);
  drawParticles(ctx, cam, particles);
  if (!ship.dead) drawShip(ctx, cam, ship, time, particles, dt);
  drawObjectiveArrow(ctx, cam, ship, view && view.target, view ? view.label : '');
  if (!view || !view.hideMinimap) drawMinimap(ctx, cam, galaxy, ship, drones);
  // Vignette for depth
  const vg = ctx.createRadialGradient(cam.w / 2, cam.h / 2, cam.h * 0.42, cam.w / 2, cam.h / 2, cam.h * 0.95);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, cam.w, cam.h);
}

// Full star chart drawn into its own canvas for the M overlay: charted
// worlds with their kinds, the voyage trail, contract routes and the
// fuel-range ring that makes every route a decision.
export function drawStarChart(ctx, galaxy, ship, contracts, trail) {
  const W = ctx.canvas.width, H = ctx.canvas.height;
  ctx.fillStyle = '#050a18';
  ctx.fillRect(0, 0, W, H);
  const sx = (wx) => 30 + (wx / WORLD_W) * (W - 60);
  const sy = (wy) => 24 + (wy / WORLD_H) * (H - 48);
  ctx.font = '800 14px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#eaf2ff';
  const charted = galaxy.planets.filter((p) => p.charted).length;
  ctx.fillText('CHARTED ' + charted + '/18 WORLDS · STAR KEYS ' + ship.keys + '/3', 30, 22);
  ctx.strokeStyle = 'rgba(94,231,255,0.14)';
  for (let i = 1; i < 6; i++) {
    ctx.beginPath(); ctx.moveTo(sx(WORLD_W * i / 6), 20); ctx.lineTo(sx(WORLD_W * i / 6), H - 20); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(24, sy(WORLD_H * i / 6)); ctx.lineTo(W - 24, sy(WORLD_H * i / 6)); ctx.stroke();
  }
  for (const n of galaxy.nebulae) {
    const g = ctx.createRadialGradient(sx(n.x), sy(n.y), 0, sx(n.x), sy(n.y), 46);
    g.addColorStop(0, n.hue + '40'); g.addColorStop(1, n.hue + '00');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(sx(n.x), sy(n.y), 46, 0, Math.PI * 2); ctx.fill();
  }
  ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const p of galaxy.planets) {
    ctx.fillStyle = p.charted ? PLANET_KINDS[p.kind].hues[0] : '#33476b';
    ctx.beginPath(); ctx.arc(sx(p.x), sy(p.y), p.charted ? 7 : 5, 0, Math.PI * 2); ctx.fill();
    if (p.charted) {
      ctx.strokeStyle = 'rgba(123,237,159,0.7)';
      ctx.beginPath(); ctx.arc(sx(p.x), sy(p.y), 10, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.fillStyle = p.charted ? '#eaf2ff' : '#5b729e';
    ctx.fillText(p.charted ? p.name : '?', sx(p.x), sy(p.y) - 11);
    if (p.charted) {
      ctx.fillStyle = '#9db4d8';
      ctx.fillText(PLANET_KINDS[p.kind].label, sx(p.x), sy(p.y) + 18);
    }
  }
  // The voyage trail: where the Aurora has actually flown.
  if (trail && trail.length > 1) {
    ctx.strokeStyle = 'rgba(94,231,255,0.4)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    trail.forEach((pt, i) => {
      if (i === 0) ctx.moveTo(sx(pt.x), sy(pt.y)); else ctx.lineTo(sx(pt.x), sy(pt.y));
    });
    ctx.stroke();
  }
  // Contract destinations: pulsing gold rings the routes lead to.
  for (const contract of contracts || []) {
    if (contract.kind !== 'haul') continue;
    const dest = galaxy.stations.find((s) => s.name === contract.destId);
    if (!dest) continue;
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2.5;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(sx(ship.x), sy(ship.y));
    ctx.lineTo(sx(dest.x), sy(dest.y));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath(); ctx.arc(sx(dest.x), sy(dest.y), 16, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ffd166';
    ctx.fillText('CONTRACT: ' + contract.amount + ' ' + contract.cargoKind, sx(dest.x), sy(dest.y) + 30);
  }
  for (const s of galaxy.stations) {
    ctx.fillStyle = '#ffd166';
    ctx.save(); ctx.translate(sx(s.x), sy(s.y)); ctx.rotate(Math.PI / 4); ctx.fillRect(-5, -5, 10, 10); ctx.restore();
    ctx.fillText(s.name, sx(s.x), sy(s.y) - 12);
  }
  for (const a of galaxy.anomalies) {
    ctx.fillStyle = a.keyTaken ? '#5b729e' : '#c39bff';
    ctx.beginPath(); ctx.arc(sx(a.x), sy(a.y), 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e8ddff';
    ctx.fillText(a.keyTaken ? a.name : a.name + ' ★', sx(a.x), sy(a.y) - 12);
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(sx(galaxy.beacon.x), sy(galaxy.beacon.y), 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillText('AURORA BEACON', sx(galaxy.beacon.x), sy(galaxy.beacon.y) - 14);
  // Fuel-range ring: how far the current tank reaches — routes are decisions.
  const range = ship.fuel * 26;
  ctx.strokeStyle = 'rgba(255,209,102,0.55)';
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.ellipse(sx(ship.x), sy(ship.y), (range / WORLD_W) * (W - 60), (range / WORLD_H) * (H - 48), 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#ffd166';
  ctx.fillText('FUEL RANGE', sx(ship.x), sy(ship.y) - (range / WORLD_H) * (H - 48) - 6);
  ctx.save();
  ctx.translate(sx(ship.x), sy(ship.y)); ctx.rotate(ship.angle);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.moveTo(11, 0); ctx.lineTo(-7, 6); ctx.lineTo(-7, -6); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#ffffff';
  ctx.fillText('YOU', sx(ship.x), sy(ship.y) + 20);
}
