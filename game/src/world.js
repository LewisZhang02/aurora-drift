// world.js — one seed, one galaxy. The generator lays out the home
// port in the south-west, the dark Beacon in the north-east, and
// between them eighteen worlds, three more stations, three guarded
// anomalies, asteroid belts and nebulae — the same layout every run,
// so screenshots and saves always describe the same Expanse.

export const WORLD_W = 4600;
export const WORLD_H = 3200;

// Small deterministic PRNG (mulberry32) so a seed rebuilds the same galaxy.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const NAME_A = ['Vesper', 'Kel', 'Orin', 'Tess', 'Mira', 'Hal', 'Sova', 'Ilen', 'Rho', 'Astra',
  'Noma', 'Cinder', 'Luma', 'Ostra', 'Vey', 'Thren', 'Solace', 'Umbra', 'Kite', 'Farra'];
const NAME_B = [' Prime', ' Minor', ' Reach', 'fall', 'spire', 'gard', 'holm', 'aris', 'une', 'eth',
  'ora', 'is', 'haven', 'drift', 'mere', 'wick', 'shade', 'glow', 'rest', 'mark'];

// Planet kinds drive colour, yields and landing flavour.
export const PLANET_KINDS = {
  terran:  { label: 'Terran world',  hues: ['#3fa7ff', '#37d67a', '#b8ffd9'], yields: { ice: 2, ore: 1 }, danger: 0.1 },
  desert:  { label: 'Desert world',  hues: ['#ffb35c', '#ff7b54', '#ffe3a3'], yields: { ore: 3 }, danger: 0.2 },
  ice:     { label: 'Ice world',     hues: ['#aee9ff', '#5ec8ff', '#ffffff'], yields: { ice: 4 }, danger: 0.15 },
  volcanic:{ label: 'Volcanic world',hues: ['#ff5c5c', '#ff9f43', '#5c1a1a'], yields: { ore: 4, tech: 1 }, danger: 0.45 },
  ocean:   { label: 'Ocean world',   hues: ['#2e6bff', '#37c8d6', '#b3fff2'], yields: { ice: 3, tech: 1 }, danger: 0.1 },
  ruins:   { label: 'Ruined world',  hues: ['#c39bff', '#7b5cff', '#e8ddff'], yields: { tech: 3, relic: 1 }, danger: 0.35 },
  crystal: { label: 'Crystal world', hues: ['#ff9ff3', '#5ee7ff', '#ffffff'], yields: { tech: 2, ore: 2 }, danger: 0.25 },
  gas:     { label: 'Gas giant',     hues: ['#ffd166', '#ff9ff3', '#fff3c4'], yields: { tech: 2 }, danger: 0.2 },
};
const KIND_KEYS = Object.keys(PLANET_KINDS);

function farEnough(x, y, placed, minDist) {
  return placed.every((p) => Math.hypot(p.x - x, p.y - y) >= minDist);
}

// Placement uses rejection sampling with a minimum separation per site
// kind, so planets never crowd each other, stations sit far enough
// apart that fuel planning matters, and anomalies keep clear of both.
// The try cap keeps generation fast even for awkward seeds: a site
// that cannot find room in 80 tries simply takes its last candidate,
// which in practice still respects most of the separation.

// Build the whole galaxy. Returns plain data; rendering and physics read it.
export function generateGalaxy(seed) {
  const rng = makeRng(seed);
  const placed = [];
  const pick = (arr) => arr[Math.floor(rng() * arr.length)];

  // Home station near the south-west; the Beacon far in the north-east.
  const home = { x: 420, y: WORLD_H - 420 };
  const beacon = { x: WORLD_W - 380, y: 360, lit: false };
  placed.push(home, beacon);

  const planets = [];
  const usedNames = new Set();
  for (let i = 0; i < 18; i++) {
    let x = 0, y = 0, tries = 0;
    do {
      x = 260 + rng() * (WORLD_W - 520);
      y = 240 + rng() * (WORLD_H - 480);
      tries++;
    } while (!farEnough(x, y, placed, 430) && tries < 80);
    let name = pick(NAME_A) + pick(NAME_B);
    while (usedNames.has(name)) name = pick(NAME_A) + pick(NAME_B);
    usedNames.add(name);
    const kind = pick(KIND_KEYS);
    const planet = {
      id: 'p' + i, name, kind, x, y,
      r: 34 + rng() * 30,
      ring: rng() < 0.3,
      seed: Math.floor(rng() * 1e9),
      charted: false, scan: 0, visited: 0,
      distHome: Math.hypot(x - home.x, y - home.y),
    };
    planets.push(planet);
    placed.push(planet);
  }

  const stationNames = ['Port Lumen', 'Kestrel Dock', 'Hollow Anchor', 'Farlight Depot'];
  const stations = [{ id: 's0', name: stationNames[0], x: home.x, y: home.y, home: true }];
  for (let i = 1; i < 4; i++) {
    let x = 0, y = 0, tries = 0;
    do {
      x = 500 + rng() * (WORLD_W - 1000);
      y = 420 + rng() * (WORLD_H - 840);
      tries++;
    } while (!farEnough(x, y, placed, 700) && tries < 80);
    const st = { id: 's' + i, name: stationNames[i], x, y, home: false };
    stations.push(st);
    placed.push(st);
  }

  // Three anomalies hold the Star Keys; each is guarded by drones.
  const anomalies = [];
  for (let i = 0; i < 3; i++) {
    let x = 0, y = 0, tries = 0;
    do {
      x = 700 + rng() * (WORLD_W - 1200);
      y = 500 + rng() * (WORLD_H - 1000);
      tries++;
    } while (!farEnough(x, y, placed, 620) && tries < 80);
    const an = { id: 'a' + i, name: 'Anomaly ' + ['Vigil', 'Hollow', 'Choir'][i], x, y, keyTaken: false, guard: 2 + i };
    anomalies.push(an);
    placed.push(an);
  }

  // Asteroid belts: clusters of slow rocks between the interesting places.
  const asteroids = [];
  for (let b = 0; b < 7; b++) {
    const cx = 400 + rng() * (WORLD_W - 800);
    const cy = 350 + rng() * (WORLD_H - 700);
    const n = 9 + Math.floor(rng() * 8);
    for (let i = 0; i < n; i++) {
      const ang = rng() * Math.PI * 2;
      const rad = rng() * 210;
      asteroids.push({
        x: cx + Math.cos(ang) * rad, y: cy + Math.sin(ang) * rad * 0.7,
        r: 12 + rng() * 22, rot: rng() * Math.PI * 2, spin: (rng() - 0.5) * 0.4,
        vx: (rng() - 0.5) * 6, vy: (rng() - 0.5) * 6, seed: Math.floor(rng() * 1e9),
      });
    }
  }

  // Nebulae: beautiful, slow you down, hide drones on the minimap.
  const nebulae = [];
  for (let i = 0; i < 5; i++) {
    nebulae.push({
      x: 500 + rng() * (WORLD_W - 1000), y: 400 + rng() * (WORLD_H - 800),
      r: 320 + rng() * 260, hue: pick(['#5ee7ff', '#ff9ff3', '#a8ffb0', '#c39bff', '#ffd166']),
    });
  }

  // Background stars in three parallax layers (screen-space tiling).
  const stars = [];
  for (let i = 0; i < 420; i++) {
    stars.push({ x: rng() * WORLD_W, y: rng() * WORLD_H, s: rng(), layer: i % 3 });
  }

  return { seed, home, beacon, planets, stations, anomalies, asteroids, nebulae, stars };
}

// Everything the ship can fly to, nearest first — drives the target panel.
export function nearestSites(galaxy, ship) {
  const sites = [];
  for (const p of galaxy.planets) sites.push({ kind: 'planet', ref: p, d: Math.hypot(p.x - ship.x, p.y - ship.y) });
  for (const s of galaxy.stations) sites.push({ kind: 'station', ref: s, d: Math.hypot(s.x - ship.x, s.y - ship.y) });
  for (const a of galaxy.anomalies) sites.push({ kind: 'anomaly', ref: a, d: Math.hypot(a.x - ship.x, a.y - ship.y) });
  sites.push({ kind: 'beacon', ref: galaxy.beacon, d: Math.hypot(galaxy.beacon.x - ship.x, galaxy.beacon.y - ship.y) });
  return sites.sort((a, b) => a.d - b.d);
}
