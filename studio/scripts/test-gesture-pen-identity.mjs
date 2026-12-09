// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {createPenTracker} from '../Resources/gesture-player/pen-tracker.mjs';
import {createShaftVision,sampleShaftReference} from '../Resources/gesture-player/pen-shaft-vision.mjs';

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

function sameInkRoom(greenX,showGreen,decorX,decorLength=49){
  const data=new Uint8ClampedArray(width*height*4);
  for(let i=0;i<data.length;i+=4)data.set([...wall,255],i);
  // The third object has the same ink and both apparent ends. It is
  // in the room before calibration and never moves, even while pen 1 is absent.
  for(const [x,top,ink,shown,length] of [[greenX,45,green,showGreen,62],
    [131,60,burgundy,true,62],[decorX,43,green,true,decorLength]]){
    if(!shown)continue;
    for(let along=0;along<=length;along++)for(let side=-3;side<=3;side++){
      if(along<3 && Math.abs(side)>1)continue;
      data.set([...ink,255],4*((top+along)*width+x+Math.round(along*.10)+side));
    }
  }
  return {width,height,data};
}

for(const marked of [true,false])for(const decorX of [83,201])
test((marked?'marked':'automatic')+' colored identity rejects a stationary same-ink shaft at x='+decorX+' and recovers the returning pen',()=>{
  const first=sameInkRoom(53,true,decorX);
  const refs=marked?[sampleShaftReference(first,relative(53,45),relative(57,85)),
    sampleShaftReference(first,relative(131,60),relative(135,100))]:[];
  if(marked)assert.ok(refs.every(Boolean));
  const tracker=createShaftVision();
  let time=0,pens;
  const observe=(x,visible)=>tracker.update(sameInkRoom(x,visible,decorX),time+=33,{references:refs});
  for(let n=0;n<12;n++)pens=observe(53+Math.min(n,6),true);
  const greenID=marked?0:pens.findIndex(p=>p && Math.hypot(p.x*(width-1)-59,p.y*(height-1)-45)<5);
  assert.ok(greenID>=0,'The played green pen must own a number');
  assert.ok(pens[1-greenID] && Math.hypot(pens[1-greenID].x*(width-1)-131,pens[1-greenID].y*(height-1)-60)<5);
  for(let n=0;n<18;n++){
    pens=observe(59,false);
    assert.equal(pens[greenID],null,'A same-colored room shaft stole the missing number at frame '+n);
    assert.ok(pens[1-greenID] && Math.hypot(pens[1-greenID].x*(width-1)-131,pens[1-greenID].y*(height-1)-60)<5,
      'The other pen must stay measured during the loss');
  }
  // Return away from the original mark. In the nearby-decor case the room
  // shaft is closer to the stale position, so it must be rejected before ranking.
  const returnedX=decorX===83?31:94;
  let recovered=0;
  for(let n=0;n<14;n++){
    pens=observe(returnedX,true);
    if(!pens[greenID])continue;
    assert.ok(Math.hypot(pens[greenID].x*(width-1)-returnedX,pens[greenID].y*(height-1)-45)<5,
      'A returning pen must keep its own identity');
    recovered++;
  }
  assert.ok(recovered>=11,'Returning measured pen recovered on '+recovered+' of 14 frames');
});

for(const marked of [true,false])for(const flicker of [false,true])
test((marked?'marked':'automatic')+' colored identity ignores a global exposure '+(flicker?'flicker':'step')+' but accepts a real returning pen',()=>{
  const first=sameInkRoom(53,true,201,62);
  const refs=marked?[sampleShaftReference(first,relative(53,45),relative(57,85)),
    sampleShaftReference(first,relative(131,60),relative(135,100))]:[];
  if(marked)assert.ok(refs.every(Boolean));
  const tracker=createPenTracker({mode:'shaft',shaftRefs:refs});
  let time=0,pens;
  const observe=(x,visible,exposure=0)=>{
    const frame=sameInkRoom(x,visible,201,62);
    for(let i=0;i<frame.data.length;i+=4)for(let channel=0;channel<3;channel++)frame.data[i+channel]+=exposure;
    const result=tracker.update(frame,time+=33,[{id:'pad',x:0,y:0,width:1,height:1}]);
    assert.deepEqual(result.hits,[],'An exposure change or sideways return cannot strike');
    return result.pens;
  };
  const exposure=n=>flicker && n%2===0 ? 32 : 18;
  for(let n=0;n<12;n++)pens=observe(53+Math.min(n,6),true);
  const greenID=marked?0:pens.findIndex(p=>p && Math.hypot(p.x*(width-1)-59,p.y*(height-1)-45)<5);
  assert.ok(greenID>=0,'The physical green pen must own a number before the lighting changes');
  for(let n=0;n<24;n++){
    pens=observe(59,false,exposure(n));
    assert.equal(pens[greenID],null,'A global lighting change made the stationary room shaft take pen '+(greenID+1)+' at missing frame '+n);
    assert.ok(pens[1-greenID] && Math.hypot(pens[1-greenID].x*(width-1)-131,pens[1-greenID].y*(height-1)-60)<5,
      'The continuously visible pen must keep its number under the same exposure change');
  }
  let recovered=0;
  for(let n=0;n<16;n++){
    const x=94+Math.min(n,6);pens=observe(x,true,exposure(n));
    if(pens[greenID]){
      assert.ok(Math.hypot(pens[greenID].x*(width-1)-x,pens[greenID].y*(height-1)-45)<5,
        'Real arrival evidence must survive simultaneous exposure changes');
      recovered++;
    }
    assert.ok(pens[1-greenID] && Math.hypot(pens[1-greenID].x*(width-1)-131,pens[1-greenID].y*(height-1)-60)<5,
      'The other pen must remain stable when the first pen returns during exposure changes');
  }
  assert.ok(recovered>=13,'The returning physical pen recovered on '+recovered+' of 16 frames');
});

test('endpoint evidence follows the selected end when the opposite tip is covered',()=>{
  const scene=covered=>{
    const image=sameInkRoom(53,true,201);
    for(let i=0;i<image.data.length;i+=4){
      const shade=(image.data[i]+2*image.data[i+1]+image.data[i+2])>>2;
      image.data.fill(shade,i,i+3);
    }
    if(covered)for(let y=44;y<68;y++)for(let x=48;x<62;x++)image.data.set([155,155,155,255],4*(y*width+x));
    return image;
  };
  const ref=sampleShaftReference(scene(false),relative(53,45),relative(57,85));
  assert.ok(ref);
  for(const tipEnd of ['auto','lower']){
    const tracker=createShaftVision(),options={references:[ref,null],enabled:[true,false],tipEnd};
    let tip;
    for(let n=0;n<5;n++)tip=tracker.update(scene(false),n*33,options)[0];
    assert.ok(tip?.tipMeasured,'Both ends are currently visible before covering');
    tip=tracker.update(scene(true),5*33,options)[0];
    assert.ok(tip,'A measured opposite end can maintain the temporary shaft outline');
    assert.equal(tip.tipMeasured,tipEnd==='lower','Only the endpoint still visible in current pixels is measured');
    assert.equal(Boolean(tip.estimated),tipEnd==='auto','The covered playing end stays explicitly estimated');
  }
});
