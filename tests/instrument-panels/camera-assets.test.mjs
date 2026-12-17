import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

const directory=new URL('../../docs/camera/',import.meta.url);
const read=name=>readFile(new URL(name,directory));
const metadata=JSON.parse(await read('source.json'));
const revision=metadata.sourceRevision;
const shared=['instrument-profiles.js','midi-panel.css','midi-panel.js','note-range.js','panel-controls.js','panel-presets.js','panel-template.js'];

test('Hand and Air Drums share the current web sound engine and retain separate Swift provenance',async()=>{
  assert.match(revision,/^[a-f0-9]{40}$/);
  assert.match(metadata.nativeSourceRevision,/^[a-f0-9]{40}$/,'Native packaging keeps its canonical resource revision separate from the web graph');
  assert.match(metadata.sourceURL,new RegExp('/'+revision+'/docs/camera$'));
  assert.equal(metadata.versionedAssets['standalone-tracker.mjs'],'standalone-tracker.'+revision+'.mjs');
  const hand=(await read('index.html')).toString(),drums=(await read('drums.html')).toString();
  assert.ok(hand.includes('./player.'+revision+'.mjs'));
  assert.ok(hand.includes('./midi-panel.'+revision+'.css'));
  const drumRevision=metadata.airDrumsWebRevision;
  assert.equal(drumRevision,revision);
  assert.match(metadata.airDrumsSourceRevision,/^[a-f0-9]{40}$/);
  assert.ok((await read('drum-player.mjs')).toString().includes('./drums.'+revision+'.mjs'));
  assert.ok((await read('drums.mjs')).toString().includes('../shared/drum-room.mjs'));
  assert.match(drumRevision,/^[a-f0-9]{40}$/);
  assert.equal(metadata.versionedAssets['drum-player.mjs'],'drum-player.'+drumRevision+'.mjs');
  assert.ok(drums.includes('./drum-player.'+drumRevision+'.mjs'));
  for(const [name,digest] of Object.entries(metadata.files))
    assert.equal(createHash('sha256').update(await read(name)).digest('hex'),digest,name);
  const refs=/["'](\.\/[^"'\n]+\.(?:mjs|js|css))["']/g;
  for(const [name,versioned] of Object.entries(metadata.versionedAssets)){
    if(!versioned.includes('.'+revision+'.'))continue;
    assert.equal((await read(name)).toString(),(await read(versioned)).toString(),name+' alias');
    for(const [,url] of (await read(versioned)).toString().matchAll(refs)){
      if(url.startsWith('./vendor/'))continue;
      assert.ok(url.includes('.'+revision+'.'),versioned+' -> '+url);
      assert.ok(metadata.files[url.slice(2)],url+' in manifest');
    }
  }
});

test('Hand shared panel copies come from the same common controls, presets, bounds and scoped styling',async()=>{
  assert.deepEqual(Object.keys(metadata.sharedSources).sort(),shared);
  for(const name of shared){
    assert.equal(metadata.sharedSources[name],'docs/mobile-studio/'+name);
    const staged=(await read(name)).toString().replace(/\.[a-f0-9]{40}(?=\.(?:mjs|js|css)["'])/g,'');
    const common=await readFile(new URL('../../docs/mobile-studio/'+name,import.meta.url),'utf8');
    assert.equal(staged,common,name);
  }
});
