// SPDX-License-Identifier: AGPL-3.0-only
// Export the same song records used by the browser studios for the native editor.
import {mkdir,writeFile} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

export function songCatalogueHeader(songs) {
  if(!Array.isArray(songs) || !songs.length)throw Error('Missing canonical song repertoire');
  const ids=new Set();
  for(const song of songs) {
    if(typeof song.id!=='string' || !song.id || ids.has(song.id))throw Error('Missing or repeated song ID');
    ids.add(song.id);
    if(typeof song.title!=='string' || !song.title || typeof song.scaleId!=='string' || !song.scaleId ||
       !Number.isInteger(song.tonicMidi) || song.tonicMidi<0 || song.tonicMidi>127 ||
       !Number.isFinite(song.bpm) || song.bpm<=0 || !Array.isArray(song.chords) || song.chords.length!==5)
      throw Error('Invalid song metadata or five-pad bank: '+song.id);
    for(const chord of song.chords) {
      if(typeof chord.label!=='string' || !Array.isArray(chord.notes) || !chord.notes.length || chord.notes.length>8)
        throw Error('Invalid chord voices: '+song.id);
      for(const note of chord.notes) {
        if(!Number.isInteger(note.midi) || note.midi<0 || note.midi>127 || !Number.isFinite(note.cents) ||
           note.midi+note.cents/100<0 || note.midi+note.cents/100>127)
          throw Error('Invalid exact pitch: '+song.id);
      }
    }
  }
  const json=JSON.stringify(songs);
  let delimiter='TihuluSongs',suffix=0;
  while(json.includes(')'+delimiter+'"'))delimiter='TihuluSongs'+ ++suffix;
  if(delimiter.length>16)throw Error('Could not delimit song JSON');
  // Keep each UTF-8 literal below MSVC's literal-size limit. Splitting by code
  // point retains non-BMP titles; adjacent raw literals reconstruct exact JSON.
  const points=Array.from(json),chunks=[];
  for(let offset=0;offset<points.length;offset+=2048)
    chunks.push('R"'+delimiter+'('+points.slice(offset,offset+2048).join('')+')'+delimiter+'"');
  return '// Generated from the canonical song-repertoire.mjs. Do not edit.\n'+
    '#pragma once\n#include <cstddef>\nnamespace tihulu::scale {\n'+
    'inline constexpr char songCatalogueJSON[] =\n'+chunks.join('\n')+';\n'+
    'inline constexpr std::size_t songCatalogueJSONSize = sizeof(songCatalogueJSON)-1;\n'+
    'inline constexpr std::size_t songCatalogueCount = '+songs.length+';\n}\n';
}

export async function generate(source,output) {
  const {SONG_REPERTOIRE}=await import(pathToFileURL(resolve(source)));
  const header=songCatalogueHeader(SONG_REPERTOIRE);
  await mkdir(dirname(resolve(output)),{recursive:true});
  await writeFile(output,header,'utf8');
}

if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  if(process.argv.length!==4)throw Error('Usage: node generate_songs.mjs <song-repertoire.mjs> <SongCatalogue.h>');
  await generate(process.argv[2],process.argv[3]);
}
