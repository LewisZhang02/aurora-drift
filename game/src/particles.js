// particles.js — every spark the game throws: engine trails, scan motes,
// explosion debris, shockwave rings and beacon motes. One small system,
// four particle shapes, so combat and discovery land with visible force.

export function makeParticles() { return []; }

// A round burst of sparks flying outward (explosions, pickups, scans).
export function burst(particles, x, y, color, n, speed, life, size) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.7);
    particles.push({
      kind: 'spark', x, y,
      vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: life * (0.5 + Math.random() * 0.7), maxLife: life,
      color, size: size * (0.6 + Math.random() * 0.8),
    });
  }
}

// An expanding ring — the visible thump of an explosion or a key recovery.
export function shockwave(particles, x, y, color, radius, life) {
  particles.push({
    kind: 'ring', x, y, vx: 0, vy: 0,
    life, maxLife: life, color, size: 4, radius,
  });
}

// A lingering trail puff behind the engines, drifting and fading slowly.
export function trailPuff(particles, x, y, vx, vy, color, size) {
  particles.push({
    kind: 'puff', x, y,
    vx: vx + (Math.random() - 0.5) * 22, vy: vy + (Math.random() - 0.5) * 22,
    life: 0.55 + Math.random() * 0.4, maxLife: 0.9,
    color, size: size * (0.7 + Math.random() * 0.6),
  });
}

// Bright debris chunks that tumble away from a destroyed drone.
export function debris(particles, x, y, color, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = 60 + Math.random() * 150;
    particles.push({
      kind: 'debris', x, y,
      vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: 0.7 + Math.random() * 0.8, maxLife: 1.4,
      color, size: 2.5 + Math.random() * 3.5,
      rot: Math.random() * Math.PI, spin: (Math.random() - 0.5) * 9,
    });
  }
}

export function stepParticles(particles, dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt; p.y += p.vy * dt;
    const drag = p.kind === 'puff' ? 2.6 : 1.6;
    p.vx *= Math.exp(-drag * dt); p.vy *= Math.exp(-drag * dt);
    if (p.kind === 'debris') p.rot += p.spin * dt;
    p.life -= dt;
    if (p.life <= 0) particles.splice(i, 1);
  }
}

export function drawParticles(ctx, cam, particles) {
  for (const p of particles) {
    const x = p.x - cam.x, y = p.y - cam.y;
    const fade = Math.max(0, p.life / p.maxLife);
    if (p.kind === 'ring') {
      const r = p.radius * (1 - fade) + 6;
      ctx.globalAlpha = fade * 0.85;
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 2 + fade * 4;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
    } else if (p.kind === 'debris') {
      ctx.globalAlpha = fade;
      ctx.save();
      ctx.translate(x, y); ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.7);
      ctx.restore();
    } else if (p.kind === 'puff') {
      ctx.globalAlpha = fade * 0.5;
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(x, y, p.size * (1.6 - fade * 0.6), 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.globalAlpha = fade;
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color; ctx.shadowBlur = 6;
      ctx.beginPath(); ctx.arc(x, y, p.size, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
    }
  }
  ctx.globalAlpha = 1;
}

// A celebratory spray of four-point sparkles, used when a world is
// charted: slower and brighter than combat sparks, so discovery reads
// as a reward rather than an explosion.
export function sparkleBurst(particles, x, y, color, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = 26 + Math.random() * 74;
    particles.push({
      kind: 'spark', x, y,
      vx: Math.cos(a) * v, vy: Math.sin(a) * v - 14,
      life: 0.9 + Math.random() * 0.9, maxLife: 1.8,
      color, size: 2.2 + Math.random() * 2.6,
    });
  }
  shockwave(particles, x, y, color, 150, 1.2);
}
