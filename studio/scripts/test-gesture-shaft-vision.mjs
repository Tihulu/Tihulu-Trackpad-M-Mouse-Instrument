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

// Render a thin antialiased neutral stylus against stripes and fine texture.
// Its travel is deliberately slower than one working-image pixel per frame.
function pencilFrame(x,y,{visible=true,cover=0,radius=.9,ink=132,smoothWall=false}={}){
  const w=240,h=180,data=new Uint8ClampedArray(w*h*4),ax=Math.sin(.13),ay=Math.cos(.13);
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const bg=smoothWall ? 187+Math.floor(19*(i+j)/(w+h)) :
      149+(i*7+j*11)%13-6+(Math.floor(j/21)%2)*20+(Math.floor(i/25)%2)*15;
    const t=(i-x)*ax+(j-y)*ay,n=(i-x)*ay-(j-y)*ax;
    const alpha=visible ? Math.max(0,Math.min(1,radius+.5-Math.abs(n),t+.5,43.5-t)) : 0;
    let light=bg+(ink-bg)*alpha;
    if(cover && t>=-10 && t<cover && Math.abs(n)<12)light=163;
    const p=(i+w*j)*4;
    data[p]=light;data[p+1]=light-1;data[p+2]=light-3;data[p+3]=255;
  }
  return {width:w,height:h,data};
}
const thinPoint=(x,y)=>({x:x/239,y:y/179});
const tipError=(p,x,y)=>p ? Math.hypot(p.x*239-x,p.y*179-y) : Infinity;

test('visible neutral shafts remain measured during subpixel sideways travel and a stationary pause',()=>{
  for(const marked of [false,true]){
    const camera=createShaftVision(),options={tipEnd:'upper',enabled:[true,false]};
    if(marked){
      const ref=sampleShaftReference(pencilFrame(52,53),thinPoint(52,53),thinPoint(55,77));
      assert.ok(ref);options.references=[ref];
    }
    for(let i=0;i<140;i++){
      const x=52+(i<12?i*2.3:27.6+Math.min(i-12,55)*.45+Math.max(0,i-94)*.38);
      const y=53+Math.min(i,75)*.3;
      const [tip]=camera.update(pencilFrame(x,y),i*33,options);
      if(i<12)continue;
      assert.ok(tipError(tip,x,y)<6 && !tip.estimated,
        (marked?'marked':'automatic')+' tip at frame '+i+' must be measured on the visible end, including at rest');
    }
  }
});

test('a temporarily covered end remains an estimate from its visible barrel; a missing shaft has no measurement',()=>{
  const camera=createShaftVision(),options={tipEnd:'upper',enabled:[true,false]};
  for(let i=0;i<44;i++){
    const x=45+Math.min(i,18)*2,y=48+Math.min(i,18)*.65;
    const hidden=i>=26 && i<34,cover=i>=14&&i<=16?15:0;
    const [tip]=camera.update(pencilFrame(x,y,{radius:1.2,ink:100,visible:!hidden,cover}),i*33,options);
    if(cover){
      assert.ok(tip?.estimated && tipError(tip,x,y)<6,'Do not move the playing tip to the edge of the covering object');
    }else if(hidden)assert.equal(tip,null);
    else if(i>=18 && (i<26 || i>36))assert.ok(tip && !tip.estimated && tipError(tip,x,y)<6);
  }
});

test('a returning unmarked grey shaft reacquires the same slot beyond its previous region',()=>{
  const camera=createShaftVision(),options={tipEnd:'upper',enabled:[true,false]};
  for(let i=0;i<49;i++){
    const visible=i<=11 || i>=26,x=i<12?44+i*1.4:127+Math.max(0,i-26)*.5,y=60;
    const [tip]=camera.update(pencilFrame(x,y,{visible,radius:1.2,ink:100}),i*33,options);
    if(!visible)assert.equal(tip,null);
    if(i>=28)assert.ok(tip && !tip.estimated && tipError(tip,x,y)<6,'reappearance at '+i);
  }
});

test('a marked thin shaft stays visible when its contrast fades; the same wall alone remains empty',()=>{
  const camera=createShaftVision(),style={radius:.76,ink:115,smoothWall:true};
  const tip=thinPoint(70,54),barrel=thinPoint(70+24*Math.sin(.13),54+24*Math.cos(.13));
  const ref=sampleShaftReference(pencilFrame(70,54,style),tip,barrel);
  assert.ok(ref);
  const options={references:[ref],enabled:[true,false],tipEnd:'upper'};
  for(let n=0;n<104;n++){
    const x=n<30?70+.36*n:80.8-(n-30)*.28,visible=n<92;
    const frame=pencilFrame(x,54,{...style,ink:n<30?115:163,visible});
    const [pen]=camera.update(frame,n*33,options);
    if(!visible)assert.equal(pen,null);
    else if(n>=35)assert.ok(pen && !pen.estimated && tipError(pen,x,54)<5,'Faded tip at frame '+n);
  }
});

// Two subpixel-width pencils viewed against a softly lit wall. A separate
// unmoving pencil-sized fixture can be left in view while a player moves.
function crossingFrame(pencils){
  const width=240,height=180,data=new Uint8ClampedArray(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const index=4*(x+y*width),wall=188+Math.round(18*(x+y)/(width+height));
    data[index]=wall;data[index+1]=wall+1;data[index+2]=wall-1;data[index+3]=255;
  }
  for(const {x,y,dx,dy,radius,ink} of pencils){
    const length=Math.hypot(dx,dy),ux=dx/length,uy=dy/length;
    for(let row=Math.floor(y+dy-1);row<=y+1;row++){
      for(let col=Math.floor(x+Math.min(dx,0)-3);col<=x+Math.max(dx,0)+3;col++){
        const t=(col-x)*ux+(row-y)*uy,across=(col-x)*uy-(row-y)*ux;
        const tapered=Math.min(radius,Math.max(0,t*.57));
        const opacity=Math.max(0,Math.min(1,tapered+.5-Math.abs(across),t+.5,length+.5-t));
        const index=4*(col+row*width);
        for(let c=0;c<3;c++)data[index+c]+=(ink+(c===1?1:0)-data[index+c])*opacity;
      }
    }
  }
  return {width,height,data};
}
const crossingPencils=[
  {x:71.549,y:104.200,dx:-4.401,dy:-40.875,radius:.813,ink:121.107},
  {x:169.338,y:104.493,dx:6.324,dy:-41.035,radius:.814,ink:133.239}
];
function crossingReferences(pencils,first){
  return pencils.map(({x,y,dx,dy})=>sampleShaftReference(first,thinPoint(x,y),thinPoint(x+dx*.55,y+dy*.55)));
}

test('a second confirmed pen recovers its own shaft after crossing and stays measured at rest',()=>{
  const camera=createShaftVision(),pencils=crossingPencils;
  const references=crossingReferences(pencils,crossingFrame(pencils));
  // A reproducible 28–38 ms camera cadence with occasional repeated images.
  let state=2374194925,now=0;
  function next(){state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296;}
  for(let i=-4;i<70;i++){
    const u=Math.max(0,Math.min(1,(i+1)/58));
    const moving=pencils.map((p,k)=>({...p,x:p.x+(pencils[1-k].x-p.x)*u}));
    const frame=crossingFrame(moving),samples=next()<.22?2:1;
    for(let j=0;j<samples;j++){
      now+=28+next()*10;
      const tips=camera.update(frame,now,{references});
      if(i<58)continue;
      for(const [k,tip] of tips.entries()){
        assert.ok(!tip?.estimated && tipError(tip,moving[k].x,moving[k].y)<5,'Stationary pen '+(k+1)+' in frame '+i);
      }
    }
  }
});

test('removing a marked pen cannot transfer its number to a separate stationary lookalike',()=>{
  const camera=createShaftVision(),[a,b]=crossingPencils,fixture={...a,x:a.x+32};
  const references=crossingReferences([a,b],crossingFrame([fixture,a,b]));
  for(let i=0;i<47;i++){
    const aPresent=i<12 || i>=31,bPresent=i<23 || i>=36;
    const frame=crossingFrame([fixture,...(aPresent?[a]:[]),...(bPresent?[b]:[])]);
    const tips=camera.update(frame,33*i,{references});
    for(const [k,p] of [a,b].entries()){
      const present=k===0?aPresent:bPresent;
      if(!present)assert.equal(tips[k],null,'No identity on the lookalike in frame '+i);
      else if(i>=4 && (i<31 || i>=39))assert.ok(tipError(tips[k],p.x,p.y)<5,'Visible pen '+(k+1)+' in frame '+i);
    }
  }
});
