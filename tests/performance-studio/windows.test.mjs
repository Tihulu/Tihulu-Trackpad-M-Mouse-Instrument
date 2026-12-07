// SPDX-License-Identifier: AGPL-3.0-or-later
import assert from 'node:assert/strict';
import test from 'node:test';
import {changeWindow, fitWindow, initialWindow, restoreWindows} from '../../docs/performance/windows.js';

const keys=['pocket','hand','gamepad','piano'];

test('desktop starts with four non-overlapping playable windows',()=>{
  for (const board of [{w:1280,h:760},{w:800,h:280}]) {
    const [a,b,c,d]=keys.map((_,i)=>initialWindow(i,keys.length,board));
    assert.equal(a.x,0);assert.equal(a.y,0);
    assert.ok(b.x>a.x+a.w);assert.ok(c.y>a.y+a.h);
    assert.equal(d.x+d.w,board.w);assert.equal(d.y+d.h,board.h);
  }
});
test('phone and small landscape sizes retain the entire titlebar and resize corner',()=>{
  for (const board of [{w:312,h:600},{w:200,h:150},{w:640,h:300}]) {
    for (let i=0;i<keys.length;i++) {
      const r=initialWindow(i,keys.length,board);
      assert.ok(r.x>=0 && r.y>=0 && r.x+r.w<=board.w && r.y+r.h<=board.h);
      assert.ok(r.w>=Math.min(250,board.w));
    }
  }
});
test('resize grows from a fixed upper left and drag stops at both edges',()=>{
  const board={w:800,h:600},r={x:280,y:180,w:300,h:230};
  assert.deepEqual(changeWindow(r,1000,1000,true,board),{x:280,y:180,w:520,h:420});
  assert.deepEqual(changeWindow(r,-1000,-1000,true,board),{x:280,y:180,w:250,h:170});
  assert.deepEqual(changeWindow(r,1000,1000,false,board),{x:500,y:370,w:300,h:230});
  assert.deepEqual(changeWindow(r,-1000,-1000,false,board),{...r,x:0,y:0});
  assert.deepEqual(fitWindow(r,{w:230,h:160}),{x:0,y:0,w:230,h:160});
});
test('previous window state is normalized, with missing and malformed values recoverable',()=>{
  const valid={x:.12,y:.21,w:.4,h:.5};
  const state=restoreWindows(keys,{rects:{pocket:valid,hand:{...valid,x:NaN},piano:{h:Infinity}},order:['gone','pocket','pocket'],minimized:['pocket','gone','hand'],maximized:'gone'});
  assert.deepEqual(state.rects,{pocket:valid});
  assert.deepEqual(state.order,['hand','gamepad','piano','pocket']);
  assert.deepEqual([...state.minimized],['pocket','hand']);
  assert.equal(state.maximized,null);
  assert.deepEqual(restoreWindows(keys,null).order,['hand','gamepad','piano','pocket']);
});
