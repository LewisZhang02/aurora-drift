// particles.js — every spark the game throws. Combat bursts, engine
// trails, scan motes, explosion debris, shockwave rings, codex ring
// pulses and floating score pops share one small system with seven
// shapes, so a discovery feels like a reward and a kill feels like
// a kill. One array, one step, one draw: no per-effect machinery.

export function makeParticles() { return []; }
// A hard ceiling keeps a three-drone pile-up from turning the frame
// rate into the real boss fight. Oldest sparks yield first.
const MAX_PARTICLES = 900;
function push(particles, particle) {
  if (particles.length >= MAX_PARTICLES) particles.splice(0, particles.length - MAX_PARTICLES + 1);
  particles.push(particle);
}
function spread(n, fn) { for (let i = 0; i < n; i++) fn(i); }
// A round burst of sparks flying outward (explosions, pickups,
// scans), jittered per spark so no two bursts read as copies.
export function burst(particles, x, y, color, n, speed, life, size) {
  spread(n, () => {
    const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random() * 0.7);
    push(particles, {
      kind: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: life * (0.5 + Math.random() * 0.7), maxLife: life, color, size: size * (0.6 + Math.random() * 0.8),
    });
  });
}
// An expanding ring — the visible thump of an explosion, a key
// recovery, or a world finishing its scan.
export function shockwave(particles, x, y, color, radius, life) {
  push(particles, { kind: 'ring', x, y, vx: 0, vy: 0, life, maxLife: life, color, size: 4, radius });
}
// A double ring pulse for codex recoveries: slower and more
// ceremonial than a shockwave, in archive gold by default.
export function ringPulse(particles, x, y, color, radius) {
  push(particles, { kind: 'pulse', x, y, vx: 0, vy: 0, life: 1.6, maxLife: 1.6, color: color || '#ffd166', size: 3, radius: radius || 90 });
  push(particles, { kind: 'pulse', x, y, vx: 0, vy: 0, life: 1.15, maxLife: 1.15, color: '#ffffff', size: 2, radius: (radius || 90) * 0.62 });
}
// A lingering trail puff behind the engines, drifting and fading.
export function trailPuff(particles, x, y, vx, vy, color, size) {
  push(particles, {
    kind: 'puff', x, y, vx: vx + (Math.random() - 0.5) * 22, vy: vy + (Math.random() - 0.5) * 22,
    life: 0.55 + Math.random() * 0.4, maxLife: 0.9, color, size: size * (0.7 + Math.random() * 0.6),
  });
}
// Boost embers: hot flecks that streak backward and cool from white
// to orange as they die. Only while boosting — speed looks expensive.
export function emberTrail(particles, x, y, vx, vy) {
  spread(2, () => {
    push(particles, {
      kind: 'ember', x: x + (Math.random() - 0.5) * 6, y: y + (Math.random() - 0.5) * 6,
      vx: vx + (Math.random() - 0.5) * 36, vy: vy + (Math.random() - 0.5) * 36,
      life: 0.35 + Math.random() * 0.35, maxLife: 0.7, color: '#ffb35c', size: 1.6 + Math.random() * 1.8,
    });
  });
}
// Scan motes: slow cyan grains spiralling toward the world being
// charted, so a scan reads as work being done, not a timer waited out.
export function moteSwirl(particles, x, y, radius) {
  const a = Math.random() * Math.PI * 2;
  push(particles, {
    kind: 'mote', x: x + Math.cos(a) * radius, y: y + Math.sin(a) * radius,
    vx: -Math.cos(a) * 34, vy: -Math.sin(a) * 34, life: 0.9, maxLife: 0.9,
    color: '#5ee7ff', size: 1.8 + Math.random() * 1.4, cx: x, cy: y, angle: a,
  });
}
// Bright debris chunks tumbling away from a destroyed drone.
export function debris(particles, x, y, color, n) {
  spread(n, () => {
    const a = Math.random() * Math.PI * 2, v = 60 + Math.random() * 150;
    push(particles, {
      kind: 'debris', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: 0.7 + Math.random() * 0.8, maxLife: 1.4, color, size: 2.5 + Math.random() * 3.5,
      rot: Math.random() * Math.PI, spin: (Math.random() - 0.5) * 9,
    });
  });
}
// A floating score pop, large enough to read at screenshot size.
export function popText(particles, x, y, text, color) {
  push(particles, { kind: 'pop', x, y, vx: 0, vy: -34, life: 1.7, maxLife: 1.7, color, size: 20, text });
}
export function stepParticles(particles, dt) {
  if (dt <= 0) return;
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    if (p.kind === 'mote') {
      // Motes orbit inward: tangential drift plus a steady pull
      // toward the scan target stored on the particle.
      p.angle += dt * 2.4;
      const dx = p.cx - p.x, dy = p.cy - p.y, d = Math.hypot(dx, dy) || 1;
      p.vx += (dx / d) * 90 * dt + (-dy / d) * 46 * dt;
      p.vy += (dy / d) * 90 * dt + (dx / d) * 46 * dt;
    }
    p.x += p.vx * dt; p.y += p.vy * dt;
    const keep = Math.exp(-(p.kind === 'puff' ? 2.6 : p.kind === 'ember' ? 2.1 : 1.6) * dt);
    p.vx *= keep; p.vy *= keep;
    if (p.kind === 'debris') p.rot += p.spin * dt;
    p.life -= dt;
    if (p.life <= 0) particles.splice(i, 1);
  }
}
export function drawParticles(ctx, cam, particles) {
  for (const p of particles) {
    const x = p.x - cam.x, y = p.y - cam.y, fade = Math.max(0, p.life / p.maxLife);
    if (p.kind === 'ring') {
      ctx.globalAlpha = fade * 0.85; ctx.strokeStyle = p.color; ctx.lineWidth = 2 + fade * 4;
      ctx.beginPath(); ctx.arc(x, y, p.radius * (1 - fade) + 6, 0, Math.PI * 2); ctx.stroke();
    } else if (p.kind === 'pulse') {
      // Two breathing rings: the radius swells, thins, swells again.
      const swell = 1 - fade;
      const r = p.radius * (0.35 + swell * 0.85) * (1 + Math.sin(swell * Math.PI * 2) * 0.06);
      ctx.globalAlpha = fade * 0.9; ctx.strokeStyle = p.color;
      ctx.shadowColor = p.color; ctx.shadowBlur = 9; ctx.lineWidth = 1.5 + fade * 3;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke(); ctx.shadowBlur = 0;
    } else if (p.kind === 'debris') {
      ctx.globalAlpha = fade; ctx.save(); ctx.translate(x, y); ctx.rotate(p.rot);
      ctx.fillStyle = p.color; ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.7); ctx.restore();
    } else if (p.kind === 'pop') {
      ctx.globalAlpha = Math.min(1, fade * 1.6);
      ctx.font = '900 ' + p.size + 'px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.fillStyle = p.color;
      ctx.shadowColor = '#000'; ctx.shadowBlur = 7; ctx.fillText(p.text, x, y); ctx.shadowBlur = 0;
    } else if (p.kind === 'puff') {
      ctx.globalAlpha = fade * 0.5; ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(x, y, p.size * (1.6 - fade * 0.6), 0, Math.PI * 2); ctx.fill();
    } else if (p.kind === 'ember') {
      // Embers cool as they fade: white-hot core to deep orange.
      ctx.globalAlpha = Math.min(1, fade * 1.8);
      ctx.fillStyle = fade > 0.62 ? '#fff3d6' : fade > 0.3 ? '#ffb35c' : '#ff6b35';
      ctx.shadowColor = '#ff8c42'; ctx.shadowBlur = 7;
      ctx.beginPath(); ctx.arc(x, y, p.size * (0.5 + fade * 0.6), 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
    } else {
      ctx.globalAlpha = fade; ctx.fillStyle = p.color;
      ctx.shadowColor = p.color; ctx.shadowBlur = 6;
      ctx.beginPath(); ctx.arc(x, y, p.size, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
    }
  }
  ctx.globalAlpha = 1;
}
// Celebratory sparkles for charting: slower, brighter than combat
// sparks, with a ring to mark the moment the charts change.
export function sparkleBurst(particles, x, y, color, n) {
  spread(n, () => {
    const a = Math.random() * Math.PI * 2, v = 26 + Math.random() * 74;
    push(particles, {
      kind: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 14,
      life: 0.9 + Math.random() * 0.9, maxLife: 1.8, color, size: 2.2 + Math.random() * 2.6,
    });
  });
  shockwave(particles, x, y, color, 150, 1.2);
}
