// contracts.js — station work that pays. Docking offers three contracts:
// haul cargo to another station, chart fresh worlds, or clear drones.
// Accept one, watch it progress in the objective panel, and get paid in
// credits and score the moment the work is done.

const CONTRACT_TEMPLATES = [
  {
    id: 'haul', title: 'Cargo run',
    make: (station, galaxy, rng) => {
      const others = galaxy.stations.filter((s) => s !== station);
      const dest = others[Math.floor(rng() * others.length)];
      const kinds = ['ore', 'ice', 'tech'];
      const kind = kinds[Math.floor(rng() * kinds.length)];
      const amount = 3 + Math.floor(rng() * 3);
      return {
        kind: 'haul', cargoKind: kind, amount, destId: dest.name,
        text: 'Deliver ' + amount + ' ' + kind + ' to ' + dest.name,
        reward: amount * 26 + 60, score: 120,
      };
    },
  },
  {
    id: 'chart', title: 'Survey commission',
    make: (station, galaxy, rng) => {
      const amount = 2 + Math.floor(rng() * 3);
      return {
        kind: 'chart', amount,
        text: 'Chart ' + amount + ' new worlds for the archive',
        reward: amount * 45 + 40, score: 140,
      };
    },
  },
  {
    id: 'hunt', title: 'Drone bounty',
    make: (station, galaxy, rng) => {
      const amount = 2 + Math.floor(rng() * 3);
      return {
        kind: 'hunt', amount,
        text: 'Destroy ' + amount + ' hostile drones',
        reward: amount * 40 + 50, score: 150,
      };
    },
  },
  {
    id: 'relic', title: 'Relic requisition',
    make: () => ({
      kind: 'relic', amount: 1,
      text: 'Bring 1 relic to any station and sell it',
      reward: 160, score: 160,
    }),
  },
];

// Three fresh offers for a station visit, one per template family.
export function makeContractOffers(station, galaxy, rng) {
  const picks = CONTRACT_TEMPLATES.slice();
  const offers = [];
  while (offers.length < 3 && picks.length) {
    const i = Math.floor(rng() * picks.length);
    const t = picks.splice(i, 1)[0];
    const c = t.make(station, galaxy, rng);
    c.id = 'c' + Math.floor(rng() * 1e9);
    c.title = t.title;
    c.from = station.name;
    c.progress = 0;
    offers.push(c);
  }
  return offers;
}

export function contractProgressText(contract) {
  if (contract.kind === 'haul') return 'haul the cargo to ' + contract.destId;
  return contract.progress + ' / ' + contract.amount;
}

// Feed one game event into the active contract. Returns 'complete' when
// the work is done (haul contracts complete on docking with the cargo).
export function advanceContract(contract, event) {
  if (!contract) return null;
  if (contract.kind === 'chart' && event.type === 'charted') contract.progress++;
  if (contract.kind === 'hunt' && event.type === 'kill') contract.progress++;
  if (contract.kind === 'relic' && event.type === 'sell-relic') contract.progress++;
  if (contract.kind === 'haul' && event.type === 'dock' && event.station === contract.destId) {
    return event.cargo[contract.cargoKind] >= contract.amount ? 'complete' : 'short';
  }
  if (contract.kind !== 'haul' && contract.progress >= contract.amount) return 'complete';
  return null;
}
