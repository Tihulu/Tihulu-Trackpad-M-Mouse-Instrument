// SPDX-License-Identifier: AGPL-3.0-or-later
// Coordinates here have their origin at the top left, including companion input.
import {getScale, degreePitch} from '../shared/world-scales.js';
import {validPad} from '../mobile-studio/pad-bank.js';
import {validDrum, DRUM_KITS, DEFAULT_DRUMS} from '../mobile-studio/pad-library.js';
import {DRUM_NOTES} from '../mobile-studio/music.js';

export const instruments=['fretted','fretless','drums','chords','guitar','strings','piano'];
export const tunings={standard:[64,59,55,50,45,40],dropD:[64,59,55,50,45,38],openG:[62,59,55,50,43,38],bass:[43,38,33,28]};
export const responses={standard:[2,1,.06,.21],sensitive:[2,.5,.03,.25],controlled:[2,1.5,.12,.35]};
const inRange=(value,lo,hi)=>Number.isFinite(value)&&value>=lo&&value<=hi;
const clamp=(v,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v));
const value=(v,lo,hi,fallback)=>inRange(v,lo,hi)?v:fallback;
const choice=(v,options,fb)=>options.includes(v)?v:fb;
const validInts=(a,n,m,lo,hi)=>Array.isArray(a)&&a.length>=n&&a.length<=m&&a.every(v=>Number.isInteger(v)&&inRange(v,lo,hi));
export const isString=mode=>mode==='guitar'||mode==='strings';

export function instrumentSettings(raw={}) {
  const frets=Math.round(value(raw.frets,4,24,12));
  const openNotes=validInts(raw.openNotes,3,8,0,127-frets)?[...raw.openNotes]:null;
  const cents=raw.fretCents;
  const fretCents=validInts(cents,2,107,0,frets*100)&&cents[0]===0&&cents.every((v,i)=>!i||v>cents[i-1])?[...cents]:null;
  return {
    mode:choice(raw.mode,instruments,'fretted'), tuning:choice(raw.tuning,Object.keys(tunings),'standard'),
    frets,openNotes,fretCents,division:choice(raw.division,[12,24,53],12),
    stringBend:raw.stringBend===true,stringGlide:raw.stringGlide===true,
    bendRange:value(raw.bendRange,.5,12,2),bendTravel:value(raw.bendTravel,.25,2,1),
    bendDead:value(raw.bendDead,0,.2,.06),glideMargin:value(raw.glideMargin,0,.45,.21),
    trigger:choice(raw.trigger,['touch','size','pressure','click'],'touch'),
    threshold:value(raw.threshold,0,1,.5), velocityMode:choice(raw.velocityMode,['auto','size','pressure','fixed'],'auto'),
    fixedVelocity:Math.round(value(raw.fixedVelocity,1,127,96)),
    orientation:choice(raw.orientation,['horizontal','vertical'],'horizontal'),
    span:Math.round(value(raw.span,1,96,12)),zoneWidth:value(raw.zoneWidth,.45,2.5,1),
    padLayout:choice(raw.padLayout,['grid8','grid12','grid16','strip8','strip12','strip16'],'grid16'),
    chordSlots:Array.from({length:8},(_,i)=>validPad(raw.chordSlots?.[i])),
    drumSlots:Array.from({length:16},(_,i)=>validDrum(raw.drumSlots?.[i])),
    sizeSustain:raw.sizeSustain===true,sustainThreshold:value(raw.sustainThreshold,0,1,.65),
    maxContacts:Math.round(value(raw.maxContacts,1,24,24)),surfaceChannel:Math.round(value(raw.surfaceChannel,0,16,0)),separateSustain:raw.separateSustain===true,
    surfaceRoute:choice(raw.surfaceRoute,['sound','motor','both'],'sound'),motorGain:value(raw.motorGain,0,1,.7),
  };
}

export function contactVelocity(cfg, sample) {
  const pressure=Number.isFinite(sample.pressure)?sample.pressure:undefined;
  const size=Number.isFinite(sample.size)?sample.size:undefined;
  const level=cfg.velocityMode==='size'?size:cfg.velocityMode==='pressure'?pressure:cfg.velocityMode==='auto'?(pressure??size):undefined;
  return level===undefined?(cfg.fixedVelocity??96):Math.max(1,Math.round(clamp(level,.05,1)*127));
}

export function isAdmitted(cfg, sample) {
  if(!cfg.trigger||cfg.trigger==='touch')return true;
  if(cfg.trigger==='click')return sample.pressed===true;
  const sensed=sample[cfg.trigger];
  return Number.isFinite(sensed)&&clamp(sensed)>=cfg.threshold;
}

export function orientPoint(source,cfg,x,y) {
  return source==='mouse'&&cfg.orientation==='vertical'?{x:1-y,y:x}:{x,y};
}
export function padShape(cfg) {
  if(cfg.mode==='chords')return {columns:4,rows:2,count:8};
  const style=cfg.padLayout??'grid16',count=Number(style.match(/\d+/)?.[0])||16;
  const columns=style.startsWith('strip')?count:4;
  return {columns,rows:count/columns,count};
}
export function hitPad(cfg,x,y) {
  const {columns,rows}=padShape(cfg);
  return Math.min(rows-1,Math.floor(clamp(y)*rows))*columns+Math.min(columns-1,Math.floor(clamp(x)*columns));
}

export function assignedDrums(cfg) {
  const bank=(DRUM_KITS.find(k=>k.id===cfg.kit)?.bank??DEFAULT_DRUMS);
  return bank.slice(0,padShape(cfg).count).map((pad,i)=>cfg.drumSlots?.[i]??pad);
}
export {DRUM_NOTES};
export function chordAt(cfg,index) {
  const override=cfg.chordSlots?.[index];
  if(override)return override;
  const scale=getScale(cfg.scale)||getScale('major'),tonic=12*(cfg.octave+1)+cfg.root;
  const notes=[index,index+2,index+4].map(i=>degreePitch(scale,i,tonic)).filter(n=>Number.isFinite(n)&&n<=127);
  return {name:'',notes};
}
export function melodyLayout(cfg) {
  const scale=getScale(cfg.scale)||getScale('major');
  const tonic=Math.min(127,12*(cfg.octave+1)+cfg.root),top=Math.min(127,tonic+(cfg.span??12));
  const pitches=[];
  for(let i=0;i<=512;i++){
    const p=degreePitch(scale,i,tonic);
    if(!Number.isFinite(p)||p>top+.00001)break;
    pitches.push(Math.min(127,p));
  }
  // Zone width adjusts the number of playable degrees, as in the native fretted surface.
  if(cfg.mode==='fretted' && cfg.zoneWidth && cfg.zoneWidth!==1 && scale.octavePeriodic) {
    const count=clamp(Math.round(pitches.length/cfg.zoneWidth),1,128);
    pitches.length=0;
    for(let i=0;i<count;i++){const n=degreePitch(scale,i,tonic);if(!Number.isFinite(n)||n>127)break;pitches.push(n);}
  }
  return {mode:cfg.mode,tonic,top,pitches:pitches.length?pitches:[tonic]};
}

export function stringRows(cfg) {return cfg.openNotes??tunings[cfg.tuning]??tunings.standard;}
export function fretOffsets(cfg) {
  if(cfg.fretCents)return cfg.fretCents.map(v=>v/100);
  const division=cfg.division??12, frets=cfg.frets??12;
  return Array.from({length:Math.floor(frets*division/12)+1},(_,i)=>12*i/division);
}
export function stringPitch(cfg, state, x, y) {
  const rows=stringRows(cfg), n=rows.length, candidate=Math.min(n-1,Math.floor(y*n));
  if(state.row===undefined || !cfg.stringBend ||
      (cfg.stringGlide && (y<(state.row-cfg.glideMargin)/n||y>(state.row+1+cfg.glideMargin)/n))) {
    state.row=candidate;state.origin=y;
  }
  const d=(state.origin-y)*n,range=cfg.bendRange??2;
  const bend=cfg.stringBend?Math.sign(d)*range*clamp((Math.abs(d)-cfg.bendDead)/(cfg.bendTravel-cfg.bendDead)):0;
  const offsets=state.offsets??(state.offsets=fretOffsets(cfg));
  const fret=Math.min(offsets.length-1,Math.floor(x*offsets.length));
  return {pitch:clamp(rows[state.row]+(cfg.mode==='strings'?x*cfg.frets:offsets[fret])+bend,0,127),row:state.row,fret};
}
