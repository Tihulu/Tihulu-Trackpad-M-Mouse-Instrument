// SPDX-License-Identifier: AGPL-3.0-or-later
import {panelControls,assignableCCs,canonicalPanelAction,customAction} from './panel-controls.6988026f47b1aeedae467cd255123ca601edc907.js';
import {instrumentFamilies} from './instrument-profiles.6988026f47b1aeedae467cd255123ca601edc907.js';

export const panelGroups = ['follow','play',...Object.keys(instrumentFamilies),'tone','mix','envelope','vibrato','effects','glide','custom'];
export const MAX_PANEL_PRESETS = 50;
export const MAX_PRESET_FILE_BYTES = 262144;
const named = new Set(panelControls.map(control=>control.action));
const plain = value=>value!==null && typeof value==='object' && !Array.isArray(value);
const integer = (value,min,max)=>Number.isInteger(value) && value>=min && value<=max;

export function normalizePanelRange(value) {
  if(value===null) return null;
  if(!plain(value) || !integer(value.low,0,127) || !integer(value.high,0,127) || value.low>value.high) return undefined;
  return {low:value.low,high:value.high};
}

export function normalizePanelPreset(value) {
  if(!plain(value) || typeof value.id!=='string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(value.id) ||
    typeof value.name!=='string' || !value.name.trim() || value.name.trim().length>64 ||
    /[\u0000-\u001f\u007f]/.test(value.name) || !panelGroups.includes(value.group) ||
    !['spring','keep'].includes(value.pitchMode) || !assignableCCs.includes(value.cc) || !plain(value.values)) return null;
  const range=normalizePanelRange(value.range);
  if(range===undefined || Object.keys(value.values).length>80) return null;
  const values={};
  for(const [inputAction,amount] of Object.entries(value.values)) {
    if(!named.has(inputAction) && !customAction(inputAction)) return null;
    const action=canonicalPanelAction(inputAction);
    if(!integer(amount,action==='pitch'?-8192:0,action==='pitch'?8191:127)) return null;
    if(action==='pitch' && value.pitchMode==='spring') continue;
    if(Object.hasOwn(values,action) && values[action]!==amount) return null;
    values[action]=amount;
  }
  return {id:value.id,name:value.name.trim(),group:value.group,cc:value.cc,
    pitchMode:value.pitchMode,range,values};
}

export function normalizePanelPresetFile(value) {
  if(!plain(value) || value.format!=='tihulu-midi-panel' || value.version!==1 ||
    !Array.isArray(value.presets) || value.presets.length>MAX_PANEL_PRESETS) return null;
  const presets=value.presets.map(normalizePanelPreset), ids=new Set();
  for(const preset of presets) {
    if(!preset || ids.has(preset.id)) return null;
    ids.add(preset.id);
  }
  return {format:'tihulu-midi-panel',version:1,presets};
}

export function parsePanelPresetFile(text) {
  if(typeof text!=='string' || text.length>MAX_PRESET_FILE_BYTES) return null;
  try {return normalizePanelPresetFile(JSON.parse(text));} catch {return null;}
}

export function panelPresetFile(presets) {
  const file=normalizePanelPresetFile({format:'tihulu-midi-panel',version:1,presets});
  if(!file) throw new TypeError('Invalid MIDI panel presets');
  return file;
}

export function newPanelPresetID() {
  return globalThis.crypto?.randomUUID?.() ?? 'preset-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,12);
}

// Import copies are never allowed to replace a musician's existing preset.
export function mergePanelPresets(existing,incoming) {
  if(existing.length+incoming.length>MAX_PANEL_PRESETS) return null;
  const current=panelPresetFile(existing).presets, addition=panelPresetFile(incoming).presets;
  const ids=new Set(current.map(p=>p.id)), names=new Set(current.map(p=>p.name.toLocaleLowerCase()));
  for(const preset of addition) {
    let name=preset.name, suffix=2;
    while(names.has(name.toLocaleLowerCase())) {
      const ending=' ('+suffix+++')';
      name=preset.name.slice(0,64-ending.length)+ending;
    }
    const copy={...preset,id:ids.has(preset.id)?newPanelPresetID():preset.id,name};
    current.push(copy);ids.add(copy.id);names.add(name.toLocaleLowerCase());
  }
  return current;
}
