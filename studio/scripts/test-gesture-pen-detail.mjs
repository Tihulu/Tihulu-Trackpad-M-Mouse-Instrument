// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {createPenTracker,cropPenPixels} from '../Resources/gesture-player/pen-tracker.mjs';
import {sampleShaftReference} from '../Resources/gesture-player/pen-shaft-vision.mjs';
import {frame as roomFrame,base as roomPens,pos as roomPoint} from './fixtures/pen-camera-room.mjs';

test('a marked two-pixel grey pencil remains measured through slow lateral motion and a pause in a 1440px sensor',()=>{
  const width=1440,height=960,scale=6,y=270;
  const point=(x,y)=>({x:x/(width-1),y:y/(height-1)});
  const image=(w,h)=>{
    const data=new Uint8ClampedArray(w*h*4).fill(164);
    for(let i=3;i<data.length;i+=4)data[i]=255;
    return {width:w,height:h,data};
  };
  const sensor=image(width,height),overview=image(width/scale,height/scale);
  // Box-average the actual affected pixels, as the camera canvas does when it
  // reduces a full room to its 240px overview. The native crop sees the pencil.
  function draw(tipX,visible){
    const left=224,right=294,top=198,bottom=276;
    for(let py=top;py<bottom;py++)for(let px=left;px<right;px++){
      const shaftX=tipX+(py-y)*.16,r=Math.min(1,(y-py)*.45+.55);
      const coverage=visible && py<=y && py>=y-64 ? Math.max(0,Math.min(1,r+.5-Math.abs(px-shaftX))) : 0;
      const shade=Math.round(164-19*coverage);
      const i=(py*width+px)*4;sensor.data.fill(shade,i,i+3);
    }
    for(let oy=Math.floor(top/scale);oy<Math.ceil(bottom/scale);oy++)for(let ox=Math.floor(left/scale);ox<Math.ceil(right/scale);ox++){
      let sum=0;
      for(let dy=0;dy<scale;dy++)for(let dx=0;dx<scale;dx++)sum+=sensor.data[4*((oy*scale+dy)*width+ox*scale+dx)];
      const i=(oy*overview.width+ox)*4;overview.data.fill(Math.round(sum/(scale*scale)),i,i+3);
    }
  }
  draw(250,true);
  const ref=sampleShaftReference(sensor,point(250,y),point(245,y-32));
  assert.ok(ref);
  const tracker=createPenTracker({mode:'shaft',shaftRefs:[ref,null]});
  const zones=[{id:'snare',x:0,y:0,width:1,height:1}];
  for(let n=0;n<85;n++){
    const x=250+Math.min(38,Math.max(0,n-9)),visible=n<75;
    draw(x,visible);
    const {pens,hits}=tracker.update(overview,n*33,zones,box=>cropPenPixels(sensor,box));
    assert.equal(hits.length,0,'Sideways motion, resting and removal are silent at frame '+n);
    if(n>=5 && visible){
      assert.ok(pens[0],'Measured tip missing at frame '+n);
      assert.ok(Math.hypot(pens[0].x*width-x,pens[0].y*height-y)<6,'Tip drifted along the pencil at frame '+n);
    }
    if(!visible)assert.equal(pens[0],null,'Empty camera pixels cannot produce a measured tip');
  }
});

function markedStrokeFixture(){
  const width=640,height=480,w=240,h=180;
  const sensor={width,height,data:new Uint8ClampedArray(4*width*height).fill(193)};
  const overview={width:w,height:h,data:new Uint8ClampedArray(4*w*h).fill(193)};
  for(const frame of [sensor,overview])for(let i=3;i<frame.data.length;i+=4)frame.data[i]=255;
  const pos=(x,y)=>({x:x/(width-1),y:y/(height-1)});
  function draw(x,y,covered=0){
    for(let py=154;py<333;py++)for(let px=155;px<220;px++){
      const d=y-py,r=Math.min(2.5,Math.max(0,d*.45));
      const off=Math.abs(px-(x-d*.12));
      const coverage=d>=0 && d<109 && d>=covered?Math.max(0,Math.min(1,r+.5-off)):0;
      const k=4*(py*width+px);sensor.data.fill(193-Math.round(coverage*43),k,k+3);
    }
    for(let py=55;py<129;py++)for(let px=55;px<86;px++){
      const sx=Math.floor((px+.5)*width/w),sy=Math.floor((py+.5)*height/h),i=sy*width+sx;
      const v=(sensor.data[4*i]+sensor.data[4*(i+1)]+sensor.data[4*(i+width)]+sensor.data[4*(i+width+1)])/4;
      const k=4*(py*w+px);overview.data.fill(v,k,k+3);
    }
  }
  draw(180,278,false);
  const model=sampleShaftReference(sensor,pos(180,278),pos(173,218));
  assert.ok(model);
  const tr=createPenTracker({mode:'shaft',shaftRefs:[model,null]});
  const zones=[{id:'snare',x:0,y:0,width:1,height:1}];
  return (x,y,covered,time)=>{
    draw(x,y,covered);
    return tr.update(overview,time,zones,box=>cropPenPixels(sensor,box));
  };
}

test('covering and uncovering a marked tip is silent, and the next four measured beats play',()=>{
  const observe=markedStrokeFixture(),notes=[];
  for(let n=0;n<102;n++){
    const x=180+Math.min(20,n*.48),covered=n>=40 && n<47;
    const step=n-60,phase=step%10;
    const drop=step>=0 && step<40 ? [0,14,35,46,46,29,12,0,0,0][phase] : 0;
    const {pens,hits}=observe(x,278+drop,covered?38:0,n*33);
    if(n<60)assert.equal(hits.length,0,'Resting, covering and uncovering must stay silent at '+n);
    if(n>8 && n<40)assert.ok(pens[0] && Math.hypot(pens[0].x*640-x,pens[0].y*480-278)<8,'slow visible pen at '+n);
    if(n>=60)notes.push(...hits.map(hit=>hit.zoneId));
  }
  assert.deepEqual(notes,Array(4).fill('snare'));
});

test('a 385 ms camera stall and correcting a short measured shaft cannot masquerade as a drum stroke',()=>{
  const observe=markedStrokeFixture(),played=[];
  for(let n=0;n<62;n++){
    const x=180+Math.min(n,18)*.7;
    // On the first two frames after the stall, 16 pixels of the striking tip
    // are obscured; the physical y stays fixed until the four deliberate beats.
    const covered=n===16 || n===17 ? 16 : 0;
    const step=n-22,phase=step%10,dy=step<0?0:[0,14,35,46,46,29,12,0,0,0][phase];
    const {hits}=observe(x,278+dy,covered,n*33+(n>=16?385:0));
    if(n<22)assert.equal(hits.length,0,'Correction sounded at frame '+n);
    else played.push(...hits.map(h=>h.zoneId));
  }
  assert.deepEqual(played,Array(4).fill('snare'));
});

function thinColoredFixture(){
  const width=960,height=720,scale=4,w=width/scale,h=height/scale;
  const background=[174,174,174],inks=[[42,144,71],[61,83,172]];
  const sensor={width,height,data:new Uint8ClampedArray(width*height*4)};
  const overview={width:w,height:h,data:new Uint8ClampedArray(w*h*4)};
  const original=[{x:286,y:264},{x:662,y:264}];
  const mark=p=>({x:p.x/(width-1),y:p.y/(height-1)});
  function draw(points,visible=[true,true],swap=false,clipped=[0,0]){
    for(let i=0;i<sensor.data.length;i+=4){sensor.data.set(background,i);sensor.data[i+3]=255;}
    for(let id=0;id<2;id++){
      if(!visible[id])continue;
      const {x,y}=points[id],ink=inks[swap?1-id:id],slope=id===0?.14:-.14;
      for(let py=Math.floor(y);py<=y+83;py++)for(let px=Math.floor(x-16);px<=x+16;px++){
        const along=py-y,radius=Math.min(1.35,.55+along*.45);
        const coverage=along<clipped[id]?0:Math.max(0,Math.min(1,radius+.5-Math.abs(px-(x+along*slope))));
        const i=4*(py*width+px);
        for(let c=0;c<3;c++)sensor.data[i+c]=Math.round(background[c]+coverage*(ink[c]-background[c]));
      }
    }
    // Box filtering preserves camera downsampling and subpixel phase. These
    // shafts are less than one pixel across in the full-room working image.
    for(let oy=0;oy<h;oy++)for(let ox=0;ox<w;ox++){
      const i=4*(oy*w+ox);
      for(let c=0;c<3;c++){
        let sum=0;
        for(let sy=0;sy<scale;sy++)for(let sx=0;sx<scale;sx++)sum+=sensor.data[4*((oy*scale+sy)*width+ox*scale+sx)+c];
        overview.data[i+c]=Math.round(sum/(scale*scale));
      }
      overview.data[i+3]=255;
    }
  }
  draw(original);
  const references=original.map((p,id)=>sampleShaftReference(sensor,mark(p),mark({x:p.x+(id===0?1:-1)*7,y:p.y+50})));
  assert.ok(references.every(Boolean));
  const tracker=createPenTracker({mode:'shaft',shaftRefs:references});
  const zones=[{id:'left',x:0,y:0,width:.5,height:1},{id:'right',x:.5,y:0,width:.5,height:1}];
  let time=0;
  function observe(points=original,visible=[true,true],swap=false,elapsed=33,clipped=[0,0]){
    draw(points,visible,swap,clipped);time+=elapsed;
    return tracker.update(overview,time,zones,box=>cropPenPixels(sensor,box));
  }
  return {observe,original,width,height};
}

test('marked thin colored pens retain separate measured tips beyond the overview resolution',()=>{
  const {observe,original,width,height}=thinColoredFixture();
  for(let n=0;n<40;n++){
    const points=original.map((p,id)=>({x:p.x+(id===0?1:-1)*Math.min(n,28)*.65,y:p.y}));
    const visible=n>=24&&n<28?[false,true]:[true,true],{pens,hits}=observe(points,visible);
    assert.deepEqual(hits,[],'Sideways movement, a pause and reacquisition stay silent at frame '+n);
    for(let id=0;id<2;id++){
      if(!visible[id]){assert.equal(pens[id],null,'A covered tip is not measured');continue;}
      if(n<3 || (id===0&&n>=28&&n<31))continue;
      assert.ok(pens[id],'Missing colored tip '+id+' at frame '+n);
      assert.ok(Math.hypot(pens[id].x*(width-1)-points[id].x,pens[id].y*(height-1)-points[id].y)<6,
        'Colored tip '+id+' drifted at frame '+n+': '+JSON.stringify(pens[id]));
    }
  }
  for(let n=0;n<6;n++)assert.deepEqual(observe(original,[false,false]).pens,[null,null],'Blank pixels are never measured');
});

test('a different colored stick at a missing marked tip cannot inherit its number',()=>{
  const {observe,original}=thinColoredFixture();
  for(let n=0;n<8;n++)observe();
  for(let n=0;n<8;n++){
    const {pens,hits}=observe(original,[true,true],true);
    assert.deepEqual(hits,[]);
    assert.deepEqual(pens,[null,null],'Replacing both sticks with other inks must not take their identities');
  }
});

test('briefly covering only a thin colored tip does not manufacture a downstroke',()=>{
  const {observe,original}=thinColoredFixture();
  for(let n=0;n<25;n++){
    const clipped=n>=9&&n<14?[32,0]:[0,0];
    const {hits}=observe(original,[true,true],false,33,clipped);
    assert.deepEqual(hits,[],'A clipped barrel end is not a new striking end at frame '+n);
  }
});

for(const grip of [55,70])test('thin colored free tips remain attached when the hand covers the lower body to '+grip+' px',()=>{
  const first=roomFrame();
  const refs=roomPens.map(p=>sampleShaftReference(first.sensor,roomPoint(p.x,p.y),
    roomPoint(p.x+p.dx*.47,p.y+p.dy*.47)));
  assert.ok(refs.every(Boolean));
  const tracker=createPenTracker({mode:'shaft',shaftRefs:refs});
  const zones=[{id:'left',x:0,y:0,width:.5,height:1},{id:'right',x:.5,y:0,width:.5,height:1}];
  for(let n=0;n<28;n++){
    const shift=Math.min(9,Math.max(0,n-12))*.6,dx=[shift,-shift];
    const {sensor,overview}=roomFrame({grip:n<8?100:grip,dx});
    const {pens,hits}=tracker.update(overview,n*33,zones,box=>cropPenPixels(sensor,box));
    assert.deepEqual(hits,[],'Moving the grip and drifting sideways must stay silent at frame '+n);
    if(n<3)continue;
    for(let id=0;id<2;id++){
      assert.ok(pens[id],'Visible free tip '+id+' was lost when only its grip changed at frame '+n);
      const error=Math.hypot(pens[id].x*(sensor.width-1)-roomPens[id].x-dx[id],
        pens[id].y*(sensor.height-1)-roomPens[id].y);
      assert.ok(error<5,'Free tip '+id+' moved '+error.toFixed(1)+' px from its visible end at frame '+n);
    }
  }
});

test('two thin colored pens deliver alternating 100 ms rolls from measured camera crops',()=>{
  const {observe,original}=thinColoredFixture(),hits=[];
  for(let n=0;n<8;n++)observe();
  for(let n=0;n<42;n++){
    const drop=[0,14,30,30,12,0];
    const points=original.map((p,id)=>({x:p.x,y:p.y+(n<id*3?0:drop[(n-id*3)%6])}));
    hits.push(...observe(points,[true,true],false,100/6).hits);
  }
  assert.deepEqual(hits.filter(h=>h.pen===0).map(h=>h.zoneId),Array(7).fill('left'));
  assert.deepEqual(hits.filter(h=>h.pen===1).map(h=>h.zoneId),Array(7).fill('right'));
});
