// SPDX-License-Identifier: AGPL-3.0-only
import {studioSample,startSampleNode,sampleCutoff} from '../shared/studio-bank.mjs';
import {groups,models} from './hand-bank.c058611285ea96603ebe72e82848943062c80216.mjs';
import {strikeShape,strikeMode} from './tone-dynamics.c058611285ea96603ebe72e82848943062c80216.mjs';
import {studioLayers} from './studio-synth.c058611285ea96603ebe72e82848943062c80216.mjs';

export {warmInstrument,installStudioSwitch} from '../shared/studio-bank.mjs';

// Keep the original three local waves and all saved instrument IDs.
const frozen = value => {
  if (value && typeof value === "object") {
    for (const item of Object.values(value)) frozen(item);
    Object.freeze(value);
  }
  return value;
};

export const handToneGroups = frozen([
  {id:"basic",name:{en:"Basic waves",tr:"Temel dalgalar"}},
  ...groups,
]);
export const handTones = frozen([
  {id:"triangle",group:"basic",kind:"wave",name:{en:"Triangle",tr:"Üçgen"}},
  {id:"sine",group:"basic",kind:"wave",name:{en:"Sine",tr:"Sinüs"}},
  {id:"sawtooth",group:"basic",kind:"wave",name:{en:"Sawtooth",tr:"Testere dişi"}},

  ...models,
]);

const tones = new Map(handTones.map(tone=>[tone.id,tone]));
export const isHandTone = id => tones.has(id);

// One cache per audio context. No blocking fetch, per-frame synthesis or shared
// state between players. A played pitch is always one owner in output.mjs,
// including when that pitch is a unison pair, a struck bar or a bell.
export function createHandVoiceFactory(context,depth) {
  const waves = new Map();
  const rate = context.sampleRate || 48000, ceiling = rate*.46;
  let noise;

  function harmonicWave(sound) {
    if (!waves.has(sound.id)) {
      const imaginary=Float32Array.from([0,...sound.partials]);
      waves.set(sound.id,context.createPeriodicWave(new Float32Array(imaginary.length),imaginary,{disableNormalization:true}));
    }
    return waves.get(sound.id);
  }
  function airBuffer() {
    if (!noise) {
      noise=context.createBuffer(1,rate,rate);
      const samples=noise.getChannelData(0);
      for (let i=0;i<samples.length;i++) samples[i]=Math.random()*2-1;
    }
    return noise;
  }

  return function createVoice(id,pitch,bend,velocity=90) {
    const zone=studioSample(context,id,pitch,velocity);
    if(zone){
      const source=startSampleNode(context,zone,pitch);
      const filter=context.createBiquadFilter(),amp=context.createGain();
      amp.gain.value=0;
      filter.type='lowpass';filter.Q.value=.45;
      source.connect(filter);filter.connect(amp);
      source.detune.value=bend;
      const ratio=1/(440*2**((zone.midi-69)/12));
      const pitchPart={osc:{frequency:source.playbackRate,detune:source.detune},ratio,offset:0};
      const model={...tones.get(id),adsr:[.0015,.08,1,zone.release],naturalDecay:0};
      return {
        id,model,amp,osc:source,oscillators:[pitchPart],recorded:true,
        strike(at,attack,v){filter.frequency.setValueAtTime(sampleCutoff(context,zone,v),at);},
        begin(at,destination){
          depth.connect(source.detune);amp.connect(destination);source.start(at);
        },
        stop(at){source.stop(at);},
        detach(){
          try{depth.disconnect(source.detune);}catch{}
          source.disconnect();amp.disconnect();filter.disconnect();
        }
      };
    }
    const sound=tones.get(id);
    const model=sound.kind==="wave" ? null : sound;
    const frequency=440*2**((pitch-69)/12);
    const amp=context.createGain(), oscillators=[], sources=[], nodes=[amp], modes=[];
    amp.gain.value=0;
    let filter, energy, hiss, color, studio;
    function oscillator(ratio,offset,volume,table,layer) {
      const osc=context.createOscillator();
      if (table) osc.setPeriodicWave(table);
      else if (!model) osc.type=id;
      else if (model.kind==="harmonic") osc.setPeriodicWave(harmonicWave(model));
      else osc.type="sine";
      osc.frequency.value=frequency*ratio;
      osc.detune.value=bend+offset;
      if (layer) osc.connect(layer);
      else if (model) {
        const blend=context.createGain();blend.gain.value=volume;
        if (ratio>1) modes.push({gain:blend.gain,volume,ratio});
        osc.connect(blend);blend.connect(filter);nodes.push(blend);
      } else osc.connect(amp);
      oscillators.push({osc,ratio,offset});sources.push(osc);nodes.push(osc);
    }
    if (!model) oscillator(1,0,1);
    else {
      filter=context.createBiquadFilter();filter.type="lowpass";filter.Q.value=.6;
      energy=context.createGain();
      filter.connect(energy);energy.connect(amp);nodes.push(filter,energy);
      // Absolute partial normalization keeps a dense chord bounded even at
      // the instant its attacks line up. Pair offsets have zero weighted mean.
      const norm=model.gain/model.partials.reduce((sum,n)=>sum+Math.abs(n),0);
      if (model.studio) {
        studio=studioLayers(context,model,filter,nodes,(wave,offset,layer)=>oscillator(1,offset,1,wave,layer));
      } else if (model.kind==="inharmonic") {
        model.ratios.forEach((ratio,i)=>{
          if (i===0 || frequency*ratio<ceiling) oscillator(ratio,0,model.partials[i]*norm);
        });
      } else if (model.pair) {
        oscillator(1,-model.pair*.32,norm*.68);
        oscillator(1, model.pair*.68,norm*.32);
      } else oscillator(1,0,norm);
      if (model.noise || model.air) {
        const air=context.createBufferSource();air.buffer=airBuffer();air.loop=true;
        color=context.createBiquadFilter();color.type="bandpass";color.Q.value=.8;
        hiss=context.createGain();air.connect(color);color.connect(hiss);hiss.connect(filter);
        sources.push(air);nodes.push(air,color,hiss);
      }
    }

    function strike(at,attack,velocity,hz) {
      if (!model) return;
      // This separate decay keeps a pluck from coming back to life when a
      // different chord owner, or the live sustain slider, changes its gain.
      energy.gain.cancelScheduledValues(at);
      energy.gain.setValueAtTime(1,at);
      if (model.naturalDecay) energy.gain.setTargetAtTime(0,at+attack,model.naturalDecay);
      studio?.(at,attack,velocity/127);
      const shape=strikeShape(model,hz,velocity/127);
      const cutoff=Math.min(ceiling,shape.cutoff);
      for (const {gain,volume,ratio} of modes) strikeMode(gain,volume,ratio,model,velocity/127,at);
      filter.frequency.cancelScheduledValues(at);
      filter.frequency.setValueAtTime(Math.min(ceiling,(1+shape.bloom)*cutoff),at);
      if (model.brightnessDecay) filter.frequency.setTargetAtTime(cutoff,at,model.brightnessDecay);
      if (hiss) {
        color.frequency.value=Math.min(ceiling,Math.max(1000,hz*4));
        hiss.gain.cancelScheduledValues(at);
        hiss.gain.setValueAtTime(shape.noise+model.air,at);
        hiss.gain.setTargetAtTime(model.air,at,.013);
      }
    }
    const osc=oscillators[0].osc;
    return {
      id,model,amp,osc,oscillators,strike,
      begin(at,destination) {
        for (const part of oscillators) depth.connect(part.osc.detune);
        amp.connect(destination);
        for (const source of sources) {
          if (source.buffer) source.start(at,Math.random()*source.buffer.duration);
          else source.start(at);
        }
      },
      stop(at) { for (const source of sources) source.stop(at); },
      detach() {
        for (const part of oscillators) depth.disconnect(part.osc.detune);
        for (const node of nodes) node.disconnect();
      }
    };
  };
}
