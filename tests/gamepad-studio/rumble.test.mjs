import test from 'node:test';
import assert from 'node:assert/strict';
import {ControllerRumble, effect, findRumblePad} from '../../docs/gamepad-studio/rumble.mjs';
test('soft drum and bass hits start above 20% of the slider and remain expressive up to full velocity',()=>{
  const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,`${actual} versus ${expected}`);
  for (const [part,note,lowMotor,highMotor] of [['drum',36,1,.28],['drum',38,.24,1],['bass',40,1,.28]]) {
    for (const gain of [.25,.5]) {
      for (const [velocity,level] of [[1,.206299213],[64,.603149606],[127,1],[128,1]]) {
        const pulse=effect(part,note,velocity,gain);
        close(pulse.strongMagnitude,gain*level*lowMotor);
        close(pulse.weakMagnitude,gain*level*highMotor);
      }
    }
    assert.equal(effect(part,note,0,1),null);
    assert.equal(effect(part,note,1,0),null);
  }
});
test('maximum intensity drives both motors more strongly with a longer bounded impact',()=>{
  for (const [part,note,duration,strong,weak] of [['drum',36,106,1,.6],['drum',38,59,.6,1],['bass',40,140,1,.6]]) {
    const pulse=effect(part,note,127,1);
    assert.equal(pulse.duration,duration);
    assert.ok(Math.abs(pulse.strongMagnitude-strong)<1e-8);
    assert.ok(Math.abs(pulse.weakMagnitude-weak)<1e-8);
  }
  for (const part of ['drum','bass']) {
    for (const gain of [.8,1,2]) {
      for (const note of [35,36,38,41,42,45,49]) {
        for (const velocity of [1,64,127,255]) {
          const pulse=effect(part,note,velocity,gain);
          assert.ok(pulse.strongMagnitude>=0 && pulse.strongMagnitude<=1);
          assert.ok(pulse.weakMagnitude>=0 && pulse.weakMagnitude<=1);
          assert.ok(pulse.duration>=42 && pulse.duration<=140);
        }
      }
    }
  }
  for (const gain of [0,-1,NaN,Infinity]) assert.equal(effect('drum',36,127,gain),null);
});
test('velocity, motor balance, four-way routing and terminal Logic return',()=>{
  const calls=[], timers={setTimeout:()=>42,clearTimeout(){}};
  const getPad=slot=>({connected:true,vibrationActuator:{playEffect:(type,params)=>calls.push({slot,type,...params})}});
  const r=new ControllerRumble(getPad,{},timers);
  r.hit('drum',36,120,0);r.flush();assert.equal(calls.length,0);
  r.update({enabled:true,shared:true,slots:[true,true,true,true],listen:true});
  assert.equal(r.receive([0x99,36,64]),true);assert.equal(r.receive([0x91,40,120]),true);
  assert.equal(r.receive([0x92,40,120]),false);assert.equal(r.receive([0x89,36,0]),true);
  r.flush();assert.deepEqual(calls.map(x=>x.slot),[0,1,2,3]);assert.equal(calls[0].duration,124);
  calls.length=0;r.update({enabled:true,slots:[true,false,true,false],listen:true});
  r.hit('drum',38,35,3);r.flush();assert.deepEqual(calls.map(x=>x.slot),[3]);
  calls.length=0;r.receive([0x99,38,120]);r.flush();assert.deepEqual(calls.map(x=>x.slot),[0,2]);
  r.receive([0x99,38,0]);r.flush();assert.equal(calls.length,2);
  assert.ok(effect('drum',38,35,1).weakMagnitude<effect('drum',38,127,1).weakMagnitude);
  assert.ok(effect('bass',40,100,1).strongMagnitude>effect('drum',42,100,1).strongMagnitude);
});

test('manual test reaches the selected motor during the click and preserves disabled transport settings',async()=>{
  const calls=[],status=[];
  const engine=new ControllerRumble(()=>({vibrationActuator:{effects:['trigger-rumble'],playEffect(type,params){
    calls.push({type,params});return Promise.resolve('complete');
  }}}),{slots:[false,true],gain:.65},globalThis,(...args)=>status.push(args));
  const test=engine.testSelected();
  assert.equal(calls.length,1);
  assert.deepEqual(calls[0],{type:'trigger-rumble',params:{duration:550,strongMagnitude:.65,weakMagnitude:.65,leftTrigger:.65,rightTrigger:.65}});
  await test;
  assert.deepEqual(status,[[1,'testing'],[1,'sent']]);
  assert.equal(engine.config.enabled,false);
});

test('rejected or unavailable motors fall back to another compatible motor on the same controller',async()=>{
  const calls=[];
  const primary={effects:['dual-rumble'],async playEffect(){calls.push('dual');throw new DOMException('Unavailable','NotSupportedError');}};
  const legacy={pulse(level,ms){calls.push([level,ms]);return Promise.resolve(true);}};
  const engine=new ControllerRumble(()=>({vibrationActuator:primary,hapticActuators:[primary,legacy]}));
  assert.deepEqual(await engine.testSelected(),['sent']);
  assert.deepEqual(calls,['dual',[.8,550]]);
});

test('differentiates permission, absence, failed or interrupted hardware requests and zero gain',async()=>{
  const test=async pad=>new ControllerRumble(()=>pad).testSelected();
  assert.deepEqual(await test(null),['disconnected']);
  assert.deepEqual(await test({vibrationActuator:{effects:[],playEffect(){throw new Error('must not call');}}}),['unsupported']);
  assert.deepEqual(await test({vibrationActuator:{async playEffect(){throw new DOMException('Denied','NotAllowedError');}}}),['blocked']);
  assert.deepEqual(await test({hapticActuators:[{pulse:()=>false}]}),['failed']);
  assert.deepEqual(await test({hapticActuators:[{pulse:()=>undefined}]}),['submitted']);
  assert.deepEqual(await test({vibrationActuator:{playEffect:()=>Promise.resolve('preempted')}}),['preempted']);
  const statuses=[];
  const engine=new ControllerRumble(()=>{throw Error('must not call');},{gain:0},globalThis,(...args)=>statuses.push(args));
  await engine.testSelected();assert.deepEqual(statuses,[[0,'silent']]);
});

test('stopping an unresolved motor request prevents an asynchronous fallback from restarting it',async()=>{
  let reject;const calls=[];
  const primary={effects:['dual-rumble'],playEffect:()=>new Promise((_,no)=>reject=no),reset(){calls.push('reset');}};
  const engine=new ControllerRumble(()=>({vibrationActuator:primary,hapticActuators:[{pulse(){calls.push('unexpected');}}]}));
  const pending=engine.testSelected();engine.stop();reject(new Error('Detached'));
  assert.deepEqual(await pending,['preempted']);assert.deepEqual(calls,['reset']);
});

test('player numbers follow the input identity even if the live window uses a compacted array',()=>{
  const target={index:5,id:'My controller',connected:true,hapticActuators:[{pulse(){}}]};
  const unrelated={index:5,id:'Reassigned device',vibrationActuator:{playEffect(){}}};
  const windowFor=pads=>({navigator:{getGamepads:()=>pads}});
  const state={index:5,id:'My controller'};
  assert.equal(findRumblePad(state,[windowFor([target]),windowFor([unrelated])]),target);
  assert.equal(findRumblePad(state,[windowFor([unrelated])]),null);
  assert.equal(findRumblePad(state,[{get navigator(){throw Error('Closed window');}},windowFor([target])]),target);
  assert.equal(findRumblePad(state,[windowFor([{...target,connected:false}])]),null);
});
