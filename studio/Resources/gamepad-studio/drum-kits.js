// SPDX-License-Identifier: AGPL-3.0-or-later
// Live pad voices. The drum ID selects the internal instrument, while note is
// the editable external MIDI note. Darbuka strokes use GM percussion substitutes.
export const DRUMS = Object.freeze([
  ['kick', 'Kick', 'Bas davul', 36, '#b5ef50'],
  ['snare', 'Snare', 'Trampet', 38, '#f5a66f'],
  ['closedhat', 'Closed hi-hat', 'Kapalı hi-hat', 42, '#8ed6ff'],
  ['openhat', 'Open hi-hat', 'Açık hi-hat', 46, '#e4c776'],
  ['clap', 'Clap', 'Alkış', 39, '#d49dfa'],
  ['tomlow', 'Low tom', 'Kalın tom', 45, '#f496a9'],
  ['tommid', 'Mid tom', 'Orta tom', 47, '#c4a4fd'],
  ['tomhigh', 'High tom', 'İnce tom', 50, '#9dc3ff'],
  ['crash', 'Crash', 'Crash zili', 49, '#ecd782'],
  ['ride', 'Ride', 'Ride zili', 51, '#92d8d0'],
  ['rim', 'Rim', 'Kenar vuruşu', 37, '#d7c6ac'],
  ['cowbell', 'Cowbell', 'İnek çanı', 56, '#efb0da'],
  ['tambourine', 'Tambourine', 'Tef', 54, '#efc19a'],
  ['shaker', 'Shaker', 'Shaker', 82, '#a7d6a5'],
  ['claves', 'Claves', 'Ritim çubukları', 75, '#d9ba92'],
  ['bongohigh', 'High bongo', 'İnce bongo', 60, '#e0b0ae'],
  ['bongolow', 'Low bongo', 'Kalın bongo', 61, '#d29aa0'],
  ['congaopen', 'Open high conga', 'Açık ince konga', 63, '#d1ae95'],
  ['congalow', 'Low conga', 'Kalın konga', 64, '#c3a9ba'],
  ['agogo', 'High agogô', 'İnce agogo', 67, '#b7c9a1'],
  ['darbukadum', 'Darbuka dum', 'Darbuka düm', 64, '#d5a477'],
  ['darbukatek', 'Darbuka tek', 'Darbuka tek', 60, '#dcbe99'],
  ['darbukaka', 'Darbuka ka', 'Darbuka ka', 62, '#c2b9ae'],
].map(([id, name, tr, note, color]) => Object.freeze({id, name, tr, note, color})));

export const DRUM_KIT_TONES = Object.freeze([
  ['studio', 'Studio', 'Stüdyo'], ['electronic', 'Electronic', 'Elektronik'],
  ['lofi', 'Lo-fi', 'Lo-fi'], ['jazz', 'Jazz', 'Caz'], ['funk', 'Funk', 'Funk'],
  ['rock', 'Rock', 'Rock'], ['house', 'House', 'House'], ['hiphop', 'Hip-hop', 'Hip-hop'],
  ['reggae', 'Reggae', 'Reggae'], ['latin', 'Latin', 'Latin'], ['hand', 'Hand percussion', 'El perküsyonu'],
  ['anatolian', 'Anatolian percussion', 'Anadolu perküsyonu'],
].map(([id, en, tr]) => Object.freeze({id, name:Object.freeze({en, tr})})));

// Physical performance slots in Xbox order. View/Menu are reserved for the
// player's own controller actions. Every preset is independent of axis mapping.
export const DRUM_SLOTS = Object.freeze([0,1,2,3,4,5,6,7,10,11,12,13,14,15]);

export const DRUM_KIT_PRESETS = Object.freeze([
  ['classic','Classic studio','Klasik stüdyo','studio',
    ['kick','snare','closedhat','openhat','clap','crash','tomlow','ride','tommid','tomhigh','cowbell','rim','tomlow','tomhigh']],
  ['rock','Rock backbeat','Rock','rock',
    ['kick','snare','closedhat','crash','tomlow','ride','openhat','tommid','tomhigh','rim','clap','cowbell','tambourine','shaker']],
  ['house','House','House','house',
    ['kick','clap','closedhat','openhat','snare','shaker','tomlow','crash','claves','tommid','cowbell','ride','rim','tambourine']],
  ['hiphop','Half-time hip-hop','Yarı zamanlı hip-hop','hiphop',
    ['kick','snare','closedhat','clap','rim','openhat','tomlow','shaker','tommid','crash','cowbell','tambourine','tomhigh','ride']],
  ['funk','Funk','Funk','funk',
    ['kick','snare','closedhat','openhat','rim','cowbell','clap','tambourine','tommid','tomhigh','shaker','ride','tomlow','crash']],
  ['reggae','Reggae one-drop','Reggae one-drop','reggae',
    ['kick','rim','closedhat','openhat','snare','shaker','bongolow','bongohigh','tommid','tomhigh','tambourine','cowbell','tomlow','crash']],
  ['bossa','Bossa nova','Bossa nova','latin',
    ['kick','rim','shaker','ride','claves','tambourine','congalow','congaopen','bongolow','bongohigh','agogo','closedhat','snare','cowbell']],
  ['jazzfunk','Jazz funk','Caz funk','jazz',
    ['kick','snare','ride','openhat','closedhat','rim','tomlow','crash','tommid','tomhigh','cowbell','shaker','tambourine','clap']],
  ['hand','Hand percussion','El perküsyonu','hand',
    ['congalow','congaopen','bongolow','bongohigh','claves','clap','shaker','tambourine','agogo','cowbell','rim','tomlow','tomhigh','closedhat']],
  ['turkish','Turkish darbuka & tambourine','Darbuka ve tef','anatolian',
    ['darbukadum','darbukatek','darbukaka','tambourine','clap','shaker','tomlow','rim','bongolow','bongohigh','claves','cowbell','closedhat','crash']],
].map(([id, en, tr, kit, voices]) => Object.freeze({id, name:Object.freeze({en, tr}), kit, voices:Object.freeze(voices)})));
