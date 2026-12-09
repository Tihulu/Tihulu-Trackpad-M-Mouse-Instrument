// SPDX-License-Identifier: AGPL-3.0-or-later
import {SEQUENCE_PATTERNS} from './sequencer.js';
import {normalizeParts, mountPartControls} from './drum-pattern.mjs?v=drum-kits-1';
export const normalizeAccompaniment = (value,slot) => normalizeParts(value,SEQUENCE_PATTERNS,slot,'continuous');
export const accompanimentLane = (slot,part) => 4 + 2*slot + (part==='bass' ? 1 : 0);
export const lanePlayer = lane => lane<4 ? lane : Math.floor((lane-4)/2);
export function syncAccompaniment(clock,players,gridActive=players.some(p=>p.accompaniment?.drums.enabled && p.accompaniment.drums.trigger!=='notes')) {
  for (const p of players) {
    const value=p.accompaniment;
    for (const [key,part] of [['arp','synth'],['bass','bass']]) {
      const lane=accompanimentLane(p.id,part), pattern=value?.[key];
      clock.configure(lane,{part,source:value?.source ?? p.id,pattern,enabled:Boolean(pattern && pattern!=='off'),rate:'1/8',gate:.72,follow:true});
    }
  }
  clock.setGridEnabled(gridActive);
}
export function mountGamepadAccompaniment(element,player,players,lang,onChange) {
  return mountPartControls(element,{value:normalizeAccompaniment(player.accompaniment,player.id),patterns:SEQUENCE_PATTERNS,players,lang,onChange});
}
