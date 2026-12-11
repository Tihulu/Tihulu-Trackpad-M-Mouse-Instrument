import test from 'node:test';
import assert from 'node:assert/strict';
import {MidiReceiver} from '../../docs/mobile-studio/receiver.js';

function rig() {
  const sent = {one:[], two:[], 'peer-midi':[]};
  const ports = Object.fromEntries(Object.keys(sent).map(id =>
    [id, {id, state:'connected', send:bytes=>sent[id].push([...bytes])}]));
  const rx = new MidiReceiver(id=>ports[id]);
  rx.select('one');
  return {rx,sent,ports};
}
test('receiver cleanup touches only owned pitches and modified MIDI controls', () => {
  const {rx,sent} = rig();
  rx.receive([0x92,62,100]); rx.receive([0x92,65,100]); rx.receive([0x82,65,0]);
  rx.receive([0x80,44,0]); // another instrument's note-off
  rx.receive([0xe2,20,80]); rx.receive([0xb2,64,127]); rx.receive([0xb2,74,36]);
  const before = sent.one.length;
  rx.silence();
  assert.deepEqual(sent.one.slice(before),[[0x82,62,0],[0xe2,0,64],[0xb2,64,0],[0xb2,74,104]]);
  assert.ok(sent.one.every(([status])=>(status&15)===2));
  assert.ok(sent.one.every(([s,cc])=>(s&240)!==176 || ![120,123].includes(cc)));
  rx.silence(); assert.equal(sent.one.length,before+4);
});

test('receiver port edits release on the old port and never forward to a peer', () => {
  const {rx,sent} = rig();
  rx.receive([0x99,36,111]); rx.select('two');
  assert.deepEqual(sent.one,[[0x99,36,111],[0x89,36,0]]);
  rx.receive([0x90,60,99]); rx.select('peer-midi');
  assert.deepEqual(sent.two,[[0x90,60,99],[0x80,60,0]]);
  assert.equal(rx.receive([0x90,65,100]),false);
  assert.deepEqual(sent['peer-midi'],[]);
});

test('on USB loss pending note and pedal cleanup is delivered once if the same output returns', () => {
  const {rx,sent,ports} = rig();
  rx.receive([0x94,45,112]); rx.receive([0xb4,64,127]);
  ports.one.state = 'disconnected'; rx.refresh(); rx.select('two');
  rx.receive([0x91,72,112]);
  ports.one.state = 'connected';
  rx.refresh(); rx.refresh();
  assert.deepEqual(sent.one,[[0x94,45,112],[0xb4,64,127],[0x84,45,0],[0xb4,64,0]]);
  assert.deepEqual(sent.two,[[0x91,72,112]]);
});

test('incoming channel-mode panic is scoped; unrelated channels and unsupported packets stay isolated', () => {
  const {rx,sent} = rig();
  rx.receive([0x92,67,100]); rx.receive([0x9a,34,110]); rx.receive([0xb2,1,50]);
  rx.receive([0xb2,123,0]);
  assert.deepEqual(sent.one.slice(3),[[0x82,67,0],[0xb2,1,0]]);
  assert.equal(rx.receive([0xb0,127,0]),false);
  assert.equal(rx.receive([0xf0,3,2]),false);
  assert.equal(rx.receive([0x90,128,2]),false);
  rx.silence();
  assert.deepEqual(sent.one.at(-1),[0x8a,34,0]);
});

test('paired receivers forward panel filters, envelopes, mix and assignable controls on the chosen channel', () => {
  const {rx,sent}=rig();
  for(const cc of [5,7,10,65,71,72,73,74,75,76,77,78,91,93,102]) {
    assert.equal(rx.receive([0xb4,cc,99]),true);
    assert.deepEqual(sent.one.at(-1),[0xb4,cc,99]);
  }
  assert.equal(rx.receive([0xb4,101,0]),false);
});

test('a remote breath reset restores full breath and leaves the bow and synth controls alone', () => {
  const {rx,sent}=rig();
  for (const [cc,value] of [[2,42],[103,75],[118,86],[2,127]]) {
    assert.equal(rx.receive([0xb4,cc,value]),true);
  }
  rx.silence();
  assert.deepEqual(sent.one.slice(4),[[0xb4,103,0],[0xb4,118,0]]);
  rx.receive([0xb4,2,47]);
  rx.silence();
  assert.deepEqual(sent.one.at(-1),[0xb4,2,127]);
});

test('live phone and two computer scores release a shared pitch only after the last player lifts',()=>{
  const {rx,sent}=rig();
  const on=[0x94,67,114],off=[0x84,67,0];
  rx.receiveScore(on,0);
  rx.receive(on);
  rx.receiveScore(on,1);
  rx.receiveScore(off,0);
  rx.receiveScore(off,1);
  assert.deepEqual(sent.one,[on]);
  rx.receive(off);
  assert.deepEqual(sent.one,[on,off]);
  rx.receive(on);
  rx.receiveScore(on,1);
  rx.receive(off);
  assert.deepEqual(sent.one,[on,off,on]);
  rx.receiveScore(off,1);
  assert.deepEqual(sent.one,[on,off,on,off]);
  assert.equal(rx.notes.size,0);
  assert.equal(rx.noteOwners.size,0);
});

test('score panic and port changes cannot strand or transfer shared pitches',()=>{
  const {rx,sent}=rig();
  const on=[0x90,60,100],off=[0x80,60,0];
  assert.equal(rx.receiveScore([0xb0,64,127],0),false);
  assert.equal(rx.receiveScore(on,2),false);
  rx.receiveScore(on,1);
  rx.receive(on);
  rx.select('two');
  rx.receiveScore(off,1);
  rx.receive(on);
  rx.receiveScore(on,0);
  rx.silence();
  rx.receiveScore(off,0);
  assert.deepEqual(sent.one,[on,off]);
  assert.deepEqual(sent.two,[on,off]);
  assert.equal(rx.noteOwners.size,0);
});
