// save.js — voyage persistence.
// While the ship flies, progress is written to localStorage every few
// seconds; the title screen then offers to resume the same voyage.
// Everything stored is plain JSON derived from the live game object:
// ship, charts, keys, fallen drones, open contracts, recovered codex
// fragments and the chosen difficulty all survive the reload.

const STORAGE_KEY = 'aurora-drift-save-v2';

// Snapshot the parts of a run that cannot be rebuilt from the seed:
// ship state, which worlds are charted/visited, keys and drones gone.
function snapshot(game) {
  const planets = game.galaxy.planets;
  const visits = {};
  for (const planet of planets) visits[planet.id] = planet.visited;
  return {
    seed: game.galaxy.seed,
    time: game.time,
    ship: game.ship,
    charted: planets.filter((planet) => planet.charted).map((planet) => planet.id),
    visited: visits,
    keysTaken: game.galaxy.anomalies.filter((a) => a.keyTaken).map((a) => a.id),
    deadDrones: game.drones.filter((d) => !d.alive).map((d) => d.id),
    soldOnce: game.soldOnce,
    log: game.log.slice(0, 8),
    difficulty: game.difficulty,
    codex: game.codex || [],
    contracts: game.contracts || [],
    contractsDone: game.contractsDone || 0,
    contractSerial: game.contractSerial || 0,
  };
}

export function saveGame(game) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot(game)));
  } catch (err) {
    // Private mode or a full quota: the voyage simply flies unsaved.
  }
}

export function loadSave() {
  try {
    const text = localStorage.getItem(STORAGE_KEY);
    return text === null ? null : JSON.parse(text);
  } catch (err) {
    return null;
  }
}

export function clearSave() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch (err) {
    // Nothing to clear if storage is unavailable.
  }
}

// Fold a snapshot back into a freshly generated galaxy of the same seed,
// restoring ship, chart progress, keys, dead drones and the log tail.
export function applySave(game, save) {
  game.time = save.time || 0;
  Object.assign(game.ship, save.ship);
  const chartedIds = new Set(save.charted);
  const keyIds = new Set(save.keysTaken);
  const deadIds = new Set(save.deadDrones);
  for (const planet of game.galaxy.planets) {
    planet.charted = chartedIds.has(planet.id);
    planet.scan = planet.charted ? 1 : 0;
    planet.visited = (save.visited && save.visited[planet.id]) || 0;
  }
  for (const anomaly of game.galaxy.anomalies) anomaly.keyTaken = keyIds.has(anomaly.id);
  for (const drone of game.drones) {
    if (deadIds.has(drone.id)) drone.alive = false;
  }
  game.soldOnce = Boolean(save.soldOnce);
  game.log = save.log || [];
  game.chartedCount = game.galaxy.planets.filter((planet) => planet.charted).length;
  if (save.difficulty) game.difficulty = save.difficulty;
  game.codex = Array.isArray(save.codex) ? save.codex : [];
  if (Array.isArray(save.contracts) && save.contracts.length) game.contracts = save.contracts;
  game.contractsDone = save.contractsDone || 0;
  game.contractSerial = save.contractSerial || game.contractSerial || 0;
}
