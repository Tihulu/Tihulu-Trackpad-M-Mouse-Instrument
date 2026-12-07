import test from 'node:test';
import assert from 'node:assert/strict';
import {calibratedLid,lidNeutralAngle,SurfacePedals,mapReading} from '../../docs/mac-studio/device-controls.js';
import {setup,mapping} from '../../docs/mac-studio/settings.js';

test('calibrated hinge uses exact endpoints, actual elapsed time and rejects reversed time',()=>{
  const cfg={low:50,high:150,curve:'soft',smoothing:100,invert:false};
  let state=calibratedLid(50,cfg,null,10);
  const expected=.25*(1-Math.exp(-1));
  state=calibratedLid(100,cfg,state,110);
  assert.ok(Math.abs(state.pos-expected)<1e-10);
  assert.equal(calibratedLid(100,cfg,state,109),null);
  assert.equal(calibratedLid(150,cfg,state,120).pos,1);
  assert.equal(calibratedLid(100,{...cfg,curve:'fast'},state,1000).pos,Math.sqrt(.5));
  assert.equal(calibratedLid(50,{...cfg,invert:true},null,100).pos,1);
  assert.equal(setup({lid:{low:90,high:91}}).lid.low,50);
});

test('surface pedal thresholds have hysteresis and never substitute contact area for click pressure',()=>{
  const events=[],p=new SurfacePedals((device,active)=>events.push([device,active]));
  const cfg={gesture:'size',threshold:.55};
  for(const size of [.4,.55,.51,.47,.45,.4])p.update('trackpad',[{size}],cfg);
  assert.deepEqual(events,[['trackpad',true],['trackpad',false]]);
  p.update('trackpad',[{size:1,pressed:true}],{...cfg,gesture:'pressure'});
  assert.equal(events.length,2);
  p.update('trackpad',[{size:.1,pressure:.9,pressed:true}],{...cfg,gesture:'pressure'});
  assert.equal(events.at(-1)[1],true);
  p.clear('trackpad');assert.equal(events.at(-1)[1],false);
});

test('Magic Mouse toggle qualifies once per touch session, with independent physical click edges',()=>{
  const states=[],p=new SurfacePedals((_,active)=>states.push(active));
  const cfg={gesture:'toggle',threshold:.3};
  p.update('mouse',[{size:.1}],cfg); p.update('mouse',[{size:.7}],cfg);
  assert.deepEqual(states,[]);
  p.update('mouse',[],cfg);p.update('mouse',[{size:.4}],cfg);p.update('mouse',[],cfg);
  assert.deepEqual(states,[true]);
  p.update('mouse',[{size:.5}],cfg);assert.deepEqual(states,[true,false]);
  p.clear('mouse');
  p.update('mouse',[{pressed:false}],{gesture:'clickHold'});
  p.update('mouse',[{pressed:true}],{gesture:'clickHold'});
  p.update('mouse',[{pressed:false}],{gesture:'clickHold'});
  assert.deepEqual(states.slice(-2),[true,false]);
});

test('relative helper anchors silently, applies manual reference and explicit gain, neutral belongs to its owner',()=>{
  const c={x:.7,y:.2},m=mapping({source:'x',target:'pitch',response:'relative',reference:.5,gain:2});
  assert.equal(mapReading(m,c,0),null);
  c.x=.8;assert.ok(Math.abs(mapReading(m,c,20)-.4)<1e-8);
  const other={x:.01,y:.9};assert.equal(mapReading(m,other,21),null);
  assert.equal(mapReading(mapping({source:'size',target:'cc',cc:4}),c,25),null);
});

test('the default and a legacy major-scale alias select a visible canonical catalog entry',async()=>{
  const {WORLD_SCALES,getScale}=await import('../../docs/shared/world-scales.js');
  for(const raw of [{},{trackpad:{scale:'major'}}]){
    const id=setup(raw).trackpad.scale;
    assert.equal(id,getScale('major').id);
    assert.ok(WORLD_SCALES.some(p=>p.id===id));
  }
});

test('neutral angle inverts each response curve at the resting pedal position',()=>{
  for(const invert of [true,false]) for(const curve of ['linear','soft','fast']) {
    for(const [target,rest] of [['pitch',.5],['expression',1],['sustain',0],['filter',0]]) {
      const cfg={low:45,high:150,curve,invert,target,smoothing:0};
      assert.ok(Math.abs(calibratedLid(lidNeutralAngle(cfg),cfg,null,10).pos-rest)<1e-12);
    }
  }
});
