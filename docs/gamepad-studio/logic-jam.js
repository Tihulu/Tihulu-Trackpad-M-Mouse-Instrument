// SPDX-License-Identifier: AGPL-3.0-or-later
import {playsPitches} from './world-bank.js?v=xbox-tuning-1';

export function logicJamChannels(keyboardChannel = 3, players = []) {
  const channel = Number(keyboardChannel);
  const synth = Number.isInteger(channel) && channel >= 1 && channel <= 16 ? channel : 3;
  const first = players[0] && players[0].role !== 'drums' ? 1 : 10;
  const preferred = [first, 2, synth, 4];
  const mpeSlot=players.findIndex(p=>p?.worldBank?.midi==='mpe' && playsPitches(p));
  const reserved = new Set([...preferred,10]);
  return preferred.map((value, slot) => {
    const needsMaster=mpeSlot>=0 && slot!==mpeSlot && value===1;
    if (slot===2 || (value!==synth && !needsMaster))return value;
    const free = Array.from({ length: 16 }, (_, i) => i + 1).find(n => !reserved.has(n));
    reserved.add(free);
    return free;
  });
}
