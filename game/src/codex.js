// codex.js — the readable lore codex. The raw fragments live in
// events.js (three per world kind); this module gives each page a
// title, a shelf to sit on, and the completion maths the codex panel
// and the final ledger both read. Recovering a page is a moment in
// the log; reading the book back is the reward that makes the next
// survey worth flying for.

import { LORE } from './events.js';
import { PLANET_KINDS } from './world.js';

// One shelf per world kind, in the order a cartographer meets them:
// home-like worlds first, the strange ones deeper in the book.
export const CODEX_SHELVES = ['terran', 'ocean', 'ice', 'desert', 'crystal', 'volcanic', 'ruins', 'gas'];
// Titles are the archive's own catalogue names — terse, a little
// reverent, and honest about how little survives.
const TITLES = {
  terran: ['The Counting Stones', 'A Hurried Handprint', 'Orchards in Rows'],
  ocean: ['Streets Under Glass', 'Three Slow Notes', 'The Leaning Towers'],
  ice: ['The Sleeping Ship', 'Cracks in Thirds', 'A Harbour, Mid-Launch'],
  desert: ['The Road That Stops', 'Sky-Fire Beads', 'The Brass Well'],
  crystal: ['The Dawn Chord', 'A True Lens', 'Footprints, Almost Ours'],
  volcanic: ['Names on the Rim', 'Tender Tool Marks', 'The Great Forge'],
  ruins: ['Dust Shaped Like Books', 'Mind the Dark Between', 'Seats Facing the Door'],
  gas: ['The Gold Ribbon', 'Letters in the Storm', 'Coordinates: Here'],
};
// Every page in the book, flattened: id matches events.js loreFor
// ('kind-index'), so a recovered id finds its page in one lookup.
export const CODEX_PAGES = CODEX_SHELVES.flatMap((kind) =>
  LORE[kind].map((text, index) => ({
    id: kind + '-' + index, kind, index, title: TITLES[kind][index], text, shelf: PLANET_KINDS[kind].label,
  })));
const BY_ID = new Map(CODEX_PAGES.map((page) => [page.id, page]));
export function codexPage(id) { return BY_ID.get(id) || null; }
export function codexCount(game) { return game && Array.isArray(game.codex) ? game.codex.length : 0; }
export function codexComplete(game) { return codexCount(game) >= CODEX_PAGES.length; }
// Pages grouped by shelf for the panel: recovered pages carry their
// full text; missing ones stay a silhouette — kind, position and a
// hint about where such pages are found, never the words.
export function codexShelves(game) {
  const found = new Set(game && Array.isArray(game.codex) ? game.codex : []);
  return CODEX_SHELVES.map((kind) => ({
    kind, label: PLANET_KINDS[kind].label,
    pages: CODEX_PAGES.filter((page) => page.kind === kind)
      .map((page) => ({ ...page, recovered: found.has(page.id) })),
  }));
}
const HINTS = {
  terran: 'Survey a green world, or walk its far side.',
  ocean: 'Chart an ocean world and survey the deep streets.',
  ice: 'Land on ice and finish a full harvest.',
  desert: 'Cross the dunes: explore beyond the ridge.',
  crystal: 'Crystal worlds ring for surveyors who linger.',
  volcanic: 'Brave the caldera with a full survey.',
  ruins: 'Ruins keep their pages for the thorough.',
  gas: 'Scoop the storm bands of a gas giant.',
};
export function codexHint(kind) { return HINTS[kind] || 'Survey, explore, and harvest in full.'; }
// The archive's verdict on a codex: a title earned page by page.
export function codexRank(game) {
  const n = codexCount(game);
  if (n >= 24) return 'Keeper of the Whole Story';
  if (n >= 18) return 'Archivist of the Expanse';
  if (n >= 12) return 'Reader of Ruins';
  if (n >= 6) return 'Collector of Fragments';
  if (n >= 1) return 'First Page Turned';
  return 'The Book Is Closed';
}
// Score the ledger already pays per page, kept in one place so the
// panel, the HUD and the end screen never disagree.
export const CODEX_PAGE_SCORE = 40;
export function codexScore(game) { return codexCount(game) * CODEX_PAGE_SCORE; }
// The newest page, for the "just recovered" flourish in the panel.
export function latestCodexPage(game) {
  if (!game || !Array.isArray(game.codex) || game.codex.length === 0) return null;
  return codexPage(game.codex[game.codex.length - 1]);
}
