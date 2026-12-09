// SPDX-License-Identifier: AGPL-3.0-or-later
import {SoundEngine as PanelSoundEngine} from '../mobile-studio/audio.js';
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

// The common pitched engine supplies the MIDI panel's instrument families.
// This host retains its own genre drum kits and percussion voices.
export class SoundEngine extends PanelSoundEngine {
  releaseInputNotes(index) {
    for(const voice of [...this._voices])
      if(voice.player===index && String(voice.key).startsWith('input:'))this._dispose(voice);
  }
  setKit(index, kit) {
    const player=this._players[index];
    if (!player || !Object.hasOwn(KITS,kit)) return;
    player.kit=kit;this._updateBus(player);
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

}
