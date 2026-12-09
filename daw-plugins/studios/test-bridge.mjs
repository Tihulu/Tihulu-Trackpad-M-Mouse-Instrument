// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {setTimeout as pause} from 'node:timers/promises';

const source = readFileSync(new URL('./bridge.js', import.meta.url), 'utf8');
const base = 'http://127.0.0.1:10666/editor/';
const win = new EventTarget();
win.__TihuluBoot = {client:'one', revision:7, storage:{bank:'old'},
  hostContext:{trackName:'Vintage Mellotron', programs:[]}};
const browser = {};
const timers = new Set();
let reload = false, retiredPage, response;
const requests = [], beacons = [];
const scope = {
  window: win, navigator: browser, URL, AbortController, TextEncoder, DOMException, EventTarget, Event, CustomEvent, Blob,
  setTimeout, clearTimeout, queueMicrotask, performance,
  document: {documentElement:{lang:'en'}, currentScript:{src:base + 'bridge.js'}, body:null},
  location: {origin:new URL(base).origin, reload() { reload = true; }, replace(url) { retiredPage = url; }},
  setInterval(f, ms) { const timer = setInterval(f, ms); timers.add(timer); return timer; },
  clearInterval,
  async fetch(url, options) {
    assert.equal(url.toString(), base + 'event');
    const request = JSON.parse(options.body);
    assert.equal(request.client, 'one'); assert.equal(request.revision, 7);
    requests.push(request);
    if (response) return response();
    return {ok:true, status:200, json:async () => ({ok:true})};
  },
};
browser.sendBeacon = (url, body) => { beacons.push(body); return true; };

try {
  vm.runInNewContext(source, scope);
  const access = await browser.requestMIDIAccess();
  const out = access.outputs.get(win.TihuluFX.outputId);
  assert.equal(out.name, 'DAW track');
  assert.equal(access.inputs.size, 0);
  assert.equal(win.localStorage.getItem('bank'), 'old');
  assert.equal(win.TihuluFX.getHostContext().trackName, 'Vintage Mellotron');
  win.localStorage.setItem('bank', 'Hicaz');
  for (let i=0; i<150; i++) out.send([0xb0, 1, i % 128]);
  await pause(40);
  assert.deepEqual(requests.slice(0,2).map(r=>r.midi.length), [128,22]);
  assert.equal(requests[0].storage.bank, 'Hicaz');
  assert.equal(requests[1].storage, undefined);
  assert.deepEqual(requests.flatMap(r=>r.midi.map(m=>m[2])),Array.from({length:150},(_,i)=>i%128));
  assert.throws(()=>out.send([0x97,128,5]), /channel voice/);
  assert.throws(()=>win.localStorage.setItem('bank','a'.repeat(4*1024*1024)), /storage limit/);
  assert.equal(win.localStorage.getItem('bank'), 'Hicaz');

  const contexts = [];
  win.addEventListener('tihulu-host-context', event => contexts.push(event.detail));
  response = async () => ({ok:true, status:200, json:async () => ({ok:true,
    hostContext:{trackName:'Solo Flute', programs:[{channel:3, program:73, bankMSB:null, bankLSB:null}]}})});
  out.send([0xb2,2,97]); await pause(15);
  assert.equal(win.TihuluFX.getHostContext().trackName, 'Solo Flute');
  assert.equal(win.TihuluFX.getHostContext().programs[0].program, 73);
  assert.deepEqual(requests.at(-1).midi, [[0xb2,2,97]]);
  out.send([0xb2,2,98]); await pause(15);
  assert.equal(contexts.length, 1);
  response = undefined;

  const when = performance.now()+30;
  out.send([0xe4,31,55],when); out.send([0x94,65,100],when);
  await pause(50);
  assert.deepEqual(requests.at(-1).midi,[[0xe4,31,55],[0x94,65,100]]);
  out.send([0x94,70,80],performance.now()+25);
  win.TihuluFX.panic();
  await pause(40);
  assert.equal(requests.at(-1).op,'panic');

  // A lost acknowledgement might follow a successful note-on. Never retry the note.
  response = async () => { response = undefined; throw Error('lost acknowledgement'); };
  out.send([0x92,60,80]);
  await pause(20);
  assert.throws(()=>out.send([0x92,65,70]),/unavailable/);
  assert.equal(win.TihuluFX.getHostContext().trackName, '');
  assert.equal(win.TihuluFX.getHostContext().programs.length, 0);
  await pause(1050);
  assert.equal(requests.at(-1).op,'panic');
  assert.equal(requests.flatMap(r=>r.midi).filter(([s,k])=>s===0x92&&k===60).length,1);
  out.send([0x82,60,0]);
  await pause(15);
  assert.deepEqual(requests.at(-1).midi,[[0x82,60,0]]);

  const previous = requests.length;
  for (let i=0; i<512; i++) out.send([0xb3,1,37]);
  assert.throws(()=>out.send([0x93,64,100]), /queue full/);
  await pause(15);
  assert.deepEqual(requests.slice(previous).map(({op,midi})=>[op,midi]), [['panic',[]]]);
  const sequences = requests.map(r=>r.seq);
  assert.ok(sequences.every((n,i)=>Number.isSafeInteger(n) && n>0 && (!i || n>sequences[i-1])));

  response = async () => ({status:409});
  out.send([0x94,59,80]); await pause(15);
  assert.equal(out.state,'disconnected');
  assert.throws(()=>out.send([0x94,64,80]),/unavailable/);
  win.dispatchEvent(new Event('pagehide'));
  assert.equal(beacons.length,0);
  assert.equal(reload,false);
  assert.match(retiredPage, /^blob:/);
  assert.match(await (await fetch(retiredPage)).text(),/Studio session ended/);
  URL.revokeObjectURL(retiredPage);

  // A removed plug-in cannot answer the next heartbeat with a 409. Let brief
  // interruptions reconnect, then unload the instrument if the server is gone.
  let now = 500, tick, stopped;
  const second = Object.assign(new EventTarget(), {__TihuluBoot:win.__TihuluBoot});
  const offline = {...scope, window:second, navigator:{}, performance:{now:()=>now},
    fetch:async()=>{throw Error('Server removed');},
    location:{...scope.location, replace(url) {stopped=url;}},
    setInterval(callback) {tick=callback; return 0;}, clearInterval() {}};
  vm.runInNewContext(source, offline);
  tick(); await pause(5);
  assert.equal(stopped,undefined);
  now += 9000; tick(); await pause(5);
  assert.equal(stopped,undefined);
  now += 1001; tick(); await pause(5);
  assert.match(stopped,/^blob:/);
  URL.revokeObjectURL(stopped);
  console.log('Bridge batches, microtonal ordering, scheduling, panic, project storage, lost replies and lease revocation passed.');
} finally { for(const timer of timers) clearInterval(timer); }
