// ui.js — the DOM layer floating over the canvas.
// Resource bars, the objective ladder, the cargo manifest, the
// captain's log, choice dialogs, the station shop and the end
// screen are all rendered here from game state; this module owns
// no simulation, it only paints what the state says. The dock now
// quotes each station's own prices with a premium/fair/poor tag and
// carries the contract board, while the HUD tracks open contracts
// and the lore codex beside the cargo manifest.

import { UPGRADES, shipStats, cargoUsed } from './ship.js';
import { PRICES, OBJECTIVES, currentObjective, stationPrice, priceTag, difficultyOf } from './events.js';

const byId = (id) => document.getElementById(id);

export function show(id) {
  byId(id).classList.remove('hidden');
}

export function hide(id) {
  byId(id).classList.add('hidden');
}

export function isShown(id) {
  return !byId(id).classList.contains('hidden');
}

// The three HUD clusters appear and vanish together.
export function showHud(on) {
  for (const id of ['hud-top', 'hud-left', 'hud-right']) {
    byId(id).classList.toggle('hidden', !on);
  }
}

// Mission clock as MM:SS.
export function fmtClock(seconds) {
  const minutes = Math.floor(seconds / 60);
  const rest = Math.floor(seconds % 60);
  return String(minutes).padStart(2, '0') + ':' + String(rest).padStart(2, '0');
}

function setBar(fillId, numId, value, max) {
  byId(fillId).style.width = (max > 0 ? (100 * value) / max : 0) + '%';
  byId(numId).textContent = Math.round(value) + '/' + max;
}

// Repaint every number the player can read, every frame.
export function updateHud(game) {
  const ship = game.ship;
  const stats = shipStats(ship);
  setBar('fuel-fill', 'fuel-num', ship.fuel, stats.maxFuel);
  setBar('hull-fill', 'hull-num', ship.hull, stats.maxHull);
  setBar('shield-fill', 'shield-num', ship.shield, stats.maxShield);
  byId('credits-num').textContent = ship.credits;
  byId('cargo-num').textContent = cargoUsed(ship) + '/' + stats.cargoCap;
  byId('keys-num').textContent = ship.keys + '/3';
  byId('worlds-num').textContent = game.chartedCount + '/18';
  byId('score-num').textContent = ship.score;
  byId('clock-num').textContent = fmtClock(game.time);
  byId('cargo-ore').textContent = ship.cargo.ore;
  byId('cargo-ice').textContent = ship.cargo.ice;
  byId('cargo-tech').textContent = ship.cargo.tech;
  byId('cargo-relic').textContent = ship.cargo.relic;

  const marks = ship.upgrades;
  const pips = (level) => '●'.repeat(level) + '○'.repeat(3 - level);
  byId('ship-stats').innerHTML =
    'Engine ' + pips(marks.engine) +
    ' · Scanner ' + pips(marks.scanner) +
    ' · Cannon ' + pips(marks.cannon) +
    '<br>Scan range ' + stats.scanRange + ' · Cargo cap ' + stats.cargoCap +
    '<br>Codex ' + (game.codex ? game.codex.length : 0) + '/24 · ' + difficultyOf(game).label +
    ' · Seed ' + game.galaxy.seed;

  // Open contracts ride under the objective ladder: title, progress
  // pips and the pay waiting at the end of the work.
  const contractList = byId('contract-list');
  if (contractList) {
    const open = (game.contracts || []).filter((c) => c.accepted && !c.done);
    contractList.innerHTML = open.length
      ? open.map((c) => '<li><b>' + c.title + '</b><br>' +
        '●'.repeat(c.progress) + '○'.repeat(Math.max(0, c.need - c.progress)) +
        ' ' + c.progress + '/' + c.need + ' · pays ' + c.pay + ' cr</li>').join('')
      : '<li class="small">No open contracts. Dock at a station to take work.</li>';
  }

  const objective = currentObjective(game);
  byId('objective-text').textContent = objective
    ? objective.text
    : 'The Expanse is yours, cartographer.';
  byId('objective-list').innerHTML = OBJECTIVES.map((entry) => {
    const done = entry.test(game);
    return '<li class="' + (done ? 'done' : '') + '">' + (done ? '✓ ' : '○ ') + entry.text + '</li>';
  }).join('');

  const near = game.nearest;
  if (near) {
    const name = near.kind === 'beacon' ? 'Aurora Beacon' : near.ref.name;
    let hint = '';
    if (near.kind === 'planet') hint = near.ref.charted ? 'press E to land' : 'hold SPACE to scan';
    if (near.kind === 'station') hint = 'press E to dock';
    if (near.kind === 'anomaly') hint = near.ref.keyTaken ? 'key already taken' : 'defeat its drones, then press E';
    if (near.kind === 'beacon') hint = ship.keys >= 3 ? 'press E to light it!' : 'needs 3 Star Keys (' + ship.keys + '/3)';
    byId('target-text').innerHTML = '<b>' + name + '</b> — ' + Math.round(near.d) + ' units<br>' + hint;
  } else {
    byId('target-text').textContent = 'No site in range.';
  }
}

// The log keeps the newest fourteen entries, newest first.
export function addLog(game, text, tone) {
  game.log.unshift({ t: fmtClock(game.time), text, tone: tone || '' });
  game.log = game.log.slice(0, 14);
  byId('log-list').innerHTML = game.log
    .map((entry) => '<li class="' + entry.tone + '"><span class="t">' + entry.t + '</span>' + entry.text + '</li>')
    .join('');
}

let toastTimer = null;
export function toast(text, ms) {
  const el = byId('toast');
  el.textContent = text;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), ms || 2600);
}

let bannerTimer = null;
export function banner(text, ms) {
  const el = byId('banner');
  el.textContent = text;
  el.classList.remove('hidden');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => el.classList.add('hidden'), ms || 3000);
}

export function announce(text) {
  byId('status').textContent = text;
}

// Shared choice dialog for landings and deep-space encounters.
// A planet dialog tints its card with the world's own color.
export function openDialog(dialog, onChoice) {
  byId('dialog-kicker').textContent = dialog.kicker;
  byId('dialog-title').textContent = dialog.title;
  byId('dialog-body').textContent = dialog.body;
  const card = document.querySelector('#screen-dialog .card');
  if (dialog.tint) {
    card.style.background = 'linear-gradient(180deg, ' + dialog.tint + '33, rgba(7,14,30,.96) 55%)';
    card.style.borderColor = dialog.tint;
  } else {
    card.style.background = '';
    card.style.borderColor = '';
  }
  const box = byId('dialog-choices');
  box.innerHTML = '';
  for (const choice of dialog.choices) {
    const button = document.createElement('button');
    button.innerHTML = choice.label + '<span class="choice-note">' + choice.note + '</span>';
    button.addEventListener('click', () => onChoice(choice));
    box.appendChild(button);
  }
  show('screen-dialog');
}

export function closeDialog() {
  hide('screen-dialog');
}

function tradeRow(label, price, enabled, act, isGain) {
  const buttonText = isGain ? 'Sell' : 'Buy';
  const sign = isGain ? '+' : '';
  const disabled = enabled ? '' : ' disabled';
  return '<div class="row"><span class="grow">' + label + '</span>' +
    '<span class="price">' + sign + price + ' cr</span>' +
    '<button data-act="' + act + '"' + disabled + '>' + buttonText + '</button></div>';
}

// The dock screen: services, cargo trade and the upgrade ladder,
// rebuilt after every transaction so prices stay honest.
export function renderStation(game, station, actions) {
  const ship = game.ship;
  const stats = shipStats(ship);
  byId('station-name').textContent = station.name;
  byId('station-line').textContent =
    'Credits: ' + ship.credits +
    ' · Fuel ' + Math.round(ship.fuel) + '/' + stats.maxFuel +
    ' · Hull ' + Math.round(ship.hull) + '/' + stats.maxHull +
    ' · Cargo ' + cargoUsed(ship) + '/' + stats.cargoCap;

  const fuelNeed = Math.ceil(stats.maxFuel - ship.fuel);
  const hullNeed = Math.ceil(stats.maxHull - ship.hull);
  byId('station-services').innerHTML =
    tradeRow('Refuel (' + fuelNeed + ' fuel)', fuelNeed, ship.credits >= fuelNeed && fuelNeed > 0, 'refuel', false) +
    tradeRow('Repair hull (' + hullNeed + ' pts)', hullNeed * 2, ship.credits >= hullNeed * 2 && hullNeed > 0, 'repair', false);
  // Trade quotes this station's own prices: unit rate, market tag,
  // and the archive base for comparison, so a premium dock reads
  // as an opportunity and a poor one as a reason to fly on.
  byId('station-trade').innerHTML = Object.keys(PRICES)
    .map((kind) => {
      const unit = stationPrice(station, kind);
      const tag = priceTag(station, kind);
      const label = 'Sell ' + kind + ' ×' + ship.cargo[kind] +
        ' <span class="small">@ ' + unit + ' cr · ' + tag + '</span>';
      return tradeRow(label, ship.cargo[kind] * unit, ship.cargo[kind] > 0, 'sell-' + kind, true);
    })
    .join('');

  // The contract board: three offers, accept up to two open jobs.
  const board = byId('station-contracts');
  if (board) {
    const openCount = (game.contracts || []).filter((c) => c.accepted && !c.done).length;
    board.innerHTML = (game.contracts || []).map((contract) => {
      const state = contract.done
        ? '<span class="price">DONE</span>'
        : contract.accepted
          ? '<span class="price">' + contract.progress + '/' + contract.need + '</span>'
          : '<span class="price">' + contract.pay + ' cr</span>' +
            '<button data-act="contract-' + contract.id + '"' + (openCount >= 2 ? ' disabled' : '') + '>Accept</button>';
      return '<div class="row"><span class="grow"><b>' + contract.title + '</b>' +
        '<br><span class="small">' + contract.detail + ' +' + contract.score + ' score.</span></span>' + state + '</div>';
    }).join('') + '<p class="small">Open contracts: ' + openCount + '/2. Progress shows in the HUD; pay lands the moment the work is done.</p>';
  }
  const line = byId('station-flavor');
  if (line) line.textContent = station.line || '';

  byId('station-upgrades').innerHTML = Object.entries(UPGRADES).map(([key, upgrade]) => {
    const level = ship.upgrades[key];
    const maxed = level >= 3;
    const cost = maxed ? 0 : upgrade.costs[level];
    const pips = '●'.repeat(level) + '○'.repeat(3 - level);
    const action = maxed
      ? '<span class="price">MAX</span>'
      : '<span class="price">' + cost + ' cr</span><button data-act="buy-' + key + '"' + (ship.credits < cost ? ' disabled' : '') + '>Buy</button>';
    return '<div class="row"><span class="grow"><b>' + upgrade.label + '</b> <span class="pips">' + pips + '</span>' +
      '<br><span class="small">' + upgrade.note + '</span></span>' + action + '</div>';
  }).join('');

  for (const button of document.querySelectorAll('#screen-station button[data-act]')) {
    button.addEventListener('click', () => actions(button.dataset.act));
  }
}

// End screen: outcome headline, score ledger and rank.
export function renderEnd(won, scoreInfo, reason) {
  byId('end-kicker').textContent = won ? 'MISSION COMPLETE' : 'MISSION LOST';
  byId('end-title').textContent = won ? 'The Beacon Burns Again' : 'The Dark Keeps Its Secret';
  byId('end-body').textContent = won
    ? 'Light rolls down the lanes from world to world. Ships you will never meet steer by your charts tonight. The Silent Expanse is silent no longer.'
    : reason;
  const bodyRows = scoreInfo.rows
    .map((row) => '<tr><td>' + row[0] + '</td><td>' + row[1] + '</td><td>' + row[2] + '</td></tr>')
    .join('');
  byId('end-table').innerHTML = bodyRows +
    '<tr><td><b>FINAL SCORE</b></td><td></td><td>' + scoreInfo.total + '</td></tr>';
  byId('end-rank').textContent = 'RANK: ' + scoreInfo.rank;
}
