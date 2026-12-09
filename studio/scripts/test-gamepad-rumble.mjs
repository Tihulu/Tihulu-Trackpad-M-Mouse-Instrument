import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, cp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {ControllerRumble, effect} from '../Resources/gamepad-studio/rumble.mjs';
test('velocity, motor balance, four-way routing and terminal Logic return',()=>{
  const calls=[], timers={setTimeout:()=>42,clearTimeout(){}};
  const getPad=slot=>({connected:true,vibrationActuator:{playEffect:(type,params)=>calls.push({slot,type,...params})}});
  const r=new ControllerRumble(getPad,{},timers);
  r.hit('drum',36,120,0);r.flush();assert.equal(calls.length,0);
  r.update({enabled:true,shared:true,slots:[true,true,true,true],listen:true});
  assert.equal(r.receive([0x99,36,64]),true);assert.equal(r.receive([0x91,40,120]),true);
  assert.equal(r.receive([0x92,40,120]),false);assert.equal(r.receive([0x89,36,0]),true);
  r.flush();assert.deepEqual(calls.map(x=>x.slot),[0,1,2,3]);assert.equal(calls[0].duration,100);
  calls.length=0;r.update({enabled:true,slots:[true,false,true,false],listen:true});
  r.hit('drum',38,35,3);r.flush();assert.deepEqual(calls.map(x=>x.slot),[3]);
  calls.length=0;r.receive([0x99,38,120]);r.flush();assert.deepEqual(calls.map(x=>x.slot),[0,2]);
  r.receive([0x99,38,0]);r.flush();assert.equal(calls.length,2);
  assert.ok(effect('drum',38,35,1).weakMagnitude<effect('drum',38,127,1).weakMagnitude);
  assert.ok(effect('bass',40,100,1).strongMagnitude>effect('drum',42,100,1).strongMagnitude);
});

test('the full instrument emits rumble for accepted bass and drum attacks', async t => {
  // Mirror the paths the native HTTP server serves, including the camera scale catalog alias.
  const source = new URL('../Resources/',import.meta.url);
  const served = await mkdtemp(join(tmpdir(),'tihulu-gamepad-'));
  t.after(() => rm(served,{recursive:true,force:true}));
  await writeFile(join(served,'package.json'),'{"type":"module"}');
  await cp(new URL('gamepad-studio/',source),join(served,'gamepad-studio'),{recursive:true});
  await cp(new URL('shared/',source),join(served,'shared'),{recursive:true});
  await cp(new URL('gesture-player/scale-catalog.mjs',source),join(served,'camera','scale-catalog.mjs'));
  const {Performance} = await import(pathToFileURL(join(served,'gamepad-studio','performance.js')));
  const hits = [];
  const players = [{id:0,role:'melody',output:'internal',channel:1,velocity:100}];
  const audio = {noteOn(){},noteOff(){},playDrum(){},releasePrefix(){}};
  const perf = new Performance({audio,midi:{releasePrefix(){}},getPlayers:()=>players,
    onRhythm:(...event)=>hits.push(event)});
  perf.sequenceNoteOn(0,40,90,'held','bass');
  assert.deepEqual(hits,[]);
  perf.running = true;
  perf.sequenceNoteOn(0,40,90,'held','bass');
  perf.sequenceNoteOn(0,40,90,'held','bass');
  perf.sequenceNoteOn(0,67,80,'melody','synth');
  perf.drumStep(0,{id:'kick',note:36,velocity:110});
  assert.deepEqual(hits,[['bass',40,90,0],['drum',36,110,0]]);
  perf.sequenceNoteOff(0,40,'held');
  perf.mutedDrums.add(0);
  perf.drumStep(0,{id:'kick',note:36,velocity:110});
  assert.equal(hits.length,2);
});
