// SPDX-License-Identifier: AGPL-3.0-or-later
import {WORLD_SCALES, getScale, degreePitch, scaleLabel, groupLabel} from '../shared/world-scales.js';

const defaultMembers=[[5,6,7],[8,9,11],[12,13,14],[15,16,1]];
export const mpeMembers=Object.freeze([2,3,4,5,6,7,8,9,11,12,13,14,15,16]);
const voicings=['note','fifth','fourths','thirds'];
const tr=(lang,en,turkish)=>lang==='tr'?turkish:en;
const escape = s=>String(s).replace(/[&<>"']/g, chr=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[chr]);
export const formatPitch=n=>String(Number(n.toFixed(4)));
function validMembers(members,lowerZone=false) {
  return [...new Set(members.filter(n=>Number.isInteger(n) && n>=(lowerZone?2:1) && n<=16 && n!==10))];
}
export function normalizeBank(value={},slot=0) {
  const midi=['voices','mpe','melody'].includes(value?.midi)?value.midi:'nearest';
  const defaults=midi==='mpe'?mpeMembers:defaultMembers[slot]??defaultMembers[0];
  return {scale:getScale(value?.scale)?.id??'classical.Major',tonic:Number.isInteger(value?.tonic)&&value.tonic>=0&&value.tonic<=127?value.tonic:60,
    voicing:voicings.includes(value?.voicing)?value.voicing:'thirds', midi,
    ...(Array.isArray(value?.mpeChannels)?{mpeChannels:validMembers(value.mpeChannels,true)}:{}),
    ...(Array.isArray(value?.voiceMembers)?{voiceMembers:validMembers(value.voiceMembers)}:{}),
    members:Array.isArray(value?.members)?validMembers(value.members,midi==='mpe'):[...defaults]};
}
export function playsPitches(player) {
  return player.role==='pads' || Object.values(player.buttons??{}).some(m=>m.type==='note'||m.type==='chord') ||
    ['arp','bass'].some(part=>player.accompaniment?.[part] && player.accompaniment[part]!=='off');
}
export function midiTuningMode(player) {
  const mode=player.worldBank?.midi;
  // Role changes preserve pad settings. An inactive pad bank must not move a
  // drum-only or control-only player's output to the MPE master.
  return (mode==='mpe' || mode==='melody') && !playsPitches(player)?'nearest':mode;
}
export const midiMainChannel=player=>midiTuningMode(player)==='mpe'?1:player.channel;
export function midiControlTarget(player,players) {
  if(player.role==='helper') {
    const target=players[player.helperTarget];
    if(target && target!==player && target.midiOutput===player.midiOutput && target.output!=='internal' &&
      (player.channel===midiMainChannel(target) || player.channel===target.channel))return target;
  }
  return player;
}
export function midiMembers(player,players) {
  const bank=normalizeBank(player.worldBank,player.id);
  if(!['voices','mpe'].includes(midiTuningMode(player)))return null;
  const reserved=new Set([10,midiMainChannel(player)]);
  for(const p of players){
    if(!p || p.id===player.id || p.midiOutput!==player.midiOutput || p.output==='internal')continue;
    if(bank.midi==='mpe' && !playsPitches(p) && midiControlTarget(p,players).id===player.id)continue;
    const main=midiMainChannel(p);
    // A lower-zone master is shared by the entire instrument. Two independent
    // players cannot use it as separate instruments on the same output.
    if(bank.midi==='mpe' && main===1)return [];
    reserved.add(main);
    if(playsPitches(p) && ['voices','mpe'].includes(p.worldBank?.midi))
      for(const ch of normalizeBank(p.worldBank,p.id).members)reserved.add(ch);
  }
  return bank.members.filter(c=>!reserved.has(c));
}
// Open intervals use the available degree nearest the musical target (7 or 5
// semitones). Finite pitch collections never gain an invented extra octave.
function nearest(preset,degree,tonic,base,interval) {
  let best=null;
  for(let d=degree+1;d<=degree+preset.steps.length+1;d++){
    const n=degreePitch(preset,d,tonic);if(n===null)break;
    if(best===null||Math.abs(n-base-interval)<Math.abs(best.pitch-base-interval))best={pitch:n,degree:d};
    if(n>=base+interval)break;
  }
  // A tiny remaining fragment cannot supply this open interval.
  return best && Math.abs(best.pitch-base-interval)<=1.5?best:null;
}
export function tonesForDegree(bank,degree,voicing=bank.voicing) {
  const preset=getScale(bank.scale),root=degreePitch(preset,degree,bank.tonic);
  if(root===null)return [];
  if(voicing==='note')return [root];
  if(voicing==='thirds'){
    const pitches=[0,2,4].map(d=>degreePitch(preset,degree+d,bank.tonic));return pitches.includes(null)?[]:pitches;
  }
  const middle=nearest(preset,degree,bank.tonic,root,voicing==='fifth'?7:5);
  if(!middle)return [];
  if(voicing==='fifth')return [root,middle.pitch];
  const top=nearest(preset,middle.degree,bank.tonic,middle.pitch,5);
  return top?[root,middle.pitch,top.pitch]:[];
}
export function applyBank(player,bank) {
  const buttons={...player.buttons};
  for(let i=0;i<8;i++){
    if(buttons[i]?.type==='control')continue;
    const notes=tonesForDegree(bank,i), mode=['hold','oneshot','toggle'].includes(buttons[i]?.mode)&&buttons[i]?.type!=='drum'?buttons[i].mode:'hold';
    buttons[i]=notes.length===0?{type:'off'}:notes.length===1?{type:'note',note:notes[0],mode}:{type:'chord',notes,mode};
    if (notes.length && player.buttons[i]?.sound) buttons[i].sound = player.buttons[i].sound;
  }
  const {songId, songPage, songKey, songEdits, ...settings} = player;
  return {...settings,worldBank:bank,buttons,padPreset:player.sequence?player.padPreset:'custom'};
}
function entries(items,current) {return items.map(([id,label])=>'<option value="'+escape(id)+'"'+(String(current)===String(id)?' selected':'')+'>'+escape(label)+'</option>').join('');}
const collections = {
  classical: ['Classical & chord scales'],
  jazz: ['Jazz'],
  world: [...new Set(WORLD_SCALES.map(s=>s.group))].filter(group=>!['Classical & chord scales','Jazz','Mathematical / experimental'].includes(group)),
  experimental: ['Mathematical / experimental'],
};
function collectionOf(group) {
  return Object.keys(collections).find(key=>collections[key].includes(group)) || 'classical';
}
export function scaleFields(prefix, scaleId, lang) {
  const selected=getScale(scaleId), collection=collectionOf(selected.group), say=(en,local)=>tr(lang,en,local);
  const families=[['classical',say('Classical','Klasik')],['jazz',say('Jazz','Caz')],['world',say('World','Dünya')],['experimental',say('Experimental','Deneysel')]];
  const field=(id,title,items,current)=>'<label><span>'+title+'</span><select id="'+prefix+'-'+id+'">'+entries(items,current)+'</select></label>';
  return field('collection',say('Collection','Koleksiyon'),families,collection)+
    (collection==='world' ? field('tradition',say('Tradition','Gelenek'),collections.world.map(group=>[group,groupLabel(group,lang)]),selected.group) : '')+
    field('scale',say('Scale / makam','Dizi / makam'),WORLD_SCALES.filter(s=>s.group===selected.group).map(s=>[s.id,scaleLabel(s,lang)]),scaleId);
}
export function selectedScale(id,value) {
  if (id.endsWith('-scale')) return getScale(value);
  const group=id.endsWith('-collection') ? collections[value]?.[0] : value;
  return WORLD_SCALES.find(s=>s.group===group);
}
function voiceOptions(lang,selected){
  return entries([['note',tr(lang,'Single note','Tek nota')],['fifth',tr(lang,'Open fifth','Açık beşli')],['fourths',tr(lang,'Stacked fourths','Dörtlü yığını')],['thirds',tr(lang,'Stacked scale thirds','Dizi içi üçlüler')]],selected);
}
export function midiTuningOptions(lang) {
  const say=(en,turkish)=>tr(lang,en,turkish);
  return [
    ['melody',say('Melody · one channel','Melodi · tek kanal')],
    ['mpe',say('Chords · MPE / MIDI Mono','Akorlar · MPE / MIDI Mono')],
    ['voices',say('Separate channels for tuned voices','Komalı sesler ayrı kanallarda')],
    ['nearest',say('Nearest semitone · 12-TET','En yakın yarım ses · 12-TET')]
  ];
}
export function renderWorld(player,lang,noteName) {
  const bank=normalizeBank(player.worldBank,player.id), say=(a,b)=>tr(lang,a,b);
  const field=(name,control)=>'<label><span>'+name+'</span>'+control+'</label>';
  return '<details class="world-bank" id="world-bank"><summary>'+say('Scales, makams & pad assignments','Diziler, makamlar ve pad atamaları')+'</summary><div class="world-fields">'+
    '<div class="scale-filters" id="world-scale-filters">'+scaleFields('world',bank.scale,lang)+'</div>'+
    field(say('Tonic','Karar / kök'),'<select id="world-tonic">'+entries(Array.from({length:128},(_,n)=>[n,noteName(n)+' · '+n]),bank.tonic)+'</select>')+
    field(say('Voicing','Seslendirme'),'<select id="world-voicing">'+voiceOptions(lang,bank.voicing)+'</select>')+'</div>'+
    '<p class="field-help" id="world-preview"></p><button class="button subtle" id="apply-world-bank">'+say('Assign to A–RT','A–RT tuşlarına ata')+'</button>'+
    '<p class="field-help">'+say('Applying a scale bank keeps your pedal and helper assignments.','Bankayı uyguladığında pedal ve yardımcı atamaları korunur.')+'</p>'+
    '<details class="world-midi"><summary>'+say('External MIDI tuning','Harici MIDI akordu')+'</summary><div class="world-fields">'+
    field('MIDI','<select id="world-midi">'+entries(midiTuningOptions(lang),bank.midi)+'</select>')+
    field(say('Reserved voice channels','Ayrılan ses kanalları'),'<input id="world-members" type="text" inputmode="text" '+(['voices','mpe'].includes(bank.midi)?'':'disabled')+' value="'+bank.members.join(', ')+'">')+
    '</div><button class="button subtle" id="save-world-midi">'+say('Save MIDI tuning','MIDI akordunu kaydet')+'</button><p class="field-help">'+say('Voice channels are used in the multi-channel modes. On a shared MIDI port, reserve separate channels for each instrument. Channel 10 is for drums.','Çok kanallı modlar ses kanallarını kullanır. Aynı MIDI portunu paylaşan enstrümanların her birine ayrı kanallar ayır. Kanal 10 davullar içindir.')+'</p></details></details>';
}
export function renderDegreePicker(bank,lang,noteName,isChord,open=false) {
  const s=getScale(bank.scale),say=(a,b)=>tr(lang,a,b);
  const n=Math.min(s.steps.length+(s.octavePeriodic?1:0),128),degrees=[];
  for(let i=0;i<n;i++){const p=degreePitch(s,i,bank.tonic);if(p!==null)degrees.push([i,(i+1)+' · '+noteName(p)]);}
  return '<details id="degree-library" class="world-bank"'+(open?' open':'')+'><summary>'+say('Choose from a scale','Diziden seç')+'</summary><div class="world-fields">'+
    scaleFields('degree',bank.scale,lang)+'<label>'+say('Tonic','Karar / kök')+'<select id="degree-tonic">'+entries(Array.from({length:128},(_,n)=>[n,noteName(n)]),bank.tonic)+'</select></label><label>'+say('Degree','Derece')+'<select id="edit-degree">'+entries(degrees,0)+'</select></label>'+
    (isChord?'<label>'+say('Voicing','Seslendirme')+'<select id="edit-voicing">'+voiceOptions(lang,bank.voicing==='note'?'thirds':bank.voicing)+'</select></label>':'')+
    '</div><button type="button" class="button subtle" id="use-world-degree">'+say('Use these pitches','Bu perdeleri kullan')+'</button></details>';
}
