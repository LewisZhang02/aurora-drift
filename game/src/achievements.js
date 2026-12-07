// achievements.js — nine archive commendations for the voyage:
// charting, keys, drones, codex pages, contracts and the Beacon
// itself. Each pays 50 score and is named in the final reckoning.

export const ACHIEVEMENTS = [
  { id: 'first-chart', name: 'First Chart', note: 'Chart your first world', test: (g) => g.chartedCount >= 1 },
  { id: 'half-sky', name: 'Half the Sky', note: 'Chart 9 worlds', test: (g) => g.chartedCount >= 9 },
  { id: 'full-sky', name: 'The Full Sky', note: 'Chart all 18 worlds', test: (g) => g.chartedCount >= 18 },
  { id: 'keybearer', name: 'Keybearer', note: 'Recover a Star Key', test: (g) => g.ship.keys >= 1 },
  { id: 'lane-keeper', name: 'Lane Keeper', note: 'Hold all 3 Star Keys', test: (g) => g.ship.keys >= 3 },
  { id: 'drone-hunter', name: 'Drone Hunter', note: 'Destroy 5 drones', test: (g) => g.ship.kills >= 5 },
  { id: 'archivist', name: 'Archivist', note: 'Recover 12 codex pages', test: (g) => (g.codex ? g.codex.length : 0) >= 12 },
  { id: 'contractor', name: 'Contractor', note: 'Complete 3 contracts', test: (g) => (g.contractsDone || 0) >= 3 },
  { id: 'beacon-lighter', name: 'Beacon Lighter', note: 'Relight the Aurora Beacon', test: (g) => !!(g.galaxy && g.galaxy.beacon.lit) },
];
export function achievementNames(game) {
  const got = new Set(game.achievements || []);
  return ACHIEVEMENTS.filter((a) => got.has(a.id)).map((a) => a.name);
}
// Unlock whatever the voyage has earned; returns the newly won list.
export function checkAchievements(game) {
  if (!game.achievements) game.achievements = [];
  const won = [];
  for (const a of ACHIEVEMENTS) {
    if (!game.achievements.includes(a.id) && a.test(game)) { game.achievements.push(a.id); won.push(a); }
  }
  return won;
}
