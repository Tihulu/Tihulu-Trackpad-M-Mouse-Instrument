import test from 'node:test';
import assert from 'node:assert/strict';
import {mountSurfaces} from '../../docs/mac-studio/surface.js';

class TestSurface extends EventTarget {
  append() {}
  focus() {}
  setPointerCapture() {}
  closest() { return null; }
  getBoundingClientRect() { return {left:0,top:0,width:100,height:100}; }
}

test('browser pressure follows only the held cursor, preserves coordinates and releases on cancellation', t=>{
  const play=new TestSurface(), helper=new TestSurface(), win=new EventTarget();
  const contacts=new Map();
  let native=false;
  for (const [name,value] of Object.entries({
    document:{querySelector:id=>id==='#surface'?play:helper,createElement:()=>new TestSurface()},
    window:win,MouseEvent:{WEBKIT_FORCE_AT_MOUSE_DOWN:1,WEBKIT_FORCE_AT_FORCE_MOUSE_DOWN:2},
  })) {
    const previous=Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{value,configurable:true});
    t.after(()=>{if(previous) Object.defineProperty(globalThis,name,previous);else delete globalThis[name];});
  }
  mountSurfaces({
    performance:{contacts,contact(key,source,role,s){contacts.set(key,{...s,source,role,rawX:s.x,rawY:s.y});},
      release:key=>contacts.delete(key)},
    getDevice:()=>({source:'trackpad'}),suppressPointer:()=>native,
  });
  function send(el,type,fields) {
    const event=Object.assign(new Event(type,{cancelable:true}),fields);
    el.dispatchEvent(event);return event;
  }
  const pointer={pointerId:1,button:0,buttons:1,pointerType:'mouse',clientX:20,clientY:35,pressure:.5};
  const owner='screen:instrument:1';
  const force=value=>send(win,'webkitmouseforcechanged',{webkitForce:value});
  assert.ok(send(play,'webkitmouseforcewillbegin',{}).defaultPrevented);
  force(1.9);assert.equal(contacts.size,0);
  send(play,'pointerdown',pointer);
  send(play,'pointermove',pointer);
  assert.equal(contacts.get(owner).pressure,undefined);
  force(1.75);
  assert.deepEqual([contacts.get(owner).pressure,contacts.get(owner).x,contacts.get(owner).y],[.75,.2,.35]);
  send(play,'pointermove',{...pointer,clientX:50});
  assert.deepEqual([contacts.get(owner).pressure,contacts.get(owner).x],[.75,.5]);
  force(2.3);assert.equal(contacts.get(owner).pressure,1);
  force(1);assert.equal(contacts.get(owner).pressure,0);
  send(play,'pointerup',pointer);force(1.7);assert.equal(contacts.size,0);

  send(helper,'pointerdown',pointer);force(1.25);
  assert.equal(contacts.get('screen:helper:1').pressure,.25);
  send(helper,'lostpointercapture',pointer);force(1.8);assert.equal(contacts.size,0);
  send(play,'pointerdown',pointer);native=true;
  force(1.8);assert.equal(contacts.size,0);
  send(play,'pointerdown',pointer);force(1.4);assert.equal(contacts.size,0);
  assert.equal(send(play,'webkitmouseforcewillbegin',{}).defaultPrevented,false);

  native=false;
  send(play,'pointerdown',{...pointer,pointerType:'pen',pressure:.3});
  force(2);assert.equal(contacts.get(owner).pressure,.3);
  send(play,'pointermove',{...pointer,pointerType:'pen',pressure:.5});
  assert.equal(contacts.get(owner).pressure,.5);
  send(play,'pointercancel',pointer);
  send(play,'pointerdown',pointer);assert.equal(contacts.get(owner).pressure,undefined);
});
