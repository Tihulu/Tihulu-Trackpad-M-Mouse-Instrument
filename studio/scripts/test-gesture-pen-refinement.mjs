// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {createPenTracker,cropPenPixels} from '../Resources/gesture-player/pen-tracker.mjs';
import {sampleShaftReference} from '../Resources/gesture-player/pen-shaft-vision.mjs';
import {frame,base,pos} from './fixtures/pen-camera-room.mjs';

test('a native close-up cannot move a measured colored free end down its barrel',()=>{
  const config={width:7,color:'colored',grip:100,clutter:true,noise:1};
  const first=frame(config);
  const shaftRefs=base.map(p=>sampleShaftReference(first.sensor,pos(p.x,p.y),pos(p.x+p.dx*.47,p.y+p.dy*.47)));
  assert.ok(shaftRefs.every(Boolean));
  const tracker=createPenTracker({mode:'shaft',shaftRefs});
  for(let n=0;n<40;n++){
    const dy=n>=6?[Math.round(28*Math.sin((n-6)*Math.PI/5)),Math.round(24*Math.sin((n-6)*Math.PI/5+.8))]:[0,0];
    const {sensor,overview}=frame({...config,dy,frameId:n});
    const {pens}=tracker.update(overview,n*33,[],box=>cropPenPixels(sensor,box));
    if(n<8)continue;
    for(let id=0;id<2;id++){
      assert.ok(pens[id],'Visible marker '+id+' missing at frame '+n);
      const error=Math.hypot(pens[id].x*639-base[id].x,pens[id].y*479-base[id].y-dy[id]);
      assert.ok(error<=8,'Number '+(id+1)+' moved '+error.toFixed(1)+' sensor pixels from its free end at frame '+n);
    }
  }
});

function colorRoom(greenX=53){
  const width=240,height=180,green=[58,115,79],pink=[139,56,79];
  const data=new Uint8ClampedArray(width*height*4);
  for(let i=0;i<data.length;i+=4)data.set([176,169,157,255],i);
  // The rightmost same-ink shaft is a room object. It never arrives or moves.
  for(const [x,top,color] of [[greenX,45,green],[131,60,pink],[201,43,green]]){
    if(x===null)continue;
    for(let dy=0;dy<=62;dy++)for(let side=-3;side<=3;side++){
      if(dy<3 && Math.abs(side)>1)continue;
      const xx=x+Math.round(dy*.10)+side;data.set([...color,255],4*((top+dy)*width+xx));
    }
  }
  return {width,height,data};
}

for(const mode of ['color','shape'])test(mode+' retains a missing pen identity instead of giving it to same-ink room decor',()=>{
  const tracker=createPenTracker({mode,colors:[[58,115,79],[139,56,79]],tipEnd:'upper'});
  const xy=(x,y)=>({x:x/239,y:y/179});
  tracker.anchor(0,xy(53,45));tracker.anchor(1,xy(131,60));
  let time=0;
  const observe=x=>tracker.update(colorRoom(x),time+=33,[{id:'pad',x:0,y:0,width:1,height:1}]);
  let result;
  for(let n=0;n<6;n++)result=observe(53);
  assert.ok(result.pens[0] && Math.abs(result.pens[0].x*239-53)<5);
  assert.ok(result.pens[1] && Math.abs(result.pens[1].x*239-131)<5);
  for(let n=0;n<30;n++){
    const {pens,hits}=observe(null);
    assert.equal(pens[0],null,'A stationary lookalike took pen 1 after '+(n+1)+' missing frames');
    assert.ok(pens[1] && Math.abs(pens[1].x*239-131)<5,'The continuously visible pen keeps its number');
    assert.deepEqual(hits,[],'Removing a pen cannot strike');
  }
  for(let n=0;n<12;n++){
    const x=75+Math.min(n,6),{pens,hits}=observe(x);
    if(n>=2)assert.ok(pens[0] && Math.abs(pens[0].x*239-x)<5,'The returning physical pen recovers its own number');
    assert.ok(pens[1] && Math.abs(pens[1].x*239-131)<5,'The returning pen cannot reset the continuously visible pen identity');
    assert.deepEqual(hits,[],'Reacquisition and sideways movement remain silent');
  }
});
