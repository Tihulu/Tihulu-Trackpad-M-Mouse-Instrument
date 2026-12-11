// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {SoundEngine} from '../../docs/mobile-studio/audio.js';

const hz = note => 440 * 2 ** ((note - 69) / 12);
const near = (actual, expected) => assert.ok(Math.abs(actual-expected) < 1e-8, actual+' ≠ '+expected);

function parameter() {
  // Leave value stale to catch retargeting from the wrong audio quantum.
  const events = [];
  return {value:440, events,
    cancelScheduledValues: t => events.push(['cancel',t]),
    setValueAtTime: (v,t) => events.push(['set',v,t]),
    exponentialRampToValueAtTime: (v,t) => events.push(['exp',v,t]),
    setTargetAtTime: (v,t,s) => events.push(['smooth',v,t,s]),
  };
}
function setup() {
  const audio = new SoundEngine();
  audio.context = {state:'running', currentTime:2, sampleRate:48000};
  const add = (key, note) => {
    const pitched = [1,2.77].map(multiple=>({multiple,osc:{frequency:parameter(),detune:parameter()}}));
    const voice = {hz:hz(note),pitched};
    audio._players[5].keys.set(key,voice);
    return voice;
  };
  return {audio,left:add('left',67),right:add('right',73.25)};
}

test('timed glide follows fractional pitches and reverses at the exact held pitch for this contact only',()=>{
  const {audio,left,right} = setup();
  const a = 67 + 9 * 12 / 53, b = 67 + 13 * 12 / 53;
  audio.glideNote(a,5,'left',100);
  audio.context.currentTime = 2.025;
  audio.glideNote(b,5,'left',100);
  audio.context.currentTime = 2.075;
  audio.glideNote(67,5,'left',50);
  const at25 = 67 + (a-67)/4;
  for (const {osc,multiple} of left.pitched) {
    const events = osc.frequency.events;
    assert.deepEqual(events.map(e=>e[0]),Array(3).fill(['cancel','set','exp']).flat());
    const pitches = [67,a,at25,b,(at25+b)/2,67];
    events.filter(e=>e[0]!=='cancel').forEach((e,i)=>near(e[1],hz(pitches[i])*multiple));
    near(events[2][2],2.1);
    near(events[8][2],2.125);
    assert.deepEqual(osc.detune.events,[]);
  }
  assert.ok(right.pitched.every(t=>!t.osc.frequency.events.length));
  audio.context.currentTime = 2.2;
  audio.glideNote(a,5,'left',100);
  near(left.pitched[0].osc.frequency.events.at(-2)[1],hz(67));
});

test('default and zero duration preserve continuous smoothing and cancel any pending timed target',()=>{
  const {audio,left} = setup();
  const events = left.pitched[0].osc.frequency.events;
  audio.glideNote(68,5,'left');
  assert.deepEqual(events,[['smooth',hz(68),2,.018]]);
  audio.context.currentTime = 2.018;
  audio.glideNote(70.1,5,'left',80);
  const current = hz(68)+(hz(67)-hz(68))*Math.exp(-1);
  near(events[2][1],current);
  audio.context.currentTime = 2.058;
  audio.glideNote(69,5,'left',0);
  assert.deepEqual(events.at(-3),['cancel',2.058]);
  near(events.at(-2)[1],Math.sqrt(current*hz(70.1)));
  assert.deepEqual(events.at(-1),['smooth',440,2.058,.018]);
  audio._players[5].keys.delete('left');
  const count = events.length;
  audio.glideNote(71,5,'left',60);
  assert.equal(events.length,count);
});

test('pedal holds the actual pitch at lift, cancelling the unfinished target',()=>{
  const {audio,left,right}=setup();
  audio._players[5].controls.sustain=1;
  audio.glideNote(67+9*12/53,5,'left',36);
  audio.context.currentTime=2.013;
  audio.noteOff(67,5,'left');
  const expected=hz(67+9*12/53*13/36);
  near(left.hz,expected);
  for(const {osc,multiple} of left.pitched){
    const events=osc.frequency.events;
    assert.equal(events.at(-2)[0],'cancel');
    assert.equal(events.at(-1)[0],'set');
    near(events.at(-1)[1],expected*multiple);
  }
  assert.ok(right.pitched.every(t=>!t.osc.frequency.events.length));
});
