// events.js — the story beats: landing choices, chance meetings,
// the nine-step objective chain, lore fragments, final reckoning.
// Every option trades time, fuel or hull for progress.

import { PLANET_KINDS } from './world.js';
import { addCargo, shipStats } from './ship.js';
import { achievementNames } from './achievements.js';

// Station prices per cargo unit. Relics are the money; ore is bread.
export const PRICES = { ore: 14, ice: 11, tech: 26, relic: 90 };
// The lore codex: three fragments per world kind, twenty-four in
// all. Surveys, bold exploring and full harvests recover them; the
// archive pays 40 score a page (see codex.js for the readable book).
export const LORE = {
  terran: ['A ring of standing stones faces the sunrise. Someone counted years here, patiently.', 'River clay holds a handprint, five fingers, pressed in a hurry.', 'Orchards gone wild still fruit in rows. The planters expected to return.'],
  desert: ['A buried road runs straight for nine kilometres, then stops mid-sentence.', 'Glass beads in the sand: a sky-fire, witnessed and kept as treasure.', 'A well, capped with a star chart in brass. The water below is sweet.'],
  ice: ['Under the ice, a ship sleeps with its lights still wired to a dead battery.', 'Cracks spell nothing, but the crew swears they hum in thirds.', 'A frozen harbour: cranes, crates, and one boat mid-launch, forever.'],
  volcanic: ['Obsidian tablets line the caldera rim, each carved with a single name.', 'The lava tubes were mined once. The tool marks are careful, almost tender.', 'A forge, cold now, sized for something much larger than a sword.'],
  ocean: ['Sonar finds streets. Streetlights, drowned, still hold their glass.', 'A bell buoy, barnacled, rings the old lane-warning: three slow notes.', 'The deep towers lean toward each other like conspirators.'],
  ruins: ['A library with no books: only shelves, and dust shaped like books.', 'Graffiti by the gate: "We lit the lanes. Mind the dark between."', 'A throne room where every seat faces the door, waiting for news.'],
  crystal: ['The spires ring at dawn in a chord the log cannot name. It is beautiful.', 'A crystal lens, ground true, still focuses starlight to a point.', 'Footprints in crystal dust, preserved like flies in amber. Ours, almost.'],
  gas: ['Scoop drones bring up a woven ribbon, gold thread, impossibly old.', 'Storm bands braid into letters, briefly. The crew pretends not to see.', 'A drifting buoy repeats coordinates in a dead language. The coordinates are here.'],
};
// Which fragment a world keeps, stable for its seed.
export function loreFor(planet) {
  const bank = LORE[planet.kind] || LORE.terran;
  const index = Math.abs(planet.seed) % bank.length;
  return { id: planet.kind + '-' + index, text: bank[index] };
}
// Recover a world's fragment into the codex. Returns log text or
// '' when the page is already held. Score is counted in totals.
export function recoverLore(game, planet) {
  if (!game || !game.codex) return '';
  const lore = loreFor(planet);
  if (game.codex.includes(lore.id)) return '';
  game.codex.push(lore.id);
  return ' Codex fragment recovered (' + game.codex.length + '/24): "' + lore.text + '"';
}
// First words on touchdown, one per kind.
const SURFACE_LINES = {
  terran: 'Green valleys under a kind sky. The crew breathes unfiltered air for the first time in weeks.',
  desert: 'Red dunes roll to the horizon. Something glitters under the sand where the wind has scoured it bare.',
  ice: 'A frozen sea cracks and sings under the landing struts. Blue light runs deep in the ice.',
  volcanic: 'Ash falls like grey snow. Rivers of light crawl between black glass plains.',
  ocean: 'Waves slap the hull. The sonar paints towers standing in the deep, far below the keels of any ship.',
  ruins: 'Broken arches lean over silent streets. A dead city, older than every chart in the archive.',
  crystal: 'Crystal spires hum at the edge of hearing. The ground itself seems to ring when you walk.',
  gas: 'You cannot land, but the scoop drones can skim the upper clouds where the storms braid themselves into ropes of gold.',
};
// The orbit dialog after a surface expedition (or instead of one,
// on a gas giant): gather, explore, survey on a first visit, leave.
export function planetLanding(planet) {
  const kind = PLANET_KINDS[planet.kind];
  const first = planet.visited === 0;
  const yields = Object.entries(kind.yields);
  const choices = [
    { id: 'gather', label: 'Gather resources',
      note: 'Take ' + yields.map(([k, v]) => v + ' ' + k).join(', ') + ' into the hold. Safe and steady.',
      outcome(ship) {
        const got = [];
        for (const [k, v] of yields) { const added = addCargo(ship, k, v); if (added > 0) got.push(added + ' ' + k); }
        ship.score += 25;
        return got.length ? 'Loaded ' + got.join(', ') + '. The hold crew cheers the haul.' : 'The hold is full — nothing more fits. Sell cargo at a station.';
      } },
    { id: 'explore', label: 'Explore the far side',
      note: 'Risk hull damage for a chance at relics, tech and codex lore. Danger ' + Math.round(kind.danger * 100) + '%.',
      outcome(ship, rng, game) {
        if (rng() < kind.danger) {
          const dmg = 8 + Math.round(rng() * 12);
          ship.hull = Math.max(1, ship.hull - dmg);
          return 'A rockfall / storm / trap caught the away team. Hull -' + dmg + ', but they came back with stories.';
        }
        const relic = rng() < 0.45 ? addCargo(ship, 'relic', 1) : 0;
        const tech = addCargo(ship, 'tech', 2);
        ship.score += 70;
        const lore = rng() < 0.4 ? recoverLore(game, planet) : '';
        return 'Beyond the ridge: a cache the old charts never marked. +' + tech + ' tech' + (relic ? ', +1 relic' : '') + '.' + lore;
      } },
  ];
  if (first) {
    choices.push({ id: 'survey', label: 'Full survey & name the landmarks',
      note: "Chart bonus: +120 score, 15 archive credits, and this world's codex fragment.",
      outcome(ship, rng, game) {
        ship.score += 120; ship.credits += 15;
        const lore = recoverLore(game, planet);
        return 'Survey complete. The archive pays 15 credits for the new charts, and a mountain now bears your name.' + lore;
      } });
  }
  choices.push({ id: 'leave', label: 'Lift off',
    note: 'Return to orbit. The planet keeps its remaining secrets for another visit.',
    outcome: () => 'Engines warm. The world shrinks to a marble, then a star.' });
  return {
    kicker: 'PLANET SURFACE — ' + kind.label.toUpperCase(), title: planet.name, tint: kind.hues[0],
    body: SURFACE_LINES[planet.kind] + (first ? ' First landing: everything here is new.' : ' Visit #' + (planet.visited + 1) + ' — the easy pickings are thinner now.'),
    choices,
  };
}
// Chance meetings while flying, fired on a timer by main.js.
export const SPACE_EVENTS = [
  { id: 'distress', kicker: 'DISTRESS SIGNAL', title: 'A Pod, Drifting',
    body: 'A one-person escape pod tumbles slowly, beacon weak. Someone is still alive in there — barely.',
    choices: [
      { id: 'rescue', label: 'Rescue the pilot', note: 'Costs 6 fuel to match drift. Rescuees remember kindness.',
        outcome(ship) {
          ship.fuel = Math.max(0, ship.fuel - 6); ship.credits += 70; ship.score += 80;
          return 'The pilot, a retired lane-runner, insists on paying 70 credits and marks a rich ore drift on your chart.';
        } },
      { id: 'salvage', label: 'Salvage the pod instead', note: 'Take its tech. Leave the beacon blinking.',
        outcome(ship) {
          const t = addCargo(ship, 'tech', 2); ship.score += 10;
          return 'You strip +' + t + ' tech from the pod. The log entry writes itself, and it is not kind.';
        } },
      { id: 'pass', label: 'Fly on', note: 'The Expanse is full of beacons. You cannot answer them all.',
        outcome: () => 'The beacon fades behind you. The bridge is quiet for a while.' },
    ] },
  { id: 'merchant', kicker: 'TRADE CONTACT', title: 'The Wandering Market',
    body: 'A cheerful freighter captain hails you: "Cartographer! I buy relics at double archive price, today only, no questions."',
    choices: [
      { id: 'sell', label: 'Sell relics at 180 credits each', note: 'Double the station price, if you carry any.',
        outcome(ship) {
          const n = ship.cargo.relic; ship.cargo.relic = 0;
          ship.credits += n * 180; ship.score += n * 20;
          return n ? 'Sold ' + n + ' relic(s) for ' + (n * 180) + ' credits. The captain winks: "Pleasure doing history with you."' : 'You have no relics to sell. The captain shrugs and drifts away.';
        } },
      { id: 'buyfuel', label: 'Buy 40 fuel for 30 credits', note: 'A fair price, far from any station.',
        outcome(ship) {
          if (ship.credits < 30) return 'Not enough credits. The captain wishes you luck and burns away.';
          ship.credits -= 30; ship.fuel = Math.min(shipStats(ship).maxFuel, ship.fuel + 40);
          return 'Fuel transferred. The gauge climbs and the bridge relaxes.';
        } },
      { id: 'pass', label: 'Decline politely', note: 'Keep your cargo and your credits.',
        outcome: () => '"Another time, cartographer!" The freighter is gone in a blink of drive-light.' },
    ] },
  { id: 'flare', kicker: 'SOLAR WEATHER', title: 'Solar Flare Front',
    body: 'Your sensors scream: a wall of charged particles is rolling toward the ship. Ride it, hide from it, or harvest it.',
    choices: [
      { id: 'ride', label: 'Ride the front', note: 'Fast, rough: +speed, possible hull damage.',
        outcome(ship, rng) {
          const dmg = 5 + Math.round(rng() * 10);
          ship.hull = Math.max(1, ship.hull - dmg); ship.score += 40;
          return 'The ship surfs the storm like a leaf on a river. Hull -' + dmg + ', crew grinning like maniacs.';
        } },
      { id: 'harvest', label: 'Harvest the charge', note: 'Convert the flare into fuel and shield energy.',
        outcome(ship) {
          ship.fuel = Math.min(shipStats(ship).maxFuel, ship.fuel + 22);
          ship.shield = shipStats(ship).maxShield;
          return 'Collectors drink deep: +22 fuel and shields topped up. Beautiful, and free.';
        } },
      { id: 'hide', label: 'Shelter behind the nearest rock', note: 'Safe, but burns 8 fuel holding position.',
        outcome(ship) {
          ship.fuel = Math.max(0, ship.fuel - 8);
          return 'You tuck into a shadow and watch the sky burn gold. Safe, if a little poorer.';
        } },
    ] },
  { id: 'vault', kicker: 'ANCIENT SIGNAL', title: 'A Vault in the Dark',
    body: 'A perfect metal sphere, older than the Beacon itself, turns slowly. A seam of light opens as you approach.',
    choices: [
      { id: 'open', label: 'Open the vault', note: 'Something is inside. Something might be guarding it.',
        outcome(ship, rng) {
          if (rng() < 0.35) {
            const dmg = 10 + Math.round(rng() * 10);
            ship.hull = Math.max(1, ship.hull - dmg);
            return 'A guardian pulse slams the hull (-' + dmg + ') before the vault yields: +1 relic in the confusion.' + (addCargo(ship, 'relic', 1) ? '' : ' (hold full!)');
          }
          const r = addCargo(ship, 'relic', 1), t = addCargo(ship, 'tech', 2);
          ship.score += 100;
          return 'Inside: a star-map older than history. +' + r + ' relic, +' + t + ' tech. The vault closes like an eye.';
        } },
      { id: 'scan', label: 'Scan and move on', note: 'Archive pays for the data. Safe.',
        outcome(ship) {
          ship.credits += 45; ship.score += 50;
          return 'The archive pays 45 credits for the scan. Some doors are better left shut — for now.';
        } },
    ] },
  { id: 'comet', kicker: 'COMET PASSAGE', title: 'The Long Comet',
    body: 'A comet on a thousand-year orbit crosses your bow, tail streaming for a million kilometres. Its ice is older than the Beacon — and the archive pays well for a clean sample.',
    choices: [
      { id: 'sample', label: 'Skim the tail for ice', note: 'Tricky flying: a little hull risk, rich ice.',
        outcome(ship, rng) {
          const ice = addCargo(ship, 'ice', 3); ship.score += 60;
          if (rng() < 0.3) {
            const dmg = 4 + Math.round(rng() * 6);
            ship.hull = Math.max(1, ship.hull - dmg);
            return 'Ice shards rake the hull (-' + dmg + ') but the scoop comes back full: +' + ice + ' comet ice, older than every chart aboard.';
          }
          return 'The scoop sings through the tail and comes back heavy: +' + ice + ' comet ice. The crew watches the comet go in silence.';
        } },
      { id: 'chart', label: 'Chart its orbit instead', note: 'Safe, and the archive loves a good ephemeris.',
        outcome(ship) {
          ship.credits += 35; ship.score += 45;
          return "You log the comet's orbit to the metre. The archive pays 35 credits and names the perihelion point after your ship.";
        } },
      { id: 'watch', label: 'Just watch it pass', note: 'Some sights are their own reward.',
        outcome: () => 'For one long minute, nobody on the bridge says a word. Then the log gets a single line: "It was beautiful."' },
    ] },
];
// The nine-step objective chain: tutorial and plot at once.
export const OBJECTIVES = [
  { id: 'scan1', text: 'Scan your first planet (hold SPACE nearby)', test: (g) => g.chartedCount >= 1 },
  { id: 'land1', text: 'Land on a charted planet and gather resources (E)', test: (g) => g.ship.landings >= 1 },
  { id: 'sell1', text: 'Sell cargo at a station and refuel', test: (g) => g.soldOnce },
  { id: 'upgrade1', text: 'Buy your first ship upgrade', test: (g) => Object.values(g.ship.upgrades).some((v) => v > 0) },
  { id: 'chart6', text: 'Chart 6 worlds', test: (g) => g.chartedCount >= 6 },
  { id: 'key1', text: 'Recover a Star Key from an anomaly', test: (g) => g.ship.keys >= 1 },
  { id: 'chart12', text: 'Chart 12 worlds', test: (g) => g.chartedCount >= 12 },
  { id: 'keys3', text: 'Recover all 3 Star Keys', test: (g) => g.ship.keys >= 3 },
  { id: 'beacon', text: 'Light the Aurora Beacon', test: (g) => g.galaxy.beacon.lit },
];
export function currentObjective(game) {
  for (const o of OBJECTIVES) if (!o.test(game)) return o;
  return null;
}
// Where the edge arrow points: whatever the objective wants next.
export function objectiveTarget(game) {
  const obj = currentObjective(game);
  if (!obj) return null;
  const { galaxy, ship } = game;
  const nearest = (list) => list.slice().sort((a, b) => Math.hypot(a.x - ship.x, a.y - ship.y) - Math.hypot(b.x - ship.x, b.y - ship.y))[0];
  switch (obj.id) {
    case 'scan1': case 'chart6': case 'chart12': {
      const p = nearest(galaxy.planets.filter((pl) => !pl.charted));
      return p ? { target: p, label: 'UNCHARTED WORLD' } : null;
    }
    case 'land1': {
      const p = nearest(galaxy.planets.filter((pl) => pl.charted));
      return p ? { target: p, label: 'LAND HERE (E)' } : null;
    }
    case 'sell1': case 'upgrade1':
      return { target: nearest(galaxy.stations), label: 'STATION' };
    case 'key1': case 'keys3': {
      const a = nearest(galaxy.anomalies.filter((an) => !an.keyTaken));
      return a ? { target: a, label: 'STAR KEY' } : null;
    }
    case 'beacon':
      return { target: galaxy.beacon, label: 'AURORA BEACON' };
    default:
      return null;
  }
}
// The final reckoning: score rows, total, and the archive's rank.
export function finalScore(game, won) {
  const s = game.ship;
  const codex = game.codex ? game.codex.length : 0, contracts = game.contractsDone || 0;
  const rows = [
    ['Worlds charted', game.chartedCount + ' × 100', game.chartedCount * 100],
    ['Landings made', String(s.landings), 0],
    ['Exploration bonuses', 'surveys, rescues, discoveries', s.score],
    ['Drones destroyed', String(s.kills) + ' × 60', s.kills * 60],
    ['Star Keys recovered', s.keys + ' / 3', s.keys * 300],
    ['Lore codex', codex + ' / 24 fragments × 40', codex * 40],
    ['Contracts completed', String(contracts), contracts * 50],
    ['Achievements', (game.achievements ? game.achievements.length : 0) + ' / 9 × 50', (game.achievements ? game.achievements.length : 0) * 50],
    ['Relics in hold', String(s.cargo.relic), s.cargo.relic * 90],
    ['Credits banked', String(s.credits), s.credits],
    ['Hull remaining', Math.round(s.hull) + ' pts', Math.round(s.hull) * 2],
    ['Beacon lit', won ? 'YES' : 'no', won ? 1000 : 0],
  ];
  const total = rows.reduce((sum, r) => sum + r[2], 0);
  let rank = 'Cadet Cartographer';
  if (total >= 4200) rank = 'Legendary Cartographer';
  else if (total >= 3200) rank = 'Master of the Lanes';
  else if (total >= 2300) rank = 'Senior Chartmaker';
  else if (total >= 1400) rank = 'Lane Runner';
  else if (total >= 700) rank = 'Star Surveyor';
  return { rows, total, rank, achievements: achievementNames(game) };
}
