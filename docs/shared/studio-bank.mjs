// SPDX-License-Identifier: AGPL-3.0-or-later
// Sample licenses and source notes are bundled separately in samples-pro/.
import {banks} from './studio-map.mjs';

const key='tihulu.studio.engine.v1';
let enabled=true;
try { enabled=localStorage.getItem(key)!=='classic'; } catch {}
export const studioEnabled=()=>enabled;
const listeners=new Set();
export function onStudioMode(fn) {
  listeners.add(fn);
  return ()=>listeners.delete(fn);
}
export function setStudioMode(value,persist=true) {
  enabled=Boolean(value);
  if(persist)try {localStorage.setItem(key,enabled?'studio':'classic');} catch {}
  for(const fn of listeners)fn(enabled);
}
globalThis.addEventListener?.('storage',e=>{
  if(e.key===key)setStudioMode(e.newValue!=='classic',false);
});

// The site, the packaged renderer and the native loopback player use the
// same relative sample names. Never resolve a network fallback on desktop.
const transfers=new Set();
let pageActive=true;
globalThis.addEventListener?.('pagehide',()=>{
  pageActive=false;
  for(const request of transfers)request.abort();
  transfers.clear();
});
globalThis.addEventListener?.('pageshow',()=>{pageActive=true;});
export async function loadStudioAsset(relative) {
  if(!pageActive)throw Error('Studio page closed');
  if(!/^(?:samples-pro|drum-samples)\/[\w.-]+\.(?:bin|flac)$/i.test(relative))throw Error('Unknown studio resource');
  if(typeof globalThis.tihuluReadStudioAsset==='function')return globalThis.tihuluReadStudioAsset(relative);
  const url=new URL(relative,globalThis.tihuluStudioAssetRoot || new URL('../shared/',document.baseURI));
  // Explicit cancellation matters during iOS page reloads. A worker
  // for the discarded document must never start new requests.
  return new Promise((resolve,reject)=>{
    const req=new XMLHttpRequest();
    req.open('GET',url.href);req.responseType='arraybuffer';req.timeout=15000;
    req.onload=()=>{
      const ok=(req.status>=200 && req.status<300) || (url.protocol==='file:' && req.status===0);
      if(ok && req.response?.byteLength)resolve(req.response);
      else reject(Error('Missing recording'));
    };
    req.onloadend=()=>transfers.delete(req);
    req.onerror=req.ontimeout=req.onabort=()=>reject(Error('Cannot read recording'));
    transfers.add(req);
    try {req.send();}catch(e){transfers.delete(req);reject(e);}
  });
}

// Each packet contains adjacent independently decodable FLACs. Limit *decoded*
// PCM as well as downloaded bytes. Playing sources keep their own buffer.
const packets=new Map(), ready=new Map(), pending=new Map(), failed=new Map();
let memory=0, decoder=null;
const limit=(globalThis.navigator?.deviceMemory<=4?32:60)*1024*1024;
function decoderFor(ctx) {
  if(ctx?.decodeAudioData && ctx.state!=='closed')return ctx;
  const Offline=globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
  if(!decoder && Offline)try { decoder=new Offline(1,1,44100); }catch {}
  return decoder;
}
function packet(name) {
  let task=packets.get(name);
  if(!task){
    task=loadStudioAsset('samples-pro/'+name).catch(err=>{
      if(packets.get(name)===task)packets.delete(name);
      throw err;
    });
  }
  packets.delete(name);packets.set(name,task);
  while(packets.size>9)packets.delete(packets.keys().next().value);
  return task;
}
function decoded(zone) {
  const b=ready.get(zone);
  if(b){ready.delete(zone);ready.set(zone,b);}
  return b;
}
const bytes=b=>b.length*b.numberOfChannels*4;
function prepare(ctx,z){
  const cached=decoded(z);
  if(cached)return Promise.resolve(cached);
  if(pending.has(z))return pending.get(z);
  if((failed.get(z)||0)>Date.now())return Promise.resolve(null);
  const audio=decoderFor(ctx);
  if(!audio)return Promise.resolve(null);
  const job=packet(z.file).then(data=>{
    const span=data.slice(z.offset,z.offset+z.size);
    if(span.byteLength!==z.size || new DataView(span).getUint32(0)!==0x664c6143)throw Error('Invalid FLAC packet');
    return audio.decodeAudioData(span);
  }).then(buffer=>{
    if(!buffer?.length)throw Error('Empty recording');
    ready.set(z,buffer);memory+=bytes(buffer);
    while(memory>limit && ready.size>1){
      const oldest=ready.keys().next().value;
      memory-=bytes(ready.get(oldest));ready.delete(oldest);
    }
    failed.delete(z);return buffer;
  }).catch(()=>{failed.set(z,Date.now()+15000);packets.delete(z.file);return null;})
    .finally(()=>pending.delete(z));
  pending.set(z,job);
  return job;
}

// Colour variants use the matching acoustic instrument with their own filter
// and envelope. Traditional instruments of different families stay distinct.
const variations={
  'bright-piano':['grand-piano',1.22], 'felt-grand':['grand-piano',.36],
  'felt-piano':['grand-piano',.34],'jazz-hollow':['jazz-guitar',.77],
  'tape-strings':['string-ensemble',.54],'sul-tasto':['string-ensemble',.44],
  'selpe-baglama':['baglama',.69], 'elektro-saz':['baglama',1.14],
  'g-clarinet':['clarinet',.75]
};
function library(id) { return banks[id] || banks[variations[id]?.[0]]; }
export function hasRecording(id) { return Boolean(library(id)); }
for(const bank of Object.values(banks))bank.layers=1+Math.max(...bank.zones.map(z=>z.layer));
function velocityLayer(n,v){
  if(n===3)return v<=54?0:v<=94?1:2;
  if(n===2)return v<=83?0:1;
  return Math.min(n-1,Math.floor(Math.max(0,v)*n/128));
}
function nearest(bank,pitch,velocity,loaded=false) {
  const layer=velocityLayer(bank.layers,velocity);
  let cost=Infinity,best;
  for(const z of bank.zones){
    if(loaded && !ready.has(z))continue;
    const distance=Math.abs(pitch-z.midi);
    const score=distance+(loaded?2:24)*Math.abs(z.layer-layer);
    if(score<cost){best=z;cost=score;}
  }
  return best;
}
const middle=id=>/bass(?!oon)|cello|tuba/.test(id)?43:/piccolo|glockenspiel|xylophone/.test(id)?78:62;
export async function warmInstrument(ctx,id,pitch=middle(id),velocity=86) {
  const bank=library(id);
  if(!enabled || !bank || !decoderFor(ctx))return false;
  const z=nearest(bank,pitch,velocity);
  return Boolean(await prepare(ctx,z));
}
export function warmRange(ctx,id,pitch=middle(id)) {
  if(!enabled || !library(id))return;
  // Warm both pick strengths before the first touch. A six-semitone
  // spacing puts a decoded neighbour within three semitones across the pad.
  if(id==='cumbus' || id==='turkish-oud'){
    for(const n of [0,6,-6,12,-12,18]){
      for(const velocity of [100,65])void warmInstrument(ctx,id,pitch+n,velocity);
    }
    return;
  }
  for(const n of [0,6,-6,12,-12])void warmInstrument(ctx,id,pitch+n);
}
export function studioSample(ctx,id,pitch,velocity) {
  const bank=library(id);
  if(!enabled || !bank || !ctx?.decodeAudioData)return null;
  let zone=nearest(bank,pitch,velocity);
  let buffer=decoded(zone);
  if(!buffer){
    // No delayed note-on. A late fetch may only change subsequent attacks.
    if(pending.size<16)void prepare(ctx,zone);
    const replacement=nearest(bank,pitch,velocity,true);
    if(!replacement || Math.abs(replacement.midi-pitch)>Math.abs(zone.midi-pitch)+8)return null;
    zone=replacement;buffer=decoded(zone);
  }
  return {buffer,midi:zone.midi,layer:zone.layer,release:bank.release??.28,
    loopStart:zone.loopStart,loopEnd:zone.loopEnd,tint:variations[id]?.[1]??1, gain:zone.gain??1};
}

export function startSampleNode(ctx,zone,pitch) {
  const source=ctx.createBufferSource();
  source.buffer=zone.buffer;
  source.playbackRate.value=2**((pitch-zone.midi)/12);
  if(zone.loopEnd>zone.loopStart && zone.loopEnd<=source.buffer.duration+.001) {
    source.loopStart=zone.loopStart;source.loopEnd=zone.loopEnd;source.loop=true;
  }
  return source;
}
export function sampleCutoff(ctx,sample,velocity){
  return Math.min(.46*ctx.sampleRate,(5400+14500*(velocity/127)**1.1)*sample.tint);
}

// Compact shared control. A mode change affects new attacks only. Keep the
// selected instrument id, saved patches and external MIDI routing intact.
export function installStudioSwitch(anchor,options={}) {
  if(!anchor || anchor.dataset.studioSelector)return;
  anchor.dataset.studioSelector='true';
  const box=document.createElement('div'), button=document.createElement('button'), status=document.createElement('span');
  box.className='studio-bank-switch';
  box.style.cssText='display:flex;align-items:center;flex-wrap:wrap;gap:4px 8px;max-width:100%;min-width:0;margin:5px 0;grid-column:1/-1';
  button.type='button';button.className='studio-mode';
  button.style.cssText='display:inline-flex;align-items:center;justify-content:center;min-height:32px;min-width:0;width:auto;padding:5px 10px;line-height:1.2;font-size:12px;font-weight:650;letter-spacing:0;border-radius:8px;cursor:pointer;white-space:nowrap';
  status.style.cssText='font-size:11px;line-height:1.35;opacity:.86;overflow-wrap:anywhere;letter-spacing:0;text-transform:none;font-weight:500;min-width:0';
  status.setAttribute('role','status');
  box.append(button,status);
  const host=options.host || anchor.closest('label') || anchor;
  host.after(box);
  let serial=0;
  function paint(){
    const token=++serial;
    const lang=document.documentElement.dataset.desktopLanguage || document.documentElement.lang;
    const t=(en,tr,de)=>lang==='tr'?tr:lang==='de'?de:en;
    button.textContent=enabled?'◉ Studio':t('○ Classic','○ Klasik','○ Klassisch');
    button.setAttribute('aria-pressed',String(enabled));
    button.title=enabled?t('Switch to classic sounds','Klasik seslere geç','Klassische Klänge'):t('Switch to studio sounds','Stüdyo seslerine geç','Studio-Klänge');
    button.setAttribute('aria-label',button.title);
    const id=options.id?.()??anchor.value;
    status.textContent=!enabled?t('Original engine','Orijinal ses motoru','Originalklang'):
      options.drums?t('Drums','Davullar','Schlagzeug'):id==='kanun-sampled'?t('Recorded','Kayıt','Aufnahme'):
      id?.startsWith('studio-')?t('Studio synth','Stüdyo synth','Studio-Synth'):
      hasRecording(id)?t('Loading audio…','Ses yükleniyor…','Klang lädt…'):t('Synth engine','Sentez','Synthese');
    if(options.muted?.()){box.hidden=true;box.style.display='none';return;}
    box.hidden=false;box.style.display='flex';
    if(!enabled || !hasRecording(id) || options.drums)return;
    warmRange(null,id);
    warmInstrument(null,id).then(ok=>{
      if(serial===token)status.textContent=ok?t('Recorded','Kayıt','Aufnahme'):t('Model fallback','Model etkin','Ersatzklang');
    });
  }
  button.addEventListener('click',()=>setStudioMode(!enabled));
  anchor.addEventListener('change',()=>queueMicrotask(paint));
  const unsubscribe=onStudioMode(()=>{paint();options.onMode?.();});
  const obs=new MutationObserver(()=>{
    if(!box.isConnected){obs.disconnect();unsubscribe();return;}
    paint();
  });
  obs.observe(document.documentElement,{attributes:true,attributeFilter:['lang','data-desktop-language']});
  obs.observe(anchor,{childList:true});
  if(host.parentElement)obs.observe(host.parentElement,{childList:true});
  // Gamepad regenerates its inspector on player and view changes.
  const workspace=document.getElementById('workspace');
  if(workspace?.contains(box))obs.observe(workspace,{childList:true});
  anchor.addEventListener('tihulu-tone',paint);
  paint();
  return paint;
}
