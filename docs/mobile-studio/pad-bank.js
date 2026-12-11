// SPDX-License-Identifier: AGPL-3.0-or-later
import {degreePitch} from '../shared/world-scales.js';
import {isPadSound, PAD_SOUNDS, PAD_SOUND_GROUPS} from './pad-sounds.js';

const sounds = new Map(PAD_SOUNDS.map(sound=>[sound.id,sound]));
export function soundName(id,lang) {
  const sound = sounds.get(id);
  return sound?.name[lang] || sound?.name.en || '';
}
export function soundOptions(select,selected,lang,inherit='') {
  const options=inherit?[new Option(inherit,'')]:[];
  for(const group of PAD_SOUND_GROUPS) {
    const section=document.createElement('optgroup');
    section.label=group.name[lang]||group.name.en;
    for(const sound of PAD_SOUNDS) {
      if(sound.group===group.id)section.append(new Option(soundName(sound.id,lang),sound.id));
    }
    if(section.children.length)options.push(section);
  }
  select.replaceChildren(...options);
  select.value=selected;
}
const names = {en:['C','D♭','D','E♭','E','F','F♯','G','A♭','A','B♭','B'],tr:['Do','Re♭','Re','Mi♭','Mi','Fa','Fa♯','Sol','La♭','La','Si♭','Si']};
export const voicings=['stack','single','drone'];
export function pitchName(pitch,lang,octave=false) {
  const note=Math.round(pitch),delta=(pitch-note)*100;
  const arrow=Math.abs(delta)<.05?'':delta>0?'↑':'↓';
  return names[lang][note%12]+(octave?Math.floor(note/12)-1:'')+arrow;
}
export function validPad(input) {
  if(!Array.isArray(input?.notes)||!input.notes.length||input.notes.length>8)return null;
  if(input.notes.some(n=>!Number.isFinite(n)||n<0||n>127))return null;
  return {name:typeof input.name==='string'?input.name.trim().slice(0,32):'',notes:[...new Set(input.notes)],
    ...(isPadSound(input.sound)?{sound:input.sound}:{})};
}
export function defaultPad(preset,tonic,index,voicing='stack') {
  const root=degreePitch(preset,index,tonic);
  if(root===null)return [];
  if(voicing==='single')return [root];
  if(voicing==='drone')return [...new Set([root,degreePitch(preset,0,tonic)])].filter(n=>n!==null);
  return [root,degreePitch(preset,index+2,tonic),degreePitch(preset,index+4,tonic)].filter(n=>n!==null);
}
export function resolvePad(preset,root,index,voicing,overrides,lang) {
  const custom=validPad(overrides?.[index]), notes=custom?.notes??defaultPad(preset,60+root,index,voicing);
  const roman=['I','II','III','IV','V','VI','VII'];
  let degree=String(index+1);
  if(index<7)degree=roman[index];
  if(index===7&&preset.steps.length===7&&preset.octavePeriodic)degree='I↑';
  if(!notes.length)return {notes,degree,name:'—',quality:'unassigned'};
  const kind=notes.length===3?{'4,7':'major','3,7':'minor','3,6':'dim','4,8':'augmented'}[[notes[1]-notes[0],notes[2]-notes[0]].join(',')]:null;
  const labels={major:'',minor:'m',dim:'°',augmented:'+'};
  if(kind==='minor'||kind==='dim')degree=degree.toLowerCase()+(kind==='dim'?'°':'');
  return {notes,degree,name:custom?.name||pitchName(notes[0],lang)+(labels[kind]||''),quality:custom?'customPad':kind||(notes.length===1?'single':voicing),
    ...(custom?.sound?{sound:custom.sound}:{})};
}
export function bankKey(preset,root) {return preset.id+'@'+root;}
