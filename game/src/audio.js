// audio.js — tiny WebAudio sounds made in code, no audio files:
// an engine hum that rises with speed, countdown beeps, a finish
// arpeggio and a soft scrape when the car slides. Everything is guarded
// so a browser without audio, or a muted game, never breaks the race.
export function makeAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let muted = false;
  let skidNode = null;
  let skidGain = null;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
      engineOsc.start();
      // Skid: a looped noise buffer through a bandpass, gain by slide.
      const len = ctx.sampleRate * 0.5;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      skidNode = ctx.createBufferSource();
      skidNode.buffer = buf;
      skidNode.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1400;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skidNode.connect(bp).connect(skidGain).connect(ctx.destination);
      skidNode.start();
    } catch {
      ctx = null;
      return false;
    }
    return true;
  }

  function beep(freq, when, dur, vol) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, ctx.currentTime + when);
    g.gain.linearRampToValueAtTime(vol, ctx.currentTime + when + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + when + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(ctx.currentTime + when);
    osc.stop(ctx.currentTime + when + dur + 0.05);
  }

  return {
    // Call from any user gesture; browsers need one before sound plays.
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      if (skidGain) skidGain.gain.value = 0;
      return muted;
    },
    get muted() { return muted; },
    // Engine hum follows speed; call every frame while racing.
    engine(speedRatio, racing) {
      if (!ctx || muted || !racing) {
        if (engineGain) engineGain.gain.value = 0;
        if (skidGain) skidGain.gain.value = 0;
        return;
      }
      engineOsc.frequency.value = 55 + speedRatio * 165;
      engineGain.gain.value = 0.035 + speedRatio * 0.035;
    },
    skid(amount) {
      if (!ctx || muted || !skidGain) return;
      skidGain.gain.value = amount * 0.05;
    },
    countdownBeep() { ensure(); beep(660, 0, 0.14, 0.18); },
    goBeep() { ensure(); beep(990, 0, 0.35, 0.22); },
    checkpointBeep() { ensure(); beep(1180, 0, 0.09, 0.1); },
    finishFanfare() {
      ensure();
      [523, 659, 784, 1047].forEach((f, i) => beep(f, i * 0.12, 0.22, 0.16));
    },
  };
}
