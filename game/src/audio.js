// All sound is synthesized with WebAudio: thuds, clacks, snaps, chimes.
// No audio files, no network. Everything is guarded: if the browser has no
// audio (headless screenshots), every call is a silent no-op.

let context = null;
let muted = false;

export function setMuted(value) { muted = value; }

function audioContext() {
  if (context) return context;
  try {
    const Ctor = window.AudioContext ?? window.webkitAudioContext;
    if (!Ctor) return null;
    context = new Ctor();
  } catch {
    return null;
  }
  return context;
}

/** Unlock audio on the first user gesture; safe to call any time. */
export function unlockAudio() {
  const ctx = audioContext();
  if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
}

function tone(freq, dur, type, gain, slideTo = null) {
  if (muted) return;
  const ctx = audioContext();
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), ctx.currentTime + dur);
    amp.gain.setValueAtTime(gain, ctx.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    osc.connect(amp).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur + 0.02);
  } catch {
    // Audio is decoration; a failure never breaks the game.
  }
}

function noiseBurst(dur, gain, lowFreq) {
  if (muted) return;
  const ctx = audioContext();
  if (!ctx) return;
  try {
    const len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowFreq;
    const amp = ctx.createGain();
    amp.gain.value = gain;
    source.connect(filter).connect(amp).connect(ctx.destination);
    source.start();
  } catch {
    // See above.
  }
}

/** A collision thud, scaled by impact strength 0..1. */
export function playImpact(strength) {
  if (strength < 0.15) return;
  tone(90 + strength * 60, 0.12, 'sine', 0.25 * strength, 45);
  noiseBurst(0.07, 0.12 * strength, 900);
}

/** A weld snapping under too much force. */
export function playSnap() {
  noiseBurst(0.09, 0.3, 2400);
  tone(320, 0.08, 'square', 0.08, 90);
}

/** The win chime: three rising notes. */
export function playWin() {
  tone(523, 0.16, 'triangle', 0.22);
  setTimeout(() => tone(659, 0.16, 'triangle', 0.22), 120);
  setTimeout(() => tone(784, 0.3, 'triangle', 0.26), 240);
}

/** A UI click. */
export function playClick() {
  tone(660, 0.05, 'square', 0.06);
}

/** A soft pop when a part is placed. */
export function playPlace() {
  tone(440, 0.07, 'triangle', 0.12, 620);
}
