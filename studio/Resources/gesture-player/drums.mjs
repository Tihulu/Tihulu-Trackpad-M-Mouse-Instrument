export const drumKit = Object.freeze([
  {id:"kick", name:"Kick", key:"a"},
  {id:"snare", name:"Snare", key:"s"},
  {id:"hat", name:"Closed hi-hat", key:"d"},
  {id:"openHat", name:"Open hi-hat", key:"f"},
  {id:"highTom", name:"High tom", key:"g"},
  {id:"midTom", name:"Mid tom", key:"h"},
  {id:"lowTom", name:"Low tom", key:"j"},
  {id:"crash", name:"Crash", key:"k"}
]);

/** A strike needs a quiet interval and a fresh acceleration crossing. */
export class AirDrumGesture {
  constructor(threshold = 8) { this.configure(threshold); }

  configure(threshold) {
    if (![6,8,11].includes(threshold)) throw Error("Choose a supported strike sensitivity.");
    this.threshold = threshold;
    this.reset();
  }

  reset() {
    this.quietSince = null;
    this.lastSample = null;
    this.lastStrike = -Infinity;
    this.ready = false;
  }

  sample(acceleration, now) {
    const axes = acceleration && [acceleration.x, acceleration.y, acceleration.z];
    if (!Number.isFinite(now) || now < 0 || !axes ||
        !axes.every(value => Number.isFinite(value) && Math.abs(value) <= 100)) {
      this.reset();
      return {state:"invalid"};
    }
    if (this.lastSample !== null && (now < this.lastSample || now - this.lastSample > 400)) this.reset();
    this.lastSample = now;
    const magnitude = Math.hypot(...axes);
    if (magnitude <= 3) {
      this.quietSince ??= now;
      if (now - this.quietSince >= 70 && now - this.lastStrike >= 130) this.ready = true;
      return {state:this.ready ? "ready" : "waiting"};
    }
    this.quietSince = null;
    if (!this.ready || magnitude < this.threshold) return {state:this.ready ? "ready" : "waiting"};
    this.ready = false;
    this.lastStrike = now;
    return {state:"hit", velocity:Math.min(1, .45 + (magnitude - this.threshold) / 22)};
  }
}

/** Bounded local percussion. Every voice ends independently of input delivery. */
export function createDrumSynth(audioFactory = () => new (globalThis.AudioContext || globalThis.webkitAudioContext)()) {
  const context = audioFactory();
  const master = context.createGain();
  master.gain.value = .32;
  master.connect(context.destination);
  const noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i=0; i<samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const voices = new Set();
  let closed = false;

  function release(voice) {
    if (!voices.delete(voice)) return;
    voice.source.onended = null;
    try { voice.source.stop(); } catch {}
    voice.source.disconnect();
    voice.filter?.disconnect();
    voice.gain.disconnect();
  }

  function sound(id, velocity, {frequency=0, end=frequency, duration=.2, cutoff=1000, noisy=false} = {}) {
    while (voices.size >= 24) release(voices.values().next().value);
    const source = noisy ? context.createBufferSource() : context.createOscillator();
    const gain = context.createGain(), now = context.currentTime;
    let filter;
    if (noisy) {
      source.buffer = noise;
      filter = context.createBiquadFilter();
      filter.type = "highpass";
      filter.frequency.value = cutoff;
      source.connect(filter);
      filter.connect(gain);
    } else {
      source.type = "sine";
      source.frequency.setValueAtTime(frequency, now);
      source.frequency.exponentialRampToValueAtTime(end, now + duration);
      source.connect(gain);
    }
    gain.gain.setValueAtTime(Math.max(.001, velocity), now);
    gain.gain.exponentialRampToValueAtTime(.001, now + duration);
    gain.connect(master);
    const voice = {id, source, filter, gain};
    voices.add(voice);
    source.onended = () => release(voice);
    source.start(now);
    source.stop(now + duration + .01);
  }

  function hit(id, velocity = .8) {
    if (closed) throw Error("Enable sound to play again.");
    if (context.state !== "running") throw Error("Audio paused. Tap Enable sound to resume.");
    if ((!drumKit.some(drum => drum.id === id) && !["rim","clap","ride","cowbell"].includes(id)) || !Number.isFinite(velocity) || velocity < 0 || velocity > 1)
      throw Error("Invalid drum hit.");
    if (id === "hat" || id === "openHat") {
      for (const voice of voices) if (voice.id === "openHat") release(voice);
      sound(id, velocity * .6, {noisy:true, cutoff:6500, duration:id === "hat" ? .075 : .42});
    } else if (id === "kick") {
      sound(id, velocity, {frequency:150, end:42, duration:.3});
    } else if (id === "snare") {
      sound(id, velocity * .7, {noisy:true, cutoff:1400, duration:.18});
      sound(id, velocity * .35, {frequency:180, end:95, duration:.12});
    } else if (id === "clap") {
      sound(id,velocity*.7,{noisy:true,cutoff:1000,duration:.10});
      sound(id,velocity*.25,{noisy:true,cutoff:2200,duration:.18});
    } else if (id === "rim") {
      sound(id,velocity*.55,{frequency:840,end:490,duration:.045});
      sound(id,velocity*.3,{noisy:true,cutoff:1800,duration:.025});
    } else if (id === "ride") {
      sound(id,velocity*.32,{frequency:1070,end:1040,duration:.3});
      sound(id,velocity*.28,{noisy:true,cutoff:4200,duration:.45});
    } else if (id === "cowbell") {
      sound(id,velocity*.5,{frequency:540,end:525,duration:.16});
      sound(id,velocity*.32,{frequency:800,end:780,duration:.13});
    } else if (id === "crash") {
      sound(id, velocity * .55, {noisy:true, cutoff:2500, duration:.8});
    } else {
      const frequency = {highTom:210, midTom:150, lowTom:105}[id];
      sound(id, velocity, {frequency, end:frequency * .55, duration:.27});
    }
  }

  return {
    hit,
    get state() { return context.state; },
    async resume() {
      if (closed) throw Error("Enable sound to play again.");
      if (context.state !== "running") await context.resume();
      if (closed) return false;
      if (context.state !== "running") throw Error("Allow audio playback, then enable sound again.");
      return true;
    },
    silence() { for (const voice of voices) release(voice); },
    async close() {
      if (closed) return;
      closed = true;
      for (const voice of voices) release(voice);
      master.disconnect();
      if (context.state !== "closed") await context.close();
    }
  };
}
