// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {MusicEngine,BUS} from '../../docs/mobile-studio/music.js';
import {PeerSound,validSoundEvent} from '../../docs/mobile-studio/peer-sound.js';
import {PAD_SOUNDS} from '../../docs/mobile-studio/pad-sounds.js';

function output() {
  const calls=[];
  const audio={ready:true,start:async()=>true,masterVolume:.72,getMixLevel:()=>1,calls};
  for (const method of ['noteOn','noteOff','glideNote','glideAir','setNoteVibrato','setMaster','setMonitor','playDrum','releasePrefix','setMixLevel','setControl','stopPlayer','panic']) {
    audio[method]=(...args)=>{calls.push([method,...args]);return true;};
  }
  audio.find=name=>calls.filter(([action])=>action===name);
  return audio;
}
async function setup(t) {
  const phone=new MusicEngine({audio:output()}),computer=new MusicEngine({audio:output()});
  const audio=output(),display=[],packets=[],wire=[];
  const receiver=new PeerSound(computer,sound=>display.push(sound),()=>'tr',()=>audio);
  const sender=new PeerSound(phone);
  const pair=()=>sender.sendTo(event=>{
    const packet=JSON.parse(JSON.stringify(event));
    assert.ok(JSON.stringify(packet).length<512);
    packets.push(packet);
    assert.ok(receiver.receive(packet),JSON.stringify(packet));
  });
  phone.setPeerOutput(bytes=>wire.push([...bytes]));
  assert.ok(await receiver.start());
  await phone.start();
  t.after(()=>{sender.close();receiver.close();phone.panic();computer.panic();});
  return {phone,computer,audio,sender,receiver,pair,display,packets,wire};
}

test('receiver follows held fractional chords and specific pad overrides without touching the local player or routing', async t=>{
  const {phone,computer,audio,sender,receiver,pair,wire}=await setup(t);
  phone.setPartSound('chords','oud');
  phone.setRoute('chords',{mode:'midi',output:'peer-midi'});
  phone.control('chords','pitch',.25,'panel');
  phone.chordOn('left',[60.16,64.31,67]);
  phone.chordOn('right',[60.16],90,1,false,'kalimba');
  const sent=wire.length;
  pair();
  assert.deepEqual(audio.find('noteOn').map(row=>[row[1],row[5],row[6]]),[
    [60.16,'oud',0],[64.31,'oud',0],[67,'oud',0],[60.16,'kalimba',1]]);
  assert.deepEqual(audio.find('setControl').at(-1),['setControl',0,'pitch',.25]);
  assert.equal(phone.audio.find('noteOn').length,0);
  phone.setPartSound('chords','baglama');
  assert.equal(audio.find('noteOn').length,7);
  assert.equal(receiver.current.label,'Bağlama');
  assert.equal(wire.length,sent);
  phone.setPartSound('chords','oud');
  assert.equal(receiver.current.label,'Ud');
  phone.control('chords','sustain',1,'pedal');
  phone.chordOff('left');phone.chordOff('right');
  assert.equal(audio.find('noteOff').length,4);
  phone.releaseControl('chords','pedal');
  assert.deepEqual(audio.find('setControl').slice(-2),[['setControl',0,'sustain',true],['setControl',0,'sustain',false]]);
  sender.setMonitor(false);
  assert.deepEqual(phone.audio.find('setMonitor').at(-1),['setMonitor',false]);
  sender.close();
  assert.deepEqual(phone.audio.find('setMonitor').at(-1),['setMonitor',true]);
  receiver.close();
  assert.equal(computer.remoteAudio,null);
  assert.equal(audio.find('panic').length,1);
  assert.equal(computer.audio.calls.length,0);
  assert.ok(!receiver.receive(['air',60,1]));
});

test('live drum voice, backing kit, seat levels, trackpad glides and air use only the paired bank',async t=>{
  const {phone,computer,audio,pair,receiver}=await setup(t);
  pair();
  phone.setDrumTone('davul',1);
  phone.setRhythmTone('deep808',1);
  phone.drum({voice:'darbukadum',note:42},117,'live',1);
  phone.drum('kick',79,'backing',1,false);
  assert.deepEqual(audio.find('playDrum').map(a=>[a[1],...a.slice(5)]),[['darbukadum','davul',1,false],['kick','deep808',1,true]]);
  phone.setPartLevel('rhythm',.15,1);
  assert.deepEqual(audio.find('setMixLevel').at(-1),['setMixLevel',BUS.drums,1,.15]);
  phone.setRoute('trackpad',{mode:'midi',output:'peer-midi'});
  phone.trackpadOn('f',66.18,99,.39);
  phone.trackpadMove('f',67.04,.9);
  assert.equal(audio.find('glideNote').at(-1)[1],67.04);
  assert.equal(audio.find('setNoteVibrato').at(-1)[1],.9);
  phone.trackpadMove('f',68.93,.9,'fretted',36);
  const timed=audio.find('glideNote').at(-1);
  assert.equal(timed[1],68.93);
  assert.equal(timed[4],36);
  phone.trackpadMove('f',68.93,.4,'fretted',36);
  assert.equal(audio.find('glideNote').at(-1),timed);
  assert.equal(audio.find('setNoteVibrato').at(-1)[1],.4);
  assert.equal(validSoundEvent(['move','k',72,.5,9999]),false);
  phone.trackpadOff('f');
  phone.air(60.75,.52);
  assert.equal(receiver.current.label,'Hava');
  assert.equal(audio.find('glideAir').at(-1)[1],60.75);
  phone.airOff();
  computer.setVolume(.32);
  assert.deepEqual(audio.find('setMaster').at(-1),['setMaster',.32]);
  phone.panic();
  assert.equal(audio.find('panic').length,1);
  computer.panic();
  assert.equal(audio.find('panic').length,2);
});

test('voice packets are typed and bounded to local instruments and controls',async t=>{
  const {receiver,audio}=await setup(t);
  for(const {id} of PAD_SOUNDS)assert.ok(validSoundEvent(['on','chords','key',62.1,100,id,1]),id);
  for(const bad of [
    null,{},[null],['on','chords','x',62,99,'https://example.test',1],
    ['patch','drums',0,'constructor'],['move','k',-1,1],['off',3,'a'.repeat(140)],
    ['cc',0,'pitch',Infinity],['cc',0,'__proto__',0],['cc',0,'pitch',-1.2],['mix',23,0,.5],
    ['on','__proto__','x',45,88,'keys',0],['hit','kick',99,'key','studio',0,1],['panic',true],
  ])assert.equal(receiver.receive(bad),false);
  assert.deepEqual(audio.calls,[['setMaster',.72]]);
});

test('accompaniment preserves the second player’s patches with no duplicate events for both output modes',async t=>{
  const {phone,audio,pair,packets}=await setup(t);
  phone.setPartSound('arp','fm-tines',1);
  phone.setPartSound('bass','jazz-hollow',1);
  phone.setSequence('arp',{enabled:true,pattern:'up',rate:'1/16'},1);
  phone.setSequence('bass',{enabled:true,pattern:'root',rate:'1/16'},1);
  phone.air(60.125,.55);
  pair();
  assert.deepEqual(audio.find('glideAir').at(-1),['glideAir',60.125,.55,BUS.air,'air:local']);
  phone.airOff();
  phone.setRoute('arp',{mode:'both',output:'peer-midi'});
  phone.setRoute('bass',{mode:'midi',output:'peer-midi'});
  assert.equal(packets.filter(([op])=>op==='cc').length,0);
  phone.chordOn('right',[60.23,63,67],90,1,false,'twelve-string');
  const attacks=audio.find('noteOn');
  assert.deepEqual(attacks.map(record=>record[5]).sort(),
    ['fm-tines','jazz-hollow','twelve-string','twelve-string','twelve-string']);
  assert.ok(attacks.every(record=>record[6]===1));
  phone.chordOff('right');
});

test('an interrupted or denied receiver start releases its audio context',async()=>{
  const engine=new MusicEngine({audio:output()});
  let ready,closed=0;
  const audio=output();
  audio.context={close(){closed++;}};
  audio.start=()=>new Promise(resolve=>{ready=resolve;});
  const bank=new PeerSound(engine,undefined,undefined,()=>audio);
  const opening=bank.start();
  bank.close();ready(true);
  assert.equal(await opening,false);
  assert.equal(closed,1);
  assert.equal(engine.remoteAudio,null);
  audio.start=async()=>false;
  assert.equal(await bank.start(),false);
  assert.equal(closed,2);
  assert.equal(engine.remoteAudio,null);
});
