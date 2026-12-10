import assert from 'node:assert/strict';
import test from 'node:test';
import {copyFileSync,mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const resources=fileURLToPath(new URL('../Resources/',import.meta.url));
const root=mkdtempSync(join(tmpdir(),'tihulu-song-search-'));
process.on('exit',()=>rmSync(root,{recursive:true,force:true}));
writeFileSync(join(root,'package.json'),JSON.stringify({type:'module'}));
for(const directory of ['shared','camera'])mkdirSync(join(root,directory));
for(const filename of ['song-search.mjs','world-scales.js'])
  copyFileSync(join(resources,'shared',filename),join(root,'shared',filename));
copyFileSync(join(resources,'gesture-player/scale-catalog.mjs'),join(root,'camera/scale-catalog.mjs'));
const {normalizeSongSearch,matchesSongSearch}=await import(pathToFileURL(join(root,'shared/song-search.mjs')));

test('song search folds Turkish and Azerbaijani letters without requiring diacritics',()=>{
  assert.equal(normalizeSongSearch('Ah Bir Ataş Ver / AYRILIQ / ƏSƏRİ'), 'ah bir atas ver ayriliq eseri');
  const song={title:'Ayrılıq',artist:'Rəşid Behbudov',aliases:['Ayrılık','Separation'],scaleId:'tr.huseyni'};
  for(const query of ['ayriliq','AYRILIK','resid behbudov','separation','huseyni'])assert.ok(matchesSongSearch(song,query),query);
  assert.ok(matchesSongSearch(song,'ayriliq behbudov'));
  assert.ok(!matchesSongSearch(song,'ayriliq zombie'));
});

test('song search combines composer, collection and scale fields and keeps personal presets searchable',()=>{
  const song={title:'Yine Bir Gülnihâl',composer:'Dede Efendi',category:'turkish',scaleId:'tr.rast'};
  assert.ok(matchesSongSearch(song,'gulnihal dede rast'));
  assert.ok(matchesSongSearch(song,'turkish'));
  assert.ok(matchesSongSearch(song,''));
  assert.ok(!matchesSongSearch(song,'nonexistent title'));
  for(const record of [
    {name:'Çalışma',settings:{scale:'tr.rast'}},
    {name:'Çalışma',bank:{scale:'tr.rast'}},
    {name:'Çalışma',setup:{scale:'tr.rast'}}
  ])assert.ok(matchesSongSearch(record,'calisma rast'));
});
