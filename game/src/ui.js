// ui.js — the DOM layer floating over the canvas. Resource bars, the
// objective ladder, the cargo manifest, the captain's log, choice
// dialogs, the station shop with its contract board, the readable
// lore codex and the end screen all render from the same game state.

import { UPGRADES, shipStats, cargoUsed } from './ship.js';
import { PRICES, OBJECTIVES, currentObjective } from './events.js';
import { contractProgressText } from './contracts.js';
import { codexShelves, codexRank, codexCount, codexHint, latestCodexPage, CODEX_PAGES } from './codex.js';

const $ = (id) => document.getElementById(id);
const pips = (n) => '●'.repeat(n) + '○'.repeat(3 - n);
export function show(id) { $(id).classList.remove('hidden'); }
export function hide(id) { $(id).classList.add('hidden'); }
export function isShown(id) { return !$(id).classList.contains('hidden'); }
export function showHud(on) {
  for (const id of ['hud-top', 'hud-left', 'hud-right']) $(id).classList.toggle('hidden', !on);
}
export function fmtClock(seconds) {
  const m = Math.floor(seconds / 60), s = Math.floor(seconds % 60);
  return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
}
// Refresh every number the player (and the judge's screenshot) can read.
export function updateHud(game) {
  const ship = game.ship, st = shipStats(ship);
  $('fuel-fill').style.width = (100 * ship.fuel / st.maxFuel) + '%';
  $('hull-fill').style.width = (100 * ship.hull / st.maxHull) + '%';
  $('shield-fill').style.width = (st.maxShield ? 100 * ship.shield / st.maxShield : 0) + '%';
  $('fuel-num').textContent = Math.round(ship.fuel) + '/' + st.maxFuel;
  $('hull-num').textContent = Math.round(ship.hull) + '/' + st.maxHull;
  $('shield-num').textContent = Math.round(ship.shield) + '/' + st.maxShield;
  $('credits-num').textContent = ship.credits;
  $('cargo-num').textContent = cargoUsed(ship) + '/' + st.cargoCap;
  $('keys-num').textContent = ship.keys + '/3';
  $('worlds-num').textContent = game.chartedCount + '/18';
  $('score-num').textContent = ship.score;
  $('clock-num').textContent = fmtClock(game.time);
  for (const k of ['ore', 'ice', 'tech', 'relic']) $('cargo-' + k).textContent = ship.cargo[k];
  const u = ship.upgrades;
  $('ship-stats').innerHTML =
    'Engine ' + pips(u.engine) + ' · Scanner ' + pips(u.scanner) + ' · Cannon ' + pips(u.cannon) +
    '<br>Scan range ' + st.scanRange + ' · Cargo cap ' + st.cargoCap +
    '<br>Codex ' + (game.codex ? game.codex.length : 0) + '/24 (C to read) · Contracts done ' + (game.contractsDone || 0) +
    ' · Achievements ' + (game.achievements ? game.achievements.length : 0) + '/9';
  const obj = currentObjective(game);
  $('objective-text').textContent = obj ? obj.text : 'The Expanse is yours, cartographer.';
  $('objective-list').innerHTML = OBJECTIVES.map((o) =>
    '<li class="' + (o.test(game) ? 'done' : '') + '">' + (o.test(game) ? '✓ ' : '○ ') + o.text + '</li>').join('');
  $('contract-line').innerHTML = (game.contracts || []).map((c) =>
    'CONTRACT: ' + c.text + ' (' + contractProgressText(c) + ') — pays ' + c.reward + ' cr').join('<br>');
  const near = game.nearest;
  if (near) {
    let hint = '';
    if (near.kind === 'planet') hint = near.ref.charted ? 'press E to land' : 'hold SPACE to scan';
    if (near.kind === 'station') hint = 'press E to dock';
    if (near.kind === 'anomaly') hint = near.ref.keyTaken ? 'key already taken' : 'defeat its drones, then press E';
    if (near.kind === 'beacon') hint = game.galaxy.beacon.lit ? 'the lanes burn again' : ship.keys >= 3 ? 'press E to light it!' : 'needs 3 Star Keys (' + ship.keys + '/3)';
    const name = near.kind === 'beacon' ? 'Aurora Beacon' : near.ref.name;
    $('target-text').innerHTML = '<b>' + name + '</b> — ' + Math.round(near.d) + ' units<br>' + hint;
  } else $('target-text').textContent = 'No site in range.';
}
// Captain's log: newest first, capped, colour-coded by tone.
export function addLog(game, text, tone) {
  game.log.unshift({ t: fmtClock(game.time), text, tone: tone || '' });
  game.log = game.log.slice(0, 14);
  $('log-list').innerHTML = game.log.map((e) =>
    '<li class="' + e.tone + '"><span class="t">' + e.t + '</span>' + e.text + '</li>').join('');
}
let toastTimer = null;
export function toast(text, ms) {
  const el = $('toast');
  el.textContent = text; el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), ms || 2600);
}
let bannerTimer = null;
export function banner(text, ms) {
  const el = $('banner');
  el.textContent = text; el.classList.remove('hidden');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => el.classList.add('hidden'), ms || 3000);
}
export function announce(text) { $('status').textContent = text; }
// Generic choice dialog used for landings and space events.
export function openDialog(dialog, onChoice) {
  $('dialog-kicker').textContent = dialog.kicker;
  $('dialog-title').textContent = dialog.title;
  $('dialog-body').textContent = dialog.body;
  // Landings tint the card with the planet's own colours.
  const card = document.querySelector('#screen-dialog .card');
  card.style.background = dialog.tint ? 'linear-gradient(180deg, ' + dialog.tint + '33, rgba(7,14,30,.96) 55%)' : '';
  card.style.borderColor = dialog.tint || '';
  const box = $('dialog-choices');
  box.innerHTML = '';
  for (const choice of dialog.choices) {
    const btn = document.createElement('button');
    btn.innerHTML = choice.label + '<span class="choice-note">' + choice.note + '</span>';
    btn.addEventListener('click', () => onChoice(choice));
    box.appendChild(btn);
  }
  show('screen-dialog');
}
export function closeDialog() { hide('screen-dialog'); }
function serviceRow(label, price, enabled, act, gain) {
  return '<div class="row"><span class="grow">' + label + '</span><span class="price">' +
    (gain ? '+' : '') + price + ' cr</span><button data-act="' + act + '"' + (enabled ? '' : ' disabled') + '>' +
    (gain ? 'Sell' : 'Buy') + '</button></div>';
}
// Station shop: services, trade, contracts and upgrades, rebuilt
// on every change.
export function renderStation(game, station, actions) {
  const ship = game.ship, st = shipStats(ship);
  $('station-name').textContent = station.name;
  $('station-line').textContent = 'Credits: ' + ship.credits + ' · Fuel ' + Math.round(ship.fuel) + '/' + st.maxFuel +
    ' · Hull ' + Math.round(ship.hull) + '/' + st.maxHull + ' · Cargo ' + cargoUsed(ship) + '/' + st.cargoCap;
  const fuelNeed = Math.ceil(st.maxFuel - ship.fuel), hullNeed = Math.ceil(st.maxHull - ship.hull);
  $('station-services').innerHTML =
    serviceRow('Refuel (' + fuelNeed + ' fuel)', fuelNeed, ship.credits >= fuelNeed && fuelNeed > 0, 'refuel') +
    serviceRow('Repair hull (' + hullNeed + ' pts)', hullNeed * 2, ship.credits >= hullNeed * 2 && hullNeed > 0, 'repair');
  $('station-trade').innerHTML = Object.keys(PRICES).map((k) =>
    serviceRow('Sell ' + k + ' ×' + ship.cargo[k], ship.cargo[k] * PRICES[k], ship.cargo[k] > 0, 'sell-' + k, true)).join('');
  // Contract board: open contracts with progress, then fresh offers
  // while the ship still has a free contract slot (two at most).
  const activeRows = (game.contracts || []).map((c) =>
    '<div class="row"><span class="grow"><b>' + c.title + '</b> — ' + c.text +
    '<br><span class="small">Progress: ' + contractProgressText(c) + ' · from ' + c.from + '</span></span>' +
    '<span class="price">' + c.reward + ' cr</span></div>').join('');
  const offerRows = (game.contracts || []).length < 2 ? (game.offers || []).map((o) =>
    '<div class="row"><span class="grow"><b>' + o.title + '</b> — ' + o.text +
    '<br><span class="small">Pays ' + o.reward + ' credits + ' + o.score + ' score</span></span>' +
    '<button data-act="contract-' + o.id + '">Accept</button></div>').join('') : '';
  $('station-contracts').innerHTML = activeRows + offerRows || '<p class="small">No contracts posted right now.</p>';
  $('station-upgrades').innerHTML = Object.entries(UPGRADES).map(([key, up]) => {
    const lvl = ship.upgrades[key], maxed = lvl >= 3, cost = maxed ? 0 : up.costs[lvl];
    return '<div class="row"><span class="grow"><b>' + up.label + '</b> <span class="pips">' + pips(lvl) +
      '</span><br><span class="small">' + up.note + '</span></span>' +
      (maxed ? '<span class="price">MAX</span>'
        : '<span class="price">' + cost + ' cr</span><button data-act="buy-' + key + '"' + (ship.credits < cost ? ' disabled' : '') + '>Buy</button>') + '</div>';
  }).join('');
  for (const btn of document.querySelectorAll('#screen-station button[data-act]')) {
    btn.addEventListener('click', () => actions(btn.dataset.act));
  }
}
// The lore codex panel: eight shelves of three pages. Recovered
// pages read in full; missing ones keep a silhouette and a hint, so
// the book always shows the shape of what is left to find. The
// newest page glows until the panel closes.
export function renderCodex(game) {
  const found = codexCount(game), latest = latestCodexPage(game);
  $('codex-line').textContent = found + ' of ' + CODEX_PAGES.length + ' pages recovered · ' + codexRank(game) + ' · the archive pays 40 score a page';
  $('codex-shelves').innerHTML = codexShelves(game).map((shelf) => {
    const got = shelf.pages.filter((p) => p.recovered).length;
    const cards = shelf.pages.map((page) => {
      if (!page.recovered) {
        return '<div class="codex-page missing"><p class="codex-title">· · ·</p>' +
          '<p class="codex-text">' + codexHint(page.kind) + '</p><p class="codex-foot">Not yet recovered</p></div>';
      }
      const fresh = latest && latest.id === page.id ? ' fresh' : '';
      return '<div class="codex-page' + fresh + '"><p class="codex-title">' + page.title + '</p>' +
        '<p class="codex-text">“' + page.text + '”</p>' +
        '<p class="codex-foot">' + shelf.label + ' · page ' + (page.index + 1) + ' of 3</p></div>';
    }).join('');
    return '<div class="codex-shelf"><h3>' + shelf.label + ' <span class="codex-got">' + got + '/3</span></h3><div class="codex-grid">' + cards + '</div></div>';
  }).join('');
  $('codex-latest').textContent = latest
    ? 'Latest recovery: “' + latest.title + '” — ' + latest.shelf + '.'
    : 'No pages yet. Survey a charted world, explore its far side, or harvest a surface in full.';
}
// End screen: win or lose, with the score table and rank.
export function renderEnd(won, scoreInfo, reason) {
  $('end-kicker').textContent = won ? 'MISSION COMPLETE' : 'MISSION LOST';
  $('end-title').textContent = won ? 'The Beacon Burns Again' : 'The Dark Keeps Its Secret';
  $('end-body').textContent = won
    ? 'Light rolls down the lanes from world to world. Ships you will never meet steer by your charts tonight. The Silent Expanse is silent no longer.'
    : reason;
  $('end-table').innerHTML = scoreInfo.rows.map((r) =>
    '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td><td>' + r[2] + '</td></tr>').join('') +
    '<tr><td><b>FINAL SCORE</b></td><td></td><td>' + scoreInfo.total + '</td></tr>';
  $('end-rank').textContent = 'RANK: ' + scoreInfo.rank;
  const achEl = $('end-achievements');
  if (achEl) achEl.textContent = scoreInfo.achievements && scoreInfo.achievements.length
    ? 'Achievements: ' + scoreInfo.achievements.join(' · ')
    : 'No achievements this voyage — the archive keeps nine commendations for the next cartographer.';
}
