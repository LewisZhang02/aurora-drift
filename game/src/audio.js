// audio.js — original WebAudio synthesis: engine hum, scan pings, discovery
// chimes, cannon zaps and a slow ambient pad. No audio files, no network.

let ctx = null;
let master = null;
let engineOsc = null;
let engineGain = null;
let enabled = true;

export function initAudio() {
  if (ctx) return;
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    startPad();
    startEngine();
  } catch (e) {
    ctx = null; // audio is decoration; the game must run without it
  }
}

export function setAudioEnabled(on) {
  enabled = on;
  if (master) master.gain.value = on ? 0.5 : 0;
}
export function audioEnabled() { return enabled; }

function startPad() {
  // Two detuned triangles through a slow filter LFO: a calm deep-space bed.
  const gain = ctx.createGain();
  gain.gain.value = 0.05;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass'; filter.frequency.value = 420;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.07;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 180;
  lfo.connect(lfoGain); lfoGain.connect(filter.frequency);
  for (const f of [55, 82.4, 110.3]) {
    const o = ctx.createOscillator();
    o.type = 'triangle'; o.frequency.value = f;
    o.connect(filter); o.start();
  }
  filter.connect(gain); gain.connect(master);
  lfo.start();
}

function startEngine() {
  engineOsc = ctx.createOscillator();
  engineOsc.type = 'sawtooth';
  engineOsc.frequency.value = 42;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass'; filter.frequency.value = 240;
  engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  engineOsc.connect(filter); filter.connect(engineGain); engineGain.connect(master);
  engineOsc.start();
}

// Called each frame with thrust level 0..1 (boost pushes it higher).
export function setEngineLevel(level) {
  if (!ctx || !engineGain) return;
  const t = ctx.currentTime;
  engineGain.gain.setTargetAtTime(level * 0.07, t, 0.08);
  engineOsc.frequency.setTargetAtTime(42 + level * 46, t, 0.08);
}

function blip(freq, dur, type, vol, slideTo) {
  if (!ctx || !enabled) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  const t = ctx.currentTime;
  o.type = type || 'sine';
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(vol || 0.16, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(master);
  o.start(t); o.stop(t + dur + 0.02);
}

export function sfx(name) {
  if (!ctx || !enabled) return;
  if (ctx.state === 'suspended') ctx.resume();
  switch (name) {
    case 'scan': blip(880, 0.22, 'sine', 0.1, 1320); break;
    case 'charted': blip(660, 0.16, 'sine', 0.16); setTimeout(() => blip(880, 0.16, 'sine', 0.16), 90); setTimeout(() => blip(1320, 0.3, 'sine', 0.18), 180); break;
    case 'pickup': blip(520, 0.12, 'triangle', 0.16, 780); break;
    case 'credits': blip(1046, 0.1, 'square', 0.07); setTimeout(() => blip(1568, 0.14, 'square', 0.07), 70); break;
    case 'fire': blip(1400, 0.12, 'sawtooth', 0.09, 240); break;
    case 'hit': blip(180, 0.16, 'square', 0.14, 90); break;
    case 'explosion': blip(120, 0.5, 'sawtooth', 0.2, 40); setTimeout(() => blip(70, 0.5, 'triangle', 0.18, 35), 40); break;
    case 'alarm': blip(440, 0.14, 'square', 0.1); setTimeout(() => blip(440, 0.14, 'square', 0.1), 170); break;
    case 'dock': blip(392, 0.18, 'sine', 0.14); setTimeout(() => blip(523, 0.24, 'sine', 0.14), 120); break;
    case 'upgrade': blip(523, 0.12, 'triangle', 0.15); setTimeout(() => blip(659, 0.12, 'triangle', 0.15), 80); setTimeout(() => blip(784, 0.22, 'triangle', 0.16), 160); break;
    case 'key': blip(784, 0.2, 'sine', 0.17); setTimeout(() => blip(1046, 0.2, 'sine', 0.17), 110); setTimeout(() => blip(1568, 0.4, 'sine', 0.18), 220); break;
    // A codex fragment: a low bell, a fifth above, a long shimmer.
    case 'lore': blip(392, 0.5, 'sine', 0.16); setTimeout(() => blip(587, 0.6, 'sine', 0.13), 140); setTimeout(() => blip(1174, 0.8, 'sine', 0.08), 300); break;
    case 'win': [523, 659, 784, 1046, 1318].forEach((f, i) => setTimeout(() => blip(f, 0.4, 'triangle', 0.17), i * 130)); break;
    case 'lose': blip(330, 0.5, 'triangle', 0.16, 110); break;
    case 'click': blip(700, 0.06, 'sine', 0.08); break;
  }
}
