import {DRUMS} from './drum-kits.js';
/* TIHULU SoundEngine. Self-contained Web Audio drums and a small polyphonic synth. */
const clamp = (value, min, max) => Math.min(max, Math.max(min, Number(value) || 0));
const drumIds = new Set(DRUMS.map(drum => drum.id));
function kit(pitch, decay, noise, tone, accents = {}) {
  return {pitch, decay, noise, tone, kickTail:1, beater:1, snareCutoff:10500,
    snareRing:0, hatLength:1, clapSpacing:.012, rimRing:0, ...accents};
}
const KITS = {
  studio: kit(1,1,1,1),
  electronic: kit(.91,1.22,.82,1.16),
  lofi: kit(.86,.75,1.15,.85,{snareCutoff:5500}),
  jazz: kit(1.16,1.3,.72,1.14),
  funk: kit(1.09,.69,.96,1.22),
  rock: kit(.96,1.16,1.1,1.04,{kickTail:.79, beater:1.75, snareRing:.22, hatLength:1.12}),
  house: kit(.90,.91,.85,1.10,{kickTail:1.43, beater:1.26, clapSpacing:.016, hatLength:1.28}),
  hiphop: kit(.77,.90,.77,1.22,{kickTail:1.92, beater:.65, snareCutoff:6300, hatLength:.62, clapSpacing:.009}),
  reggae: kit(1.14,.86,.61,1.18,{kickTail:1.18, beater:.58, snareRing:.28, rimRing:.46}),
  latin: kit(1.07,.83,.80,1.19,{kickTail:.86, hatLength:.85, rimRing:.19}),
  hand: kit(.98,1.0,.64,1.12,{kickTail:.75, beater:.53, snareCutoff:7600}),
  anatolian: kit(1.10,1.15,.84,1.16,{kickTail:.92, beater:1.37, rimRing:.31})
};

// The frequencies describe drumhead modes, not MIDI pitches. All sources are
// generated locally and retire with the same bounded voice as the pad hit.
const SKINS = {
  bongohigh: {hz:398, decay:.20, bend:1.19, partial:1.60, edge:.18, slap:.24},
  bongolow:  {hz:254, decay:.31, bend:1.15, partial:1.57, edge:.20, slap:.16},
  congaopen: {hz:225, decay:.42, bend:1.12, partial:1.44, edge:.27, slap:.15},
  congalow:  {hz:151, decay:.50, bend:1.08, partial:1.52, edge:.19, slap:.09},
  darbukadum:{hz:104, decay:.54, bend:1.27, partial:2.14, edge:.19, slap:.10},
  darbukatek:{hz:355, decay:.20, bend:1.29, partial:2.60, edge:.43, slap:.62},
  darbukaka: {hz:490, decay:.12, bend:1.14, partial:2.25, edge:.33, slap:.50}
};
const freshControls = () => ({ pitch: 0, modulation: 0, expression: 1, volume: 1, brightness: .82, reverb: .08, sustain: false });
const NOTE_VOICES = {
  keys: {attack:.012, decay:.24, level:.24, sustain:.62, release:.2, waves:[['triangle',1,1],['sine',2,.18]]},
  bass: {attack:.004, decay:.13, level:.29, sustain:.68, release:.075, waves:[['sawtooth',1,.54],['sine',1,.85]],
    filter:{open:9, close:3.5, min:155, max:3200, q:.95}},
  synth: {attack:.009, decay:.18, level:.24, sustain:.73, release:.13, waves:[['sawtooth',.9983,.58],['triangle',1.0021,.57],['sine',2,.14]],
    filter:{open:14, close:7.5, min:850, max:9200, q:.7}},
};

export class SoundEngine {
  constructor(options = {}) {
    this.context = null;
    this.lastError = '';
    this._Context = options.AudioContext || null;
    this._masterVolume = .72;
    this._starting = null;
    this._voices = new Set();
    this._players = Array.from({ length: 4 }, () => ({
      kit: 'studio', volume: .8, controls: freshControls(), voices: new Set(), keys: new Map(), sustained: new Set(), hats: new Set()
    }));
  }

  get ready() { return this.context?.state === 'running'; }
  get activeVoiceCount() { return this._voices.size; }

  async start() {
    if (this._starting) return this._starting;
    this._starting = (async () => {
      try {
        if (!this.context || this.context.state === 'closed') {
          const Context = this._Context || globalThis.AudioContext || globalThis.webkitAudioContext;
          if (!Context) throw new Error('Web Audio is not available in this browser.');
          this.context = new Context({ latencyHint: 'interactive' });
          this._buildGraph();
        }
        if (this.context.state !== 'running') await this.context.resume();
        this.lastError = this.ready ? '' : 'Audio is suspended. Press Start audio to try again.';
        return this.ready;
      } catch (error) {
        this.lastError = error?.message || 'Audio could not start.';
        return false;
      }
    })();
    try { return await this._starting; }
    finally { this._starting = null; }
  }

  _buildGraph() {
    const ctx = this.context;
    this._masterInput = ctx.createGain();
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -12;
    limiter.knee.value = 12;
    limiter.ratio.value = 7;
    limiter.attack.value = .002;
    limiter.release.value = .12;
    this._masterGain = ctx.createGain();
    this._masterGain.gain.value = this._masterVolume;
    this._masterInput.connect(limiter);
    limiter.connect(this._masterGain);
    this._masterGain.connect(ctx.destination);
    this._analyser = ctx.createAnalyser();
    this._analyser.fftSize = 256;
    this._masterGain.connect(this._analyser);
    this._meterData = new Uint8Array(this._analyser.fftSize);
    this._noiseBuffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 2.5), ctx.sampleRate);
    const noise = this._noiseBuffer.getChannelData(0);
    for (let i = 0; i < noise.length; i++) noise[i] = Math.random() * 2 - 1;
    const impulse = ctx.createBuffer(2, Math.ceil(ctx.sampleRate * .72), ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const samples = impulse.getChannelData(ch);
      for (let i = 0; i < samples.length; i++) samples[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / samples.length, 3.2) * .55;
    }
    for (const player of this._players) {
      player.input = ctx.createGain();
      player.filter = ctx.createBiquadFilter();
      player.filter.type = 'lowpass';
      player.filter.Q.value = .5;
      player.dry = ctx.createGain();
      player.wet = ctx.createGain();
      player.reverb = ctx.createConvolver();
      player.reverb.buffer = impulse;
      player.input.connect(player.filter);
      player.filter.connect(player.dry);
      player.dry.connect(this._masterInput);
      player.filter.connect(player.reverb);
      player.reverb.connect(player.wet);
      player.wet.connect(this._masterInput);
      player.lfo = ctx.createOscillator();
      player.lfo.type = 'sine';
      player.lfo.frequency.value = 5.2;
      player.vibrato = ctx.createGain();
      player.lfo.connect(player.vibrato);
      player.lfo.start();
      this._updateBus(player, true);
    }
  }

  getLevel() {
    if (!this.ready || !this._analyser) return 0;
    this._analyser.getByteTimeDomainData(this._meterData);
    let peak = 0;
    for (const value of this._meterData) peak = Math.max(peak, Math.abs(value - 128) / 128);
    return Math.min(1, peak);
  }

  _smooth(param, value, immediate = false, time = this.context?.currentTime || 0) {
    if (!param) return;
    if (immediate) param.setValueAtTime(value, time);
    else param.setTargetAtTime(value, time, .018);
  }

  _updateBus(player, immediate = false) {
    if (!player.input) return;
    const c = player.controls;
    const level = player.volume * c.expression * c.volume;
    this._smooth(player.dry.gain, level, immediate);
    this._smooth(player.wet.gain, level * c.reverb * .6, immediate);
    const kitCutoff = player.kit === 'lofi' ? 7200 : 16000;
    this._smooth(player.filter.frequency, 180 * Math.pow(kitCutoff / 180, c.brightness), immediate);
    this._smooth(player.vibrato.gain, c.modulation * 45, immediate);
  }

  setMaster(value) {
    this._masterVolume = clamp(value, 0, 1);
    this._smooth(this._masterGain?.gain, this._masterVolume);
  }

  setPlayerVolume(index, value) {
    const player = this._players[index];
    if (!player) return;
    player.volume = clamp(value, 0, 1);
    this._updateBus(player);
  }

  setKit(index, kit) {
    const player = this._players[index];
    if (!player || !Object.hasOwn(KITS, kit)) return;
    player.kit = kit;
    this._updateBus(player);
  }

  setControl(index, action, value) {
    const player = this._players[index];
    if (!player || !Object.hasOwn(player.controls, action)) return;
    if (action === 'sustain') {
      player.controls.sustain = Boolean(value);
      if (!value) {
        for (const voice of [...player.sustained]) this._release(voice, .18);
        player.sustained.clear();
      }
      return;
    }
    player.controls[action] = clamp(value, action === 'pitch' ? -1 : 0, 1);
    if (action === 'pitch' && this.context) {
      for (const voice of player.voices) {
        if (voice.kind !== 'note') continue;
        for (const osc of voice.pitched) this._smooth(osc.detune, player.controls.pitch * 200);
      }
    } else this._updateBus(player);
  }

  _makeRoom(voices, index, kind) {
    // Preserve held and pedalled notes while a release envelope or drum can be reclaimed.
    // Among equal-priority notes, steal from the requesting player first, oldest first.
    let candidate = null;
    let best = kind === 'note' ? Infinity : 2;
    for (const voice of voices) {
      let priority = 1;
      if (voice.releasing) priority = 0;
      else if (voice.kind === 'note') {
        priority = this._players[voice.player].sustained.has(voice) ? 2 : 4;
        if (voice.player !== index) priority++;
      }
      if (priority >= best) continue;
      candidate = voice;
      best = priority;
      if (best === 0) break;
    }
    if (!candidate) return false;
    this._dispose(candidate);
    return true;
  }

  _voice(index, kind, key = null, note = null) {
    const player = this._players[index];
    if (player?.voices.size >= 48 && !this._makeRoom(player.voices, index, kind)) return null;
    if (this._voices.size >= 160 && !this._makeRoom(this._voices, index, kind)) return null;
    const gain = this.context.createGain();
    gain.gain.value = .0001;
    gain.connect(player?.input || this._masterInput);
    const voice = { player: index, kind, key, note, gain, nodes: [gain], sources: [], pitched: [], modulationTargets: [], ended: 0, disposed: false, releasing: false };
    this._voices.add(voice);
    player?.voices.add(voice);
    return voice;
  }

  _source(voice, source, destination, stopAt) {
    voice.sources.push(source);
    voice.nodes.push(source);
    source.connect(destination);
    source.onended = () => {
      voice.ended++;
      if (voice.ended >= voice.sources.length) this._dispose(voice, false);
    };
    source.start(this.context.currentTime);
    if (Number.isFinite(stopAt)) source.stop(stopAt);
    return source;
  }

  _osc(voice, type, frequency, destination, stopAt, gain = 1) {
    const osc = this.context.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, this.context.currentTime);
    if (gain !== 1) {
      const level = this.context.createGain();
      level.gain.value = gain;
      level.connect(destination);
      voice.nodes.push(level);
      destination = level;
    }
    return this._source(voice, osc, destination, stopAt);
  }

  _noise(voice, destination, stopAt, highpass = 0, lowpass = 0, gain = 1) {
    let input = destination;
    const addFilter = (type, frequency) => {
      const filter = this.context.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = frequency;
      filter.Q.value = .65;
      filter.connect(input);
      voice.nodes.push(filter);
      input = filter;
    };
    if (lowpass) addFilter('lowpass', lowpass);
    if (highpass) addFilter('highpass', highpass);
    if (gain !== 1) {
      const level = this.context.createGain();
      level.gain.value = gain;
      level.connect(input);
      voice.nodes.push(level);
      input = level;
    }
    const noise = this.context.createBufferSource();
    noise.buffer = this._noiseBuffer;
    noise.loop = true;
    return this._source(voice, noise, input, stopAt);
  }

  _envelope(voice, level, decay, attack = .002) {
    const now = this.context.currentTime;
    voice.gain.gain.setValueAtTime(.0001, now);
    voice.gain.gain.linearRampToValueAtTime(Math.max(.0001, level), now + attack);
    voice.gain.gain.exponentialRampToValueAtTime(.0001, now + Math.max(attack + .001, decay));
  }

  _release(voice, seconds = .04) {
    if (!voice || voice.disposed || voice.releasing) return;
    voice.releasing = true;
    const now = this.context.currentTime;
    const param = voice.gain.gain;
    if (typeof param.cancelAndHoldAtTime === 'function') param.cancelAndHoldAtTime(now);
    else param.cancelScheduledValues(now);
    param.setTargetAtTime(.0001, now, Math.max(.002, seconds / 4));
    for (const source of voice.sources) {
      try { source.stop(now + seconds + .01); } catch { /* Already ended. */ }
    }
    const player = this._players[voice.player];
    if (player?.keys.get(voice.key) === voice) player.keys.delete(voice.key);
    player?.sustained.delete(voice);
    player?.hats.delete(voice);
  }

  _dispose(voice, stopSources = true) {
    if (!voice || voice.disposed) return;
    voice.disposed = true;
    const player = this._players[voice.player];
    if (stopSources) for (const source of voice.sources) {
      try { source.stop(this.context.currentTime); } catch { /* Already ended. */ }
    }
    for (const target of voice.modulationTargets) {
      try { player?.vibrato.disconnect(target); } catch { /* Target already disconnected. */ }
    }
    for (const node of voice.nodes) {
      try { node.disconnect(); } catch { /* Node already disconnected. */ }
    }
    for (const source of voice.sources) source.onended = null;
    this._voices.delete(voice);
    player?.voices.delete(voice);
    player?.sustained.delete(voice);
    player?.hats.delete(voice);
    if (player?.keys.get(voice.key) === voice) player.keys.delete(voice.key);
  }

  playDrum(instrument, velocity = 100, index = 0, key = null) {
    const player = this._players[index];
    if (!this.ready || !player || !drumIds.has(instrument) || !Number.isFinite(Number(velocity)) || Number(velocity) <= 0) return false;
    const kit = KITS[player.kit];
    const v = Math.pow(clamp(velocity, 0, 127) / 127, 1.2);
    const now = this.context.currentTime;
    if (instrument === 'closedhat' || instrument === 'openhat') {
      for (const hat of [...player.hats]) this._release(hat, .018);
    }
    const voice = this._voice(index, instrument, key);
    if (!voice) return false;
    const out = voice.gain;
    let decay = .3;
    if (instrument === 'kick') {
      decay = .52 * kit.decay * kit.kickTail;
      this._envelope(voice, v * .95, decay, .002);
      const osc = this._osc(voice, 'sine', 155 * kit.pitch, out, now + decay + .02);
      osc.frequency.exponentialRampToValueAtTime(47 * kit.pitch, now + .065);
      osc.frequency.exponentialRampToValueAtTime(39 * kit.pitch, now + decay);
      const click = this.context.createGain();
      click.gain.setValueAtTime(.2 * kit.beater * (.46 + .54 * v), now);
      click.gain.exponentialRampToValueAtTime(.0001, now + .016);
      click.connect(out);
      voice.nodes.push(click);
      this._noise(voice, click, now + .025, 1700, 6500);
    } else if (instrument === 'snare') {
      decay = .22 * kit.decay;
      this._envelope(voice, v * .6, decay);
      this._noise(voice, out, now + decay + .02, 850, kit.snareCutoff * (.63 + .37 * v), .9 * kit.noise);
      const body = this._osc(voice, 'triangle', 187 * kit.pitch, out, now + .13, .52 * kit.tone);
      body.frequency.exponentialRampToValueAtTime(125 * kit.pitch, now + .12);
      this._osc(voice, 'sine', 330 * kit.pitch, out, now + .075, .14);
      if (kit.snareRing) this._osc(voice, 'sine', 406 * kit.pitch, out, now + decay, kit.snareRing);
    } else if (instrument === 'closedhat' || instrument === 'openhat') {
      decay = (instrument === 'closedhat' ? .075 : .48) * kit.decay * kit.hatLength;
      this._envelope(voice, v * (instrument === 'closedhat' ? .3 : .31), decay, .001);
      const metallic = this.context.createBiquadFilter();
      metallic.type = 'highpass';
      metallic.frequency.value = 6100;
      metallic.Q.value = .7;
      metallic.connect(out);
      voice.nodes.push(metallic);
      for (const frequency of [421, 547, 781]) this._osc(voice, 'square', frequency * kit.pitch, metallic, now + decay + .02, .13);
      this._noise(voice, out, now + decay + .02, 6500, 14500, kit.noise * .8);
      player.hats.add(voice);
    } else if (instrument === 'clap') {
      decay = .21 * kit.decay;
      const envelope = voice.gain.gain;
      envelope.setValueAtTime(.0001, now);
      for (let hit = 0; hit < 3; hit++) {
        const t = now + hit * kit.clapSpacing;
        envelope.linearRampToValueAtTime(v * .62, t + .001);
        envelope.exponentialRampToValueAtTime(.015, t + .009);
      }
      envelope.linearRampToValueAtTime(v * .42, now + 3 * kit.clapSpacing + .001);
      envelope.exponentialRampToValueAtTime(.0001, now + decay);
      this._noise(voice, out, now + decay + .02, 900, 5200, kit.noise);
    } else if (instrument.startsWith('tom')) {
      const frequency = ({ tomlow: 105, tommid: 150, tomhigh: 215 })[instrument] * kit.pitch;
      decay = (instrument === 'tomlow' ? .48 : .36) * kit.decay;
      this._envelope(voice, v * .8, decay);
      const osc = this._osc(voice, 'sine', frequency * 1.6, out, now + decay + .02);
      osc.frequency.exponentialRampToValueAtTime(frequency, now + .045);
      osc.frequency.exponentialRampToValueAtTime(frequency * .85, now + decay);
      this._osc(voice, 'triangle', frequency * 1.97, out, now + decay, .13 * kit.tone);
      this._noise(voice, out, now + .035, 1800, 6000, .08 * kit.noise);
    } else if (instrument === 'crash') {
      decay = 1.22 * kit.decay;
      this._envelope(voice, v * .43, decay, .004);
      this._noise(voice, out, now + decay + .02, 1400, 12000, .8 * kit.noise);
      const metallic = this.context.createBiquadFilter();
      metallic.type = 'highpass';
      metallic.frequency.value = 1800;
      metallic.connect(out);
      voice.nodes.push(metallic);
      for (const frequency of [329, 458, 659, 1039]) this._osc(voice, 'square', frequency * kit.pitch, metallic, now + decay, .065);
    } else if (instrument === 'ride') {
      decay = .92 * kit.decay;
      this._envelope(voice, v * .39, decay, .001);
      for (const frequency of [311, 599, 953, 1519]) this._osc(voice, 'sine', frequency * kit.pitch, out, now + decay + .02, .25);
      this._noise(voice, out, now + .11, 7000, 13500, .28);
    } else if (instrument === 'rim') {
      decay = .067 + .17 * kit.rimRing;
      this._envelope(voice, v * .51, decay, .001);
      this._osc(voice, 'sine', 440 * kit.pitch, out, now + decay + .01, .7);
      this._osc(voice, 'square', 710 * kit.pitch, out, now + decay + .01, .25);
      if (kit.rimRing) this._osc(voice, 'sine', 1250 * kit.pitch, out, now + decay, kit.rimRing);
    } else if (instrument === 'cowbell') {
      decay = .22 * kit.decay;
      this._envelope(voice, v * .4, decay, .001);
      const filter = this.context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 3200;
      filter.connect(out);
      voice.nodes.push(filter);
      this._osc(voice, 'square', 540 * kit.pitch, filter, now + decay + .01, .45);
      this._osc(voice, 'square', 800 * kit.pitch, filter, now + decay + .01, .45);
    } else if (Object.hasOwn(SKINS,instrument)) {
      const skin = SKINS[instrument];
      const hz = skin.hz * kit.pitch, impact = .40 + .60 * v;
      decay = skin.decay * kit.decay * (.79 + .21 * v);
      this._envelope(voice, v * .74, decay, .0017);
      const membrane = this._osc(voice, 'sine', hz * (1 + (skin.bend - 1) * impact), out, now + decay + .01, .84);
      membrane.frequency.exponentialRampToValueAtTime(hz, now + .028);
      membrane.frequency.exponentialRampToValueAtTime(hz * .97, now + decay);
      this._osc(voice, 'sine', hz * skin.partial, out, now + decay * .58, skin.edge * kit.tone * impact);
      this._noise(voice, out, now + .011 + .015 * v, 1100, 3300 + 4800 * v, skin.slap * kit.noise * impact);
    } else if (instrument === 'shaker') {
      decay = (.093 + .035 * v) * kit.decay;
      this._envelope(voice, v * .59, decay, .010 + .009 * (1 - v));
      this._noise(voice, out, now + decay + .01, 3200 + 1400 * v, 8500 + 4800 * v, .85 * kit.noise);
    } else if (instrument === 'tambourine') {
      decay = (.22 + .06 * v) * kit.decay;
      this._envelope(voice, v * .43, decay, .001);
      this._noise(voice, out, now + decay * .79, 4300, 12000, .65 * kit.noise);
      this._osc(voice,'triangle',237 * kit.pitch,out,now + .065,.20);
      for (const frequency of [2360,3515,4910])
        this._osc(voice, 'triangle', frequency * kit.pitch, out, now + decay, .14 * (.42 + .58 * v));
    } else if (instrument === 'claves') {
      decay = .115 * kit.decay;
      this._envelope(voice, v * .53, decay, .001);
      this._osc(voice, 'sine', 1920 * kit.pitch, out, now + decay + .01, .80);
      this._osc(voice, 'sine', 2710 * kit.pitch, out, now + .035, .27 * v);
      this._noise(voice, out, now + .009, 1600, 6500, .13);
    } else if (instrument === 'agogo') {
      decay = .34 * kit.decay;
      this._envelope(voice, v * .55, decay, .0015);
      this._osc(voice, 'triangle', 808 * kit.pitch, out, now + decay + .01, .81);
      this._osc(voice, 'sine', 1273 * kit.pitch, out, now + decay * .85, .44);
      this._osc(voice, 'sine', 2840 * kit.pitch, out, now + decay * .42, .24 * v);
    }
    return true;
  }

  noteOn(note, velocity = 100, index = 0, key = String(note), timbre = 'keys') {
    const player = this._players[index];
    if (!this.ready || !player || !Number.isFinite(Number(note))) return false;
    note = clamp(note, 0, 127);
    if (Number(velocity) <= 0) { this.noteOff(note, index, key); return false; }
    key = String(key);
    if (player.keys.has(key)) this._release(player.keys.get(key), .015);
    const voice = this._voice(index, 'note', key, note);
    if (!voice) return false;
    player.keys.set(key, voice);
    const now = this.context.currentTime;
    const sound = Object.hasOwn(NOTE_VOICES,timbre) ? NOTE_VOICES[timbre] : NOTE_VOICES.keys;
    voice.releaseTime = sound.release;
    const level = Math.pow(clamp(velocity, 0, 127) / 127, 1.25) * sound.level;
    const frequency = 440 * Math.pow(2, (note - 69) / 12);
    voice.gain.gain.setValueAtTime(.0001, now);
    voice.gain.gain.linearRampToValueAtTime(level, now + sound.attack);
    voice.gain.gain.exponentialRampToValueAtTime(Math.max(.0001, level * sound.sustain), now + sound.decay);
    let destination = voice.gain;
    if (sound.filter) {
      const filter = this.context.createBiquadFilter(), envelope = sound.filter;
      filter.type = 'lowpass'; filter.Q.value = envelope.q;
      filter.frequency.setValueAtTime(clamp(frequency * envelope.open, envelope.min, envelope.max), now);
      filter.frequency.exponentialRampToValueAtTime(clamp(frequency * envelope.close, envelope.min, envelope.max), now + sound.decay);
      filter.connect(voice.gain); voice.nodes.push(filter); destination = filter;
    }
    for (const [type, multiplier, amplitude] of sound.waves) {
      const osc = this._osc(voice, type, frequency * multiplier, destination, null, amplitude);
      osc.detune.setValueAtTime(player.controls.pitch * 200, now);
      player.vibrato.connect(osc.detune);
      voice.pitched.push(osc);
      voice.modulationTargets.push(osc.detune);
    }
    return true;
  }

  noteOff(note, index = 0, key = String(note)) {
    const player = this._players[index];
    const voice = player?.keys.get(String(key));
    if (!voice) return;
    player.keys.delete(String(key));
    if (player.controls.sustain) player.sustained.add(voice);
    else this._release(voice, voice.releaseTime);
  }

  releasePrefix(prefix) {
    prefix = String(prefix);
    for (const voice of [...this._voices]) {
      if (typeof voice.key === 'string' && voice.key.startsWith(prefix)) this._dispose(voice);
    }
  }

  stopPlayer(index) {
    const player = this._players[index];
    if (!player) return;
    for (const voice of [...player.voices]) this._dispose(voice);
    player.keys.clear();
    player.sustained.clear();
    player.hats.clear();
    player.controls = freshControls();
    // Clear that player's reverb tail as well as held oscillators.
    if (player.reverb) {
      const buffer = player.reverb.buffer;
      player.reverb.buffer = null;
      player.reverb.buffer = buffer;
    }
    this._updateBus(player);
  }

  panic() {
    for (let i = 0; i < 4; i++) this.stopPlayer(i);
    for (const voice of [...this._voices]) this._dispose(voice);
  }

  click(accent = false) {
    if (!this.ready) return false;
    const now = this.context.currentTime;
    const voice = this._voice(-1, 'click');
    if (!voice) return false;
    this._envelope(voice, accent ? .19 : .13, .045, .001);
    this._osc(voice, 'sine', accent ? 1450 : 1000, voice.gain, now + .06);
    return true;
  }
}
