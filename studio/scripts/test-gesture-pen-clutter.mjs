// SPDX-License-Identifier: AGPL-3.0-or-later
// A procedural room fixture. The rectangles and book spines provide persistent
// straight edges. Two similar neutral pens have separate grips and exposed tips.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createPenTracker} from '../Resources/gesture-player/pen-tracker.mjs';
import {sampleShaftReference} from '../Resources/gesture-player/pen-shaft-vision.mjs';

const width=320,height=240;
const sticks=[{x:84,y:84,dx:12,dy:64,r:2.4,body:[72,59,65],ridge:[128,114,118]},
              {x:229,y:84,dx:-29,dy:64,r:1.8,body:[55,60,57],ridge:[133,140,135]}];
const point=(x,y)=>({x:x/(width-1),y:y/(height-1)});
const zones=[{id:'snare',x:.18,y:.56,width:.2,height:.17},{id:'tom',x:.64,y:.56,width:.18,height:.19}];
function frame(offsets=[0,0],visible=[true,true],shift=[0,0]) {
  const data=new Uint8ClampedArray(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const grain=((x*19+y*31)%11)-5;
    const light=112+Math.round((x+y)*.20)+grain;
    let color=[light+14,light+6,light];
    if(x>=128&&x<271&&y>=22&&y<86 && (x<132||x>266||y<26||y>81))color=[74,67,59];
    if(x>264&&y>147-Math.floor(x/7)%3*7&&y<216)color=Math.floor(x/6)%2?[107,92,83]:[75,78,70];
    if(((x-160)/55)**2+((y-235)/106)**2<1)color=[132,122,117];
    for(const [id,stick] of sticks.entries()){
      if(!visible[id])continue;
      const px=x-stick.x-shift[id],py=y-stick.y-offsets[id],length=Math.hypot(stick.dx,stick.dy);
      const along=(px*stick.dx+py*stick.dy)/length,across=(px*stick.dy-py*stick.dx)/length;
      if(along>=0&&along<=length&&Math.abs(across)<=Math.min(stick.r,.60+along*.50))
        color=across>stick.r*.40?stick.ridge:stick.body;
      if(((px-stick.dx)/12)**2+((py-stick.dy-3)/6)**2<1)color=[161,120,99];
    }
    data.set([...color,255],4*(y*width+x));
  }
  return {width,height,data};
}
function assertTip(pen,x,y,label){
  const expected=point(x,y);
  assert.ok(pen&&Math.hypot(pen.x-expected.x,pen.y-expected.y)<.036,
    label+' expected '+JSON.stringify(expected)+' got '+JSON.stringify(pen));
}
test('two neutral pens keep their marked striking ends beside a picture frame and books',()=>{
  const original=frame();
  const shaftRefs=sticks.map(s=>sampleShaftReference(original,point(s.x,s.y),point(s.x+s.dx*.55,s.y+s.dy*.55)));
  assert.ok(shaftRefs.every(Boolean),'Both exposed ends and barrels should calibrate in this room');
  const tracker=createPenTracker({mode:'shaft',shaftRefs});
  let time=0,last;
  function tick(offsets,visible,shift){
    last=tracker.update(frame(offsets,visible,shift),time,zones);time+=40;return last;
  }
  for(let i=0;i<5;i++)tick();
  for(const [id,stick] of sticks.entries())assertTip(last.pens[id],stick.x,stick.y,'Stationary pen '+id);
  const hits=[];
  for(const id of [0,1]){
    for(const depth of [10,23,40,55,69,69,51,33,14,0]){
      const offsets=[0,0];offsets[id]=depth;const state=tick(offsets);
      hits.push(...state.hits.map(hit=>[hit.pen,hit.zoneId]));
    }
  }
  assert.deepEqual(hits,[[0,'snare'],[1,'tom']],'A rapid stroke should sound only the corresponding drum');
  for(let i=0;i<10;i++)tick([0,0],[false,true]);
  assert.equal(last.pens[0],null,'Removing one pen must not transfer its number to the picture or a book');
  assertTip(last.pens[1],sticks[1].x,sticks[1].y,'The other pen during occlusion');
  for(let i=0;i<12;i++) {
    assert.deepEqual(tick([0,0],[false,false]).hits,[],'A disappearing shaft may not strike');
  }
  assert.deepEqual(last.pens,[null,null],'Room edges must not keep either number alive');
  for(let i=0;i<12;i++) {
    assert.deepEqual(tick([0,0],[true,true],[28,-18]).hits,[],'Reacquisition must not strike');
  }
  assertTip(last.pens[0],sticks[0].x+28,sticks[0].y,'Recovered first pen');
  assertTip(last.pens[1],sticks[1].x-18,sticks[1].y,'Recovered second pen');
});

for (const alreadyVisible of [false,true]) test('free-moving unsampled pens take precedence over room edges when '+
  (alreadyVisible?'they start in view':'they enter the scene'),()=>{
  const tracker=createPenTracker({mode:'shaft',tipEnd:'upper'});
  const background=frame([0,0],[alreadyVisible,alreadyVisible]);
  let time=0;
  for(let n=0;n<5;n++,time+=40)tracker.update(background,time);
  const correct=[0,0],frames=32;
  for(let n=0;n<frames;n++,time+=40){
    const dx=Math.round(14*Math.sin(n*Math.PI/7)),dy=Math.round(19*Math.sin(n*Math.PI/7));
    const shifts=[dx,-dx],offsets=[dy,-dy];
    const {pens}=tracker.update(frame(offsets,[true,true],shifts),time);
    for(const [id,stick] of sticks.entries()){
      const expected=point(stick.x+shifts[id],stick.y+offsets[id]);
      if(pens.some(p=>p && Math.hypot(p.x-expected.x,p.y-expected.y)<.045))correct[id]++;
    }
  }
  assert.ok(correct.every(n=>n>=frames*.75),'Measured exposed ends on '+correct.join(', ')+' of '+frames+' frames');
});
