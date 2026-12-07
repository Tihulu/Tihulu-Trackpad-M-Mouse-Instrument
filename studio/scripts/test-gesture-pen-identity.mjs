// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {createPenTracker} from '../Resources/gesture-player/pen-tracker.mjs';
import {sampleShaftReference} from '../Resources/gesture-player/pen-shaft-vision.mjs';

const width=240,height=180;
const green=[58,115,79],burgundy=[139,56,79],wall=[167,154,137];
const relative=(x,y)=>({x:x/(width-1),y:y/(height-1)});
function penScene(xPositions,visible=[true,true]){
  const data=new Uint8ClampedArray(width*height*4);
  const paint=(x,y,color)=>{
    const i=4*(x+y*width);
    data[i]=color[0];data[i+1]=color[1];data[i+2]=color[2];data[i+3]=255;
  };
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    // Flat objects in the room match the pens' inks at both ends of the crossing.
    const background=y>48&&y<89&&x>160&&x<198 ? green :
      y>70&&y<110&&x>40&&x<80 ? burgundy : wall;
    paint(x,y,background);
  }
  for(const [id,x] of xPositions.entries()){
    if(!visible[id])continue;
    const top=id===0 ? 48 : 69,ink=id===0 ? green : burgundy;
    for(let j=0;j<=57;j++){
      const center=Math.round(x+(id===0 ? .12 : -.14)*j);
      const radius=j<3 ? 1 : 3;
      for(let k=-radius;k<=radius;k++)paint(center+k,top+j,ink);
    }
  }
  return {data,width,height};
}
test('crossing colored shafts keep their assigned numbers and ignore flat objects in the same colors',()=>{
  const positions=[54,185],first=penScene(positions);
  const refs=[sampleShaftReference(first,relative(54,48),relative(59,87)),
              sampleShaftReference(first,relative(185,69),relative(179,110))];
  assert.ok(refs.every(Boolean));
  const tracker=createPenTracker({mode:'shaft',shaftRefs:refs});
  let time=0;
  function observe(xs,visible){
    time+=33;
    return tracker.update(penScene(xs,visible),time);
  }
  for(let i=0;i<3;i++)observe(positions);
  let simultaneous=0;
  for(let n=0;n<=27;n++){
    const xs=[54+4*n,185-4*n],{pens}=observe(xs);
    for(const [id,pen] of pens.entries()){
      if(!pen)continue;
      const error=Math.hypot(pen.x*(width-1)-xs[id],pen.y*(height-1)-(id===0?48:69));
      assert.ok(error<9,'Tag '+(id+1)+' drifted '+error.toFixed(1)+' pixels at step '+n);
    }
    if(pens.every(Boolean))simultaneous++;
  }
  assert.ok(simultaneous>=22,'Too few frames with both colored tips: '+simultaneous);
  for(let n=0;n<10;n++){
    const {pens,hits}=observe([162,77],[false,false]);
    assert.deepEqual(hits,[]);
    assert.deepEqual(pens,[null,null],'Matching ink on a rectangular object cannot acquire a number');
  }
});

test('automatic colored pens acquire at their ends and cannot be replaced by swatches',()=>{
  const tracker=createPenTracker({mode:'shaft'});
  let time=0;
  const observe=(xs,visible)=>tracker.update(penScene(xs,visible),time+=33).pens;
  const xs=[54,185];
  let held;
  for(let n=0;n<8;n++)held=observe(xs,[true,true]);
  for(const [id,x] of xs.entries())assert.ok(held.some(p=>p &&
    Math.hypot(p.x*(width-1)-x,p.y*(height-1)-(id===0?48:69))<8),'Automatic exposed end '+(id+1));
  for(let n=0;n<12;n++)assert.deepEqual(observe(xs,[false,false]),[null,null]);
});

test('an established moving pen number survives removal without moving to a third stationary shaft',()=>{
  const tracker=createPenTracker({mode:'shaft'});
  let time=0;
  function tick(xs,visible,withDecor=true){
    const frame=penScene(xs,visible);
    // This material has the geometry of a stick but was never played.
    if(withDecor)for(let j=0;j<43;j++)for(let k=-2;k<=2;k++){
      const x=25+Math.round(j*.19)+k,y=42+j;
      frame.data.set([66,108,130,255],4*(y*width+x));
    }
    return tracker.update(frame,time+=33).pens;
  }
  const xs=[54,185];
  for(let i=0;i<9;i++)tick(xs,[true,true],false);
  let numbers;
  for(let i=1;i<=14;i++)numbers=tick([54+i*2,185-i],[true,true]);
  const greenID=numbers.findIndex(p=>p && Math.abs(p.x*(width-1)-82)<6);
  assert.ok(greenID>=0 && numbers[1-greenID]);
  for(let i=0;i<28;i++){
    const pens=tick([82,171],[false,true]);
    assert.equal(pens[greenID],null,'A silent lane must keep its established material during loss');
    assert.ok(pens[1-greenID] && Math.abs(pens[1-greenID].x*(width-1)-171)<6);
  }
  for(let i=0;i<24;i++)numbers=tick([101,171],[true,true]);
  assert.ok(numbers[greenID] && Math.abs(numbers[greenID].x*(width-1)-101)<6,'Returning green stick should recover its number');
});
