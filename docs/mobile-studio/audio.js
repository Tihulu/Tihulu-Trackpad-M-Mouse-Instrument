/* TIHULU SoundEngine. Web Audio pad instruments and percussion. */
import {studioSample,startSampleNode,sampleCutoff,warmRange} from '../shared/studio-bank.mjs';
import {DrumEngine} from './drum-engine.js';
import {studioLayers} from '../camera/studio-synth.mjs';
import {strikeShape,strikeMode} from '../camera/tone-dynamics.mjs';
import {padModel} from './pad-sounds.js';
import {panelControls} from './panel-controls.js';

const clamp = (value, min, max) => Math.min(max, Math.max(min, Number(value) || 0));
// AudioParam.value can lag a render quantum or still contain an earlier
// target. Reconstruct the held frequency on the audio clock when a finger
// changes direction, including on engines without cancelAndHoldAtTime.
const pitchSmoothing = .018;
function heldHz(voice, now) {
  const {glide, hz} = voice;
  if (!glide) return hz;
  const {from, start, end} = glide;
  if (now <= start) return from;
  if (!end) return hz + (from - hz) * Math.exp((start - now) / pitchSmoothing);
  if (now >= end) return hz;
  return from * (hz / from) ** ((now - start) / (end - start));
}

function pitchRamp(param, now, from, target, end, interrupted) {
  if (end || interrupted) {
    param.cancelScheduledValues(now);
    param.setValueAtTime(from, now);
  }
  // An exponential frequency ramp moves linearly in cents.
  if (end) param.exponentialRampToValueAtTime(target, end);
  else param.setTargetAtTime(target, now, pitchSmoothing);
}
// Additive layers start silent. The named families can be played on any
// pitched part; reaching their resting positions restores its original timbre.
const familyRest = Object.fromEntries(panelControls.filter(c=>c.pitchedOnly).map(c=>[c.action,c.initial/127]));
const familyLayers = {
  // Self-contained tape-inspired timbres, synthesized from harmonics.
  tapeFlute: {waves:[['sine',1,.62],['sine',2,.16],['triangle',1,.17]]},
  tapeStrings: {waves:[['sawtooth',.998,.23],['triangle',1.002,.32],['sine',2,.17]]},
  tapeChoir: {waves:[['sine',1,.22],['sine',2,.08],['sine',3,.24],['sine',5,.20],['sine',8,.07]]},
  tapeNoise: {noise:[1800,6800,.19]},
  tineMix: {waves:[['sine',1,.48],['sine',2.77,.24],['sine',5.1,.12]],decay:.9},
  bellTone: {waves:[['sine',2.4,.34],['sine',4.8,.22],['sine',6.8,.11]],decay:.65},
  keyBody: {waves:[['triangle',.5,.36],['sine',2,.18]]},
  pluckHarmonics: {waves:[['sine',2,.43],['sine',3,.27],['sine',4,.15]],decay:.3},
  stringResonance: {waves:[['sine',1,.16],['sine',2.01,.19],['sine',3.98,.12]]},
  brassBody: {waves:[['sawtooth',1,.37],['sawtooth',2,.12]]},
  bowPressure: {waves:[['sawtooth',1,.40]]},
  bowPosition: {waves:[['sine',5,.27],['sine',7,.12]]},
  bowNoise: {noise:[1000,3600,.23]},
  ensemble: {waves:[['triangle',.996,.29],['triangle',1.004,.29]], shimmer:true},
  airNoise: {noise:[2600,9100,.37]},
  embouchure: {waves:[['sine',3,.37]]},
  overblow: {waves:[['sine',2,.75],['sine',4,.24]]},
  subOsc: {waves:[['sine',.5,.72]]},
  unison: {waves:[['sawtooth',1,.26],['sawtooth',1,.26]]},
  pulseMix: {waves:[['square',1,.50]]},
};
const freshControls = () => ({ ...familyRest, resonance: 0, pan: 64/127, attack: 64/127, decay: 64/127, release: 64/127, vibratoRate: 64/127, vibratoDepth: 0, chorus: 0, pitch: 0, modulation: 0, expression: 1, volume: 1, brightness: .82, reverb: .08, sustain: false });
const NOTE_VOICES = {
  air: {attack:.018, decay:.24, level:.29, sustain:.94, release:.075, waves:[['sine',1,1],['sine',2,.10]]},
  keys: {attack:.012, decay:.24, level:.24, sustain:.62, release:.2, waves:[['triangle',1,1],['sine',2,.18]]},
  bass: {attack:.004, decay:.13, level:.29, sustain:.68, release:.075, waves:[['sawtooth',1,.54],['sine',1,.85]],
    filter:{open:9, close:3.5, min:155, max:3200, q:.95}},
  synth: {attack:.009, decay:.18, level:.24, sustain:.73, release:.13, waves:[['sawtooth',.9983,.58],['triangle',1.0021,.57],['sine',2,.14]],
    filter:{open:14, close:7.5, min:850, max:9200, q:.7}},
};

export class SoundEngine extends DrumEngine {
  constructor(options = {}) {
    super();
    this.context = null;
    this.lastError = '';
    this._Context = options.AudioContext || null;
    this._masterVolume = .72;
    this._monitor = true;
    this._starting = null;
    this._voices = new Set();
    this._players = Array.from({ length: options.playerCount===1 ? 1 : 6 }, () => ({
      kit: 'studio', volume: .8, mixLevels: [1, 1], controls: freshControls(), voices: new Set(), keys: new Map(), sustained: new Set(), hats: new Set()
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
          this.prepareDrums?.();
          warmRange(this.context,'grand-piano');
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
    this._waves = new Map();
    const ctx = this.context;
    this._masterInput = ctx.createGain();
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -12;
    limiter.knee.value = 12;
    limiter.ratio.value = 7;
    limiter.attack.value = .002;
    limiter.release.value = .12;
    this._masterGain = ctx.createGain();
    this._masterGain.gain.value = this._monitor ? this._masterVolume : 0;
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
      player.mixInputs = [];
      player.filter = ctx.createBiquadFilter();
      player.filter.type = 'lowpass';
      player.filter.Q.value = .5;
      player.dry = ctx.createGain();
      player.wet = ctx.createGain();
      player.reverb = ctx.createConvolver();
      player.reverb.buffer = impulse;
      player.input.connect(player.filter);
      player.filter.connect(player.dry);
      player.pan = ctx.createStereoPanner?.();
      const output = player.pan || this._masterInput;
      if (player.pan) player.pan.connect(this._masterInput);
      player.dry.connect(output);
      player.filter.connect(player.reverb);
      player.reverb.connect(player.wet);
      player.wet.connect(output);
      if (ctx.createDelay) {
        const delay = ctx.createDelay(.05);
        delay.delayTime.value = .018;
        const motion = ctx.createOscillator(), depth = ctx.createGain();
        motion.frequency.value = .8; depth.gain.value = .003;
        motion.connect(depth); depth.connect(delay.delayTime); motion.start();
        player.chorus = ctx.createGain();
        player.filter.connect(delay); delay.connect(player.chorus); player.chorus.connect(output);
      }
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
    this._smooth(player.filter.Q, .5 + c.resonance * 12, immediate);
    this._smooth(player.pan?.pan, clamp((c.pan * 127 - 64) / (c.pan < 64/127 ? 64 : 63), -1, 1), immediate);
    this._smooth(player.chorus?.gain, level * c.chorus * .55, immediate);
    this._smooth(player.lfo.frequency, 5.2 * 2 ** (3 * (c.vibratoRate - 64/127)), immediate);
    this._smooth(player.vibrato.gain, Math.max(c.modulation, c.vibratoDepth) * 45, immediate);
  }

  get masterVolume() { return this._masterVolume; }
  getMixLevel(index, seat) { return this._players[index]?.mixLevels[seat] ?? 1; }

  // Phone monitoring is independent of the user's saved volume and MIDI routing.
  setMonitor(enabled) {
    this._monitor=Boolean(enabled);
    this.setMaster(this._masterVolume);
  }

  setMaster(value) {
    this._masterVolume = clamp(value, 0, 1);
    this._smooth(this._masterGain?.gain, this._monitor ? this._masterVolume : 0);
  }

  // A tabletop seat has its own level before shared bus effects, independent
  // of MIDI volume/expression, helper notes and live percussion on that bus.
  setMixLevel(index, seat, value) {
    const player = this._players[index];
    if (!player || (seat !== 0 && seat !== 1) || !Number.isFinite(value)) return;
    player.mixLevels[seat] = clamp(value, 0, 1);
    this._smooth(player.mixInputs?.[seat]?.gain, player.mixLevels[seat]);
  }

  setPlayerVolume(index, value) {
    const player = this._players[index];
    if (!player) return;
    player.volume = clamp(value, 0, 1);
    this._updateBus(player);
  }

  setControl(index, action, value) {
    const player = this._players[index];
    if (!player || !Object.hasOwn(player.controls, action)) return;
    if (action === 'sustain') {
      player.controls.sustain = Boolean(value);
      if (!value) {
        for (const voice of [...player.sustained]) this._release(voice, voice.releaseTime);
        player.sustained.clear();
      }
      return;
    }
    player.controls[action] = clamp(value, action === 'pitch' ? -1 : 0, 1);
    if (action === 'pitch' && this.context) {
      for (const voice of player.voices) {
        if (voice.kind !== 'note') continue;
        for (const tone of voice.pitched) this._smooth(tone.osc.detune, player.controls.pitch * 200 + tone.cents);
      }
    } else if (Object.hasOwn(familyRest, action)) {
      for (const voice of player.voices) if (voice.sound && !voice.releasing) this._updateFamily(voice, action);
    } else if (action === 'release') {
      for (const voice of player.voices) if (voice.sound) voice.releaseTime = voice.sound.release * 2 ** (6 * (player.controls.release - 64/127));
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

  _voice(index, kind, key = null, note = null, mixSeat = null) {
    const player = this._players[index];
    if (player?.voices.size >= 48 && !this._makeRoom(player.voices, index, kind)) return null;
    if (this._voices.size >= 160 && !this._makeRoom(this._voices, index, kind)) return null;
    const gain = this.context.createGain();
    gain.gain.value = .0001;
    let destination = player?.input || this._masterInput;
    if (player && (mixSeat === 0 || mixSeat === 1)) {
      if (!player.mixInputs[mixSeat]) {
        const stage = this.context.createGain();
        stage.gain.value = player.mixLevels[mixSeat];
        stage.connect(player.input);
        player.mixInputs[mixSeat] = stage;
      }
      destination = player.mixInputs[mixSeat];
    }
    const voice = { player: index, kind, key, note, gain, destination, nodes: [gain], sources: [], pitched: [], modulationTargets: [], ended: 0, disposed: false, releasing: false };
    if (kind==='note') voice.output = this._gain(voice,destination,1);
    gain.connect(voice.output || destination);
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
    const deadline = Math.min(stopAt ?? Infinity,voice.naturalEnd ?? Infinity);
    if (Number.isFinite(deadline)) source.stop(deadline);
    return source;
  }

  _osc(voice, type, frequency, destination, stopAt, gain = 1) {
    const osc = this.context.createOscillator();
    if (typeof type === 'string') osc.type = type;
    else osc.setPeriodicWave(type);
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

  _gain(voice, destination, initial) {
    const node = this.context.createGain();
    node.gain.value = initial;
    node.connect(destination);
    voice.nodes.push(node);
    return node;
  }

  _noteOsc(voice, type, multiple, amplitude, destination, cents = 0) {
    const player = this._players[voice.player];
    const now = this.context.currentTime, base = player.controls.pitch * 200 + cents;
    // A harmonic added mid-slide joins the same trajectory as the fundamental.
    const osc = this._osc(voice, type, heldHz(voice, now) * multiple, destination, null, amplitude);
    if (voice.glide?.end > now) osc.frequency.exponentialRampToValueAtTime(voice.hz * multiple, voice.glide.end);
    else if (voice.glide && !voice.glide.end) osc.frequency.setTargetAtTime(voice.hz * multiple, now, pitchSmoothing);
    const scoop = -160 * player.controls.lipAttack * Math.exp(-(now-voice.started)/.025);
    osc.detune.setValueAtTime(base+scoop,now);
    if (scoop) osc.detune.setTargetAtTime(base,now,.025);
    player.vibrato.connect(osc.detune);
    voice.noteVibrato?.connect(osc.detune);
    voice.modulationTargets.push(osc.detune);
    const tone = {osc, multiple, cents};
    voice.pitched.push(tone);
    return tone;
  }

  _updateLayer(voice, action, immediate) {
    const c = this._players[voice.player].controls;
    const value = c[action], spec = familyLayers[action];
    let layer = voice.layers.get(action);
    if (!layer) {
      if (!value) return;
      const gain = this._gain(voice, voice.toneInput, 0);
      const tones = (spec.waves || []).map(([type,multiple,amplitude])=>this._noteOsc(voice,type,multiple,amplitude,gain));
      if (spec.noise) this._noise(voice,gain,undefined,...spec.noise);
      if (spec.shimmer) {
        const motion = this._gain(voice, tones[0].osc.detune, 7);
        this._osc(voice,'sine',.72,motion);
      }
      layer = {gain,tones};
      voice.layers.set(action,layer);
    }
    const now = this.context.currentTime;
    const level = spec.decay ? value * Math.exp(-(now-voice.started)/spec.decay) : value;
    layer.gain.gain.cancelScheduledValues(now);
    this._smooth(layer.gain.gain,level,immediate);
    if (spec.decay && value) layer.gain.gain.setTargetAtTime(0,now+.03,spec.decay);
    if (action === 'unison') {
      layer.tones.forEach((tone,index)=>{
        tone.cents = (index===0?-1:1) * value * 26;
        this._smooth(tone.osc.detune,c.pitch * 200 + tone.cents,immediate);
      });
    }
  }

  _updateBreathAndTremolo(voice, immediate) {
    const {breath,tremolo,flutter,brassGrowl} = this._players[voice.player].controls;
    // Keep the combined modulation in [0, breath], even with both gestures at maximum.
    const total = tremolo+flutter+brassGrowl;
    const scale = .48 * breath / Math.max(1,total);
    this._smooth(voice.output.gain,breath - scale * total,immediate);
    for (const [action,depth,hz] of [['tremolo',tremolo,6.4],['flutter',flutter,26],['brassGrowl',brassGrowl,39]]) {
      let amount = voice.layers.get(action);
      if (!amount && depth) {
        amount = this._gain(voice, voice.output.gain, 0);
        this._osc(voice,'sine',hz,amount);
        voice.layers.set(action,amount);
      }
      if (amount) this._smooth(amount.gain,scale * depth,immediate);
    }
  }

  _updateFilterMotion(voice, action, immediate) {
    const c = this._players[voice.player].controls, ctx = this.context;
    let motion = voice.filterMotion;
    if (!motion) {
      if (!c.filterEnvelope && !c.filterLfo) return;
      // Preserve an exact dry path when the two depths are back at zero.
      voice.gain.disconnect(voice.output);
      const dry = this._gain(voice,voice.output,1);
      const wet = this._gain(voice,voice.output,0);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.value = .7;
      filter.frequency.value = Math.min(ctx.sampleRate * .45, Math.max(180,voice.hz * 2.8));
      voice.gain.connect(dry); voice.gain.connect(filter); filter.connect(wet);
      voice.nodes.push(filter);
      const depth = this._gain(voice,filter.detune,0);
      const lfo = this._osc(voice,'sine',1,depth);
      motion = voice.filterMotion = {dry,wet,filter,depth,lfo};
    }
    const mix = Math.min(1,c.filterEnvelope + c.filterLfo);
    this._smooth(motion.dry.gain,1-mix,immediate);
    this._smooth(motion.wet.gain,mix,immediate);
    this._smooth(motion.lfo.frequency,.35 * 2 ** (5.5 * c.filterLfoRate),immediate);
    this._smooth(motion.depth.gain,1900 * c.filterLfo,immediate);
    if (action==='filterEnvelope') {
      const now = ctx.currentTime;
      const shape = 2900 * c.filterEnvelope * Math.exp(-(now-voice.started)/.16);
      motion.filter.detune.cancelScheduledValues(now);
      motion.filter.detune.setValueAtTime(shape,now);
      motion.filter.detune.setTargetAtTime(0,now,.16);
    }
  }

  _updateTexture(voice, immediate) {
    const player = this._players[voice.player], c = player.controls, ctx = this.context;
    if (!voice.texture) {
      if (!c.tapeWow && !c.tapeFlutter && !c.pluckDamping && !c.brassMute) return;
      // Each wet path has a dry counterpart so an individual reset restores
      // the original waveform, even after long tape-speed modulation.
      voice.output.disconnect(voice.destination);
      let input = voice.output;
      const filters = [];
      for (const [action,type,hz,q] of [['pluckDamping','lowpass',820,.7],['brassMute','bandpass',1700,1.8]]) {
        const sum = this._gain(voice,voice.destination,1);
        const dry = this._gain(voice,sum,1), wet = this._gain(voice,sum,0);
        const filter = ctx.createBiquadFilter();
        filter.type=type; filter.frequency.value=hz; filter.Q.value=q;
        input.connect(dry); input.connect(filter); filter.connect(wet);
        voice.nodes.push(filter);
        sum.disconnect(voice.destination);
        input = sum;
        filters.push({action,dry,wet});
      }
      const dry = this._gain(voice,voice.destination,1), wet = this._gain(voice,voice.destination,0);
      const delay = ctx.createDelay(.04);
      delay.delayTime.value=.012;
      input.connect(dry); input.connect(delay); delay.connect(wet);
      voice.nodes.push(delay);
      const wow = this._gain(voice,delay.delayTime,0), flutter = this._gain(voice,delay.delayTime,0);
      this._osc(voice,'sine',.67,wow);
      this._osc(voice,'sine',8.3,flutter);
      voice.texture={filters,dry,wet,wow,flutter};
    }
    const {filters,dry,wet,wow,flutter} = voice.texture;
    for (const stage of filters) {
      this._smooth(stage.dry.gain,1-c[stage.action],immediate);
      this._smooth(stage.wet.gain,c[stage.action],immediate);
    }
    const motion = Math.max(c.tapeWow,c.tapeFlutter);
    this._smooth(dry.gain,1-motion,immediate);
    this._smooth(wet.gain,motion,immediate);
    this._smooth(wow.gain,.0035*c.tapeWow,immediate);
    this._smooth(flutter.gain,.00018*c.tapeFlutter,immediate);
  }

  _updateFamily(voice, action, immediate = false) {
    if (Object.hasOwn(familyLayers,action)) this._updateLayer(voice,action,immediate);
    else if (action==='breath' || action==='tremolo' || action==='flutter' || action==='brassGrowl') this._updateBreathAndTremolo(voice,immediate);
    else if (action==='filterEnvelope' || action==='filterLfo' || action==='filterLfoRate') this._updateFilterMotion(voice,action,immediate);
    else if (['tapeWow','tapeFlutter','pluckDamping','brassMute'].includes(action)) this._updateTexture(voice,immediate);
    // Tongue, hammer, pick and lip attacks apply when the next note begins.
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
      try { source.stop(Math.min(voice.naturalEnd ?? Infinity,now + seconds + .01)); } catch { /* Already ended. */ }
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

  _playModel(voice, model, velocity, attack) {
    const ctx = this.context, now = voice.started, frequency = voice.hz;
    const nyquist = ctx.sampleRate * .46;
    const filter = ctx.createBiquadFilter();
    const shape = strikeShape(model,frequency,velocity);
    const cutoff = Math.min(nyquist,shape.cutoff);
    filter.type = 'lowpass';
    filter.Q.value = .6;
    filter.frequency.setValueAtTime(Math.min(nyquist,(1+shape.bloom)*cutoff),now);
    if (model.brightnessDecay) filter.frequency.setTargetAtTime(cutoff,now,model.brightnessDecay);
    filter.connect(voice.gain);
    voice.nodes.push(filter);
    voice.toneInput = filter;
    // Limit both RMS and summed peak across dense, microtonal chords.
    const norm = Math.min(1 / Math.hypot(...model.partials),1.9 / model.partials.reduce((a,b)=>a+b,0));
    if (model.studio && ctx.createPeriodicWave) {
      const strike = studioLayers(ctx,model,filter,voice.nodes,
        (wave,cents,dest)=>this._noteOsc(voice,wave,1,1,dest,cents));
      strike(now,attack,velocity);
    } else if (model.kind === 'harmonic' && ctx.createPeriodicWave) {
      let wave = this._waves.get(model.id);
      if (!wave) {
        const imag = Float32Array.from([0,...model.partials]);
        wave = ctx.createPeriodicWave(new Float32Array(imag.length),imag,{disableNormalization:true});
        this._waves.set(model.id,wave);
      }
      this._noteOsc(voice,wave,1,norm*(model.pair ? .68 : 1),filter,-model.pair*.32);
      if (model.pair) this._noteOsc(voice,wave,1,norm*.32,filter,model.pair*.68);
    } else {
      // Non-integer resonances of bells and bars cannot use a periodic wave.
      model.ratios.forEach((ratio,i)=>{
        if (!model.partials[i] || frequency*ratio >= nyquist) return;
        const level=model.partials[i]*norm;
        if (ratio===1) this._noteOsc(voice,'sine',ratio,level,filter);
        else {
          const blend=this._gain(voice,filter,level);
          strikeMode(blend.gain,level,ratio,model,velocity,now);
          this._noteOsc(voice,'sine',ratio,1,blend);
        }
      });
    }
    if (!voice.pitched.length) { this._dispose(voice); return; }
    if (model.noise || model.air) {
      const burst = this._gain(voice,filter,shape.noise+model.air);
      burst.gain.setValueAtTime(shape.noise+model.air,now);
      burst.gain.exponentialRampToValueAtTime(model.air+.00001,now+.045);
      this._noise(voice,burst,model.air ? undefined : now+.065,650,Math.min(nyquist,Math.max(2000,frequency*7)));
    }
  }

  noteOn(note, velocity = 100, index = 0, key = String(note), timbre = 'keys', mixSeat = null) {
    const player = this._players[index];
    if (!this.ready || !player || !Number.isFinite(Number(note))) return false;
    note = clamp(note, 0, 127);
    if (Number(velocity) <= 0) { this.noteOff(note, index, key); return false; }
    key = String(key);
    if (player.keys.has(key)) this._release(player.keys.get(key), .015);
    const voice = this._voice(index, 'note', key, note, mixSeat);
    if (!voice) return false;
    player.keys.set(key, voice);
    const now = this.context.currentTime;
    const zone = studioSample(this.context,timbre,note,velocity);
    const model = padModel(timbre);
    const sound = zone ? {attack:.0015,decay:.013,sustain:1,release:zone.release,level:.56*zone.gain,id:timbre}
      : model ? {attack:model.adsr[0],decay:model.adsr[0]+model.adsr[1],
      sustain:model.adsr[2],release:model.adsr[3],level:.255*model.gain,id:model.id}
      : Object.hasOwn(NOTE_VOICES,timbre) ? NOTE_VOICES[timbre] : NOTE_VOICES.keys;
    const controls = player.controls;
    const attack = sound.attack * 2 ** (8 * (controls.attack - 64/127)) / (1 + 4 * controls.tongue);
    const decayEnd = attack + (sound.decay - sound.attack) * 2 ** (6 * (controls.decay - 64/127));
    voice.releaseTime = sound.release * 2 ** (6 * (controls.release - 64/127));
    voice.sound = sound;
    const level = Math.pow(clamp(velocity, 0, 127) / 127, zone ? .9 : 1.25) * sound.level;
    const frequency = 440 * Math.pow(2, (note - 69) / 12);
    voice.hz = frequency;
    voice.started = now;
    voice.layers = new Map();
    voice.gain.gain.setValueAtTime(.0001, now);
    voice.gain.gain.linearRampToValueAtTime(level, now + attack);
    const natural = !zone && model?.naturalDecay;
    const body = Math.max(.0001, level * sound.sustain * (natural ? Math.exp(-(decayEnd-attack)/natural) : 1));
    voice.gain.gain.exponentialRampToValueAtTime(body, now + decayEnd);
    if (natural) {
      voice.naturalEnd = now + decayEnd + Math.max(.01,natural*Math.log(body/.0001));
      voice.gain.gain.exponentialRampToValueAtTime(.0001,voice.naturalEnd);
    }
    let destination = voice.gain;
    if (sound.filter) {
      const filter = this.context.createBiquadFilter(), envelope = sound.filter;
      filter.type = 'lowpass'; filter.Q.value = envelope.q;
      filter.frequency.setValueAtTime(clamp(frequency * envelope.open, envelope.min, envelope.max), now);
      filter.frequency.exponentialRampToValueAtTime(clamp(frequency * envelope.close, envelope.min, envelope.max), now + decayEnd);
      filter.connect(voice.gain); voice.nodes.push(filter); destination = filter;
    }
    if (zone) {
      const source=startSampleNode(this.context,zone,note);
      const filter=this.context.createBiquadFilter();
      filter.type='lowpass';filter.Q.value=.4;
      filter.frequency.value=sampleCutoff(this.context,zone,velocity);
      filter.connect(destination);voice.nodes.push(filter);
      source.detune.value=player.controls.pitch*200;
      player.vibrato.connect(source.detune);
      voice.modulationTargets.push(source.detune);
      // The glide path works in Hz. Convert its target to a source-rate
      // multiplier so fractional pitches, wheel and vibrato remain independent.
      voice.pitched.push({osc:{frequency:source.playbackRate,detune:source.detune},
        multiple:1/(440*2**((zone.midi-69)/12)),cents:0});
      voice.recorded=true;
      this._source(voice,source,filter);
      destination=voice.toneInput=filter;
    } else if (model) {
      this._playModel(voice,model,clamp(velocity,0,127)/127,attack);
      if (voice.disposed) return false;
      destination = voice.toneInput;
    } else {
      voice.toneInput = destination;
      for (const [type, multiple, amplitude] of sound.waves) this._noteOsc(voice,type,multiple,amplitude,destination);
    }
    for (const [action,amount,decay,highpass,lowpass] of [
      ['tongue',.32,.009,1400,5400],
      ['hammerNoise',.45,.014,220,2200],
      ['pickNoise',.42,.012,2100,7600],
    ]) {
      if (!controls[action]) continue;
      const burst = this._gain(voice,destination,amount * controls[action]);
      burst.gain.setTargetAtTime(0,now,decay);
      this._noise(voice,burst,now+decay*7,highpass,lowpass);
    }
    for (const action of Object.keys(familyRest)) {
      if (controls[action]!==familyRest[action]) this._updateFamily(voice,action,true);
    }
    return true;
  }

  /** Retune just this held contact, preserving its attack and other voices. */
  glideNote(pitch, index, key, durationMs = 0) {
    const voice = this._players[index]?.keys.get(String(key));
    if (!this.ready || !voice || !Number.isFinite(pitch)) return;
    const now = this.context.currentTime, from = heldHz(voice, now);
    const end = Number.isFinite(durationMs) && durationMs > 0 ? now + durationMs / 1000 : 0;
    const interrupted = voice.glide?.end > now;
    const hz = 440 * 2 ** ((pitch - 69) / 12);
    voice.glide = {from, start:now, end};
    voice.hz = hz;
    for (const {osc,multiple} of voice.pitched) {
      pitchRamp(osc.frequency, now, from * multiple, hz * multiple, end, interrupted);
    }
    if (voice.filterMotion) {
      const cutoff = f => Math.min(this.context.sampleRate * .45, Math.max(180, f * 2.8));
      pitchRamp(voice.filterMotion.filter.frequency, now, cutoff(from), cutoff(hz), end, interrupted);
    }
  }

  setNoteVibrato(depth, index, key) {
    const voice = this._players[index]?.keys.get(key);
    if (!voice || !this.ready) return;
    depth = clamp(depth, 0, 1);
    if (!voice.vibratoDepth) {
      if (!depth) return;
      const amount = this.context.createGain();
      amount.gain.value = 0;
      voice.noteVibrato = amount;
      for (const {osc} of voice.pitched) amount.connect(osc.detune);
      voice.nodes.push(amount);
      this._osc(voice, 'sine', 5.2, amount);
      voice.vibratoDepth = amount.gain;
    }
    this._smooth(voice.vibratoDepth, depth * 45);
  }

  glideAir(pitch, level, index, key) {
    const player = this._players[index];
    if (!this.ready || !player) return;
    if (!player.keys.has(key)) this.noteOn(pitch, 110, index, key, 'air');
    this.glideNote(pitch, index, key);
    this.setPlayerVolume(index, level);
  }

  noteOff(note, index = 0, key = String(note), heldPitch) {
    const player = this._players[index];
    const voice = player?.keys.get(String(key));
    if (!voice) return;
    // Freeze the timed glide at lift, including a voice held by the pedal.
    // Its oscillator and filter would otherwise finish the scheduled slide.
    if (Number.isFinite(heldPitch) || voice.glide?.end > this.context.currentTime) {
      const now = this.context.currentTime;
      voice.hz = Number.isFinite(heldPitch) ? 440 * 2 ** ((heldPitch-69)/12) : heldHz(voice, now);
      voice.glide = null;
      const hold = (param, value) => {
        param.cancelScheduledValues(now);
        param.setValueAtTime(value, now);
      };
      for (const {osc,multiple} of voice.pitched) hold(osc.frequency,voice.hz*multiple);
      if (voice.filterMotion) hold(voice.filterMotion.filter.frequency,
        Math.min(this.context.sampleRate*.45,Math.max(180,voice.hz*2.8)));
    }
    player.keys.delete(String(key));
    if (player.controls.sustain) player.sustained.add(voice);
    else this._release(voice, voice.releaseTime);
  }

  releasePrefix(prefix, fadeSeconds = 0) {
    prefix = String(prefix);
    for (const voice of [...this._voices]) {
      if (typeof voice.key !== 'string' || !voice.key.startsWith(prefix)) continue;
      if (fadeSeconds > 0) this._release(voice, fadeSeconds);
      else this._dispose(voice);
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
    for (let i = 0; i < this._players.length; i++) this.stopPlayer(i);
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
