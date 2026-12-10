// SPDX-License-Identifier: AGPL-3.0-or-later
import {getScale,groupLabel,scaleLabel} from './world-scales.02d1c48ce81ecb6adf2c571a8660590e30141695.js';

export function normalizeSongSearch(value) {
  return String(value ?? '').normalize('NFD').replace(/\p{M}/gu,'')
    .toLowerCase().replace(/ı/g,'i').replace(/ə/g,'e')
    .replace(/[^\p{L}\p{N}]+/gu,' ').trim();
}

export function matchesSongSearch(song,query) {
  const terms=normalizeSongSearch(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return true;
  const scale=getScale(song.scaleId || song.settings?.scale || song.bank?.scale || song.setup?.scale);
  const text=normalizeSongSearch([
    song.id,song.title,song.titleTR,song.name,song.artist,song.composer,
    ...(Array.isArray(song.aliases)?song.aliases:[]),song.makam,song.root,
    song.category,song.style,song.country,song.tradition,scale?.label,scale?.group,
    groupLabel(song.country,'tr'),groupLabel(song.tradition,'tr'),groupLabel(scale?.group,'tr'),scaleLabel(scale,'tr')
  ].filter(Boolean).join(' '));
  return terms.every(term=>text.includes(term));
}
