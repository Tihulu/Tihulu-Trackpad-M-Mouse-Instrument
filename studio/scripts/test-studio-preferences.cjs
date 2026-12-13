const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const {readFileSync} = require('node:fs');
const {resolve} = require('node:path');

const swift = readFileSync(resolve(__dirname, '../Sources/NoSpeakerStudio/StudioWebPreferences.swift'), 'utf8');
const injected = swift.split('let script = #"""')[1].split('"""#')[0];
function open({studio, port, actualPort = port, saved = {}, pathname, frame = true, stored = {}}) {
  const writes = [];
  class Storage {
    getItem(key) { return Object.hasOwn(this,key) ? this[key] : null; }
    setItem(key,value) { this[key] = String(value); }
    removeItem(key) { delete this[key]; }
    clear() { for (const key of Object.keys(this)) delete this[key]; }
  }
  const localStorage = new Storage(), sessionStorage = new Storage();
  for (const [key, value] of Object.entries(stored)) localStorage.setItem(key,value);
  const win = {localStorage, webkit:{messageHandlers:{studioPreferences:{
    postMessage({key,value}) { writes.push(key); if(value === null) delete saved[key]; else saved[key] = value; }
  }}}};
  win.top = frame ? win : {};
  const definition = swift.split('case "' + studio + '":')[1].split(/case "|default:/)[0];
  const [exact, prefixes] = [...definition.matchAll(/\[[^\]]*\]/gs)].map(match => JSON.parse(match[0]));
  const source = injected.replaceAll('\\#(port)',port).replaceAll('\\#(studio)',studio)
    .replaceAll('\\#(exact)',JSON.stringify(exact)).replaceAll('\\#(prefixes)',JSON.stringify(prefixes))
    .replaceAll('\\#(Self.songImportInstallation)','one-native-app')
    .replaceAll('\\#(installation)','one-window').replaceAll('\\#(payload)',Buffer.from(JSON.stringify(saved)).toString('base64'));
  const context = {window:win, Storage, localStorage, sessionStorage, TextDecoder, TextEncoder, DOMException, Uint8Array, atob,
    location:{origin:'http://127.0.0.1:'+actualPort,pathname}};
  vm.runInNewContext(source,context);
  return {local:localStorage, session:sessionStorage, writes};
}

test('restore Gamepad session and calibration on a different port, then retain removal', () => {
  const saved = {}, key = 'tihulu-input-v1:Wireless Controller:0', sessionKey='tihulu-gamepad-studio-v1';
  const options = {studio:'gamepad',pathname:'/gamepad-studio/index.html',saved};
  const first = open({...options,port:42001});
  first.local.setItem(key,'{"layout":"çubuk"}');
  first.local.setItem(sessionKey,'{"lang":"tr","players":4}');
  first.local.setItem('unrelated','temporary'); first.session.setItem(key,'other');
  assert.deepEqual(first.writes,[key,sessionKey]);
  const next = open({...options,port:51002});
  assert.equal(next.local.getItem(key),'{"layout":"çubuk"}');
  assert.equal(next.local.getItem(sessionKey),'{"lang":"tr","players":4}');
  assert.equal(next.local.getItem('unrelated'),null);
  next.local.removeItem(key);
  assert.equal(open({...options,port:52003}).local.getItem(key),null);
  next.local.clear();
  assert.deepEqual(saved,{});
});

test('only the studio main frame on its assigned origin can load or mirror Helper settings', () => {
  const key='tihulu.handStudio.helpers.v1.twoHelpers',saved={[key]:'[{"controllers":["expression"]}]'};
  const options={studio:'camera',pathname:'/gesture/index.html',saved,port:41001};
  for (const override of [{actualPort:41002},{frame:false},{pathname:'/gamepad-studio/index.html'}]) {
    const other = open({...options,...override});
    assert.equal(other.local.getItem(key),null);
    other.local.setItem(key,'[]');
    assert.deepEqual(other.writes,[]);
  }
  const camera=open(options);
  assert.equal(camera.local.getItem(key),saved[key]);
  camera.local.setItem('tihulu-gamepad-studio-v1','{}'); camera.local.setItem(key,'[]');
  assert.deepEqual(camera.writes,[key]);
});

test('camera chord assignments and their octaves survive a new loopback origin', () => {
  const key='tihulu.handStudio.fingerBank.v1';
  const register='tihulu.handStudio.chordRegister.v1';
  const options={studio:'camera',pathname:'/gesture/index.html',saved:{}};
  const browser=open({...options,port:41001});
  const value=JSON.stringify([{shape:'1/3',octaveOffset:-1},{shape:'2/3',octaveOffset:1}]);
  browser.local.setItem(key,value);
  browser.local.setItem(register,'-1');
  browser.local.setItem(key+'.other','unrelated');
  assert.deepEqual(browser.writes,[key,register]);
  const reopened=open({...options,port:41102});
  assert.equal(reopened.local.getItem(key),value);
  assert.equal(reopened.local.getItem(register),'-1');
  assert.equal(reopened.local.getItem(key+'.other'),null);
  reopened.local.removeItem(key);
  assert.equal(open({...options,port:43213}).local.getItem(key),null);
});

test('named camera and controller presets remain separate across launches', () => {
  for (const [studio, pathname, prefix] of [
    ['camera', '/gesture/index.html', 'tihulu.handStudio.presets.v1.'],
    ['gamepad', '/gamepad-studio/index.html', 'tihulu-gamepad-song-v1:']
  ]) {
    const saved = {}, opts = {studio, pathname, saved};
    const first = open({...opts, port:41006});
    const firstKey = prefix + 'one', secondKey = prefix + 'two';
    const bank = JSON.stringify({name:'Şarkım', notes:[{midi:55,cents:0},{midi:58,cents:-5.660377358}]});
    first.local.setItem(firstKey,bank);
    first.local.setItem(secondKey,bank);
    if (studio === 'camera') first.local.setItem('tihulu.handStudio.view.v1','pro');
    const reopened = open({...opts, port:51200});
    assert.equal(reopened.local.getItem(firstKey),bank);
    assert.equal(reopened.local.getItem(secondKey),bank);
    if (studio === 'camera') assert.equal(reopened.local.getItem('tihulu.handStudio.view.v1'),'pro');
    reopened.local.removeItem(firstKey);
    const again = open({...opts, port:50032});
    assert.equal(again.local.getItem(firstKey),null);
    assert.equal(again.local.getItem(secondKey),bank);
  }
});

test('named records report native storage limits before a save can claim success', () => {
  const prefix = 'tihulu-gamepad-song-v1:', saved = {};
  const options = {studio:'gamepad',pathname:'/gamepad-studio/index.html',saved};
  const first = open({...options,port:43001});
  for (let i=0; i<128; i++) first.local.setItem(prefix+i,'initial');
  first.local.setItem(prefix+'0','updated');
  first.local.setItem('unrelated','web only');
  const quota = e => e.name==='QuotaExceededError';
  const denied = prefix+'extra';
  assert.throws(()=>first.local.setItem(denied,'unavailable'),quota);
  assert.equal(first.local.getItem(denied),null);
  assert.equal(saved[denied],undefined);
  assert.throws(()=>first.local.setItem(prefix+'1','🎵'.repeat(65537)),quota);
  assert.equal(first.local.getItem(prefix+'1'),'initial');
  first.local.removeItem(prefix+'127');
  assert.throws(()=>first.local.setItem(prefix+'é'.repeat(256),'long key'),quota);
  first.local.setItem(denied,'accepted');
  const next = open({...options,port:43002});
  assert.equal(next.local.getItem(prefix+'0'),'updated');
  assert.equal(next.local.getItem(prefix+'127'),null);
  assert.equal(next.local.getItem(denied),'accepted');
});

test('the drum page restores its kit, per-camera swatches, routing and language after relaunch', () => {
  const options = {studio:'camera', pathname:'/gesture/drums.html', saved:{}};
  const browser = open({...options, port:42013});
  const data = {
    'tihulu.airDrums.penKit.v1': '{"version":1,"mirror":false,"zones":[]}',
    'tihulu.handStudio.tone.v1': 'kanun',
    'tihulu.airDrums.savedKits.v1': '[{"name":"Darbuka","voicing":"darbuka"}]',
    'tihulu.airDrums.feel.v1': '{"curve":"light"}',
    'tihulu.handStudio.penCamera.v1': '{"mode":"color","colors":{"user":[[220,0,40],[0,230,90]]}}',
    'tihulu.handStudio.accompaniment.v1': '{"arp":"up","drums":{"enabled":true},"bpm":98}',
    'tihulu.handStudio.drumOutput.v1': '{"mode":"both","port":"studio-out"}',
    'tihulu.handStudio.language.v1': 'tr',
  };
  for (const [key,value] of Object.entries(data)) browser.local.setItem(key,value);
  browser.local.setItem('tihulu.airDrums.penKit.v1.unrelated','local only');
  assert.deepEqual(browser.writes,Object.keys(data));
  const next = open({...options, port:51003});
  for (const [key,value] of Object.entries(data)) assert.equal(next.local.getItem(key),value);
  assert.equal(next.local.getItem('tihulu.airDrums.penKit.v1.unrelated'),null);
});

test('Pocket and Scale persist only their own musical controls across window sessions', () => {
  for (const [studio, pathname, keys, foreign] of [
    ['pocket', '/mobile-studio/index.html', ['tihulu-pocket-instrument-v1','tihulu-pocket-mixer-v1','tihulu-pocket-pad-library-v1:chords'], 'tihulu-scale-piano-v1'],
    ['scale','/scale-piano/index.html',['tihulu-scale-piano-v1'], 'tihulu-pocket-instrument-v1']
  ]) {
    const saved = {}, first = open({studio,pathname,port:42015,saved});
    for (const key of keys) first.local.setItem(key,'musical settings');
    first.local.setItem(foreign,'unrelated');
    assert.deepEqual(first.writes,keys);
    const second = open({studio,pathname,port:51004,saved});
    for (const key of keys) assert.equal(second.local.getItem(key),'musical settings');
    assert.equal(second.local.getItem(foreign),null);
    const wrong = open({studio,pathname:'/unknown',port:51004,saved});
    wrong.local.setItem(keys[0],'ignored');
    assert.deepEqual(wrong.writes,[]);
  }
});

test('imported songs persist in every studio and a new window keeps the current shared library', () => {
  const key = 'tihulu.songImport.v1.zombie';
  const value = JSON.stringify({title:'Zombie',bpm:83,chords:['Em','C','G','D']});
  for (const [studio, pathname] of [
    ['camera','/gesture/index.html'], ['gamepad','/gamepad-studio/index.html'],
    ['pocket','/mobile-studio/index.html'], ['scale','/scale-piano/index.html']
  ]) {
    const saved = {}, first = open({studio,pathname,port:42010,saved});
    first.local.setItem(key,value);
    assert.deepEqual(first.writes,[key]);
    const next = open({studio,pathname,port:51001,saved});
    assert.equal(next.local.getItem(key),value);
    next.local.removeItem(key);
    assert.equal(open({studio,pathname,port:51002,saved}).local.getItem(key),null);
  }
  const current = open({studio:'gamepad',pathname:'/gamepad-studio/index.html',port:42001});
  current.local.setItem(key,value);
  const stored = {...current.local};
  const updated = open({studio:'pocket',pathname:'/mobile-studio/index.html',port:42001,
    stored,saved:{[key]:'older saved song'}});
  assert.equal(updated.local.getItem(key),value);
  updated.local.removeItem(key);
  const reopened = open({studio:'camera',pathname:'/gesture/index.html',port:42001,
    stored:{...updated.local},saved:{[key]:value}});
  assert.equal(reopened.local.getItem(key),null);
});

test('fixed Hand pitches survive a port change and can be cleared separately', () => {
  const key='tihulu.handStudio.freeLanes.v1';
  const options={studio:'camera',pathname:'/gesture/index.html',saved:{}};
  const entry=JSON.stringify({version:1,note:{0:{notes:[{midi:63,cents:-15}]}},chord:{}});
  const browser=open({...options,port:41001});
  browser.local.setItem(key,entry);
  browser.local.setItem(key+'.other','unrelated');
  assert.deepEqual(browser.writes,[key]);
  const reopened=open({...options,port:41102});
  assert.equal(reopened.local.getItem(key),entry);
  reopened.local.removeItem(key);
  assert.equal(open({...options,port:43213}).local.getItem(key),null);
});
