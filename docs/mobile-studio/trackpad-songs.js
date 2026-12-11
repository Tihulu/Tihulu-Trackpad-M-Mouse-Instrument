// SPDX-License-Identifier: AGPL-3.0-or-later
import {readImportedSongs} from '../shared/song-import.mjs';
import {SONG_REPERTOIRE} from './pad-library.js';
import {songNotes} from './song-notes.js';
import {cleanTuning} from './scale-tuning.js';
import {normalizeExtraNotes} from './trackpad.js';

export const trackpadSongs=()=>[...SONG_REPERTOIRE,...readImportedSongs()];
export const songTitle=(song,lang)=>lang==='tr'?song.titleTR||song.title:song.title;
const byId=new Map(SONG_REPERTOIRE.map(song=>[song.id,song]));
function findSong(id){
  if(typeof id!=='string'||!id)return;
  return byId.get(id)??readImportedSongs().find(song=>song.id===id);
}

// Only the user's changes belong in local storage. The root, scale and original
// passing tones come from the current arrangement, even after a catalog update.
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
    for(const song of trackpadSongs()){
      if(!Object.hasOwn(raw.songEdits,song.id))continue;
      const changes=cleanEdits(song,raw.songEdits[song.id]);
      if(Object.keys(changes).length)songEdits[song.id]=changes;
    }
  }
  return {songId:findSong(raw?.songId)?.id??'',songEdits};
}

export function songProfile(prefs,song){
  const original=defaults(song),edits=prefs.songEdits[song.id]??{};
  return {
    song,scale:original.scale,root:original.root,
    extraNotes:edits.extraNotes??original.extraNotes,
    originalCents:original.extraCents,extraCents:edits.extraCents??{},tuning:edits.tuning??{},
    edited:Object.keys(edits).length>0,
  };
}

// Keep the free-play key and its edits intact. A song is a temporary layer
// shared only by the Trackpad renderer and the tuning editor.
export function trackpadProfile(prefs){
  const song=findSong(prefs.songId);
  if(!song)return prefs;
  const score=songProfile(prefs,song);
  return {...prefs,root:score.root,scale:score.scale.id,score};
}

export function useSongNotes(prefs,song,changes){
  prefs.songId=song?.id??'';
  if(!song || !changes)return;
  const edits=cleanEdits(song,changes);
  if(Object.keys(edits).length)prefs.songEdits[song.id]=edits;
  else delete prefs.songEdits[song.id];
}
