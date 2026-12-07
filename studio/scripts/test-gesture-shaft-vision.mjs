// SPDX-License-Identifier: AGPL-3.0-or-later
import assert from 'node:assert/strict';
import test from 'node:test';
import {createShaftVision,sampleShaftReference,validShaftReference} from '../Resources/gesture-player/pen-shaft-vision.mjs';

const width=180,height=144;
const point=(x,y)=>({x:x/(width-1),y:y/(height-1)});
function scene(x,y,dx,dy,{cap=false,visible=true,shift=0}={}){
  const data=new Uint8ClampedArray(width*height*4),len=Math.hypot(dx,dy);
  for(let row=0;row<height;row++)for(let col=0;col<width;col++){
    const tx=col-x,ty=row-y,along=(tx*dx+ty*dy)/len,across=(tx*dy-ty*dx)/len;
    let rgb=[191,183,177];
    if(visible && along>=0 && along<=len && Math.abs(across)<Math.min(3,along*.75+.4))rgb=[60,58,65];
    if(visible && cap && (tx-3*dx/len)**2+(ty-3*dy/len)**2<5**2)rgb=[3,170,182];
    const i=4*(col+row*width);
    for(let j=0;j<3;j++)data[i+j]=rgb[j]+shift;
    data[i+3]=255;
  }
  return {width,height,data};
}
test('a marked horizontal pencil retains its free end across motion, light change and restart',()=>{
  const camera=createShaftVision(),tip=point(130,60),barrel=point(99,65);
  const frame=(x,y,options)=>scene(x,y,-61,10,options);
  const ref=sampleShaftReference(frame(130,60),tip,barrel);
  const saved=JSON.parse(JSON.stringify(ref));
  assert.ok(validShaftReference(saved));
  const options={references:[null,saved],enabled:[false,true]};
  for(const [n,[x,y,shift]] of [[130,60,0],[124,66,0],[118,75,0],[112,81,10],[108,83,12]].entries()){
    const [disabled,pen]=camera.update(frame(x,y,{shift}),33*n,options);
    assert.equal(disabled,null);
    assert.ok(pen && Math.hypot(pen.x*(width-1)-x,pen.y*(height-1)-y)<4,'Moved pen '+n);
    assert.ok(pen.otherX<pen.x);
  }
  for(const t of [198,231,264])assert.deepEqual(camera.update(frame(0,0,{visible:false}),t,options),[null,null]);
  camera.reset();
  const recovered=camera.update(frame(130,60),0,options)[1];
  assert.ok(recovered && Math.hypot(recovered.x-tip.x,recovered.y-tip.y)<.02);
  assert.equal(sampleShaftReference(frame(1,1,{visible:false}),tip,barrel),null);
  assert.equal(sampleShaftReference(frame(130,60),tip,tip),null);
  assert.equal(validShaftReference({...saved,width:Infinity}),false);
});
test('fresh recognition follows the bright cap of a downward dark stick with a single marker',()=>{
  const camera=createShaftVision();
  const offsets=[0,0,0,8,16,24,24];
  for(const [n,offset] of offsets.entries()){
    const rows=camera.update(scene(95,81+offset,-4,-47,{cap:true}),40*n);
    if(!n){assert.deepEqual(rows,[null,null]);continue;}
    const visible=rows.filter(Boolean);
    assert.equal(visible.length,1,'One stick must own just one marker');
    assert.ok(Math.hypot(visible[0].x*(width-1)-95,visible[0].y*(height-1)-81-offset)<6);
  }
  assert.deepEqual(camera.update(scene(95,81,-4,-47,{visible:false}),300),[null,null]);
});
