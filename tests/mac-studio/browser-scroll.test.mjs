// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {mountSurfaces} from '../../docs/mac-studio/surface.js';
import {Performance} from '../../docs/mac-studio/performance.js';
import {setup} from '../../docs/mac-studio/settings.js';

class Element extends EventTarget {
  append() {}
  closest() {return null;}
  getBoundingClientRect() {return {left:10,top:20,width:200,height:100};}
}
function mount(t) {
  const elements=new Map();
  const selector=id=>{
    if (!elements.has(id)) elements.set(id,new Element());
    return elements.get(id);
  };
  t.mock.timers.enable({apis:['setTimeout']});
  for (const [name,value] of Object.entries({
    window:new EventTarget(),document:{querySelector:selector,createElement:()=>new Element()}
  })) {
    Object.defineProperty(globalThis,name,{value,configurable:true});
    t.after(()=>{delete globalThis[name];});
  }
  const device={source:'trackpad',role:'instrument',visible:true};
  const profile=setup(), events=[], state={capturing:false};
  const engine={running:true};
  for (const name of ['trackpadOn','trackpadMove','trackpadOff','drum','setHelper','releaseHelper']) {
    engine[name]=(...args)=>events.push([name,...args]);
  }
  const performance=new Performance({engine,settings:()=>profile});
  const controls=mountSurfaces({performance,getDevice:()=>device,settings:()=>profile,
    suppressPointer:()=>state.capturing,language:()=>'en'});
  const surface=selector('#surface'), toggle=selector('#scroll-play');
  controls.syncScroll();
  function wheel(properties={},target=surface) {
    const event=Object.assign(new Event('wheel',{cancelable:true}),
      {clientX:50,clientY:80,deltaX:0,deltaY:3,deltaMode:0},properties);
    target.dispatchEvent(event);
    return event.defaultPrevented;
  }
  function enable(value=true) {toggle.checked=value;toggle.dispatchEvent(new Event('change'));}
  const contact=()=>performance.contacts.get('screen:instrument:scroll');
  return {wheel,contact,events,controls,device,enable,selector,profile,state};
}

test('scroll playing starts at the pointer, moves in both axes and releases after the last delta',t=>{
  const {wheel,contact,events,enable,selector}=mount(t);
  assert.equal(wheel(),false);
  enable();
  assert.equal(wheel({},selector('#helper-surface')),false);
  assert.equal(wheel({clientX:5}),false);
  assert.equal(wheel({deltaX:10,deltaY:0}),true);
  assert.deepEqual([contact().rawX,contact().rawY],[.25,.6]);
  const pitch=contact().pitch;
  t.mock.timers.tick(100);
  wheel({deltaX:4,deltaY:-2,deltaMode:1});
  assert.ok(Math.abs(contact().rawX-.57)<.0001);
  assert.ok(Math.abs(contact().rawY-.28)<.0001);
  assert.ok(contact().pitch>pitch);
  assert.ok(contact().depth>0);
  assert.equal(events.filter(([kind])=>kind==='trackpadOn').length,1);
  t.mock.timers.tick(139);assert.ok(contact());
  t.mock.timers.tick(1);assert.equal(contact(),undefined);
  assert.equal(events.filter(([kind])=>kind==='trackpadOff').length,1);
  wheel({deltaMode:2,deltaX:2,deltaY:-2});
  assert.deepEqual([contact().x,contact().y],[1,0]);
});

test('scroll tails cannot restart notes after panic, tab or device changes, pinch or native capture',t=>{
  const {wheel,contact,controls,device,enable,state,profile,selector}=mount(t);
  enable();wheel();
  controls.stopScroll();
  assert.equal(contact(),undefined);
  assert.equal(wheel(),false);
  t.mock.timers.tick(140);
  for (const modifier of ['ctrlKey','altKey','metaKey','shiftKey','buttons']) {
    assert.equal(wheel({[modifier]:1}),false);
    assert.equal(contact(),undefined);
  }
  document.hidden=true;assert.equal(wheel(),false);document.hidden=false;
  device.visible=false;assert.equal(wheel(),false);
  device.visible=true;device.source='mouse';wheel();
  assert.equal(contact().source,'mouse');
  state.capturing=true;controls.syncScroll();
  assert.equal(contact(),undefined);assert.equal(wheel(),false);
  state.capturing=false;controls.syncScroll();assert.equal(wheel(),false);
  t.mock.timers.tick(140);
  wheel();selector('#surface').dispatchEvent(new Event('pointerleave'));assert.equal(contact(),undefined);
  t.mock.timers.tick(140);
  wheel();enable(false);assert.equal(contact(),undefined);assert.equal(wheel(),false);
  enable();profile.mouse.trigger='pressure';controls.syncScroll();
  assert.equal(selector('#scroll-play').disabled,true);
  assert.equal(selector('#scroll-trigger-tip').hidden,false);
  assert.equal(wheel(),false);
});
