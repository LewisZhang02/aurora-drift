// save.js — localStorage persistence for an unfinished voyage.
// Saving is automatic while flying; the title screen offers
// Continue. A save stores only deltas against a fresh galaxy of
// the same seed: charted worlds, dead drones, and the ship itself.

const KEY = 'aurora-drift-save-v1';
export function saveGame(game) {
  try {
    localStorage.setItem(KEY, JSON.stringify({
      seed: game.galaxy.seed, time: game.time, ship: game.ship,
      charted: game.galaxy.planets.filter((p) => p.charted).map((p) => p.id),
      visited: Object.fromEntries(game.galaxy.planets.map((p) => [p.id, p.visited])),
      keysTaken: game.galaxy.anomalies.filter((a) => a.keyTaken).map((a) => a.id),
      deadDrones: game.drones.filter((d) => !d.alive).map((d) => d.id),
      soldOnce: game.soldOnce, contracts: game.contracts, contractsDone: game.contractsDone,
      codex: game.codex, achievements: game.achievements || [], trail: game.trail.slice(-300), log: game.log.slice(0, 8),
    }));
  } catch (e) { /* storage unavailable: play continues unsaved */ }
}
export function loadSave() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) { return null; }
}
export function clearSave() {
  try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
}
// Lay a save back over a freshly generated galaxy of its seed.
// Older saves (single contract, no codex or trail) are upgraded in
// place, so a voyage started before an update can always resume.
export function applySave(game, save) {
  game.time = save.time || 0;
  Object.assign(game.ship, save.ship);
  for (const p of game.galaxy.planets) {
    p.charted = save.charted.includes(p.id);
    p.scan = p.charted ? 1 : 0;
    p.visited = (save.visited && save.visited[p.id]) || 0;
  }
  for (const a of game.galaxy.anomalies) a.keyTaken = save.keysTaken.includes(a.id);
  for (const d of game.drones) if (save.deadDrones.includes(d.id)) d.alive = false;
  game.soldOnce = !!save.soldOnce;
  game.contracts = Array.isArray(save.contracts) ? save.contracts : (save.contract ? [save.contract] : []);
  game.contractsDone = save.contractsDone || 0;
  game.codex = Array.isArray(save.codex) ? save.codex : [];
  game.achievements = Array.isArray(save.achievements) ? save.achievements : [];
  game.trail = Array.isArray(save.trail) ? save.trail : [];
  game.log = save.log || [];
  game.chartedCount = game.galaxy.planets.filter((p) => p.charted).length;
}
