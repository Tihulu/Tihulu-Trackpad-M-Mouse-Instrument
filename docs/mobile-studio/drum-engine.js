// SPDX-License-Identifier: AGPL-3.0-or-later
// Shared drum renderer. The host supplies the player graph, bounded voice pool
// and source lifecycle shared by pitched notes, drums and sequencer playback.
import {prepareDrumRoom, drumTake} from '../shared/drum-room.mjs';
import {DRUMS} from './drum-kits.js';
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
  anatolian: kit(1.10,1.15,.84,1.16,{kickTail:.92, beater:1.37, rimRing:.31}),
  brushes: kit(1.05,1.08,.82,.78,{beater:.27, snareCutoff:6400, hatLength:1.26}),
  deep808: kit(.86,1.07,.72,1.11,{kickTail:1.89, beater:.49, snareRing:.19, hatLength:.68, clapSpacing:.011}),
  club909: kit(1.04,.92,1.18,1.15,{kickTail:1.27, beater:1.42, snareRing:.16, hatLength:1.48, clapSpacing:.014}),
  synthwave: kit(.94,1.28,1.09,.93,{kickTail:.84, beater:1.39, snareCutoff:7900, snareRing:.17, clapSpacing:.018}),
  metal: kit(.93,.88,1.22,1.05,{kickTail:.70, beater:2.16, snareRing:.37, hatLength:1.43}),
  breakbeat: kit(1.12,.66,1.14,.97,{beater:1.52, snareCutoff:8900, hatLength:.73, rimRing:.18}),
  davul: kit(.91,1.13,.94,1.12,{beater:1.48, rimRing:.23}),
  frame: kit(1.02,1.25,.76,1.04,{beater:.62, snareCutoff:5900, rimRing:.27}),
  tabla: kit(1.06,1.08,.52,1.24,{beater:.69, rimRing:.32, hatLength:.81}),
  cajon: kit(.96,.78,1.08,.88,{beater:.79, snareCutoff:6800, hatLength:.78}),
  samba: kit(1.13,1.03,1.15,1.13,{beater:.66, snareRing:.24, rimRing:.34}),
  cinematic: kit(.82,1.47,.80,1.07,{kickTail:1.45, beater:1.31, snareRing:.23, hatLength:1.21}),
  kasik: kit(1.03,.96,.89,1.08,{beater:.86, rimRing:.15, hatLength:.78}),
  glitch: kit(.99,.74,.98,1.13,{beater:1.61, kickTail:.83, hatLength:.56, clapSpacing:.01})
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
  darbukaka: {hz:490, decay:.12, bend:1.14, partial:2.25, edge:.33, slap:.50},
  davuldum:  {hz:74,  decay:.86, bend:1.38, partial:1.57, edge:.40, slap:.46, stick:518},
  davultak:  {hz:276, decay:.15, bend:1.12, partial:2.84, edge:.41, slap:.76, stick:2130},
  bendirdum: {hz:113, decay:.58, bend:1.11, partial:1.61, edge:.27, slap:.12, buzz:.24},
  bendirtek: {hz:269, decay:.28, bend:1.20, partial:2.16, edge:.36, slap:.50, buzz:.46},
  kudumlow:  {hz:146, decay:.62, bend:1.06, partial:1.50, edge:.34, slap:.09, stick:833},
  kudumhigh: {hz:219, decay:.47, bend:1.09, partial:1.49, edge:.40, slap:.14, stick:1160},
  dairedum:  {hz:129, decay:.57, bend:1.17, partial:1.54, edge:.25, slap:.13, jingles:.21},
  dairetek:  {hz:312, decay:.29, bend:1.09, partial:2.05, edge:.39, slap:.48, jingles:.53},
  cajonbass: {hz:88,  decay:.43, bend:1.20, partial:2.39, edge:.31, slap:.26, buzz:.23},
  cajonslap: {hz:246, decay:.18, bend:1.03, partial:1.79, edge:.32, slap:.45, buzz:.92},
  surdo:     {hz:69,  decay:.89, bend:1.11, partial:1.48, edge:.24, slap:.11, stick:283},
  timbale:   {hz:339, decay:.44, bend:1.04, partial:1.51, edge:.57, slap:.21, stick:2410},
  taiko:     {hz:84,  decay:1.24,bend:1.26, partial:1.42, edge:.47, slap:.32, stick:416}
};

// Modal ratios differ for a struck block, bell, and split cymbal pair. Each
// higher partial fades independently so the high end clears before the body.
const RESONATORS = {
  woodblock:  {hz:843, decay:.16, level:.54, modes:[[1,.82],[1.78,.36],[3.09,.17]]},
  ridebell:   {hz:754, decay:1.05,level:.40, modes:[[1,.68],[1.54,.47],[2.11,.25],[3.33,.18]]},
  triangle:   {hz:2386,decay:1.48,level:.31, modes:[[1,.74],[1.47,.38],[2.13,.23],[2.88,.18]]},
  fingerzils: {hz:1838,decay:.69, level:.38, modes:[[1,.55],[1.026,.47],[1.98,.34],[2.33,.26]]},
  gong:       {hz:156, decay:2.42,level:.56, modes:[[1,.56],[1.39,.38],[1.43,.29],[2.57,.20],[4.03,.12]]}
};

export class DrumEngine {
  prepareDrums() { return prepareDrumRoom(this.context); }
  setKit(index, kit) {
    const player=this._players[index];
    if (!player || typeof kit !== 'string' || !Object.hasOwn(KITS,kit)) return;
    player.kit=kit;this._updateBus(player);
  }
  playDrum(instrument, velocity = 100, index = 0, key = null, kitOverride = null, seat = 0, backing = false) {
    const player = this._players[index];
    if (!this.ready || !player || !drumIds.has(instrument) || !Number.isFinite(Number(velocity)) || Number(velocity) <= 0) return false;
    // A loop or a second pad bank may share the same mixer bus. Never change
    // its default kit or cutoff to render an individual hit.
    const kitID = typeof kitOverride === 'string' && Object.hasOwn(KITS,kitOverride) ? kitOverride : player.kit;
    const kit = KITS[kitID];
    const v = Math.pow(clamp(velocity, 0, 127) / 127, 1.2);
    const now = this.context.currentTime;
    const hiHat = instrument === 'closedhat' || instrument === 'openhat' || instrument === 'pedalhat';
    // A muted backing groove must not choke a live open hat on the same seat.
    if (hiHat) for (const hat of [...player.hats]) {
      if (hat.seat === seat && hat.backing === backing) this._release(hat, .018);
    }
    const voice = this._voice(index, instrument, key, null, backing ? seat : null);
    if (!voice) return false;
    if (hiHat) {
      voice.seat = seat;
      voice.backing = backing;
      player.hats.add(voice);
    }
    const out = voice.gain;
    const take = drumTake(this.context,instrument,clamp(velocity,0,127)/127,kitID);
    if (take) {
      // Use the ordinary live/backing gain, choke envelope and voice budget.
      out.gain.setValueAtTime(take.gain,now);
      this._source(voice,take.source,out);
      return true;
    }
    let decay = .3;
    // Envelope a layer before its source ends. This avoids abrupt edges on
    // strong stick and snare transients, while sharing the main choke envelope.
    const fade = (level, seconds) => {
      const layer = this._gain(voice, out, level);
      layer.gain.setValueAtTime(level, now);
      layer.gain.exponentialRampToValueAtTime(.0001, now + seconds);
      return layer;
    };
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
    } else if (instrument === 'pedalhat') {
      decay = .125 * kit.decay * kit.hatLength;
      this._envelope(voice, v * .49, decay, .006);
      this._noise(voice, out, now + decay, 3640, 10900, .89 * kit.noise);
      this._osc(voice, 'sine', 910 * kit.pitch, fade(.19, .039), now + .04);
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
      if (skin.stick) this._osc(voice, 'triangle', skin.stick * kit.pitch,
        fade(.53 * impact * kit.beater, .053), now + .054);
      if (skin.buzz) this._noise(voice, out, now + decay, 550, 3900 + 3650 * v, skin.buzz * kit.noise);
      if (skin.jingles) {
        // The frame moves after the skin strike. Hard hits excite more discs.
        const discs = this._gain(voice, out, .0001);
        discs.gain.setValueAtTime(.0001, now);
        discs.gain.linearRampToValueAtTime(skin.jingles * impact, now + .008);
        discs.gain.exponentialRampToValueAtTime(.0001, now + decay);
        this._noise(voice, discs, now + decay, 3200, 10500, kit.noise);
        for (const hz of [2560, 2730]) this._osc(voice, 'sine', hz * kit.pitch, discs, now + decay, .31);
      }
    } else if (instrument === 'spoons' || instrument === 'masa') {
      // The rebound is a second contact within the same hit, with no timer
      // or repeated MIDI note. Wood closes faster than the loose metal discs.
      const wood = instrument === 'spoons', env = out.gain;
      const rebound = wood ? .012 : .026;
      decay = (wood ? .10 : .38) * kit.decay;
      env.setValueAtTime(.0001, now);
      env.linearRampToValueAtTime(v * (wood ? .64 : .43), now + .001);
      env.exponentialRampToValueAtTime(.022 * v, now + rebound);
      env.linearRampToValueAtTime(v * (wood ? .26 : .37), now + rebound + .0015);
      env.exponentialRampToValueAtTime(.0001, now + decay);
      for (const [hz,level] of wood ? [[1010,.54],[1570,.24],[2730,.16]] : [[2210,.22],[2307,.23],[3620,.18],[4850,.13]])
        this._osc(voice, 'sine', hz * kit.pitch, out, now + decay, level);
      this._noise(voice, out, now + decay, wood ? 850 : 3100, wood ? 6200 : 11000, (wood ? .24 : .93) * kit.noise);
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
    } else if (instrument === 'subkick' || instrument === 'punchkick') {
      const sub = instrument === 'subkick';
      const hz = (sub ? 51 : 58) * kit.pitch;
      decay = (sub ? 1.22 : .37) * kit.decay * Math.sqrt(kit.kickTail);
      this._envelope(voice, v * .92, decay, .001);
      const body = this._osc(voice, 'sine', hz * (sub ? 2.35 : 4.1), out, now + decay);
      body.frequency.exponentialRampToValueAtTime(hz, now + (sub ? .081 : .032));
      body.frequency.exponentialRampToValueAtTime(hz * (sub ? .91 : .74), now + decay);
      // An octave keeps the low kick audible on a phone speaker.
      this._osc(voice, 'triangle', 2 * hz, out, now + decay, sub ? .23 : .32);
      this._noise(voice, fade((sub ? .17 : .63) * kit.beater, .03), now + .031, 1100, 7700);
    } else if (instrument === 'gatesnare') {
      decay = .23 * kit.decay;
      const env = out.gain;
      env.setValueAtTime(.0001, now);
      env.linearRampToValueAtTime(.69 * v, now + .001);
      env.exponentialRampToValueAtTime(.25 * v, now + decay * .25);
      env.linearRampToValueAtTime(.16 * v, now + decay - .013);
      env.exponentialRampToValueAtTime(.0001, now + decay);
      this._noise(voice, out, now + decay, 440, kit.snareCutoff, kit.noise);
      const body = this._osc(voice, 'triangle', 221 * kit.pitch, fade(.94, decay), now + decay);
      body.frequency.exponentialRampToValueAtTime(137 * kit.pitch, now + .075);
    } else if (instrument === 'snap') {
      decay = .12 * kit.decay;
      this._envelope(voice, v * .60, decay, .001);
      this._noise(voice, fade(.91, .06), now + .061, 1370, 8800);
      const snap = this._osc(voice, 'sine', 1530 * kit.pitch, out, now + decay, .59);
      snap.frequency.exponentialRampToValueAtTime(762 * kit.pitch, now + .014);
    } else if (instrument === 'synthtom') {
      decay = .55 * kit.decay;
      this._envelope(voice, v * .73, decay, .001);
      for (const ratio of [1, 1.996]) {
        const osc = this._osc(voice, 'sine', 543 * ratio * kit.pitch, out, now + decay, ratio === 1 ? .83 : .19);
        osc.frequency.exponentialRampToValueAtTime(86 * ratio * kit.pitch, now + decay * .57);
      }
      this._noise(voice, fade(.37, .046), now + .047, 1810, 5400);
    } else if (instrument === 'bitsnare') {
      // Three gated bursts over one short descending drum body.
      decay = .21 * kit.decay;
      this._envelope(voice, .78 * v, decay, .001);
      const body = this._osc(voice, 'triangle', 328 * kit.pitch, out, now + decay, .57);
      body.frequency.exponentialRampToValueAtTime(165 * kit.pitch, now + .025);
      const gate = this._gain(voice, out, .0001);
      for (const offset of [0,.16,.32]) {
        const at = now + offset * decay;
        gate.gain.setValueAtTime(.0001, at);
        gate.gain.linearRampToValueAtTime(kit.noise, at + .001);
        gate.gain.setValueAtTime(kit.noise, at + .10 * decay);
        gate.gain.linearRampToValueAtTime(.0001, at + .12 * decay);
      }
      this._noise(voice, gate, now + decay * .5, 930, 4200 + 4100 * v);
    } else if (instrument === 'bitclick' || instrument === 'zap') {
      const click = instrument === 'bitclick';
      decay = (click ? .061 : .39) * kit.decay;
      this._envelope(voice, v * (click ? .26 : .53), decay, .001);
      const osc = this._osc(voice, click ? 'square' : 'sine', (click ? 2520 : 1560) * kit.pitch, out, now + decay);
      if (click) {
        osc.frequency.setValueAtTime(1260 * kit.pitch, now + .003);
        osc.frequency.setValueAtTime(630 * kit.pitch, now + .007);
      } else {
        osc.frequency.exponentialRampToValueAtTime(164 * kit.pitch, now + decay * .22);
        osc.frequency.exponentialRampToValueAtTime(67 * kit.pitch, now + decay);
      }
    } else if (instrument === 'fmbell') {
      decay = .79 * kit.decay;
      this._envelope(voice, v * .39, decay, .001);
      const hz = 572 * kit.pitch;
      const carrier = this._osc(voice, 'sine', hz, out, now + decay);
      const depth = this._gain(voice, carrier.frequency, 0);
      depth.gain.setValueAtTime(hz * (1.3 + 3.2 * v), now);
      depth.gain.exponentialRampToValueAtTime(1, now + decay * .56);
      this._osc(voice, 'sine', hz * 1.414, depth, now + decay);
    } else if (instrument === 'brushtap' || instrument === 'brushsweep') {
      const sweep = instrument === 'brushsweep';
      decay = (sweep ? .59 : .21) * kit.decay;
      const band = this.context.createBiquadFilter();
      band.type = 'bandpass';
      band.Q.value = sweep ? .59 : .91;
      band.frequency.setValueAtTime((sweep ? 860 : 3370) * kit.pitch, now);
      if (sweep) band.frequency.exponentialRampToValueAtTime(3950 * kit.pitch, now + decay * .48);
      band.frequency.exponentialRampToValueAtTime(1540 * kit.pitch, now + decay);
      band.connect(out);
      voice.nodes.push(band);
      this._envelope(voice, v * .70, decay, sweep ? decay * .35 : .005);
      this._noise(voice, band, now + decay, 510, 9200, kit.noise);
      if (!sweep) this._osc(voice, 'sine', 229 * kit.pitch, out, now + decay, .28);
    } else if (instrument === 'splash' || instrument === 'china') {
      const splash = instrument === 'splash';
      decay = (splash ? .65 : 1.09) * kit.decay;
      this._envelope(voice, v * .45, decay, splash ? .002 : .009);
      this._noise(voice, out, now + decay, splash ? 3350 : 990, 13800, .97 * kit.noise);
      for (const hz of splash ? [2530,3260,4178] : [541,806,1321,1817]) {
        const ring = this._osc(voice, 'triangle', hz * kit.pitch, out, now + decay, splash ? .10 : .14);
        ring.frequency.exponentialRampToValueAtTime(hz * kit.pitch * (splash ? 1.03 : .91), now + decay);
      }
    } else if (Object.hasOwn(RESONATORS,instrument)) {
      const spec = RESONATORS[instrument], gong = instrument === 'gong';
      decay = spec.decay * kit.decay;
      this._envelope(voice, v * spec.level, decay, gong ? .034 : .001);
      for (const [ratio, level] of spec.modes) {
        const hz = spec.hz * ratio * kit.pitch;
        const osc = this._osc(voice, 'sine', hz, ratio === 1 ? out : fade(1, decay * 1.3),
          now + decay, level * (ratio === 1 ? 1 : kit.tone * (.52 + .48 * v)));
        if (gong) osc.frequency.exponentialRampToValueAtTime(hz * .88, now + decay * .37);
      }
      this._noise(voice, fade(gong ? .39 : .26, gong ? .42 : .04), now + (gong ? .43 : .041), gong ? 180 : 1470, 7900);
    } else if (instrument === 'tablabayan' || instrument === 'tabladayan') {
      const bayan = instrument === 'tablabayan';
      decay = (bayan ? .81 : .55) * kit.decay;
      this._envelope(voice, v * .68, decay, .002);
      // Pressure on the bass drum bends the harmonics upward after the strike.
      for (const [ratio, level] of [[1,.69],[2,.31],[3.01,.18],[4.03,.13]]) {
        const hz = (bayan ? 91 : 260) * ratio * kit.pitch;
        const mode = this._osc(voice, 'sine', hz * 1.06, out, now + decay, level);
        mode.frequency.exponentialRampToValueAtTime(hz, now + .024);
        if (bayan) mode.frequency.exponentialRampToValueAtTime(hz * (1.13 + .39 * v), now + .18);
      }
      this._noise(voice, fade(.42 * kit.noise, .041), now + .042, 1140, 6600);
    } else if (instrument === 'pandeiro') {
      decay = .36 * kit.decay;
      this._envelope(voice, v * .58, decay, .002);
      const head = this._osc(voice, 'triangle', 189 * kit.pitch, out, now + decay, .61);
      head.frequency.exponentialRampToValueAtTime(122 * kit.pitch, now + .051);
      this._noise(voice, out, now + decay, 3650, 12500, .87 * kit.noise);
      for (const hz of [2810,2960,3730])
        this._osc(voice, 'sine', hz * kit.pitch, out, now + decay, .13 * (.4 + .6 * v));
    } else {
      this._dispose(voice);
      return false;
    }
    return true;
  }
}
