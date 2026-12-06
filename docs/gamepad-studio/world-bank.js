// SPDX-License-Identifier: AGPL-3.0-or-later
import {WORLD_SCALES, getScale, degreePitch, scaleLabel, groupLabel} from '../shared/world-scales.js';

const defaultMembers=[[5,6,7],[8,9,11],[12,13,14],[15,16,1]];
const voicings=['note','fifth','fourths','thirds'];
const tr=(lang,en,turkish)=>lang==='tr'?turkish:en;
const escape = s=>String(s).replace(/[&<>"']/g, chr=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[chr]);
export const formatPitch=n=>String(Number(n.toFixed(4)));
export function normalizeBank(value={},slot=0) {
  return {scale:getScale(value?.scale)?.id??'classical.Major',tonic:Number.isInteger(value?.tonic)&&value.tonic>=0&&value.tonic<=127?value.tonic:60,
    voicing:voicings.includes(value?.voicing)?value.voicing:'thirds', midi:value?.midi==='voices'?'voices':'nearest',
    members:Array.isArray(value?.members)?[...new Set(value.members.filter(n=>Number.isInteger(n)&&n>=1&&n<=16&&n!==10))]:[...defaultMembers[slot]]};
}
export function midiMembers(player,players) {
  const bank=normalizeBank(player.worldBank,player.id);
  if(bank.midi==='nearest')return null;
  const reserved=new Set([10,player.channel]);
  for(const p of players){
    if(!p || p.id===player.id || p.midiOutput!==player.midiOutput || p.output==='internal')continue;
    reserved.add(p.channel);
    if(p.worldBank?.midi==='voices')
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
  }
  return {...player,worldBank:bank,buttons,padPreset:player.sequence?player.padPreset:'custom'};
}
function entries(items,current) {return items.map(([id,label])=>'<option value="'+escape(id)+'"'+(String(current)===String(id)?' selected':'')+'>'+escape(label)+'</option>').join('');}
function library(lang,id){
  const groups=new Map();
  for(const s of WORLD_SCALES) {if(!groups.has(s.group))groups.set(s.group,[]);groups.get(s.group).push([s.id,scaleLabel(s,lang)]);}
  return [...groups].map(([g,scales])=>'<optgroup label="'+escape(groupLabel(g,lang))+'">'+entries(scales,id)+'</optgroup>').join('');
}
function voiceOptions(lang,selected){
  return entries([['note',tr(lang,'Single note','Tek nota')],['fifth',tr(lang,'Open fifth','Açık beşli')],['fourths',tr(lang,'Stacked fourths','Dörtlü yığını')],['thirds',tr(lang,'Stacked scale thirds','Dizi içi üçlüler')]],selected);
}
export function renderWorld(player,lang,noteName) {
  const bank=normalizeBank(player.worldBank,player.id), say=(a,b)=>tr(lang,a,b);
  const field=(name,control)=>'<label><span>'+name+'</span>'+control+'</label>';
  return '<details class="world-bank" id="world-bank"><summary>'+say('Scales, makams & pad assignments','Diziler, makamlar ve pad atamaları')+'</summary><div class="world-fields">'+
    field(say('Scale / makam','Dizi / makam'),'<select id="world-scale">'+library(lang,bank.scale)+'</select>')+
    field(say('Tonic','Karar / kök'),'<select id="world-tonic">'+entries(Array.from({length:128},(_,n)=>[n,noteName(n)+' · '+n]),bank.tonic)+'</select>')+
    field(say('Voicing','Seslendirme'),'<select id="world-voicing">'+voiceOptions(lang,bank.voicing)+'</select>')+'</div>'+
    '<p class="field-help" id="world-preview"></p><button class="button subtle" id="apply-world-bank">'+say('Assign to A–RT','A–RT tuşlarına ata')+'</button>'+
    '<p class="field-help">'+say('For a single assignment, click its control on the controller diagram. Pedal and helper assignments are kept when you apply a bank.','Tek bir atama için kol çiziminde ilgili tuşa tıkla. Bankayı uyguladığında pedal ve yardımcı atamaları korunur.')+'</p>'+
    '<details class="world-midi"><summary>'+say('External MIDI tuning','Harici MIDI akordu')+'</summary><div class="world-fields">'+
    field('MIDI','<select id="world-midi">'+entries([['voices',say('Per-note pitch bend','Nota başına perde bükme')],['nearest',say('Single channel · nearest 12-TET','Tek kanal · en yakın 12-TET')]],bank.midi)+'</select>')+
    field(say('Reserved voice channels','Ayrılan ses kanalları'),'<input id="world-members" type="text" inputmode="text" value="'+bank.members.join(', ')+'">')+
    '</div><button class="button subtle" id="save-world-midi">'+say('Save MIDI tuning','MIDI akordunu kaydet')+'</button><p class="field-help">'+say('Route the main and voice channels to the same sound with ±2-semitone bend range. Reserve these voice channels exclusively on this MIDI port. Channel 10 and other active player routes are excluded.','Ana kanalı ve ses kanallarını ±2 yarım ses bükme aralığıyla aynı sese yönlendir. Bu ses kanallarını MIDI portunda yalnızca bu enstrümana ayır. Kanal 10 ve etkin diğer oyuncuların kanalları dışarıda tutulur.')+'</p></details></details>';
}
export function renderDegreePicker(player,lang,noteName,isChord) {
  const bank=normalizeBank(player.worldBank,player.id),s=getScale(bank.scale),say=(a,b)=>tr(lang,a,b);
  const n=Math.min(s.steps.length+(s.octavePeriodic?1:0),128),degrees=[];
  for(let i=0;i<n;i++){const p=degreePitch(s,i,bank.tonic);if(p!==null)degrees.push([i,(i+1)+' · '+noteName(p)]);}
  return '<details class="world-bank"><summary>'+say('Pick a scale degree','Diziden derece seç')+' · '+escape(scaleLabel(s,lang))+'</summary><div class="world-fields"><label>'+say('Degree','Derece')+'<select id="edit-degree">'+entries(degrees,0)+'</select></label>'+
    (isChord?'<label>'+say('Voicing','Seslendirme')+'<select id="edit-voicing">'+voiceOptions(lang,bank.voicing==='note'?'thirds':bank.voicing)+'</select></label>':'')+
    '</div><button type="button" class="button subtle" id="use-world-degree">'+say('Use these pitches','Bu perdeleri kullan')+'</button></details>';
}
