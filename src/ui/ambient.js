// Pure Web Audio ambient soundscapes for the late-night corner (zero downloaded audio files).
// Supports gentle rain, lakeside breeze, and a soft warm lamp hum with fade-in/out and a sleep timer.

let ctx = null;
let master = null;
let activeNodes = [];
let activeSound = null;
let volume = 0.45;
let timerMinutes = 15;
let timerEndsAt = 0;
let timerTick = null;
let onStatusChange = null;

function notify() {
  onStatusChange?.(ambientStatus());
}

function makeNoiseBuffer(audioCtx, kind) {
  const length = audioCtx.sampleRate * 3;
  const buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  if (kind === 'lamp') {
    // Warm Brownian noise for a quiet room hum.
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.025 * white) / 1.025;
      data[i] = last * 2.6;
    }
  } else {
    // Pink-ish noise (Paul Kellet's filter) for soft rain and breeze.
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.05;
      b6 = white * 0.115926;
    }
  }
  return buffer;
}

function tearDownNodes(fadeSeconds = 0.8) {
  if (!ctx || !master) {
    activeNodes = [];
    return;
  }
  const now = ctx.currentTime;
  const oldNodes = activeNodes;
  const oldMaster = master;
  activeNodes = [];
  master = null;
  try {
    oldMaster.gain.cancelScheduledValues(now);
    oldMaster.gain.setValueAtTime(Math.max(0.0001, oldMaster.gain.value), now);
    oldMaster.gain.exponentialRampToValueAtTime(0.0001, now + fadeSeconds);
  } catch { /* ignore scheduling edge cases */ }
  setTimeout(() => {
    for (const node of oldNodes) {
      try { node.stop?.(); } catch { /* already stopped */ }
      try { node.disconnect?.(); } catch { /* ignore */ }
    }
    try { oldMaster.disconnect(); } catch { /* ignore */ }
  }, Math.round(fadeSeconds * 1000) + 120);
}

function clearSleepTimer() {
  if (timerTick) { clearInterval(timerTick); timerTick = null; }
  timerEndsAt = 0;
}

function armSleepTimer() {
  clearSleepTimer();
  if (!activeSound || !timerMinutes) return;
  timerEndsAt = Date.now() + timerMinutes * 60000;
  timerTick = setInterval(() => {
    const left = timerEndsAt - Date.now();
    if (left <= 0) {
      stopAmbient({ fadeSeconds: 4 });
      return;
    }
    notify();
  }, 1000);
}

export function setAmbientListener(fn) {
  onStatusChange = fn;
}

export function ambientStatus() {
  const remainingSeconds = activeSound && timerEndsAt ? Math.max(0, Math.ceil((timerEndsAt - Date.now()) / 1000)) : 0;
  return { kind: activeSound, volume, timerMinutes, remainingSeconds };
}

export function setAmbientVolume(next) {
  volume = Math.min(1, Math.max(0.05, Number(next) || 0.45));
  if (ctx && master && activeSound) {
    const now = ctx.currentTime;
    const peak = activeSound === 'lamp' ? 0.34 : activeSound === 'breeze' ? 0.42 : 0.38;
    master.gain.cancelScheduledValues(now);
    master.gain.setTargetAtTime(peak * volume, now, 0.12);
  }
  notify();
}

export function setAmbientTimer(minutes) {
  timerMinutes = [0, 15, 30].includes(minutes) ? minutes : 15;
  if (activeSound) armSleepTimer();
  notify();
}

export function stopAmbient({ fadeSeconds = 1.0 } = {}) {
  clearSleepTimer();
  activeSound = null;
  tearDownNodes(fadeSeconds);
  notify();
}

export function toggleAmbient(kind) {
  if (activeSound === kind) {
    stopAmbient();
    return { ok: true, kind: null };
  }
  try {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    tearDownNodes(0.35);

    const source = ctx.createBufferSource();
    source.buffer = makeNoiseBuffer(ctx, kind);
    source.loop = true;

    const out = ctx.createGain();
    const now = ctx.currentTime;
    const peak = kind === 'lamp' ? 0.34 : kind === 'breeze' ? 0.42 : 0.38;
    out.gain.setValueAtTime(0.0001, now);
    out.gain.exponentialRampToValueAtTime(Math.max(0.001, peak * volume), now + 1.1);
    out.connect(ctx.destination);

    const nodes = [source];
    if (kind === 'rain') {
      const highpass = ctx.createBiquadFilter();
      highpass.type = 'highpass'; highpass.frequency.value = 320;
      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass'; lowpass.frequency.value = 2100;
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = 'sine'; lfo.frequency.value = 0.14;
      lfoGain.gain.value = 360;
      lfo.connect(lfoGain).connect(lowpass.frequency);
      source.connect(highpass).connect(lowpass).connect(out);
      lfo.start();
      nodes.push(highpass, lowpass, lfo, lfoGain);
    } else if (kind === 'breeze') {
      const bandpass = ctx.createBiquadFilter();
      bandpass.type = 'bandpass'; bandpass.frequency.value = 340; bandpass.Q.value = 0.85;
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = 'sine'; lfo.frequency.value = 0.09;
      lfoGain.gain.value = 150;
      lfo.connect(lfoGain).connect(bandpass.frequency);
      source.connect(bandpass).connect(out);
      lfo.start();
      nodes.push(bandpass, lfo, lfoGain);
    } else {
      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass'; lowpass.frequency.value = 180;
      const hum = ctx.createOscillator();
      const humGain = ctx.createGain();
      hum.type = 'sine'; hum.frequency.value = 110;
      humGain.gain.value = 0.018;
      source.connect(lowpass).connect(out);
      hum.connect(humGain).connect(out);
      hum.start();
      nodes.push(lowpass, hum, humGain);
    }

    source.start();
    master = out;
    activeNodes = nodes;
    activeSound = kind;
    armSleepTimer();
    notify();
    return { ok: true, kind };
  } catch {
    activeSound = null;
    notify();
    return { ok: false, kind: null };
  }
}
