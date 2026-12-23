// Synthesised sound: engine hum, countdown beeps, pickups, boosts, bumps
// and a little sunset gamelan-flavoured jingle. No audio files, no network.
let ctx = null;
let master = null;
let engineOsc = null;
let engineGain = null;
let muted = false;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
  } catch { return; }
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  engineOsc = ctx.createOscillator();
  engineOsc.type = 'sawtooth';
  engineOsc.frequency.value = 55;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 520;
  engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  engineOsc.connect(filter).connect(engineGain).connect(master);
  engineOsc.start();
}

export function setMuted(m) {
  muted = m;
  if (master) master.gain.value = m ? 0 : 0.5;
}
export const isMuted = () => muted;

// speedRatio 0..1.4 — pitch climbs with revs, gain only while racing.
export function engine(speedRatio, racing) {
  if (!ctx || !engineOsc) return;
  const t = ctx.currentTime;
  engineOsc.frequency.setTargetAtTime(52 + speedRatio * 168, t, 0.06);
  engineGain.gain.setTargetAtTime(racing ? 0.035 + speedRatio * 0.05 : 0, t, 0.12);
}

function tone(freq, dur, type = 'sine', vol = 0.22, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export const sfx = {
  countBeep: () => tone(440, 0.16, 'square', 0.16),
  goBeep: () => { tone(880, 0.5, 'square', 0.2); tone(1320, 0.5, 'sine', 0.12); },
  pickup: () => { tone(660, 0.1, 'triangle', 0.24); tone(990, 0.14, 'triangle', 0.24, null, 0.07); },
  boost: () => tone(220, 0.55, 'sawtooth', 0.18, 880),
  shield: () => { tone(520, 0.3, 'sine', 0.2, 780); tone(1040, 0.3, 'sine', 0.1, null, 0.05); },
  drop: () => tone(300, 0.18, 'triangle', 0.2, 140),
  bump: () => tone(90, 0.22, 'square', 0.28, 55),
  spin: () => tone(700, 0.6, 'triangle', 0.22, 160),
  lap: () => { tone(784, 0.14, 'triangle', 0.22); tone(1046, 0.2, 'triangle', 0.22, null, 0.12); },
  finalLap: () => [659, 784, 1046].forEach((f, i) => tone(f, 0.18, 'triangle', 0.24, null, i * 0.11)),
  finish: () => [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.34, 'triangle', 0.24, null, i * 0.14)),
  click: () => tone(700, 0.06, 'triangle', 0.15),
};
