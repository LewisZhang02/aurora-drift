// world.js — one seed, one galaxy. Home port in the south-west, the
// dark Beacon in the north-east, and between them eighteen worlds,
// three more stations, three guarded anomalies, asteroid belts and
// nebulae. The layout is a pure function of the seed, so saves,
// screenshots and play-tests all describe the same Expanse.

export const WORLD_W = 4600;
export const WORLD_H = 3200;
// mulberry32: tiny, fast, and stable across engines — the same seed
// must rebuild the same galaxy everywhere, forever.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const NAME_A = ['Vesper', 'Kel', 'Orin', 'Tess', 'Mira', 'Hal', 'Sova', 'Ilen', 'Rho', 'Astra', 'Noma', 'Cinder', 'Luma', 'Ostra', 'Vey', 'Thren', 'Solace', 'Umbra', 'Kite', 'Farra'];
const NAME_B = [' Prime', ' Minor', ' Reach', 'fall', 'spire', 'gard', 'holm', 'aris', 'une', 'eth', 'ora', 'is', 'haven', 'drift', 'mere', 'wick', 'shade', 'glow', 'rest', 'mark'];
// A kind drives colours, surface yields, and landing danger.
export const PLANET_KINDS = {
  terran: { label: 'Terran world', hues: ['#3fa7ff', '#37d67a', '#b8ffd9'], yields: { ice: 2, ore: 1 }, danger: 0.1 },
  desert: { label: 'Desert world', hues: ['#ffb35c', '#ff7b54', '#ffe3a3'], yields: { ore: 3 }, danger: 0.2 },
  ice: { label: 'Ice world', hues: ['#aee9ff', '#5ec8ff', '#ffffff'], yields: { ice: 4 }, danger: 0.15 },
  volcanic: { label: 'Volcanic world', hues: ['#ff5c5c', '#ff9f43', '#5c1a1a'], yields: { ore: 4, tech: 1 }, danger: 0.45 },
  ocean: { label: 'Ocean world', hues: ['#2e6bff', '#37c8d6', '#b3fff2'], yields: { ice: 3, tech: 1 }, danger: 0.1 },
  ruins: { label: 'Ruined world', hues: ['#c39bff', '#7b5cff', '#e8ddff'], yields: { tech: 3, relic: 1 }, danger: 0.35 },
  crystal: { label: 'Crystal world', hues: ['#ff9ff3', '#5ee7ff', '#ffffff'], yields: { tech: 2, ore: 2 }, danger: 0.25 },
  gas: { label: 'Gas giant', hues: ['#ffd166', '#ff9ff3', '#fff3c4'], yields: { tech: 2 }, danger: 0.2 },
};
const KIND_KEYS = Object.keys(PLANET_KINDS);
function clearOf(x, y, placed, minDist) {
  return placed.every((p) => Math.hypot(p.x - x, p.y - y) >= minDist);
}
// Rejection-sample a spot at least minDist from everything placed.
// The 80-try cap keeps awkward seeds fast.
function place(rng, placed, minDist, box) {
  let x = 0, y = 0, tries = 0;
  do { x = box.x0 + rng() * box.w; y = box.y0 + rng() * box.h; tries++; }
  while (!clearOf(x, y, placed, minDist) && tries < 80);
  return { x, y };
}
export function generateGalaxy(seed) {
  const rng = makeRng(seed);
  const pick = (arr) => arr[Math.floor(rng() * arr.length)];
  const placed = [];
  const home = { x: 420, y: WORLD_H - 420 };
  const beacon = { x: WORLD_W - 380, y: 360, lit: false };
  placed.push(home, beacon);
  // Eighteen worlds, 430 units apart at minimum, names unique.
  const planets = [], usedNames = new Set();
  for (let i = 0; i < 18; i++) {
    const { x, y } = place(rng, placed, 430, { x0: 260, y0: 240, w: WORLD_W - 520, h: WORLD_H - 480 });
    let name = pick(NAME_A) + pick(NAME_B);
    while (usedNames.has(name)) name = pick(NAME_A) + pick(NAME_B);
    usedNames.add(name);
    const planet = {
      id: 'p' + i, name, kind: pick(KIND_KEYS), x, y,
      r: 34 + rng() * 30, ring: rng() < 0.3, seed: Math.floor(rng() * 1e9),
      charted: false, scan: 0, visited: 0, distHome: Math.hypot(x - home.x, y - home.y),
    };
    planets.push(planet); placed.push(planet);
  }
  // Four stations: home plus three spread wide enough that fuel
  // planning stays a real decision all run long.
  const stationNames = ['Port Lumen', 'Kestrel Dock', 'Hollow Anchor', 'Farlight Depot'];
  const stations = [{ id: 's0', name: stationNames[0], x: home.x, y: home.y, home: true }];
  for (let i = 1; i < 4; i++) {
    const { x, y } = place(rng, placed, 700, { x0: 500, y0: 420, w: WORLD_W - 1000, h: WORLD_H - 840 });
    const st = { id: 's' + i, name: stationNames[i], x, y, home: false };
    stations.push(st); placed.push(st);
  }
  // Three anomalies, each holding a Star Key behind a drone guard
  // that grows by one per anomaly deeper into the dark.
  const anomalies = [];
  for (let i = 0; i < 3; i++) {
    const { x, y } = place(rng, placed, 620, { x0: 700, y0: 500, w: WORLD_W - 1200, h: WORLD_H - 1000 });
    const an = { id: 'a' + i, name: 'Anomaly ' + ['Vigil', 'Hollow', 'Choir'][i], x, y, keyTaken: false, guard: 2 + i };
    anomalies.push(an); placed.push(an);
  }
  // Seven asteroid belts: slow rock clusters between the sights.
  const asteroids = [];
  for (let b = 0; b < 7; b++) {
    const cx = 400 + rng() * (WORLD_W - 800), cy = 350 + rng() * (WORLD_H - 700);
    const n = 9 + Math.floor(rng() * 8);
    for (let i = 0; i < n; i++) {
      const ang = rng() * Math.PI * 2, rad = rng() * 210;
      asteroids.push({
        x: cx + Math.cos(ang) * rad, y: cy + Math.sin(ang) * rad * 0.7,
        r: 12 + rng() * 22, rot: rng() * Math.PI * 2, spin: (rng() - 0.5) * 0.4,
        vx: (rng() - 0.5) * 6, vy: (rng() - 0.5) * 6, seed: Math.floor(rng() * 1e9),
      });
    }
  }
  // Nebulae slow the ship and hide drones from the minimap.
  const nebulae = [];
  for (let i = 0; i < 5; i++) {
    nebulae.push({
      x: 500 + rng() * (WORLD_W - 1000), y: 400 + rng() * (WORLD_H - 800),
      r: 320 + rng() * 260, hue: pick(['#5ee7ff', '#ff9ff3', '#a8ffb0', '#c39bff', '#ffd166']),
    });
  }
  // Background stars in three parallax layers.
  const stars = [];
  for (let i = 0; i < 420; i++) stars.push({ x: rng() * WORLD_W, y: rng() * WORLD_H, s: rng(), layer: i % 3 });
  return { seed, home, beacon, planets, stations, anomalies, asteroids, nebulae, stars };
}
// Everything worth flying to, nearest first — the target panel and
// the E-key interaction both read this list.
export function nearestSites(galaxy, ship) {
  const sites = [];
  const add = (kind, ref) => sites.push({ kind, ref, d: Math.hypot(ref.x - ship.x, ref.y - ship.y) });
  for (const p of galaxy.planets) add('planet', p);
  for (const s of galaxy.stations) add('station', s);
  for (const a of galaxy.anomalies) add('anomaly', a);
  add('beacon', galaxy.beacon);
  return sites.sort((a, b) => a.d - b.d);
}
