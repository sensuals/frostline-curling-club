// Synthesised rink sound, no audio files: the low rumble of granite
// on pebbled ice, the clack of a takeout, broom swish while sweeping,
// and a small chime when an end is scored. Everything is WebAudio
// noise and oscillators, started on the first user gesture.

let ctx = null;
let rumbleGain = null;
let sweepGain = null;
let muted = false;

function noiseBuffer(seconds) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  const master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.9;
  master.connect(ctx.destination);
  ctx._master = master;

  // Stone rumble: looped brown-ish noise through a low filter.
  const rumbleSrc = ctx.createBufferSource();
  rumbleSrc.buffer = noiseBuffer(2);
  rumbleSrc.loop = true;
  const rumbleFilter = ctx.createBiquadFilter();
  rumbleFilter.type = 'lowpass'; rumbleFilter.frequency.value = 240;
  rumbleGain = ctx.createGain(); rumbleGain.gain.value = 0;
  rumbleSrc.connect(rumbleFilter).connect(rumbleGain).connect(master);
  rumbleSrc.start();

  // Broom swish: band-passed noise, gain follows sweeping.
  const sweepSrc = ctx.createBufferSource();
  sweepSrc.buffer = noiseBuffer(2);
  sweepSrc.loop = true;
  const sweepFilter = ctx.createBiquadFilter();
  sweepFilter.type = 'bandpass'; sweepFilter.frequency.value = 1800; sweepFilter.Q.value = 0.7;
  sweepGain = ctx.createGain(); sweepGain.gain.value = 0;
  sweepSrc.connect(sweepFilter).connect(sweepGain).connect(master);
  sweepSrc.start();
}

export function setRumble(speed) {
  if (!ctx || !rumbleGain) return;
  const target = Math.min(0.22, Math.max(0, speed / 2400));
  rumbleGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
}

export function setSweepSound(active, intensity) {
  if (!ctx || !sweepGain) return;
  sweepGain.gain.setTargetAtTime(active ? 0.05 + intensity * 0.09 : 0, ctx.currentTime, 0.05);
}

export function playClack(power) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(620 + power * 500, t);
  osc.frequency.exponentialRampToValueAtTime(180, t + 0.09);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.12 + power * 0.3, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
  osc.connect(gain).connect(ctx._master);
  osc.start(t); osc.stop(t + 0.16);
  // Granite click: a short noise burst on top.
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(0.05);
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass'; hp.frequency.value = 2400;
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(power * 0.24, t);
  ng.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
  src.connect(hp).connect(ng).connect(ctx._master);
  src.start(t);
}

export function playRelease() {
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(320, t);
  osc.frequency.exponentialRampToValueAtTime(520, t + 0.12);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.06, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
  osc.connect(gain).connect(ctx._master);
  osc.start(t); osc.stop(t + 0.18);
}

export function playScoreChime(points) {
  if (!ctx) return;
  const notes = [523, 659, 784, 1047];
  for (let i = 0; i < Math.min(points + 1, notes.length); i++) {
    const t = ctx.currentTime + i * 0.13;
    const osc = ctx.createOscillator();
    osc.type = 'sine'; osc.frequency.value = notes[i];
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.14, t + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    osc.connect(gain).connect(ctx._master);
    osc.start(t); osc.stop(t + 0.55);
  }
}

export function toggleMute() {
  muted = !muted;
  if (ctx && ctx._master) ctx._master.gain.value = muted ? 0 : 0.9;
  return muted;
}

export function isMuted() { return muted; }
