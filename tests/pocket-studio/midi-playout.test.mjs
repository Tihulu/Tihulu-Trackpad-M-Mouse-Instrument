// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {MidiReceiver} from '../../docs/mobile-studio/receiver.js';
import {MidiManager} from '../../docs/mobile-studio/midi.js';

const hat=[0x99,46,88],off=[0x89,46,0],arp=[0x91,55,90],bass=[0x92,38,100];
function rig(delay=100){
  const pending=new Set(),log=[];
  let now=0;
  const timers={
    setTimeout(fn,ms){const token={fn,at:now+ms};pending.add(token);return token;},
    clearTimeout(token){pending.delete(token);}
  };
  function advance(end){
    assert.ok(end>=now);
    for(;;){
      const next=[...pending].sort((a,b)=>a.at-b.at)[0];
      if(!next||next.at>end)break;
      pending.delete(next);now=next.at;next.fn();
    }
    now=end;
  }
  const outputs={};
  for(const id of ['virtual-in','other'])outputs[id]={send:b=>log.push([now,id,...b]),state:'connected'};
  const rx=new MidiReceiver(id=>outputs[id],{clock:()=>now,timers,delay});
  rx.select('virtual-in');
  return {advance,rx,log,pending,outputs,arrive(at,source,bytes){
    advance(at);rx.receive(bytes,source===null?undefined:source+73124);
  }};
}

test('107 BPM eighths keep their spacing across an 85 ms stall with an unrelated phone clock',()=>{
  const {advance,log,arrive,rx}=rig();
  const eighth=30000/107;
  for(const [i,late] of [0,6,85,0,14,0].entries()){
    const t=i*eighth;
    for(const b of [hat,arp,bass])arrive(t+late,t,b);
    arrive(t+85,t+85,off);
    for(const b of [arp,bass])arrive(t+202,t+202,[b[0]-16,b[1],0]);
  }
  advance(2000);
  assert.equal(log.length,36);
  for(let i=0;i<6;i++){
    const row=log.slice(i*6,(i+1)*6);
    assert.deepEqual(row.slice(0,3).map(e=>e.slice(2)),[hat,arp,bass]);
    assert.ok(row.slice(0,3).every(e=>Math.abs(e[0]-i*eighth-100)<.1));
    assert.ok(Math.abs(row[3][0]-row[0][0]-85)<.1);
  }
  assert.equal(rx.playout.late,0);
  assert.ok(Math.abs(rx.playout.peak-85)<.1);
  assert.equal(rx.notes.size,0);
});
test('Live notes are immediate. Port changes, panic, unplug and channel stop cancel future attacks',()=>{
  for(const action of ['port','panic','unplug','channel','change']){
    const {advance,log,arrive,rx,pending,outputs}=rig();
    arrive(0,0,hat);arrive(5,null,arp);
    assert.deepEqual(log,[[5,'virtual-in',...arp]]);
    advance(20);
    if(action==='port')rx.select('other');
    if(action==='panic')rx.silence();
    if(action==='unplug'){outputs['virtual-in'].state='disconnected';rx.refresh();}
    if(action==='channel')rx.receive([0xb9,123,0]);
    if(action==='change')rx.setDelay(50);
    advance(200);
    assert.equal(pending.size,0);
    assert.ok(!log.some(e=>e[2]===0x99));
    assert.equal(rx.notes.size,action==='channel'?1:0);
  }
});
test('A late pair does not collapse to a zero-length hat when the buffer is exceeded',()=>{
  const {advance,log,arrive,rx}=rig(25);
  arrive(0,0,arp);arrive(396,280,hat);arrive(396,365,off);
  advance(500);
  assert.equal(log[2][0]-log[1][0],24);
  assert.equal(rx.playout.late,2);
});
test('Manual release of a queued pitch leaves no phantom attack, retrigger replaces pending off',()=>{
  const {advance,arrive,log,rx}=rig();
  arrive(0,0,arp);arrive(10,null,[0x81,55,0]);advance(150);
  assert.equal(log.length,0);
  arrive(160,160,arp);arrive(270,270,[0x81,55,0]);arrive(280,null,arp);
  advance(400);
  assert.deepEqual(log.map(e=>e[2]),[0x91,0x81,0x91]);
  rx.silence();assert.equal(rx.notes.size,0);
});
test('Direct mode and legacy MIDI never wait. No timestamp leaks across callbacks, errors or destinations',()=>{
  const {log,arrive}=rig(0);
  arrive(1,0,hat);arrive(86,85,off);
  assert.deepEqual(log.map(e=>e[0]),[1,86]);
  const sends=[],m=new MidiManager();
  const send=(...args)=>sends.push(args);send.panic=()=>sends.push('panic');
  m.setPeerOutput(send);
  m.access={outputs:new Map([['usb',{id:'usb',send}]])};
  m.withTime(100,()=>{
    m.send('peer-midi',hat);m.withTime(101,()=>m.send('peer-midi',arp));
    m.send('peer-midi',bass);m.send('usb',arp);
  });
  assert.throws(()=>m.withTime(200,()=>{throw Error('stop');}));
  m.send('peer-midi',off);m.panic('peer-midi');
  assert.deepEqual(sends,[[hat,100],[arp,101],[bass,100],[arp],[off],'panic']);
});

test('A late drum release arriving after another channel still uses its own musical deadline',()=>{
  const {advance,log,arrive}=rig(150);
  arrive(0,0,hat);
  arrive(198,180,arp);
  arrive(198,85,off);
  advance(400);
  assert.deepEqual(log.map(e=>e[2]),[0x99,0x89,0x91]);
  assert.ok(Math.abs(log[1][0]-235)<.1);
  assert.ok(Math.abs(log[2][0]-330)<.1);
});
