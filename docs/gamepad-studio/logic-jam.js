// SPDX-License-Identifier: AGPL-3.0-or-later

export function logicJamChannels(keyboardChannel = 3, players = []) {
  const channel = Number(keyboardChannel);
  const synth = Number.isInteger(channel) && channel >= 1 && channel <= 16 ? channel : 3;
  const first = players[0] && players[0].role !== 'drums' ? 1 : 10;
  const preferred = [first, 2, synth, 4];
  const reserved = new Set([...preferred,10]);
  return preferred.map((value, slot) => {
    if (slot === 2 || value !== synth) return value;
    const free = Array.from({ length: 16 }, (_, i) => i + 1).find(n => !reserved.has(n));
    reserved.add(free);
    return free;
  });
}
