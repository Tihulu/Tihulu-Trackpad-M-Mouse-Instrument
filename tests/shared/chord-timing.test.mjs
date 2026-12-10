// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {Sequencer as Pocket,transitionSettings} from '../../docs/mobile-studio/sequencer.js';
import {Sequencer as Gamepad} from '../../docs/gamepad-studio/sequencer.js';
import {Sequencer as Hand} from '../../docs/camera/accompaniment-clock.mjs';

function rig(Type,rate='1/16') {
  let now=0, serial=0;
  const pending=new Map(), attacks=[], drums=[], commits=[], releases=[];
  const seq=new Type({
    clock:()=>now,
    setTimer(fn,delay){pending.set(++serial,{fn,at:now+delay});return serial;},
    clearTimer(id){pending.delete(id);},
    onNoteOn:(s,n)=>attacks.push([now,s,n]),
    onNoteOff:(s,n)=>releases.push([now,s,n]),
    onGrid:step=>drums.push([now,step])
  });
  const tickTo=end=>{
    for(;;){
      const best=[...pending.entries()].sort((a,b)=>a[1].at-b[1].at)[0];
      if(!best||best[1].at>end)break;
      now=best[1].at;pending.delete(best[0]);best[1].fn();
      assert.ok(serial<1000,'timer runaway');
    }
    now=end;
  };
  seq.setBpm(120);
  for(const lane of [0,1])seq.configure(lane,{enabled:true,part:lane?'bass':'synth',pattern:lane?'root':'up',source:0,follow:true,rate});
  seq.start();
  const play=(notes,settings={smooth:true},slot=0,immediate=false)=>seq.transition(slot,notes,settings,next=>{
    commits.push([now,slot,...next]);
    seq.setChord(slot,next,{gridEnabled:slot ? seq.gridEnabled : next.length>0});
  },{immediate});
  return {seq,attacks,drums,commits,releases,tickTo,play,pending};
}

const C=[60,64,67], Em=[64,67,71], D=[62,65,69];
test('transition preferences are bounded and opt in',()=>{
  assert.deepEqual(transitionSettings(),{smooth:false,toleranceMs:50,retriggerCommon:false});
  assert.deepEqual(transitionSettings({smooth:'false',retriggerCommon:1,toleranceMs:NaN}),transitionSettings());
  for(const [input,want] of [[-3,10],[121,120],[40.9,41]])assert.equal(transitionSettings({toleranceMs:input}).toleranceMs,want);
});
for(const [name,Type] of Object.entries({Pocket,Gamepad,Hand})) {
  test(name+' applies only the last early chord before the pulse and keeps late input on the same clock',()=>{
    const {seq,play,commits,tickTo,attacks,drums,releases}=rig(Type);
    play(C);tickTo(85);play(D);tickTo(95);play(Em);
    tickTo(124);assert.deepEqual(seq.state(0).chord,C);
    tickTo(125);assert.deepEqual(seq.state(0).chord,Em);
    assert.deepEqual(commits,[[0,0,...C],[125,0,...Em]]);
    tickTo(230);play([]);tickTo(260);play(D);
    assert.ok(!releases.some(([at])=>at===260),'late grip did not chop the previous pulse');
    tickTo(385);
    assert.deepEqual(drums,[[0,0],[125,1],[250,2],[375,3]]);
    assert.deepEqual(attacks.filter(a=>a[1]===0),[[0,0,60],[125,0,67],[250,0,71],[375,0,62]]);
    assert.deepEqual(attacks.filter(a=>a[1]===1),[[0,1,36],[125,1,40],[250,1,40],[375,1,38]]);
    assert.equal(seq.origin,0);
    play([]);tickTo(435);assert.equal(seq.origin,null);
    play(C);assert.deepEqual(drums.at(-1),[435,0]);seq.stop();
  });
  test(name+' release is bounded in milliseconds even across changing tempo, duplicate frames and an active metronome',()=>{
    const {seq,play,commits,tickTo}=rig(Type);
    seq.setMetronome(true);
    play(C);tickTo(5);play([]);tickTo(19);seq.setBpm(80);
    tickTo(30);play([]);tickTo(54);assert.deepEqual(seq.state(1).chord,C);
    tickTo(55);assert.deepEqual(commits.at(-1),[55,0]);
    assert.deepEqual(seq.state(1).chord,[]);
    seq.stop();
  });
  test(name+' independent slots, disabling and panic cannot revive a cancelled transition',()=>{
    const {seq,play,commits,tickTo,pending}=rig(Type);
    play(C);play(D,{},1);tickTo(85);play(Em);play([],undefined,1);
    assert.ok(seq.hasTransition(0)&&seq.hasTransition(1));
    seq.flushTransition(0);assert.deepEqual(seq.state(0).chord,Em);
    assert.ok(!seq.hasTransition(0)&&seq.hasTransition(1));
    seq.cancelTransition(1);play([],{},1,true);
    play(D);seq.panic();const count=commits.length;tickTo(500);
    assert.equal(pending.size,0);assert.equal(commits.length,count);
    assert.deepEqual(seq.state(0).chord,[]);
    seq.start();play(C);assert.deepEqual(seq.state(0).chord,C);
    tickTo(590);play(D,{smooth:false});assert.deepEqual(seq.state(0).chord,D);
    seq.stop();
  });
  test(name+' re-striking pad notes never inserts extra bass or arp attacks between pulses',()=>{
    for (const smooth of [false,true]) {
      const {seq,play,attacks,tickTo,releases}=rig(Type);
      play(C);tickTo(30);play([60,63,67],{smooth});
      tickTo(45);play(C,{smooth,retriggerCommon:true});
      assert.deepEqual(releases,[]);
      assert.deepEqual(attacks,[[0,0,60],[0,1,36]]);
      tickTo(125);assert.deepEqual(attacks.slice(2),[[125,0,64],[125,1,36]]);
      seq.stop();
    }
  });
  test(name+' a sixteenth-note change leaves eighth-note parts on eighths with both switches on',()=>{
    const {seq,play,attacks,tickTo,drums}=rig(Type,'1/8');
    const options={smooth:true,retriggerCommon:true,toleranceMs:50};
    play(C,options);tickTo(100);play([60,63,67],options);
    tickTo(125);assert.deepEqual(seq.state(1).chord,[60,63,67]);
    tickTo(500);
    assert.deepEqual(attacks.filter(a=>a[1]===1),[[0,1,36],[250,1,36],[500,1,36]]);
    assert.deepEqual(attacks.filter(a=>a[1]===0),[[0,0,60],[250,0,63],[500,0,67]]);
    assert.deepEqual(drums.map(([t])=>t),[0,125,250,375,500]);
    seq.stop();
  });
}
