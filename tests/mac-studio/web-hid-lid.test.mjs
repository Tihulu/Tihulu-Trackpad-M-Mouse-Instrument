// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {createWebHIDLid} from '../../docs/mac-studio/web-hid-lid.js';

const filter = {vendorId:0x05ac, productId:0x8104, usagePage:0x20, usage:0x8a};
function deferred() {
  let resolve;
  const promise = new Promise(r => { resolve = r; });
  return {promise,resolve};
}
class Device extends EventTarget {
  constructor() {
    super();
    Object.assign(this,filter);
    this.collections=[{usagePage:0x20, usage:0x8a, inputReports:[{reportId:1, items:[
      {usages:[0x0020047f], reportSize:9, reportCount:1, logicalMaximum:360, isConstant:false, isAbsolute:true, isArray:false}
    ]}]}];
    this.opened=false;
    this.openCount=0; this.closeCount=0;
  }
  async open() {this.openCount++;this.opened=true;}
  async close() {this.closeCount++;this.opened=false;}
  send(bytes,id=1) {
    this.dispatchEvent(Object.assign(new Event('inputreport'),{
      device:this, reportId:id, data:new DataView(Uint8Array.from(bytes).buffer)
    }));
  }
}
function fixture(devices) {
  const hid = new EventTarget(), states=[], angles=[], requests=[];
  hid.requestDevice=async options=>{requests.push(options);return devices;};
  const lid=createWebHIDLid({hid,onState:s=>states.push(s),onAngle:d=>angles.push(d)});
  return {lid,hid,states,angles,requests};
}

test('requires a user-selected Apple hinge with the documented angle field; sibling interfaces are skipped',async()=>{
  const wrong=new Device(),sensor=new Device();
  wrong.collections[0].usagePage=0xff00;
  const {lid,requests,angles,states}=fixture([wrong,sensor]);
  const open=lid.connect();
  assert.deepEqual(requests,[{filters:[filter]}]);
  await open;
  assert.deepEqual(states,['requesting','waiting']);assert.deepEqual(angles,[]);
  assert.equal(wrong.openCount,0);assert.equal(sensor.openCount,1);
  sensor.send([100,0],2);assert.deepEqual(angles,[]);
  sensor.send([111,0xfe]); // seven padding bits set
  assert.deepEqual(angles,[111]);assert.equal(lid.state,'live');
  sensor.send([0xff,1]);assert.equal(lid.state,'stale');assert.deepEqual(angles,[111]);
  sensor.send([100]);assert.equal(lid.state,'stale');
  sensor.send([112,0]);assert.deepEqual(angles,[111,112]);assert.equal(lid.state,'live');
  await lid.disconnect();
  sensor.send([124,0]);assert.deepEqual(angles,[111,112]);
});

test('a similarly named device, different VID/PID or a different report descriptor never acquires a pedal',async()=>{
  for (const modify of [
    d=>{d.vendorId=1;},d=>{d.productId=1;},d=>{d.collections[0].usage=1;},
    d=>{d.collections[0].inputReports=[];},d=>{d.collections[0].inputReports[0].reportId=0;},
    d=>{d.collections[0].inputReports[0].items[0].usages=[1];},
    d=>{d.collections[0].inputReports[0].items[0].reportSize=16;},
    d=>{d.collections[0].inputReports[0].items[0].isAbsolute=false;}
  ]) {
    const d=new Device();modify(d);
    const {lid}=fixture([d]);await lid.connect();
    assert.equal(lid.state,'unavailable');assert.equal(d.openCount,0);
  }
});

test('unplug releases immediately and retiring a pending open cannot close a new connection',async()=>{
  const sensor=new Device(),{lid,hid,angles}=fixture([sensor]),started=deferred(),opened=deferred();
  sensor.open=async()=>{sensor.openCount++;started.resolve();await opened.promise;sensor.opened=true;};
  const first=lid.connect();await started.promise;
  const closing=lid.disconnect(),second=lid.connect();
  opened.resolve();
  await Promise.all([first,closing,second]);
  assert.equal(sensor.openCount,2);assert.equal(sensor.closeCount,1);assert.equal(lid.state,'waiting');
  sensor.send([100,0]);assert.deepEqual(angles,[100]);
  hid.dispatchEvent(Object.assign(new Event('disconnect'),{device:new Device()}));
  assert.equal(lid.state,'live');
  hid.dispatchEvent(Object.assign(new Event('disconnect'),{device:sensor}));
  assert.equal(lid.state,'closed');sensor.send([90,0]);assert.deepEqual(angles,[100]);
  await lid.disconnect();assert.equal(sensor.closeCount,2);
});

test('closed chooser result cannot arm hardware; denied, missing and unsupported remain distinguishable',async()=>{
  const sensor=new Device(),{lid,hid}=fixture([sensor]),pick=deferred();
  hid.requestDevice=()=>pick.promise;
  const first=lid.connect();await lid.disconnect();pick.resolve([sensor]);await first;
  assert.equal(sensor.openCount,0);assert.equal(lid.state,'closed');
  hid.requestDevice=async()=>{throw new DOMException('Denied','NotAllowedError');};await lid.connect();
  assert.equal(lid.state,'denied');
  hid.requestDevice=async()=>[];await lid.connect();assert.equal(lid.state,'unavailable');
  const noApi=createWebHIDLid({hid:null});await noApi.connect();assert.equal(noApi.state,'unsupported');
});
