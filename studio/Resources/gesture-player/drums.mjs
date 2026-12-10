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

/**
 * A quiet baseline starts a session. Flowing strokes then alternate a measured
 * return along the first strike's axis and a fresh forward threshold crossing.
 * The return itself never sounds; changing grip still needs a quiet baseline.
 */
export class AirDrumGesture {
  constructor(threshold = 8, options = {}) { this.configure(threshold, options); }

  configure(threshold, {response = this.response ?? "rebound"} = {}) {
    if (![6,8,11].includes(threshold)) throw Error("Choose a supported strike sensitivity.");
    if (!["rebound","quiet"].includes(response)) throw Error("Choose a supported strike response.");
    this.threshold = threshold;
    this.response = response;
    this.reset();
  }

  reset() {
    this.quietSince = null;
    this.lastSample = null;
    this.lastStrike = -Infinity;
    this.ready = false;
    this.phase = "arming";
    this.axis = null;
    this.previousProjection = null;
    this.returnStart = null;
    this.returnLast = null;
    this.returnImpulse = 0;
    this.returnConfirmed = false;
  }

  sample(acceleration, now) {
    const axes = acceleration && [acceleration.x, acceleration.y, acceleration.z];
    if (!Number.isFinite(now) || now < 0 || !axes ||
        !axes.every(value => Number.isFinite(value) && Math.abs(value) <= 100)) {
      this.reset();
      return {state:"invalid",phase:this.phase};
    }
    if (this.lastSample !== null && (now < this.lastSample || now - this.lastSample > 400)) this.reset();
    // Replayed samples cannot supply the second observation of a return stroke.
    if (now === this.lastSample) return {state:this.ready ? "ready" : "waiting",phase:this.phase};
    this.lastSample = now;
    const magnitude = Math.hypot(...axes);
    if (magnitude <= 3) {
      this.quietSince ??= now;
      if (now - this.quietSince >= 70 && now - this.lastStrike >= 130) {
        this.ready = true;
        this.phase = "ready";
        // A settled phone can choose a new strike direction without inheriting
        // the previous grip, rebound or momentum.
        this.axis = null;
        this.returnConfirmed = false;
      }
    } else this.quietSince = null;
    if (this.ready) {
      if (magnitude >= this.threshold) return this.strike(axes, magnitude, now);
      return {state:"ready",phase:"ready"};
    }

    if (this.response !== "rebound" || !this.axis) return {state:"waiting",phase:this.phase};
    // A long pause or turning the phone cannot reuse an old stroke axis. The
    // sample delivery watchdog remains independent of this gesture deadline.
    if (now - this.lastStrike > 650) {
      this.axis = null;
      this.phase = "arming";
      return {state:"waiting",phase:this.phase};
    }
    const projection = axes.reduce((sum, value, i) => sum + value * this.axis[i], 0);
    const previous = this.previousProjection;
    this.previousProjection = projection;
    const aligned = Math.abs(projection) >= magnitude * .72;
    const returning = aligned && projection <= -Math.max(2.4, this.threshold * .30);
    if (returning) {
      // Require actual reverse travel evidence across fresh samples, not one
      // noisy sign flip or the negative half of a very short vibration.
      if (this.returnLast === null || now - this.returnLast > 90) {
        this.returnStart = now;
        this.returnImpulse = 0;
        this.returnConfirmed = false;
      } else {
        this.returnImpulse += -projection * Math.min(45, now - this.returnLast) / 1000;
      }
      this.returnLast = now;
      if (now - this.returnStart >= 12 && this.returnImpulse >= this.threshold * .009) {
        this.returnConfirmed = true;
        this.phase = "rebound";
      }
    } else if (magnitude >= this.threshold && !aligned) {
      // Strong sideways movement invalidates this return rather than priming a
      // hit when the player next changes direction.
      this.returnStart = this.returnLast = null;
      this.returnImpulse = 0;
      this.returnConfirmed = false;
      this.phase = "strike";
    }
    if (this.returnLast !== null && now - this.returnLast > 180) {
      this.returnStart = this.returnLast = null;
      this.returnImpulse = 0;
      this.returnConfirmed = false;
      this.phase = "strike";
    }
    const crossing = aligned && projection >= this.threshold && previous < this.threshold;
    if (crossing && this.returnConfirmed) {
      // Consume a crossing even when it is too early: a sustained acceleration
      // must not become a delayed hit when the minimum interval elapses.
      const deliberate = now - this.lastStrike >= 75 && now - this.returnStart >= 24;
      this.returnStart = this.returnLast = null;
      this.returnImpulse = 0;
      this.returnConfirmed = false;
      this.phase = "strike";
      if (deliberate) return this.strike(axes, magnitude, now);
    }
    return {state:"waiting",phase:this.phase};
  }

  strike(axes, magnitude, now) {
    this.ready = false;
    this.lastStrike = now;
    this.phase = "strike";
    this.axis = axes.map(value => value / magnitude);
    this.previousProjection = magnitude;
    this.returnStart = this.returnLast = null;
    this.returnImpulse = 0;
    this.returnConfirmed = false;
    return {state:"hit",phase:this.phase,velocity:Math.min(1, .45 + (magnitude - this.threshold) / 22)};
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
