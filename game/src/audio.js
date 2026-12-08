// Every sound is synthesised with WebAudio: a kick thump, a referee whistle,
// a goal cheer and a click. No audio files, no network.
export function createAudio() {
  let context = null;
  let crowdGain = null;
  let crowdNodes = null;

  function ensure() {
    if (context) return context;
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      context = new Ctor();
      crowdGain = context.createGain();
      crowdGain.gain.value = 0.0;
      crowdGain.connect(context.destination);
      const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      const source = context.createBufferSource();
      source.buffer = buffer; source.loop = true;
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass'; filter.frequency.value = 900; filter.Q.value = 0.4;
      source.connect(filter); filter.connect(crowdGain);
      source.start();
      crowdNodes = { source, filter };
    } catch {
      context = null;
    }
    return context;
  }

  function tone(freq, dur, type, vol, slideTo) {
    const ctx = ensure();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(gain); gain.connect(ctx.destination);
    osc.start(); osc.stop(ctx.currentTime + dur);
  }

  function setCrowd(level) {
    if (!ensure() || !crowdGain) return;
    const target = 0.015 + level * 0.05;
    crowdGain.gain.setTargetAtTime(target, context.currentTime, 0.4);
  }

  return {
    unlock() { ensure(); },
    kick() { tone(150, 0.09, 'sine', 0.5, 60); },
    whistle(long) {
      tone(2350, long ? 0.5 : 0.16, 'square', 0.12);
      if (long) setTimeout(() => tone(2350, 0.5, 'square', 0.12), 620);
    },
    cheer() {
      const ctx = ensure();
      if (!ctx || !crowdGain) return;
      crowdGain.gain.setTargetAtTime(0.22, ctx.currentTime, 0.05);
      setTimeout(() => crowdGain.gain.setTargetAtTime(0.03, ctx.currentTime, 1.2), 1800);
      tone(520, 0.5, 'sine', 0.2, 780);
      setTimeout(() => tone(660, 0.4, 'sine', 0.18, 880), 120);
    },
    click() { tone(880, 0.05, 'triangle', 0.15); },
    setCrowd,
  };
}
