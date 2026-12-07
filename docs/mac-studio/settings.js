// SPDX-License-Identifier: AGPL-3.0-or-later
import {getScale} from '../shared/world-scales.js';
import {helperPedal,mapReading} from './device-controls.js';
import {instrumentSettings} from './instrument-modes.js';
import {normalizeTouchBarProfile} from './touchbar-studio.js';
import {DRUM_KITS} from '../mobile-studio/pad-library.js';

export const deviceNames = ['trackpad', 'mouse'];
export const sources = ['x', 'y', 'size', 'pressure', 'touch'];
export const targets = ['pitch', 'vibrato', 'expression', 'filter', 'sustain', 'cc'];
export const slotActions = ['note', 'drum', 'cc', 'sustain', 'pitch', 'panic'];
export const clamp = (v, lo=0, hi=1) => Math.min(hi, Math.max(lo, v));
const integer = (value, fallback, lo, hi) => Number.isFinite(value) ? clamp(Math.round(value),lo,hi) : fallback;
const choice = (v, values, fallback) => values.includes(v) ? v : fallback;
const short = (v, n) => typeof v === 'string' ? v.trim().slice(0,n) : '';
const object = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};

export function mapping(raw) {
  const m = object(raw);
  if (!sources.includes(m.source) || !targets.includes(m.target)) return null;
  return {source:m.source, target:m.target, cc:integer(m.cc,1,0,119),
    response:m.response==='relative'?'relative':'absolute',
    reference:Number.isFinite(m.reference)?clamp(m.reference):(m.target==='pitch'?0.5:m.target==='expression'?1:0),
    gain:Number.isFinite(m.gain)?clamp(m.gain,.1,6):1,smoothing:integer(m.smoothing,0,0,250),
    min:integer(m.min,0,0,127), max:integer(m.max,127,0,127)};
}
function cleanMappings(rows, defaults) {
  if (!Array.isArray(rows)) return defaults.map(mapping);
  return rows.slice(0,32).map(mapping).filter(Boolean);
}
function deviceConfig(raw) {
  const d = object(raw);
  return {
    role:choice(d.role,['instrument','helper','off'],'instrument'),
    mode:choice(d.mode,['fretted','fretless','drums'],'fretted'),
    root:integer(d.root,0,0,11), octave:integer(d.octave,4,0,8), scale:(getScale(d.scale) || getScale('major')).id,
    vibrato:d.vibrato!==false, kit:choice(d.kit,DRUM_KITS.map(k=>k.id),DRUM_KITS[0].id),
    instrumentMappings:cleanMappings(d.instrumentMappings,[]),
    ...instrumentSettings(d),pedal:helperPedal(d.pedal),
    helperMappings:cleanMappings(d.helperMappings,[{source:'x',target:'pitch'},{source:'y',target:'expression'}]),
  };
}
const initialSlots = [
  ['C4','note',60],['E4','note',64],['G4','note',67],['Kick','drum',36],
  ['Snare','drum',38],['Mod','cc',1],['Sustain','sustain',64],['Bend','pitch',0],
];
export function touchbarSlot(raw, i) {
  const s = object(raw), [label,action,value] = initialSlots[i];
  const assigned=choice(s.action,slotActions,action);
  return {label:short(s.label,22) || label,action:assigned,
    value:integer(s.value,value,0,assigned==='cc'?119:127),
    release:assigned==='sustain'?choice(s.release,['slide','spring','keep'],'slide'):choice(s.release,['spring','keep'],'spring')};
}
export function setup(raw={}) {
  raw=object(raw);
  const r=object(raw.output), l=object(raw.lid), h=object(raw.haptic);
  let low=integer(l.low,50,5,170), high=integer(l.high,135,10,175);
  if(high-low<5){low=50;high=135;}
  return {version:1,
    trackpad:{...deviceConfig(raw.trackpad),forceClickToPlay:raw.trackpad?.forceClickToPlay===true}, mouse:deviceConfig(raw.mouse),
    output:{mode:choice(r.mode,['internal','midi','both'],'internal'),output:short(r.output,256),
      input:short(r.input,256), channel:integer(r.channel,1,1,16),tuned:r.tuned!==false},
    volume:Number.isFinite(raw.volume)?clamp(raw.volume):0.72,
    haptic:{enabled:h.enabled!==false,pattern:choice(h.pattern,['generic','alignment','levelChange'],'alignment'),
      trigger:choice(h.trigger,['attack','fret','drum','all'],'attack')},
    lid:{target:choice(l.target,['off','sustain','expression','filter','wah','vibrato','pitch','cc'],'sustain'),
      low,high,curve:choice(l.curve,['linear','soft','fast'],'linear'),smoothing:choice(l.smoothing,[0,40,100,200],0),mode:choice(l.mode,['continuous','switch'],'switch'),invert:l.invert===true,
      threshold:integer(l.threshold,55,1,99),behavior:choice(l.behavior,['momentary','lock'],'momentary'),cc:integer(l.cc,11,0,119)},
    touchbarProfile:normalizeTouchBarProfile(raw.touchbarProfile),
    slots:initialSlots.map((_,i)=>touchbarSlot(raw.slots?.[i],i)),
  };
}
export function lidPosition(degrees, config) {
  const value=clamp((degrees-config.low)/(config.high-config.low));
  return config.invert ? 1-value : value;
}
export function mappedValue(map,contact) {
  return mapReading(map,contact,globalThis.performance.now());
}
