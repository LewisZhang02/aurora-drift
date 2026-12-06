// audio.js — every sound synthesized live with WebAudio: engine
// hum, scan pings, discovery chimes, cannon zaps, a codex bell and
// a slow ambient pad. No audio files, no network; if the browser
// refuses an AudioContext the game simply flies silent.

let ctx = null, master = null, engineOsc = null, engineGain = null, enabled = true;
export function initAudio() {
  if (ctx) return;
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
    startPad(); startEngine();
  } catch (e) { ctx = null; }
}
export function setAudioEnabled(on) {
  enabled = on;
  if (master) master.gain.value = on ? 0.5 : 0;
}
export function audioEnabled() { return enabled; }
// The bed: three detuned triangles under a filter breathing on a
// fourteen-second LFO — deep space, calm, never quite still.
function startPad() {
  const gain = ctx.createGain(); gain.gain.value = 0.05;
  const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 420;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
  const lfoGain = ctx.createGain(); lfoGain.gain.value = 180;
  lfo.connect(lfoGain); lfoGain.connect(filter.frequency);
  for (const f of [55, 82.4, 110.3]) {
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
    o.connect(filter); o.start();
  }
  filter.connect(gain); gain.connect(master); lfo.start();
}
// The engine: a low sawtooth through a muffling filter. Pitch and
// volume follow thrust, so boost is something you hear coming.
function startEngine() {
  engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth'; engineOsc.frequency.value = 42;
  const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 240;
  engineGain = ctx.createGain(); engineGain.gain.value = 0;
  engineOsc.connect(filter); filter.connect(engineGain); engineGain.connect(master); engineOsc.start();
}
// Called every frame with thrust level 0..1 (boost pushes higher).
export function setEngineLevel(level) {
  if (!ctx || !engineGain) return;
  const t = ctx.currentTime;
  engineGain.gain.setTargetAtTime(level * 0.07, t, 0.08);
  engineOsc.frequency.setTargetAtTime(42 + level * 46, t, 0.08);
}
// One enveloped tone, optionally sliding. The whole effects
// vocabulary is built from these.
function blip(freq, dur, type, vol, slideTo) {
  if (!ctx || !enabled) return;
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
  o.type = type || 'sine';
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(vol || 0.16, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
}
function chord(notes, stepMs, type, vol) {
  notes.forEach((f, i) => setTimeout(() => blip(f, 0.32, type, vol), i * stepMs));
}
export function sfx(name) {
  if (!ctx || !enabled) return;
  if (ctx.state === 'suspended') ctx.resume();
  switch (name) {
    case 'scan': blip(880, 0.22, 'sine', 0.1, 1320); break;
    case 'charted': chord([660, 880, 1320], 90, 'sine', 0.17); break;
    case 'pickup': blip(520, 0.12, 'triangle', 0.16, 780); break;
    case 'credits': chord([1046, 1568], 70, 'square', 0.07); break;
    case 'fire': blip(1400, 0.12, 'sawtooth', 0.09, 240); break;
    case 'hit': blip(180, 0.16, 'square', 0.14, 90); break;
    case 'explosion':
      blip(120, 0.5, 'sawtooth', 0.2, 40);
      setTimeout(() => blip(70, 0.5, 'triangle', 0.18, 35), 40);
      break;
    case 'alarm': chord([440, 440], 170, 'square', 0.1); break;
    case 'dock': chord([392, 523], 120, 'sine', 0.14); break;
    case 'upgrade': chord([523, 659, 784], 80, 'triangle', 0.15); break;
    case 'key': chord([784, 1046, 1568], 110, 'sine', 0.17); break;
    // A codex page: low bell, its fifth, then a long shimmer.
    case 'lore':
      blip(392, 0.5, 'sine', 0.16);
      setTimeout(() => blip(587, 0.6, 'sine', 0.13), 140);
      setTimeout(() => blip(1174, 0.8, 'sine', 0.08), 300);
      break;
    case 'win': chord([523, 659, 784, 1046, 1318], 130, 'triangle', 0.17); break;
    case 'lose': blip(330, 0.5, 'triangle', 0.16, 110); break;
    case 'click': blip(700, 0.06, 'sine', 0.08); break;
  }
}
