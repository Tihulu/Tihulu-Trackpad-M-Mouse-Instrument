// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {offersForceClick} from '../../docs/mac-studio/force-click.js';
import {mountSurfaces} from '../../docs/mac-studio/surface.js';
import {Performance} from '../../docs/mac-studio/performance.js';
import {setup} from '../../docs/mac-studio/settings.js';

const thresholds={WEBKIT_FORCE_AT_MOUSE_DOWN:1,WEBKIT_FORCE_AT_FORCE_MOUSE_DOWN:2};
const mac={platform:'MacIntel',userAgent:'Macintosh'};

test('Force Click requires Mac WebKit force thresholds and defaults off in old or malformed setups',()=>{
  assert.equal(offersForceClick(mac,thresholds),true);
  assert.equal(offersForceClick({platform:'Win32'},thresholds),false);
  assert.equal(offersForceClick({...mac,userAgent:'Mobile/15E148'},thresholds),false);
  assert.equal(offersForceClick(mac,{}),false);
  assert.equal(offersForceClick(mac,{...thresholds,WEBKIT_FORCE_AT_FORCE_MOUSE_DOWN:1}),false);
  assert.equal(setup().trackpad.forceClickToPlay,false);
  assert.equal(setup({trackpad:{forceClickToPlay:'true'}}).trackpad.forceClickToPlay,false);
  assert.equal(setup({trackpad:{forceClickToPlay:true}}).trackpad.forceClickToPlay,true);
});

// The fixture invokes the registered platform listeners directly, as dispatchEvent()
// always creates an untrusted DOM event and cannot reproduce a hardware force press.
class InputFixture {
  handlers=new Map();
  captures=new Set();
  addEventListener(type,handler) {
    const list=this.handlers.get(type) || [];
    list.push(handler);this.handlers.set(type,list);
  }
  send(type,fields={}) {
    const e={type,target:this,preventDefault(){},isTrusted:true,...fields};
    for (const fn of this.handlers.get(type) || []) fn(e);
  }
  setAttribute(key,value) { this[key]=value; }
  setPointerCapture(id) { this.captures.add(id); }
  hasPointerCapture(id) { return this.captures.has(id); }
  releasePointerCapture(id) { this.captures.delete(id); }
  append() {}
  focus() {}
  closest() { return null; }
  getBoundingClientRect() { return {left:0,top:0,width:100,height:100}; }
}

test('physical second pressure stage gates the instrument, releases independently and rearms only on a fresh press',t=>{
  const controls=new Map();
  const control=id=>{
    if (!controls.has(id)) controls.set(id,new InputFixture());
    return controls.get(id);
  };
  const win=new InputFixture(),play=control('#surface'),toggle=control('#force-click-play');
  const doc={querySelector:control,createElement:()=>new InputFixture()};
  for (const [name,value] of Object.entries({window:win,document:doc,navigator:mac,MouseEvent:thresholds})) {
    const old=Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{value,configurable:true});
    t.after(()=>{if(old) Object.defineProperty(globalThis,name,old);else delete globalThis[name];});
  }
  const state=setup(), notes=[], offs=[], drums=[];
  let capture=false,saves=0;
  const device={source:'trackpad',role:'instrument',visible:true};
  const engine={running:true,trackpadOn:(...args)=>notes.push(args),trackpadMove(){},
    trackpadOff:key=>offs.push(key),drum:pad=>drums.push(pad.note)};
  const performance=new Performance({engine,settings:()=>state});
  const ui=mountSurfaces({performance,getDevice:()=>device,settings:()=>state,language:()=>'en',
    suppressPointer:()=>capture,isCapturing:()=>capture,save:()=>saves++});
  const pointer={button:0,buttons:1,pointerId:7,pointerType:'mouse',clientX:25,clientY:50,pressure:.5};
  const send=(type,extra={})=>play.send(type,{...pointer,...extra});
  const forceDown=(extra={})=>win.send('webkitmouseforcedown',extra);
  const forceUp=()=>win.send('webkitmouseforceup');
  const key='screen:instrument:7';
  ui.syncForceClick();
  assert.equal(control('#force-click-option').hidden,false);
  assert.equal(toggle.checked,false);assert.equal(play['aria-describedby'],'performance-guide keyboard-guide');
  send('pointerdown');assert.equal(notes.length,1);send('pointerup');
  toggle.checked=true;toggle.send('change');assert.equal(saves,1);
  send('pointerdown');send('pointermove',{clientX:66});
  win.send('webkitmouseforcechanged',{webkitForce:2});forceDown({isTrusted:false});
  assert.equal(notes.length,1);assert.equal(performance.contacts.size,0);
  forceDown();forceDown();assert.equal(notes.length,2);
  assert.equal(performance.contacts.get(key).x,.66);
  assert.equal(play['aria-describedby'],'force-click-guide keyboard-guide');
  win.send('webkitmouseforcechanged',{webkitForce:1,isTrusted:false});
  assert.equal(performance.contacts.get(key).pressure,1);
  win.send('webkitmouseforcechanged',{webkitForce:1.75});send('pointermove',{clientX:62});
  assert.equal(performance.contacts.get(key).pressure,.75);
  forceUp();assert.deepEqual(offs,[key,key]);assert.equal(performance.contacts.size,0);
  send('pointermove');assert.equal(notes.length,2);
  forceDown();assert.equal(notes.length,3);send('pointercancel');
  assert.equal(offs.length,3);forceDown();assert.equal(notes.length,3);
  send('pointerdown',{isTrusted:false});forceDown();assert.equal(notes.length,3);

  for (const type of ['pointerup','lostpointercapture']) {
    send('pointerdown');send(type);forceDown();assert.equal(notes.length,3);
  }
  send('pointerdown',{pointerType:'touch',pointerId:22});
  assert.equal(notes.length,4);send('pointerup',{pointerType:'touch',pointerId:22});
  send('pointerdown');ui.stopForceClick();forceDown();assert.equal(notes.length,4);
  state.trackpad.mode='drums';
  send('pointerdown');assert.equal(drums.length,0);
  forceDown();forceDown();assert.equal(drums.length,1);
  forceUp();forceDown();assert.equal(drums.length,2);
  capture=true;ui.syncForceClick();assert.equal(control('#force-click-option').hidden,true);
  forceDown();assert.equal(drums.length,2);assert.equal(performance.contacts.size,0);
  capture=false;device.source='mouse';ui.syncForceClick();assert.equal(control('#force-click-option').hidden,true);
  device.source='trackpad';state.trackpad.trigger='size';ui.syncForceClick();
  assert.equal(toggle.disabled,true);assert.equal(control('#force-click-trigger-tip').hidden,false);
});
