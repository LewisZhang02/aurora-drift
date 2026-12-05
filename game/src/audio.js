// audio.js — every sound in Aurora Drift is synthesized on the fly.
// A WebAudio graph holds a quiet ambient pad, an engine voice whose
// pitch follows thrust, and one-shot blips for scans, hits and chimes.
// There are no audio assets and nothing is fetched. New work gets new
// voices: a coin-bright arpeggio when a contract pays out, and a low
// bell with a shimmering tail when a lore fragment joins the codex —
// the two sounds a captain learns to listen for mid-voyage.

let audioCtx = null;
let masterGain = null;
let engineVoice = null;
let soundOn = true;

// Build the graph once, on the first user gesture that reaches us.
export function initAudio() {
  if (audioCtx !== null) return;
  try {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    audioCtx = new Ctor();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.5;
    masterGain.connect(audioCtx.destination);
    buildPad();
    buildEngine();
  } catch (err) {
    audioCtx = null; // Sound is garnish; the game runs fine muted.
  }
}

export function setAudioEnabled(on) {
  soundOn = on;
  if (masterGain) masterGain.gain.value = on ? 0.5 : 0;
}

export function audioEnabled() {
  return soundOn;
}

// Three slow triangles behind a wandering lowpass: the sound of drift.
function buildPad() {
  const padGain = audioCtx.createGain();
  padGain.gain.value = 0.05;
  const filter = audioCtx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 420;
  const lfo = audioCtx.createOscillator();
  lfo.frequency.value = 0.07;
  const lfoDepth = audioCtx.createGain();
  lfoDepth.gain.value = 180;
  lfo.connect(lfoDepth);
  lfoDepth.connect(filter.frequency);
  for (const freq of [55, 82.4, 110.3]) {
    const osc = audioCtx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    osc.connect(filter);
    osc.start();
  }
  filter.connect(padGain);
  padGain.connect(masterGain);
  lfo.start();
}

// A sawtooth kept quiet until the ship thrusts; pitch tracks the burn.
function buildEngine() {
  const osc = audioCtx.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.value = 42;
  const filter = audioCtx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 240;
  const gain = audioCtx.createGain();
  gain.gain.value = 0;
  osc.connect(filter);
  filter.connect(gain);
  gain.connect(masterGain);
  osc.start();
  engineVoice = { osc, gain };
}

// level runs 0..1 (boost pushes toward the top of the range).
export function setEngineLevel(level) {
  if (!audioCtx || !engineVoice) return;
  const now = audioCtx.currentTime;
  engineVoice.gain.gain.setTargetAtTime(level * 0.07, now, 0.08);
  engineVoice.osc.frequency.setTargetAtTime(42 + level * 46, now, 0.08);
}

// One short enveloped tone; slideTo bends the pitch across the blip.
function tone(freq, seconds, wave, volume, slideTo) {
  if (!audioCtx || !soundOn) return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = wave || 'sine';
  osc.frequency.setValueAtTime(freq, now);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + seconds);
  gain.gain.setValueAtTime(volume || 0.16, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
  osc.connect(gain);
  gain.connect(masterGain);
  osc.start(now);
  osc.stop(now + seconds + 0.02);
}

function later(fn, ms) {
  setTimeout(fn, ms);
}

// The named sound effects the rest of the game asks for.
export function sfx(name) {
  if (!audioCtx || !soundOn) return;
  if (audioCtx.state === 'suspended') audioCtx.resume();
  switch (name) {
    case 'scan':
      tone(880, 0.22, 'sine', 0.1, 1320);
      break;
    case 'charted':
      tone(660, 0.16, 'sine', 0.16);
      later(() => tone(880, 0.16, 'sine', 0.16), 90);
      later(() => tone(1320, 0.3, 'sine', 0.18), 180);
      break;
    case 'pickup':
      tone(520, 0.12, 'triangle', 0.16, 780);
      break;
    case 'credits':
      tone(1046, 0.1, 'square', 0.07);
      later(() => tone(1568, 0.14, 'square', 0.07), 70);
      break;
    case 'fire':
      tone(1400, 0.12, 'sawtooth', 0.09, 240);
      break;
    case 'hit':
      tone(180, 0.16, 'square', 0.14, 90);
      break;
    case 'explosion':
      tone(120, 0.5, 'sawtooth', 0.2, 40);
      later(() => tone(70, 0.5, 'triangle', 0.18, 35), 40);
      break;
    case 'alarm':
      tone(440, 0.14, 'square', 0.1);
      later(() => tone(440, 0.14, 'square', 0.1), 170);
      break;
    case 'dock':
      tone(392, 0.18, 'sine', 0.14);
      later(() => tone(523, 0.24, 'sine', 0.14), 120);
      break;
    case 'upgrade':
      tone(523, 0.12, 'triangle', 0.15);
      later(() => tone(659, 0.12, 'triangle', 0.15), 80);
      later(() => tone(784, 0.22, 'triangle', 0.16), 160);
      break;
    case 'contract':
      // Payday: three bright coins climbing, then a settled fourth.
      tone(880, 0.1, 'square', 0.08);
      later(() => tone(1108, 0.1, 'square', 0.08), 70);
      later(() => tone(1318, 0.12, 'square', 0.08), 140);
      later(() => tone(1760, 0.3, 'triangle', 0.14), 215);
      break;
    case 'lore':
      // A codex fragment: low bell, fifth above, long shimmer.
      tone(262, 0.55, 'sine', 0.16);
      later(() => tone(392, 0.5, 'sine', 0.12), 90);
      later(() => tone(1046, 0.7, 'sine', 0.07, 1568), 200);
      break;
    case 'warden':
      // The warden announces itself: a descending warning growl.
      tone(196, 0.3, 'sawtooth', 0.13, 98);
      later(() => tone(147, 0.35, 'sawtooth', 0.12, 73), 150);
      break;
    case 'key':
      tone(784, 0.2, 'sine', 0.17);
      later(() => tone(1046, 0.2, 'sine', 0.17), 110);
      later(() => tone(1568, 0.4, 'sine', 0.18), 220);
      break;
    case 'win':
      [523, 659, 784, 1046, 1318].forEach((freq, i) => {
        later(() => tone(freq, 0.4, 'triangle', 0.17), i * 130);
      });
      break;
    case 'lose':
      tone(330, 0.5, 'triangle', 0.16, 110);
      break;
    case 'click':
      tone(700, 0.06, 'sine', 0.08);
      break;
    default:
      break;
  }
}
