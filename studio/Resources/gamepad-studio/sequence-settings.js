// SPDX-License-Identifier: AGPL-3.0-or-later
import { SEQUENCE_PATTERNS } from './sequencer.js';

export function sequencePart(preset) {
  if(preset==='bass-seq')return 'bass';
  if(preset==='synth-seq')return 'synth';
  return null;
}

export function sequenceSettings(part, raw, slot) {
  const options=raw??{};
  const validSource=Number.isInteger(options.source)&&options.source>=0&&options.source<4;
  const gate=Number.isFinite(options.gate)?Math.min(.95,Math.max(.10,options.gate)):.7;
  const patterns=SEQUENCE_PATTERNS[part];
  return {
    source:validSource?options.source:slot,
    pattern:patterns.includes(options.pattern)?options.pattern:(part==='bass'?'groove':'up'),
    rate:['1/4','1/8','1/16'].includes(options.rate)?options.rate:'1/8',
    gate,playChord:options.playChord===true,
  };
}

export function enterSequencePreset(player,preset) {
  const part=sequencePart(preset);
  const next={...player,padPreset:preset,sequence:sequenceSettings(part,player.sequence,player.id)};
  if(!['notes','dj','bass'].includes(player.padPreset))return next;
  // Factory note/sample layouts need chord pads for the first phrase. Preserve hand-built mappings.
  const roots=[60,62,64,65,67,69,71,72];
  const thirds=[4,3,3,4,4,3,3,4];
  const buttons={...player.buttons};
  roots.forEach((root,i)=>{
    if(!['note','chord'].includes(buttons[i]?.type))return;
    buttons[i]={type:'chord',notes:[root,root+thirds[i],root+(i===6?6:7)],mode:'hold'};
    if (player.buttons[i].sound) buttons[i].sound=player.buttons[i].sound;
  });
  return {...next,buttons};
}
