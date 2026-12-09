#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {parseSongText,parseSongHTML,normalizeChordSymbol,chordVoicing,makeImportedSong,tuneVoicing,safeSourceURL,validateImportedSong,IMPORT_LIMITS} from '../Resources/shared/song-import-core.mjs';

test('ChordPro captures explicit metadata and chord sequence, never lyrical text',()=>{
  const parsed=parseSongText('{title: Original test}\n{artist: Test player}\n{tempo: 83}\n{key: Am}\n{time: 9/8}\n{rhythm: 2+2+2+3}\n[Am]original [F]fixture [C]text [G]only\n[Am]again');
  assert.deepEqual(parsed.sequence,['Am','F','C','G','Am']);assert.equal(parsed.bpm,83);assert.equal(parsed.meter,'9/8');assert.equal(parsed.rhythm,'2+2+2+3');
  const song=makeImportedSong(parsed);assert.equal(song.bpm,83);assert.equal(song.tempoKind,'source');assert.equal(song.chords.length,5);assert(!JSON.stringify(song).includes('fixture'));
});
test('plain chord lines do not invent tempo, meter, artist or makam',()=>{
  const parsed=parseSongText('Am   F | C  G\nthis is ordinary prose\nAm F');assert.equal(parsed.bpm,null);assert.equal(parsed.meter,'');assert.equal(parsed.key,'');
  const song=makeImportedSong(parsed);assert.equal(song.bpm,90);assert.equal(song.tempoKind,'arrangement');assert.equal(song.meter,'—');assert.equal(song.chords.length,5);
});
test('slash chords, accidentals and jazz extensions have concrete playable pitches',()=>{
  assert.equal(normalizeChordSymbol('B♭maj7/D'),'Bbmaj7/D');assert.equal(normalizeChordSymbol('<script>'),null);assert.equal(normalizeChordSymbol('Am evil'),null);
  assert.deepEqual(chordVoicing('Cmaj9').notes.map(n=>n.midi),[48,52,55,59,62]);
  assert.deepEqual(chordVoicing('F#m7b5/C').notes.map(n=>n.midi),[48,54,57,60,64]);
  assert.deepEqual(chordVoicing('Am',2).notes.map(n=>n.midi),[59,62,66]);
  for(const name of ['C69','C6/9','C6add9'])assert.deepEqual(chordVoicing(name).notes.map(n=>n.midi),[48,52,55,57,62]);
  assert.equal(normalizeChordSymbol('Dbmin7'),'Dbm7');
});
test('long sources retain the sequence and create deterministic five-pad banks',()=>{
  const parsed=parseSongText('C Dm Em F G Am Bdim C');
  const first=makeImportedSong(parsed,{bank:0}),last=makeImportedSong(parsed,{bank:1});
  assert.deepEqual(first.chords.map(c=>c.label),['C','Dm','Em','F','G']);assert.deepEqual(last.chords.map(c=>c.label),['Am','Bdim','Am','Bdim','Am']);
  assert.deepEqual(last.importData.sequence,parsed.sequence);assert.equal(last.importData.uniqueChords.length,7);assert.throws(()=>makeImportedSong(parsed,{bank:2}));
});
test('microtonal tuning is per note and preserves genuinely chromatic notes',()=>{
  const scale={octavePeriodic:true,steps:[0,9*12/53,17*12/53,22*12/53,31*12/53,40*12/53,48*12/53]};
  const tuned=tuneVoicing(chordVoicing('G'),scale,55);
  const third=tuned.notes.find(n=>n.midi===59);assert(third);assert(Math.abs(third.cents-(17*1200/53-400))<1e-8);
  const chromatic=tuneVoicing({label:'G#',notes:[{midi:56,cents:0}]},scale,55);assert.deepEqual(chromatic.notes,[{midi:56,cents:0}]);
});
test('UG structured chart is decoded as data and ignores executable scripts',()=>{
  const store={store:{page:{data:{tab:{song_name:'Original fixture',artist_name:'Test artist',tonality_name:'Dm'},tab_view:{wiki_tab:{content:'[ch]Dm[/ch] original [ch]G7[/ch] fixture [ch]Cmaj7[/ch]'},meta:{capo:2,tempo:102,time_signature:'3/4',strumming:'D U D'}}}}}};
  const escaped=JSON.stringify(store).replaceAll('&','&amp;').replaceAll('"','&quot;');
  const html=`<div class="js-store" data-content="${escaped}"></div><script>throw new Error('never run')</script>`;
  const parsed=parseSongHTML(html,{url:'https://tabs.ultimate-guitar.com/tab/example/example-chords-1'});
  assert.deepEqual(parsed.sequence,['Dm','G7','Cmaj7']);assert.equal(parsed.title,'Original fixture');assert.equal(parsed.artist,'Test artist');assert.equal(parsed.bpm,102);assert.equal(parsed.capo,2);assert.equal(parsed.meter,'3/4');
});
test('recommendations cannot replace the selected chart metadata',()=>{
  const actual={song_name:'Actual song',artist_name:'Actual artist',tempo:91,wiki_tab:{content:'[ch]Am[/ch] [ch]G[/ch]'}};
  const other={song_name:'Other song',artist_name:'Other artist',tempo:123};
  const store={page:{data:{tab_view:actual,recommendations:[other]}}};
  const escaped=JSON.stringify(store).replaceAll('"','&quot;');
  const parsed=parseSongHTML(`<div data-content="${escaped}"></div>`);
  assert.equal(parsed.title,'Actual song');assert.equal(parsed.artist,'Actual artist');assert.equal(parsed.bpm,91);assert.deepEqual(parsed.sequence,['Am','G']);
});
test('generic chord HTML accepts tagged notes and explicit text metadata',()=>{
  const parsed=parseSongHTML('<h1>Original tune</h1><p>BPM: 96</p><p>Ritim: D D U</p><div><span class="chord">Am</span> original words <b data-chord="F">F</b></div><script>const falseChord="C"</script>');
  assert.deepEqual(parsed.sequence,['Am','F']);assert.equal(parsed.bpm,96);assert.equal(parsed.rhythm,'D D U');assert(!JSON.stringify(parsed).includes('original words'));
});
test('source URL allowlist rejects credentials, schemes, private hosts and unsafe redirects',()=>{
  for(const url of ['http://akorlar.com/a','https://user:pass@akorlar.com/a','https://akorlar.com:8443/a','https://127.0.0.1/a','https://[::1]/a','javascript:alert(1)','https://akorlar.com.evil.example/a'])assert.equal(safeSourceURL(url,{supportedOnly:true}),'');
  assert.equal(safeSourceURL('https://akorlar.com/a?utm_source=x&token=secret#fragment',{supportedOnly:true}),'https://akorlar.com/a');
});
test('bounded input and malformed saved notes are rejected',()=>{
  assert.throws(()=>parseSongText('A'.repeat(IMPORT_LIMITS.text+1)),/TEXT_TOO_LARGE/);
  assert.throws(()=>parseSongHTML('A'.repeat(IMPORT_LIMITS.html+1)),/HTML_TOO_LARGE/);
  const song=makeImportedSong(parseSongText('Am F'));assert(validateImportedSong(song));song.chords[0].notes[0].cents=Infinity;assert(!validateImportedSong(song));
  song.chords[0].notes[0]={midi:127,cents:1};assert(!validateImportedSong(song));
  song.chords[0].notes[0]={midi:0,cents:-1};assert(!validateImportedSong(song));
  song.chords[0].notes[0]={midi:60,cents:0};song.scaleId='';assert(!validateImportedSong(song));
});
test('unsupported source tempos are preserved for review without silent host rounding',()=>{
  const parsed=parseSongText('{tempo: 91.5}\nAm F C G');
  assert.throws(()=>makeImportedSong(parsed),/INVALID_BPM/);
  const song=makeImportedSong(parsed,{bpm:92});assert.equal(song.bpm,92);assert.equal(song.tempoKind,'arrangement');assert.equal(song.importData.sourceBpm,91.5);
  assert.throws(()=>makeImportedSong(parsed,{bpm:39}),/INVALID_BPM/);assert.throws(()=>makeImportedSong(parsed,{bpm:241}),/INVALID_BPM/);
});
