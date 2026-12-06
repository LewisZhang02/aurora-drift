// contracts.js — station work that pays. Every docking posts three
// offers from four families: haul cargo, chart worlds, clear
// drones, or bring in a relic. Hold up to two at once; progress
// shows in the objective panel and payment lands when work is done.

const TEMPLATES = [
  { id: 'haul', title: 'Cargo run',
    make(station, galaxy, rng) {
      const others = galaxy.stations.filter((s) => s !== station);
      const dest = others[Math.floor(rng() * others.length)];
      const kind = ['ore', 'ice', 'tech'][Math.floor(rng() * 3)];
      const amount = 3 + Math.floor(rng() * 3);
      return { kind: 'haul', cargoKind: kind, amount, destId: dest.name,
        text: 'Deliver ' + amount + ' ' + kind + ' to ' + dest.name, reward: amount * 26 + 60, score: 120 };
    } },
  { id: 'chart', title: 'Survey commission',
    make(station, galaxy, rng) {
      const amount = 2 + Math.floor(rng() * 3);
      return { kind: 'chart', amount, text: 'Chart ' + amount + ' new worlds for the archive', reward: amount * 45 + 40, score: 140 };
    } },
  { id: 'hunt', title: 'Drone bounty',
    make(station, galaxy, rng) {
      const amount = 2 + Math.floor(rng() * 3);
      return { kind: 'hunt', amount, text: 'Destroy ' + amount + ' hostile drones', reward: amount * 40 + 50, score: 150 };
    } },
  { id: 'relic', title: 'Relic requisition',
    make() {
      return { kind: 'relic', amount: 1, text: 'Bring 1 relic to any station and sell it', reward: 160, score: 160 };
    } },
];
// Three fresh offers per docking, each from a different family, so
// the board always offers a real choice of work.
export function makeContractOffers(station, galaxy, rng) {
  const pool = TEMPLATES.slice(), offers = [];
  while (offers.length < 3 && pool.length) {
    const template = pool.splice(Math.floor(rng() * pool.length), 1)[0];
    const contract = template.make(station, galaxy, rng);
    contract.id = 'c' + Math.floor(rng() * 1e9);
    contract.title = template.title; contract.from = station.name; contract.progress = 0;
    offers.push(contract);
  }
  return offers;
}
export function contractProgressText(contract) {
  if (contract.kind === 'haul') return 'haul the cargo to ' + contract.destId;
  return contract.progress + ' / ' + contract.amount;
}
// Feed one game event into a contract. Counted work completes at
// its amount; a haul completes only by docking at its destination
// with the cargo aboard, and reports 'short' when the hold is light.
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
