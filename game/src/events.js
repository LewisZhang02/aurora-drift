// events.js — the story beats of a voyage.
// Landing on a world, meeting strangers in the dark, the nine-step
// objective chain and the final reckoning all live here. Choices
// trade fuel, hull and time against cargo, credits and score.

import { PLANET_KINDS } from './world.js';
import { addCargo, shipStats } from './ship.js';

// What stations pay per unit of cargo.
export const PRICES = { ore: 14, ice: 11, tech: 26, relic: 90 };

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
export function planetLanding(planet) {
  const kind = PLANET_KINDS[planet.kind];
  const firstVisit = planet.visited === 0;
  const yields = Object.entries(kind.yields);
  const choices = [];

  choices.push({
    id: 'gather',
    label: 'Gather resources',
    note: 'Load ' + yields.map(([name, amount]) => amount + ' ' + name).join(', ') + ' into the hold. Safe and steady.',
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
    id: 'explore',
    label: 'Explore the far side',
    note: 'Risk hull damage for a chance at relics and tech. Danger ' + Math.round(kind.danger * 100) + '%.',
    outcome: (ship, rng) => {
      if (rng() < kind.danger) {
        const dmg = 8 + Math.round(rng() * 12);
        ship.hull = Math.max(1, ship.hull - dmg);
        return 'A rockfall / storm / trap caught the away team. Hull -' + dmg + ', but they came back with stories.';
      }
      const relic = rng() < 0.45 ? addCargo(ship, 'relic', 1) : 0;
      const tech = addCargo(ship, 'tech', 2);
      ship.score += 70;
      return 'Beyond the ridge: a cache the old charts never marked. +' + tech + ' tech' + (relic ? ', +1 relic' : '') + '.';
    },
  });

  if (firstVisit) {
    choices.push({
      id: 'survey',
      label: 'Full survey & name the landmarks',
      note: 'Chart bonus: +120 score and the crew names a peak after you.',
      outcome: (ship) => {
        ship.score += 120;
        ship.credits += 15;
        return 'Survey complete. The archive pays 15 credits for the new charts, and a mountain now bears your name.';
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
    ? ' First landing: everything here is new.'
    : ' Visit #' + (planet.visited + 1) + ' — the easy pickings are thinner now.';
  return {
    kicker: 'PLANET SURFACE — ' + kind.label.toUpperCase(),
    title: planet.name,
    tint: kind.hues[0],
    body: SURFACE_TEXT[planet.kind] + visitLine,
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

// The end-of-voyage ledger: rows of [label, detail, points], the
// total, and the rank the total earns.
export function finalScore(game, won) {
  const ship = game.ship;
  const rows = [
    ['Worlds charted', game.chartedCount + ' × 100', game.chartedCount * 100],
    ['Landings made', String(ship.landings), 0],
    ['Exploration bonuses', 'surveys, rescues, discoveries', ship.score],
    ['Drones destroyed', String(ship.kills) + ' × 60', ship.kills * 60],
    ['Star Keys recovered', ship.keys + ' / 3', ship.keys * 300],
    ['Relics in hold', String(ship.cargo.relic), ship.cargo.relic * 90],
    ['Credits banked', String(ship.credits), ship.credits],
    ['Hull remaining', Math.round(ship.hull) + ' pts', Math.round(ship.hull) * 2],
    ['Beacon lit', won ? 'YES' : 'no', won ? 1000 : 0],
  ];
  const total = rows.reduce((sum, row) => sum + row[2], 0);
  let rank = 'Cadet Cartographer';
  if (total >= 4200) rank = 'Legendary Cartographer';
  else if (total >= 3200) rank = 'Master of the Lanes';
  else if (total >= 2300) rank = 'Senior Chartmaker';
  else if (total >= 1400) rank = 'Lane Runner';
  else if (total >= 700) rank = 'Star Surveyor';
  return { rows, total, rank };
}
