// events.js — the story beats of a voyage.
// Landing on a world, meeting strangers in the dark, the nine-step
// objective chain and the final reckoning all live here. Choices
// trade fuel, hull and time against cargo, credits and score. The
// second voyage adds three systems the first only hinted at: station
// contracts that pay for charting, hauling and hunting; a lore codex
// of twenty-four fragments recovered world by world; and per-station
// trade prices, so the Expanse rewards captains who read the market
// as carefully as the star chart.

import { PLANET_KINDS } from './world.js';
import { addCargo, shipStats } from './ship.js';

// Archive base prices per unit of cargo. Each station multiplies
// these by its own seeded rates (world.js), so the same hold of ore
// is worth different money at different docks.
export const PRICES = { ore: 14, ice: 11, tech: 26, relic: 90 };

// The price one station pays for one unit of a cargo kind right now.
export function stationPrice(station, kind) {
  const mul = station && station.prices ? station.prices[kind] || 1 : 1;
  return Math.max(1, Math.round(PRICES[kind] * mul));
}

// A short market tag for the dock screen: premium, fair or poor.
export function priceTag(station, kind) {
  const mul = station && station.prices ? station.prices[kind] || 1 : 1;
  if (mul >= 1.25) return 'premium';
  if (mul <= 0.9) return 'poor';
  return 'fair';
}

// Difficulty contracts the whole voyage: how hard drones hit, how
// early hunters arrive, what the purse starts with, and how the
// final ledger weighs the run. Cadet forgives, Legend pays.
export const DIFFICULTIES = {
  cadet: {
    id: 'cadet', label: 'Cadet', dmgMul: 0.7, hunterAt: 9, startCredits: 160, scoreMul: 0.9,
    note: 'Gentle drones, late hunters, a fuller purse. Score x0.9.',
  },
  cartographer: {
    id: 'cartographer', label: 'Cartographer', dmgMul: 1, hunterAt: 6, startCredits: 120, scoreMul: 1,
    note: 'The voyage as charted. Score x1.',
  },
  legend: {
    id: 'legend', label: 'Legend', dmgMul: 1.3, hunterAt: 4, startCredits: 90, scoreMul: 1.25,
    note: 'Hard-hitting drones, early hunters, thin purse. Score x1.25.',
  },
};

export function difficultyOf(game) {
  return DIFFICULTIES[game.difficulty] || DIFFICULTIES.cartographer;
}

// The lore codex: three fragments per world kind, twenty-four in
// all, each a splinter of the Expanse's lost history. A full survey
// recovers the fragment a world keeps; the codex counter in the HUD
// tracks the hunt, and the final ledger pays for every page found.
export const LORE = {
  terran: [
    'A ring of standing stones faces the sunrise. Someone counted years here, patiently.',
    'River clay holds a handprint, five fingers, pressed in a hurry.',
    'Orchards gone wild still fruit in rows. The planters expected to return.',
  ],
  desert: [
    'A buried road runs straight for nine kilometres, then stops mid-sentence.',
    'Glass beads in the sand: a sky-fire, witnessed and kept as treasure.',
    'A well, capped with a star chart in brass. The water below is sweet.',
  ],
  ice: [
    'Under the ice, a ship sleeps with its lights still wired to a dead battery.',
    'Cracks spell nothing, but the crew swears they hum in thirds.',
    'A frozen harbour: cranes, crates, and one boat mid-launch, forever.',
  ],
  volcanic: [
    'Obsidian tablets line the caldera rim, each carved with a single name.',
    'The lava tubes were mined once. The tool marks are careful, almost tender.',
    'A forge, cold now, sized for something much larger than a sword.',
  ],
  ocean: [
    'Sonar finds streets. Streetlights, drowned, still hold their glass.',
    'A bell buoy, barnacled, rings the old lane-warning: three slow notes.',
    'The deep towers lean toward each other like conspirators.',
  ],
  ruins: [
    'A library with no books: only shelves, and dust shaped like books.',
    'Graffiti by the gate: "We lit the lanes. Mind the dark between."',
    'A throne room where every seat faces the door, waiting for news.',
  ],
  crystal: [
    'The spires ring at dawn in a chord the log cannot name. It is beautiful.',
    'A crystal lens, ground true, still focuses starlight to a point.',
    'Footprints in crystal dust, preserved like flies in amber. Ours, almost.',
  ],
  gas: [
    'Scoop drones bring up a woven ribbon, gold thread, impossibly old.',
    'Storm bands braid into letters, briefly. The crew pretends not to see.',
    'A drifting buoy repeats coordinates in a dead language. The coordinates are here.',
  ],
};

// Which fragment a given world keeps, stable for its seed.
export function loreFor(planet) {
  const bank = LORE[planet.kind] || LORE.terran;
  const index = Math.abs(planet.seed) % bank.length;
  return { id: planet.kind + '-' + index, text: bank[index] };
}

// One paragraph of surface color per world kind, shown on landing.
const SURFACE_TEXT = {
  terran: 'Grass moves in a warm wind under a kind sky. The crew walks without suits and laughs about it.',
  desert: 'Dunes the color of rust run to every horizon. Wind-scoured sand keeps flashing with buried metal.',
  ice: 'The landing struts settle onto a frozen sea that ticks and sings as it takes the weight.',
  volcanic: 'Ash drifts down like grey snow while rivers of light crawl between plains of black glass.',
  ocean: 'Swell slaps the hull plates. Sonar paints towers standing in the deep, older than any keel.',
  ruins: 'Broken arches lean over empty streets. Whatever city this was, its charts died with it.',
  crystal: 'Spires of crystal hum just below hearing. Every footstep rings faintly through the ground.',
  gas: 'No surface to touch — scoop drones skim the storm bands where gold clouds braid themselves.',
};

// Build the landing dialog for a charted world. Each choice carries
// an outcome that mutates the ship and returns the log narration.
// Repeat landings thin out: the easy seams give half measure from
// the third visit on, which quietly pushes the voyage outward to
// fresh worlds instead of farming one generous rock forever.
export function planetLanding(planet) {
  const kind = PLANET_KINDS[planet.kind];
  const firstVisit = planet.visited === 0;
  const thin = planet.visited >= 2;
  const yields = Object.entries(kind.yields)
    .map(([name, amount]) => [name, thin ? Math.max(1, Math.ceil(amount / 2)) : amount]);
  const lore = loreFor(planet);
  const choices = [];

  choices.push({
    id: 'gather',
    label: 'Gather resources',
    note: 'Load ' + yields.map(([name, amount]) => amount + ' ' + name).join(', ') + ' into the hold. Safe and steady.' +
      (thin ? ' Worked seams: half measure now.' : ''),
    outcome: (ship) => {
      const loaded = [];
      for (const [name, amount] of yields) {
        const added = addCargo(ship, name, amount);
        if (added > 0) loaded.push(added + ' ' + name);
      }
      ship.score += 25;
      return loaded.length
        ? 'Loaded ' + loaded.join(', ') + '. The hold crew cheers the haul.'
        : 'The hold is full — nothing more fits. Sell cargo at a station.';
    },
  });

  choices.push({
    id: 'deepscan',
    label: 'Deep-scan the mantle',
    note: 'Burn 10 fuel on a mantle sweep. Better scanners read deeper seams: tech and ore, a little risk.',
    outcome: (ship, rng) => {
      if (ship.fuel < 10) return 'Not enough fuel for a mantle sweep. The deep seams keep their counsel.';
      ship.fuel -= 10;
      const scanner = ship.upgrades.scanner;
      if (rng() < 0.16 - scanner * 0.03) {
        const dmg = 5 + Math.round(rng() * 8);
        ship.hull = Math.max(1, ship.hull - dmg);
        return 'A seam collapses under the sweep. Hull -' + dmg + ', and the charts gain a warning triangle.';
      }
      const tech = addCargo(ship, 'tech', 1 + scanner);
      const ore = addCargo(ship, 'ore', 1 + Math.floor(scanner / 2));
      ship.score += 45 + scanner * 15;
      return 'The mantle answers: +' + tech + ' tech, +' + ore + ' ore from seams no surface crew would find.';
    },
  });

  choices.push({
    id: 'explore',
    label: 'Explore the far side',
    note: 'Risk hull damage for a chance at relics and tech. Danger ' + Math.round(kind.danger * 100) + '%.',
    outcome: (ship, rng, game) => {
      if (rng() < kind.danger) {
        const dmg = 8 + Math.round(rng() * 12);
        ship.hull = Math.max(1, ship.hull - dmg);
        return 'A rockfall / storm / trap caught the away team. Hull -' + dmg + ', but they came back with stories.';
      }
      const relic = rng() < 0.45 ? addCargo(ship, 'relic', 1) : 0;
      const tech = addCargo(ship, 'tech', 2);
      ship.score += 70;
      let found = '';
      if (game && rng() < 0.4 && !game.codex.includes(lore.id)) {
        game.codex.push(lore.id);
        found = ' In the cache, a codex fragment (' + game.codex.length + '/24): "' + lore.text + '"';
      }
      return 'Beyond the ridge: a cache the old charts never marked. +' + tech + ' tech' + (relic ? ', +1 relic' : '') + '.' + found;
    },
  });

  if (firstVisit) {
    choices.push({
      id: 'survey',
      label: 'Full survey & recover the lore',
      note: 'Chart bonus: +120 score, 15 archive credits, and this world\'s codex fragment.',
      outcome: (ship, rng, game) => {
        ship.score += 120;
        ship.credits += 15;
        let found = '';
        if (game && !game.codex.includes(lore.id)) {
          game.codex.push(lore.id);
          found = ' Codex fragment recovered (' + game.codex.length + '/24): "' + lore.text + '"';
        }
        return 'Survey complete. The archive pays 15 credits, and a mountain now bears your name.' + found;
      },
    });
  }

  choices.push({
    id: 'leave',
    label: 'Lift off',
    note: 'Return to orbit. The planet keeps its remaining secrets for another visit.',
    outcome: () => 'Engines warm. The world shrinks to a marble, then a star.',
  });

  const visitLine = firstVisit
    ? ' First landing: everything here is new, and the survey team is already arguing about mountain names.'
    : ' Visit #' + (planet.visited + 1) + ' — the easy pickings are thinner now.';
  const loreLine = firstVisit
    ? ' The scanners keep catching a pattern below the surface, like a message folded into the rock.'
    : '';
  return {
    kicker: 'PLANET SURFACE — ' + kind.label.toUpperCase(),
    title: planet.name,
    tint: kind.hues[0],
    body: SURFACE_TEXT[planet.kind] + visitLine + loreLine,
    choices,
  };
}

// Encounters that interrupt a quiet cruise, fired on a timer.
export const SPACE_EVENTS = [
  {
    id: 'distress',
    kicker: 'DISTRESS SIGNAL',
    title: 'A Pod, Drifting',
    body: 'A one-person escape pod tumbles slowly, beacon weak. Someone is still alive in there — barely.',
    choices: [
      {
        id: 'rescue',
        label: 'Rescue the pilot',
        note: 'Costs 6 fuel to match drift. Rescuees remember kindness.',
        outcome: (ship) => {
          ship.fuel = Math.max(0, ship.fuel - 6);
          ship.credits += 70;
          ship.score += 80;
          return 'The pilot, a retired lane-runner, insists on paying 70 credits and marks a rich ore drift on your chart.';
        },
      },
      {
        id: 'salvage',
        label: 'Salvage the pod instead',
        note: 'Take its tech. Leave the beacon blinking.',
        outcome: (ship) => {
          const tech = addCargo(ship, 'tech', 2);
          ship.score += 10;
          return 'You strip +' + tech + ' tech from the pod. The log entry writes itself, and it is not kind.';
        },
      },
      {
        id: 'pass',
        label: 'Fly on',
        note: 'The Expanse is full of beacons. You cannot answer them all.',
        outcome: () => 'The beacon fades behind you. The bridge is quiet for a while.',
      },
    ],
  },
  {
    id: 'merchant',
    kicker: 'TRADE CONTACT',
    title: 'The Wandering Market',
    body: 'A cheerful freighter captain hails you: "Cartographer! I buy relics at double archive price, today only, no questions."',
    choices: [
      {
        id: 'sell',
        label: 'Sell relics at 180 credits each',
        note: 'Double the station price, if you carry any.',
        outcome: (ship) => {
          const count = ship.cargo.relic;
          ship.cargo.relic = 0;
          ship.credits += count * 180;
          ship.score += count * 20;
          return count
            ? 'Sold ' + count + ' relic(s) for ' + count * 180 + ' credits. The captain winks: "Pleasure doing history with you."'
            : 'You have no relics to sell. The captain shrugs and drifts away.';
        },
      },
      {
        id: 'buyfuel',
        label: 'Buy 40 fuel for 30 credits',
        note: 'A fair price, far from any station.',
        outcome: (ship) => {
          if (ship.credits < 30) return 'Not enough credits. The captain wishes you luck and burns away.';
          ship.credits -= 30;
          ship.fuel = Math.min(shipStats(ship).maxFuel, ship.fuel + 40);
          return 'Fuel transferred. The gauge climbs and the bridge relaxes.';
        },
      },
      {
        id: 'pass',
        label: 'Decline politely',
        note: 'Keep your cargo and your credits.',
        outcome: () => '"Another time, cartographer!" The freighter is gone in a blink of drive-light.',
      },
    ],
  },
  {
    id: 'flare',
    kicker: 'SOLAR WEATHER',
    title: 'Solar Flare Front',
    body: 'Your sensors scream: a wall of charged particles is rolling toward the ship. Ride it, hide from it, or harvest it.',
    choices: [
      {
        id: 'ride',
        label: 'Ride the front',
        note: 'Fast, rough: +speed, possible hull damage.',
        outcome: (ship, rng) => {
          const dmg = 5 + Math.round(rng() * 10);
          ship.hull = Math.max(1, ship.hull - dmg);
          ship.score += 40;
          return 'The ship surfs the storm like a leaf on a river. Hull -' + dmg + ', crew grinning like maniacs.';
        },
      },
      {
        id: 'harvest',
        label: 'Harvest the charge',
        note: 'Convert the flare into fuel and shield energy.',
        outcome: (ship) => {
          ship.fuel = Math.min(shipStats(ship).maxFuel, ship.fuel + 22);
          ship.shield = shipStats(ship).maxShield;
          return 'Collectors drink deep: +22 fuel and shields topped up. Beautiful, and free.';
        },
      },
      {
        id: 'hide',
        label: 'Shelter behind the nearest rock',
        note: 'Safe, but burns 8 fuel holding position.',
        outcome: (ship) => {
          ship.fuel = Math.max(0, ship.fuel - 8);
          return 'You tuck into a shadow and watch the sky burn gold. Safe, if a little poorer.';
        },
      },
    ],
  },
  {
    id: 'vault',
    kicker: 'ANCIENT SIGNAL',
    title: 'A Vault in the Dark',
    body: 'A perfect metal sphere, older than the Beacon itself, turns slowly. A seam of light opens as you approach.',
    choices: [
      {
        id: 'open',
        label: 'Open the vault',
        note: 'Something is inside. Something might be guarding it.',
        outcome: (ship, rng) => {
          if (rng() < 0.35) {
            const dmg = 10 + Math.round(rng() * 10);
            ship.hull = Math.max(1, ship.hull - dmg);
            const fitted = addCargo(ship, 'relic', 1);
            return 'A guardian pulse slams the hull (-' + dmg + ') before the vault yields: +1 relic in the confusion.' + (fitted ? '' : ' (hold full!)');
          }
          const relic = addCargo(ship, 'relic', 1);
          const tech = addCargo(ship, 'tech', 2);
          ship.score += 100;
          return 'Inside: a star-map older than history. +' + relic + ' relic, +' + tech + ' tech. The vault closes like an eye.';
        },
      },
      {
        id: 'scan',
        label: 'Scan and move on',
        note: 'Archive pays for the data. Safe.',
        outcome: (ship) => {
          ship.credits += 45;
          ship.score += 50;
          return 'The archive pays 45 credits for the scan. Some doors are better left shut — for now.';
        },
      },
    ],
  },
  {
    id: 'derelict',
    kicker: 'DERELICT CONTACT',
    title: 'The Silent Freighter',
    body: 'A lane freighter drifts with its running lights still cycling, cargo pods sealed, bridge empty. Its log ends mid-word, a century ago.',
    choices: [
      {
        id: 'board',
        label: 'Board and read the log',
        note: 'Salvage rights are murky. The story is not.',
        outcome: (ship, rng, game) => {
          const tech = addCargo(ship, 'tech', 2);
          ship.score += 60;
          let found = '';
          if (game && rng() < 0.5) {
            const missing = Object.keys(LORE).flatMap((k) => LORE[k].map((t, i) => ({ id: k + '-' + i, text: t })))
              .filter((f) => !game.codex.includes(f.id));
            if (missing.length) {
              const frag = missing[Math.floor(rng() * missing.length)];
              game.codex.push(frag.id);
              found = ' The captain\'s margin notes yield a codex fragment (' + game.codex.length + '/24): "' + frag.text + '"';
            }
          }
          return 'Pods pried, +' + tech + ' tech aboard. The log\'s last line: "Beacon dark. Holding position. Tell them we waited."' + found;
        },
      },
      {
        id: 'tow',
        label: 'Mark it for the archive',
        note: 'No salvage. The archive pays for honest coordinates.',
        outcome: (ship) => {
          ship.credits += 55;
          ship.score += 40;
          return 'Coordinates filed. The archive pays 55 credits and, unusually, says thank you twice.';
        },
      },
      {
        id: 'leave',
        label: 'Leave it sleeping',
        note: 'Some wrecks are graves. Sail on.',
        outcome: () => 'You dip the running lights as you pass. The freighter keeps its watch.',
      },
    ],
  },
  {
    id: 'comet',
    kicker: 'NAVIGATION HAZARD',
    title: 'Comet Crossing',
    body: 'A bright comet is crossing the lane ahead, tail full of ice and glittering grit. Thread it, harvest it, or give it a wide berth.',
    choices: [
      {
        id: 'harvest',
        label: 'Skim the tail for ice',
        note: 'Free ice, if the grit spares the hull.',
        outcome: (ship, rng) => {
          const ice = addCargo(ship, 'ice', 3);
          if (rng() < 0.3) {
            const dmg = 4 + Math.round(rng() * 7);
            ship.hull = Math.max(1, ship.hull - dmg);
            return 'Scoops full (+' + ice + ' ice), but the grit sandblasts the bow. Hull -' + dmg + '.';
          }
          ship.score += 35;
          return 'A clean skim: +' + ice + ' ice glittering in the hold, and the crew whooping at the view.';
        },
      },
      {
        id: 'ride',
        label: 'Ride its wake',
        note: 'Save fuel on the comet\'s slipstream. Hold on tight.',
        outcome: (ship) => {
          ship.fuel = Math.min(shipStats(ship).maxFuel, ship.fuel + 18);
          ship.score += 30;
          return 'The wake carries you like a river: +18 fuel saved, stars streaking past the canopy.';
        },
      },
      {
        id: 'avoid',
        label: 'Give it a wide berth',
        note: 'Costs 6 fuel. Costs nothing else.',
        outcome: (ship) => {
          ship.fuel = Math.max(0, ship.fuel - 6);
          return 'A prudent arc around the tail. The comet sails on, indifferent and gorgeous.';
        },
      },
    ],
  },
];

// The mission ladder shown in the left panel; each test reads live state.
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
  for (const objective of OBJECTIVES) {
    if (!objective.test(game)) return objective;
  }
  return null;
}

// Where the edge arrow points: whatever the current objective needs next.
export function objectiveTarget(game) {
  const objective = currentObjective(game);
  if (!objective) return null;
  const { galaxy, ship } = game;
  const closest = (list) => list
    .slice()
    .sort((a, b) => Math.hypot(a.x - ship.x, a.y - ship.y) - Math.hypot(b.x - ship.x, b.y - ship.y))[0];
  switch (objective.id) {
    case 'scan1':
    case 'chart6':
    case 'chart12': {
      const planet = closest(galaxy.planets.filter((p) => !p.charted));
      return planet ? { target: planet, label: 'UNCHARTED WORLD' } : null;
    }
    case 'land1': {
      const planet = closest(galaxy.planets.filter((p) => p.charted));
      return planet ? { target: planet, label: 'LAND HERE (E)' } : null;
    }
    case 'sell1':
    case 'upgrade1':
      return { target: closest(galaxy.stations), label: 'STATION' };
    case 'key1':
    case 'keys3': {
      const anomaly = closest(galaxy.anomalies.filter((a) => !a.keyTaken));
      return anomaly ? { target: anomaly, label: 'STAR KEY' } : null;
    }
    case 'beacon':
      return { target: galaxy.beacon, label: 'AURORA BEACON' };
    default:
      return null;
  }
}

// ---- station contracts ----
// Every dock keeps a board of three paying jobs: chart fresh worlds,
// haul a named cargo, or clear drones from the lanes. Accept up to
// two at a time; progress is tracked live in the HUD, completion pays
// credits and score on the spot, and the board refills with harder
// work as the voyage deepens. Contracts turn the mid-game from
// wandering into purposeful runs between chart, hold and cannon.

const CONTRACT_KINDS = ['survey', 'haul', 'hunt'];
const HAUL_GOODS = ['ore', 'ice', 'tech', 'relic'];

// Roll one contract offer scaled to how deep the voyage already is.
function rollContract(rng, serial, depth) {
  const kind = CONTRACT_KINDS[Math.floor(rng() * CONTRACT_KINDS.length)];
  const tier = 1 + Math.floor(depth / 4);
  if (kind === 'survey') {
    const need = 1 + Math.floor(rng() * 2) + Math.floor(tier / 2);
    return {
      id: 'c' + serial, kind, need, progress: 0, accepted: false, done: false,
      title: 'Survey order: chart ' + need + ' new world' + (need > 1 ? 's' : ''),
      detail: 'Fresh charts wanted. Any uncharted world counts.',
      pay: 60 * need + tier * 15, score: 50 * need,
    };
  }
  if (kind === 'haul') {
    const good = HAUL_GOODS[Math.floor(rng() * HAUL_GOODS.length)];
    const need = good === 'relic' ? 1 : 2 + Math.floor(rng() * 3);
    return {
      id: 'c' + serial, kind, good, need, progress: 0, accepted: false, done: false,
      title: 'Haul order: sell ' + need + ' ' + good,
      detail: 'Any dock pays. Station prices apply on top.',
      pay: need * (good === 'relic' ? 70 : 22) + tier * 10, score: 40 + need * 10,
    };
  }
  const need = 2 + Math.floor(rng() * 3);
  return {
    id: 'c' + serial, kind, need, progress: 0, accepted: false, done: false,
    title: 'Lane-clearing: destroy ' + need + ' drones',
    detail: 'Guardians and hunters count. Quiet pays.',
    pay: 45 * need + tier * 15, score: 45 * need,
  };
}

// A fresh board of three offers. Serials keep ids unique all voyage.
export function makeContractBoard(rng, serialStart, depth) {
  return [0, 1, 2].map((i) => rollContract(rng, serialStart + i, depth));
}

// How deep the voyage is, for scaling new offers.
export function contractDepth(game) {
  return game.chartedCount + game.ship.keys * 3 + game.contractsDone;
}

// Advance every accepted contract by one deed ('chart', 'sell:ore',
// 'kill'). Returns the contracts this deed completed, already paid
// into the ship, so the caller can log and toast them.
export function advanceContracts(game, deed) {
  const completed = [];
  for (const contract of game.contracts) {
    if (!contract.accepted || contract.done) continue;
    const matches =
      (contract.kind === 'survey' && deed === 'chart') ||
      (contract.kind === 'hunt' && deed === 'kill') ||
      (contract.kind === 'haul' && deed === 'sell:' + contract.good);
    if (!matches) continue;
    contract.progress++;
    if (contract.progress >= contract.need) {
      contract.done = true;
      game.contractsDone++;
      game.ship.credits += contract.pay;
      game.ship.score += contract.score;
      completed.push(contract);
    }
  }
  return completed;
}

// Accept an offer if a slot is free (two at a time). Returns a
// one-line verdict for the dock screen to show.
export function acceptContract(game, contractId) {
  const active = game.contracts.filter((c) => c.accepted && !c.done).length;
  const contract = game.contracts.find((c) => c.id === contractId);
  if (!contract || contract.accepted) return 'That job is already yours.';
  if (active >= 2) return 'Two contracts already open — finish one before taking more.';
  contract.accepted = true;
  return 'Contract accepted: ' + contract.title + ' (' + contract.pay + ' cr on completion).';
}

// Replace finished offers with fresh ones, keeping open work intact.
export function refreshContracts(game) {
  const rng = game.rng;
  game.contracts = game.contracts.map((contract) => {
    if (!contract.done) return contract;
    game.contractSerial++;
    return rollContract(rng, game.contractSerial, contractDepth(game));
  });
}

// The end-of-voyage ledger: rows of [label, detail, points], the
// total, and the rank the total earns.
export function finalScore(game, won) {
  const ship = game.ship;
  const difficulty = difficultyOf(game);
  const codexCount = game.codex ? game.codex.length : 0;
  const contractsDone = game.contractsDone || 0;
  const rows = [
    ['Worlds charted', game.chartedCount + ' × 100', game.chartedCount * 100],
    ['Landings made', String(ship.landings), 0],
    ['Exploration bonuses', 'surveys, rescues, discoveries', ship.score],
    ['Drones destroyed', String(ship.kills) + ' × 60', ship.kills * 60],
    ['Star Keys recovered', ship.keys + ' / 3', ship.keys * 300],
    ['Lore codex', codexCount + ' / 24 fragments × 40', codexCount * 40],
    ['Contracts completed', String(contractsDone) + ' × 80', contractsDone * 80],
    ['Relics in hold', String(ship.cargo.relic), ship.cargo.relic * 90],
    ['Credits banked', String(ship.credits), ship.credits],
    ['Hull remaining', Math.round(ship.hull) + ' pts', Math.round(ship.hull) * 2],
    ['Beacon lit', won ? 'YES' : 'no', won ? 1000 : 0],
  ];
  const base = rows.reduce((sum, row) => sum + row[2], 0);
  const total = Math.round(base * difficulty.scoreMul);
  if (difficulty.scoreMul !== 1) {
    rows.push(['Difficulty: ' + difficulty.label, '× ' + difficulty.scoreMul, total - base]);
  }
  let rank = 'Cadet Cartographer';
  if (total >= 4200) rank = 'Legendary Cartographer';
  else if (total >= 3200) rank = 'Master of the Lanes';
  else if (total >= 2300) rank = 'Senior Chartmaker';
  else if (total >= 1400) rank = 'Lane Runner';
  else if (total >= 700) rank = 'Star Surveyor';
  return { rows, total, rank };
}
