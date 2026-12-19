// Procedural sound, no audio files: a puttering engine whose pitch follows the
// throttle, wind that rises with speed, a chime for each ring, a thud for the
// ground. Starts on the first user gesture, as browsers require.
export function makeAudio() {
  let ctx = null, engine = null, engineGain = null, wind = null, windGain = null, muted = false;

  function start() {
    if (ctx) { ctx.resume(); return; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch { return; }
    engine = ctx.createOscillator();
    engine.type = 'sawtooth';
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0.0;
    engine.connect(engineFilter).connect(engineGain).connect(ctx.destination);
    engine.start();

    const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    wind = ctx.createBufferSource();
    wind.buffer = noise;
    wind.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 900;
    windGain = ctx.createGain();
    windGain.gain.value = 0.0;
    wind.connect(windFilter).connect(windGain).connect(ctx.destination);
    wind.start();
  }

  function blip(freq, at, dur, gain = 0.12) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, ctx.currentTime + at);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(ctx.currentTime + at);
    osc.stop(ctx.currentTime + at + dur + 0.05);
  }

  return {
    start,
    toggleMute() { muted = !muted; if (engineGain) engineGain.gain.value = 0; if (windGain) windGain.gain.value = 0; return muted; },
    update(f) {
      if (!ctx || muted) return;
      const flying = f.mode === 'flying';
      engine.frequency.setTargetAtTime(52 + f.throttle * 74, ctx.currentTime, 0.08);
      engineGain.gain.setTargetAtTime(flying ? 0.035 + f.throttle * 0.05 : 0.0, ctx.currentTime, 0.12);
      windGain.gain.setTargetAtTime(flying ? Math.min(0.07, f.speed * 0.0008) : 0.0, ctx.currentTime, 0.2);
    },
    ring() { blip(880, 0, 0.35); blip(1318, 0.1, 0.45); },
    thud() { blip(72, 0, 0.4, 0.22); },
    fanfare() { [523, 659, 784, 1046].forEach((n, i) => blip(n, i * 0.14, 0.5)); },
  };
}
