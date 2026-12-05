// world.js — building the Silent Expanse from a single seed.
// The same seed always lays out the same galaxy: home port in the
// south-west, the dark Beacon in the north-east, and between them
// eighteen worlds, three more stations, three guarded anomalies,
// asteroid belts, nebulae and a three-layer starfield. Each station
// also rolls its own trade prices from the seed, so a cargo run that
// is break-even at Port Lumen can pay a premium two lanes away — the
// star chart is a market map as well as a star map.

export const WORLD_W = 4600;
export const WORLD_H = 3200;

// mulberry32: tiny, fast, and stable across browsers for a given seed.
export function makeRng(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6D2B79F5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// World names are stitched from two syllable banks; pairs are kept unique.
const NAME_HEADS = ['Vesper', 'Kel', 'Orin', 'Tess', 'Mira', 'Hal', 'Sova', 'Ilen', 'Rho', 'Astra',
  'Noma', 'Cinder', 'Luma', 'Ostra', 'Vey', 'Thren', 'Solace', 'Umbra', 'Kite', 'Farra'];
const NAME_TAILS = [' Prime', ' Minor', ' Reach', 'fall', 'spire', 'gard', 'holm', 'aris', 'une', 'eth',
  'ora', 'is', 'haven', 'drift', 'mere', 'wick', 'shade', 'glow', 'rest', 'mark'];

// Each kind fixes a palette, what a landing yields, and how risky the
// far-side expedition is. The renderer and the landing dialogs read this.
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

// True when (x, y) keeps at least minDist from every point already placed.
function clearOf(x, y, placed, minDist) {
  for (const point of placed) {
    if (Math.hypot(point.x - x, point.y - y) < minDist) return false;
  }
  return true;
}

// Rejection-sample a spot inside a margin box that respects clearOf.
function scatter(rng, placed, minDist, box) {
  let x = box.x0;
  let y = box.y0;
  for (let attempt = 0; attempt < 80; attempt++) {
    x = box.x0 + rng() * box.w;
    y = box.y0 + rng() * box.h;
    if (clearOf(x, y, placed, minDist)) break;
  }
  return { x, y };
}

// Assemble the full galaxy. Pure data out; ship and render consume it.
export function generateGalaxy(seed) {
  const rng = makeRng(seed);
  const placed = [];
  const choose = (bank) => bank[Math.floor(rng() * bank.length)];

  const home = { x: 420, y: WORLD_H - 420 };
  const beacon = { x: WORLD_W - 380, y: 360, lit: false };
  placed.push(home, beacon);

  // Eighteen worlds, spread at least 430 units from anything placed.
  const planets = [];
  const takenNames = new Set();
  for (let i = 0; i < 18; i++) {
    const spot = scatter(rng, placed, 430, { x0: 260, y0: 240, w: WORLD_W - 520, h: WORLD_H - 480 });
    let name = choose(NAME_HEADS) + choose(NAME_TAILS);
    while (takenNames.has(name)) name = choose(NAME_HEADS) + choose(NAME_TAILS);
    takenNames.add(name);
    const planet = {
      id: 'p' + i,
      name,
      kind: choose(KIND_KEYS),
      x: spot.x,
      y: spot.y,
      r: 34 + rng() * 30,
      ring: rng() < 0.3,
      seed: Math.floor(rng() * 1e9),
      charted: false,
      scan: 0,
      visited: 0,
      distHome: Math.hypot(spot.x - home.x, spot.y - home.y),
    };
    planets.push(planet);
    placed.push(planet);
  }

  // Port Lumen is home; three sister stations anchor the trade lanes.
  // Every station prices cargo its own way: a seeded multiplier per
  // good (0.8x-1.5x) plus a one-line character the dock screen quotes,
  // so where you sell matters as much as what you gathered.
  const stationNames = ['Port Lumen', 'Kestrel Dock', 'Hollow Anchor', 'Farlight Depot'];
  const stationLines = [
    'Home port. Honest prices, warm lights, the archive next door.',
    'Ore buyers and loud dock crews. Metal fetches a premium here.',
    'A quiet anchorage in the dark. Ice and salvage keep it alive.',
    'The far depot. Relic hunters drink here and pay like it.',
  ];
  const rollPrices = () => {
    const mul = () => Math.round((0.8 + rng() * 0.7) * 100) / 100;
    return { ore: mul(), ice: mul(), tech: mul(), relic: mul() };
  };
  const stations = [{
    id: 's0', name: stationNames[0], x: home.x, y: home.y, home: true,
    prices: { ore: 1, ice: 1, tech: 1, relic: 1 }, line: stationLines[0],
  }];
  for (let i = 1; i < 4; i++) {
    const spot = scatter(rng, placed, 700, { x0: 500, y0: 420, w: WORLD_W - 1000, h: WORLD_H - 840 });
    const station = {
      id: 's' + i, name: stationNames[i], x: spot.x, y: spot.y, home: false,
      prices: rollPrices(), line: stationLines[i],
    };
    stations.push(station);
    placed.push(station);
  }

  // The three Star Keys sleep in anomalies, guarded by 2, 3 and 4 drones.
  const anomalyNames = ['Anomaly Vigil', 'Anomaly Hollow', 'Anomaly Choir'];
  const anomalies = [];
  for (let i = 0; i < 3; i++) {
    const spot = scatter(rng, placed, 620, { x0: 700, y0: 500, w: WORLD_W - 1200, h: WORLD_H - 1000 });
    const anomaly = {
      id: 'a' + i,
      name: anomalyNames[i],
      x: spot.x,
      y: spot.y,
      keyTaken: false,
      guard: 2 + i,
    };
    anomalies.push(anomaly);
    placed.push(anomaly);
  }

  // Seven loose belts of drifting rock fill the gaps between destinations.
  const asteroids = [];
  for (let belt = 0; belt < 7; belt++) {
    const centerX = 400 + rng() * (WORLD_W - 800);
    const centerY = 350 + rng() * (WORLD_H - 700);
    const count = 9 + Math.floor(rng() * 8);
    for (let i = 0; i < count; i++) {
      const angle = rng() * Math.PI * 2;
      const radius = rng() * 210;
      asteroids.push({
        x: centerX + Math.cos(angle) * radius,
        y: centerY + Math.sin(angle) * radius * 0.7,
        r: 12 + rng() * 22,
        rot: rng() * Math.PI * 2,
        spin: (rng() - 0.5) * 0.4,
        vx: (rng() - 0.5) * 6,
        vy: (rng() - 0.5) * 6,
        seed: Math.floor(rng() * 1e9),
      });
    }
  }

  // Nebulae look lovely, drag on the hull, and swallow minimap blips.
  const nebulaHues = ['#5ee7ff', '#ff9ff3', '#a8ffb0', '#c39bff', '#ffd166'];
  const nebulae = [];
  for (let i = 0; i < 5; i++) {
    nebulae.push({
      x: 500 + rng() * (WORLD_W - 1000),
      y: 400 + rng() * (WORLD_H - 800),
      r: 320 + rng() * 260,
      hue: choose(nebulaHues),
    });
  }

  // Background stars, dealt round-robin into three parallax layers.
  const stars = [];
  for (let i = 0; i < 420; i++) {
    stars.push({ x: rng() * WORLD_W, y: rng() * WORLD_H, s: rng(), layer: i % 3 });
  }

  return { seed, home, beacon, planets, stations, anomalies, asteroids, nebulae, stars };
}

// Every destination ranked by distance from the ship; the HUD target
// panel and the interact key both read the head of this list.
export function nearestSites(galaxy, ship) {
  const sites = [];
  const add = (kind, ref) => {
    sites.push({ kind, ref, d: Math.hypot(ref.x - ship.x, ref.y - ship.y) });
  };
  for (const planet of galaxy.planets) add('planet', planet);
  for (const station of galaxy.stations) add('station', station);
  for (const anomaly of galaxy.anomalies) add('anomaly', anomaly);
  add('beacon', galaxy.beacon);
  sites.sort((a, b) => a.d - b.d);
  return sites;
}
