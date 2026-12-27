// SPDX-License-Identifier: AGPL-3.0-or-later
import {readImportedSongs} from '../shared/song-import.mjs';
import {SONG_REPERTOIRE} from './pad-library.js';
import {songNotes} from './song-notes.js';
import {cleanTuning} from './scale-tuning.js';
import {normalizeExtraNotes} from './trackpad.js';
import {isPadSound} from './pad-sounds.js';
import {adaptSongKey,normalizeSongKey,songKeySource} from '../camera/song-key.mjs';

// Keep the solo layout beside the existing palette in Trackpad only. Reuse
// its key and rhythm, but don't add tempered chord tones to the tuned frets.
const byId=new Map();
for(const song of SONG_REPERTOIRE){
  byId.set(song.id,song);
  if(song.id==='rock-jam-ince-tel'){
    const id=song.id+'-cumbus';
    byId.set(id,{...song,id,title:'Cambaz · Microtonal Cümbüş',titleTR:'Cambaz · Mikrotonal Cümbüş',
      scaleId:'tr.nihavend',chords:[],trackpadSound:'cumbus',trackpadBacking:song});
  }
}
export const trackpadSongs=()=>[...byId.values(),...readImportedSongs()];
export const songTitle=(song,lang)=>lang==='tr'?song.titleTR||song.title:song.title;
function findSong(id){
  if(typeof id!=='string'||!id)return;
  return byId.get(id)??readImportedSongs().find(song=>song.id===id);
}

// Original arrangements keep their existing edit IDs. Other root/scale choices
// have separate tuning edits, so a changed third cannot inherit an old comma.
export function songEditKey(song){
  const source=songKeySource(song),base=normalizeSongKey(source),key=normalizeSongKey(source,song.songKey);
  return key.tonicMidi===base.tonicMidi && key.scaleId===base.scaleId
    ? song.id : song.id+'@'+key.tonicMidi+'@'+key.scaleId;
}
// Only the selection and user's edits belong in storage. Factory notes are
// resolved from the current catalogue so updates do not leave stale pitches.
const cache=new WeakMap();
function defaults(song){
  if(!cache.has(song))cache.set(song,songNotes(song));
  return cache.get(song);
}
function cleanEdits(song,raw){
  const original=defaults(song),result={};
  const tuning=cleanTuning(original.scale,raw?.tuning);
  if(Object.keys(tuning).length)result.tuning=tuning;
  const notes=Array.isArray(raw?.extraNotes)?normalizeExtraNotes(raw.extraNotes):original.extraNotes;
  if(notes.join()!==original.extraNotes.join())result.extraNotes=notes;
  const extraCents={};
  for(const pc of notes){
    const cents=raw?.extraCents?.[pc];
    // A manual 0 means equal temperament even when the preset has a comma.
    if(Number.isFinite(cents) && Math.abs(cents)<=50 && cents!==(original.extraCents[pc]??0))
      extraCents[pc]=cents;
  }
  if(Object.keys(extraCents).length)result.extraCents=extraCents;
  return result;
}

export function restoreSongSettings(raw){
  const songEdits={};
  if(raw?.songEdits && typeof raw.songEdits==='object'){
    const songs=new Map(trackpadSongs().map(song=>[song.id,song]));
    for(const [id,entry] of Object.entries(raw.songEdits)){
      const source=songs.get(id.split('@')[0]);
      if(!source)continue;
      const song=adaptSongKey(source,id===source.id?undefined:entry?.songKey);
      if(songEditKey(song)!==id)continue;
      const changes=cleanEdits(song,entry);
      if(Object.keys(changes).length)songEdits[id]={...changes,
        ...(id!==source.id?{songKey:normalizeSongKey(source,song.songKey)}:{})};
    }
  }
  const song=findSong(raw?.songId);
  return {songId:song?.id??'',songEdits,...(song?{songKey:normalizeSongKey(song,raw?.songKey)}:{}),
    ...(song?.trackpadSound && isPadSound(raw.songSound)?{songSound:raw.songSound}:{})};
}

export function songProfile(prefs,song){
  const original=defaults(song),edits=prefs.songEdits?.[songEditKey(song)]??{};
  return {
    song,scale:original.scale,root:original.root,
    sound:song.id===prefs.songId ? prefs.songSound??song.trackpadSound : song.trackpadSound,
    extraNotes:edits.extraNotes??original.extraNotes,
    originalCents:original.extraCents,extraCents:edits.extraCents??{},tuning:edits.tuning??{},
    edited:Object.keys(edits).length>0,
  };
}

// Keep the free-play key and its edits intact. A song is a temporary layer
// shared only by the Trackpad renderer and the tuning editor.
export function trackpadProfile(prefs){
  const source=findSong(prefs.songId);
  if(!source)return prefs;
  const song=adaptSongKey(source,prefs.songKey);
  const score=songProfile(prefs,song);
  return {...prefs,root:score.root,scale:score.scale.id,score};
}

export function useSongNotes(prefs,song,changes){
  if(prefs.songId!==song?.id)delete prefs.songSound;
  prefs.songId=song?.id??'';
  if(song)prefs.songKey=normalizeSongKey(songKeySource(song),song.songKey);
  else delete prefs.songKey;
  if(!song || !changes)return;
  const edits=cleanEdits(song,changes),id=songEditKey(song);
  prefs.songEdits??={};
  if(Object.keys(edits).length)prefs.songEdits[id]={...edits,...(id!==song.id?{songKey:prefs.songKey}:{})};
  else delete prefs.songEdits[id];
}
