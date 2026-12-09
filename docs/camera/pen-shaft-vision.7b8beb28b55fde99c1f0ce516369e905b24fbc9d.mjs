// SPDX-License-Identifier: AGPL-3.0-or-later
import {findColorShafts} from './pen-color-shafts.7b8beb28b55fde99c1f0ce516369e905b24fbc9d.mjs';

// Coordinates are always relative to the unmirrored camera frame.
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const goodPoint=p=>p && Number.isFinite(p.x) && p.x>=0 && p.x<=1 && Number.isFinite(p.y) && p.y>=0 && p.y<=1;
const rgb=v=>Array.isArray(v) && v.length===3 && v.every(n=>Number.isInteger(n) && n>=0 && n<=255);
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const fractions=[-.10,.045,.15,.28,.44,.63,.83,.98];
const validFrame=f=>f && Number.isInteger(f.width) && f.width>=8 && Number.isInteger(f.height) && f.height>=8 && f.data?.length>=4*f.width*f.height;

function pixel(frame,x,y){
  const at=4*(clamp(Math.round(y),0,frame.height-1)*frame.width+clamp(Math.round(x),0,frame.width-1));
  return [frame.data[at],frame.data[at+1],frame.data[at+2]];
}
function delta(a,b){
  return (Math.abs(a[0]-b[0])+2*Math.abs(a[1]-b[1])+Math.abs(a[2]-b[2]))/4;
}
function median(values){values.sort((a,b)=>a-b);return values[values.length>>1];}

// Persist the appearance along the annotated shaft and across its two edges.
// A two-point pick supplies a physical orientation even on a silver or black pen.
export function sampleShaftReference(frame,tip,barrel){
  if(!validFrame(frame) || !goodPoint(tip) || !goodPoint(barrel))return null;
  const w=frame.width,h=frame.height,x=tip.x*(w-1),y=tip.y*(h-1);
  const dx=(barrel.x-tip.x)*(w-1),dy=(barrel.y-tip.y)*(h-1),len=Math.hypot(dx,dy);
  const unit=Math.min(w,h);
  if(len<Math.max(4,.023*unit) || len>.82*Math.hypot(w,h))return null;
  const nx=-dy/len,ny=dx/len;
  const read=(t,d=0)=>pixel(frame,x+dx*t+nx*d,y+dy*t+ny*d);
  const maxRadius=Math.max(3,Math.min(len*.32,unit*.065));
  let width=null,contrast=0;
  for(let r=1.35;r<=maxRadius+1;r*=1.40){
    const differences=[.18,.32,.50,.68,.84,.96].map(t=>{
      const c=read(t),a=delta(c,read(t,-r)),b=delta(c,read(t,r));
      return .65*Math.min(a,b)+.35*Math.max(a,b);
    });
    const value=median(differences);
    if(value>contrast*1.21 && value>=5){width=r;contrast=value;}
  }
  if(width===null)return null;
  const strip=fractions.map(t=>read(t));
  const lateral=fractions.map(t=>[delta(read(t),read(t,-width)),delta(read(t),read(t,width))].map(Math.round));
  const backgroundBefore=delta(strip[0],strip[2]);
  if(contrast<8 && backgroundBefore<12)return null;
  const body=strip.slice(2),swatch=[0,1,2].map(i=>median(body.map(v=>v[i])));
  // Determine how far the marked body continues behind the second tap. A grip,
  // the image edge or two weak cross-sections terminate this measured segment.
  let extent=1,weak=0;
  for(let t=1.06;t<=2.5;t+=.06){
    const px=x+t*dx,py=y+t*dy;
    if(px<1||py<1||px>=w-1||py>=h-1)break;
    const c=read(t),a=delta(c,read(t,-width)),b=delta(c,read(t,width));
    const supported=.65*Math.min(a,b)+.35*Math.max(a,b)>Math.max(5,contrast*.25) && delta(c,swatch)<Math.max(42,contrast*.85);
    if(supported){extent=t;weak=0;}
    else if(++weak===2)break;
  }
  return {version:1,tip:{x:tip.x,y:tip.y},barrel:{x:barrel.x,y:barrel.y},rgb:swatch,
    width:Math.min(.5,width/len),contrast:Math.round(contrast),extent,strip,lateral};
}
export function validShaftReference(ref){
  return Boolean(ref && ref.version===1 && goodPoint(ref.tip) && goodPoint(ref.barrel) && dist(ref.tip,ref.barrel)>.005 &&
    rgb(ref.rgb) && Number.isFinite(ref.width) && ref.width>0 && ref.width<=.5 &&
    Number.isInteger(ref.contrast) && ref.contrast>=5 && ref.contrast<=255 &&
    Number.isFinite(ref.extent) && ref.extent>=1 && ref.extent<=2.51 &&
    Array.isArray(ref.strip) && ref.strip.length===fractions.length && ref.strip.every(rgb) &&
    Array.isArray(ref.lateral) && ref.lateral.length===fractions.length &&
    ref.lateral.every(pair=>Array.isArray(pair) && pair.length===2 && pair.every(v=>Number.isInteger(v)&&v>=0&&v<=255)));
}

function normalizedFrame(state,frame){
  const k=Math.min(1,240/Math.max(frame.width,frame.height));
  const w=Math.round(frame.width*k),h=Math.round(frame.height*k);
  if(w<4 || h<4)return null;
  if(state.w!==w || state.h!==h){
    state.w=w;state.h=h;state.red=new Uint8Array(w*h);state.green=new Uint8Array(w*h);
    state.blue=new Uint8Array(w*h);state.lum=new Uint8Array(w*h);state.prev=new Uint8Array(w*h);
    state.changeAge=new Uint8Array(w*h);
    state.deltaHistogram??=new Uint32Array(511);
    state.hasPrev=false;state.mask=null;
  }
  const histogram=state.deltaHistogram;
  if(state.hasPrev)histogram.fill(0);
  let offset=0;
  for(let y=0;y<h;y++){
    const row=Math.floor((y+.5)*frame.height/h)*frame.width;
    for(let x=0;x<w;x++,offset++){
      const i=4*(row+Math.floor((x+.5)*frame.width/w));
      const r=frame.data[i],g=frame.data[i+1],b=frame.data[i+2];
      state.red[offset]=r;state.green[offset]=g;state.blue[offset]=b;
      const luminance=(r+2*g+b)>>2;
      state.lum[offset]=luminance;
      if(state.hasPrev)histogram[luminance-state.prev[offset]+255]++;
    }
  }
  if(state.hasPrev){
    // Exposure changes affect the room and pens together. Only the residual
    // after that common shift is evidence of material arriving at a new place.
    // A fixed signed-delta histogram avoids sorting or allocating each frame.
    const middle=(w*h)>>1;
    let bin=0,total=0;
    while(bin<510 && total+histogram[bin]<=middle)total+=histogram[bin++];
    const exposure=bin-255;
    for(let i=0;i<w*h;i++)state.changeAge[i]=Math.abs(state.lum[i]-state.prev[i]-exposure)>9
      ?0:Math.min(255,state.changeAge[i]+1);
  } else state.changeAge.fill(255);
  state.capturePixelsReady=false;
  return state;
}
function at(view,x,y){return clamp(Math.round(x),0,view.w-1)+view.w*clamp(Math.round(y),0,view.h-1);}
function vector(ref,view){
  const x=(ref.barrel.x-ref.tip.x)*(view.w-1),y=(ref.barrel.y-ref.tip.y)*(view.h-1);
  return {len:Math.hypot(x,y),angle:Math.atan2(y,x)};
}
function penTransform(view,ref,angle,len){
  const dx=len*Math.cos(angle),dy=len*Math.sin(angle);
  const normal=Math.max(1.35,ref.width*len);
  const fx=-Math.sin(angle)*normal,fy=Math.cos(angle)*normal;
  const samples=fractions.map(t=>{
    const x=Math.round(t*dx),y=Math.round(t*dy);
    return {i:x+y*view.w,left:Math.round(t*dx-fx)+view.w*Math.round(t*dy-fy),
      right:Math.round(t*dx+fx)+view.w*Math.round(t*dy+fy)};
  });
  const xs=[-.1*dx,dx],ys=[-.1*dy,dy];
  return {dx,dy,angle,len,samples,
    minX:Math.ceil(-Math.min(0,...xs)+Math.abs(fx)+1),maxX:Math.floor(view.w-2-Math.max(0,...xs)-Math.abs(fx)),
    minY:Math.ceil(-Math.min(0,...ys)+Math.abs(fy)+1),maxY:Math.floor(view.h-2-Math.max(0,...ys)-Math.abs(fy))};
}
function colorDistance(view,a,b){
  return (Math.abs(view.red[a]-view.red[b])+2*Math.abs(view.green[a]-view.green[b])+Math.abs(view.blue[a]-view.blue[b]))*.25;
}
function cost(view,ref,pose,cx,cy,quick){
  if(cx<pose.minX || cx>pose.maxX || cy<pose.minY || cy>pose.maxY)return Infinity;
  const base=cx+cy*view.w,indices=quick?[1,3,6]:[1,2,3,4,5,6,7];
  let light=0,absolute=0,chroma=0,shape=0,signal=0,bilateral=0,expectedBilateral=0;
  for(const j of indices){
    const s=pose.samples[j],k=base+s.i,r=ref.strip[j];
    const dr=view.red[k]-r[0],dg=view.green[k]-r[1],db=view.blue[k]-r[2];
    const dl=(dr+2*dg+db)*.25;
    light+=dl;absolute+=Math.min(70,Math.abs(dl));
    chroma+=Math.min(65,(Math.abs(dr-dl)+Math.abs(db-dl))*.5);
    const a=colorDistance(view,k,base+s.left),b=colorDistance(view,k,base+s.right),pair=ref.lateral[j];
    // A flank can disappear against the player's hand. The other flank and
    // the axial pattern must still provide evidence in the current image.
    shape+=Math.min(45,Math.max(0,pair[0]*.54-a)+Math.max(0,pair[1]*.54-b));
    const original=Math.min(pair[0],pair[1]);
    if(original>=8){
      expectedBilateral++;
      if(Math.min(a,b)>=Math.min(22,Math.max(6,original*.26)))bilateral++;
    }
    signal+=Math.min(a,b)*.6+Math.max(a,b)*.4;
  }
  const n=indices.length;
  if(!quick && bilateral<Math.ceil(expectedBilateral*.50))return Infinity;
  if(signal/n < Math.max(3.8,Math.min(19,ref.contrast*.18)))return Infinity;
  const c0=base+pose.samples[0].i,c1=base+pose.samples[2].i;
  const cap=colorDistance(view,c0,c1),referenceCap=delta(ref.strip[0],ref.strip[2]);
  const capPenalty=Math.min(35,Math.max(0,referenceCap*.52-cap));
  // A uniform exposure change shifts samples together; arbitrary clutter does not.
  return (absolute*.60+(absolute-Math.min(absolute,Math.abs(light)))*.60+chroma*.95+shape*.45)/n+capPenalty*.50;
}

function findPose(view,ref,prior,now,global){
  const initial=vector(ref,view);
  if(initial.len<3)return null;
  const elapsed=prior?clamp(now-prior.now,0,120):0;
  const cx=prior?prior.x+prior.vx*elapsed:ref.tip.x*(view.w-1);
  const cy=prior?prior.y+prior.vy*elapsed:ref.tip.y*(view.h-1);
  const angle=prior?.angle??initial.angle,len=prior?.len??initial.len;
  const radius=prior?Math.max(10,Math.min(44,Math.max(view.w,view.h)*.18)):Math.max(12,Math.min(view.w,view.h)*.23);
  const x0=global?0:Math.max(0,Math.floor(Math.min(cx,prior?.x??cx)-radius));
  const x1=global?view.w-1:Math.min(view.w-1,Math.ceil(Math.max(cx,prior?.x??cx)+radius));
  const y0=global?0:Math.max(0,Math.floor(Math.min(cy,prior?.y??cy)-radius));
  const y1=global?view.h-1:Math.min(view.h-1,Math.ceil(Math.max(cy,prior?.y??cy)+radius));
  const angles=global?[-.48,0,.48]:(prior?[0,-.18,.18,-.40,.40]:[0,-.28,.28]);
  const scales=global?[1]:(prior?[1,.86,1.14]:[1,.82,1.2]);
  const step=global?4:Math.max(2,Math.min(3,Math.round(len*ref.width*.58)));
  const best=[];
  for(const rotation of angles)for(const scale of scales){
    const pose=penTransform(view,ref,angle+rotation,clamp(len*scale,initial.len*.68,initial.len*1.45));
    const minX=Math.max(pose.minX,x0),maxX=Math.min(pose.maxX,x1),minY=Math.max(pose.minY,y0),maxY=Math.min(pose.maxY,y1);
    let localCost=Infinity,local=null;
    for(let y=minY;y<=maxY;y+=step)for(let x=minX;x<=maxX;x+=step){
      const fit=cost(view,ref,pose,x,y,true);
      if(fit>40)continue;
      const score=fit+(global?0:Math.hypot(x-cx,y-cy)/radius*3.5)+Math.abs(rotation)*2+Math.abs(1-scale)*3;
      if(score<localCost){localCost=score;local={x,y,pose,score};}
    }
    if(local)best.push(local);
  }
  best.sort((a,b)=>a.score-b.score);
  let selected=null;
  function consider(pose,x,y){
    const error=cost(view,ref,pose,x,y,false);
    const score=error+(global?0:Math.hypot(x-cx,y-cy)/radius*3.5)
      +Math.abs(Math.log(pose.len/initial.len))*4+Math.abs(Math.sin(pose.angle-angle))*1.5;
    if(error<=23 && (!selected || score<selected.score)){
      selected={x,y,len:pose.len,angle:pose.angle,score,error,confidence:clamp(1-error/50,.50,.99)};
    }
  }
  if(prior)consider(penTransform(view,ref,prior.angle,prior.len),Math.round(prior.x),Math.round(prior.y));
  consider(penTransform(view,ref,initial.angle,initial.len),Math.round(cx),Math.round(cy));
  for(const entry of best.slice(0,4)){
    const {pose}=entry;
    for(let y=entry.y-step;y<=entry.y+step;y++)for(let x=entry.x-step;x<=entry.x+step;x++){
      consider(pose,x,y);
    }
  }
  return selected;
}

// If a tag moves to a new part of the room, some material at the proposed
// destination must have changed. Removing a pen changes the old location, but
// cannot give a fixed line elsewhere a new identity.
function arrivalEvidence(view,pose,model){
  const dx=Math.cos(pose.angle),dy=Math.sin(pose.angle),side=Math.max(1,pose.len*model.width*.42);
  let changed=0;
  for(const t of [.03,.18,.38,.60,.82,.98]){
    let recent=false;
    for(const lateral of [-side,0,side]){
      const x=pose.x+pose.len*dx*t-dy*lateral,y=pose.y+pose.len*dy*t+dx*lateral;
      if(view.changeAge[at(view,x,y)]<=2){recent=true;break;}
    }
    if(recent)changed++;
  }
  return changed>=2;
}

// Color and a pair of edges also describe many fixed objects in a room.
// Moving an established number onto a different line therefore needs current
// arrival evidence, including when both the old and new barrels share an ink.
function colorArrivalMatches(view,model,previous,pose){
  if(!previous)return true;
  const dx=pose.x-previous.x,dy=pose.y-previous.y;
  const across=Math.abs(dy*Math.cos(previous.angle)-dx*Math.sin(previous.angle));
  if(across<=Math.max(4.5,model.width*previous.len*1.6) &&
     Math.hypot(dx,dy)<=Math.max(12,previous.len*.65))return true;
  // Sample the measured complete body: a downstroke can overlap its previous
  // upper half while new material arrives at the lower end of the shaft.
  return arrivalEvidence(view,{...pose,len:pose.fullLen??pose.len*model.extent},model);
}

// Remember a sparse interior patch at the working camera resolution. Metal
// highlights and printed markings can survive while the two flanks change
// completely as the stick moves from a wall across a face or a dark shirt.
function sampleInterior(view,model,pose){
  const dx=Math.cos(pose.angle),dy=Math.sin(pose.angle),r=Math.max(1,model.width*pose.len);
  const points=[],seen=new Set();
  let sum=0,squares=0;
  for(const t of [.055,.13,.215,.30,.39,.51,.64,.77,.89,.98]){
    for(const s of [-.52,-.18,.18,.52]){
      const px=pose.x+(t*pose.len*dx-s*r*dy),py=pose.y+(t*pose.len*dy+s*r*dx);
      const k=at(view,px,py);
      if(seen.has(k))continue;
      seen.add(k);
      const red=view.red[k],green=view.green[k],blue=view.blue[k],light=view.lum[k];
      const rgb=[red,green,blue];
      if(delta(rgb,model.rgb)>Math.max(45,model.contrast*.69))continue;
      const x=k%view.w-pose.x,y=Math.floor(k/view.w)-pose.y;
      points.push({along:(x*dx+y*dy)/pose.len,side:(y*dx-x*dy)/pose.len,red,green,blue,light});
      sum+=light;squares+=light*light;
    }
  }
  const count=points.length,variance=squares/count-(sum/count)**2;
  if(count<14 || variance<28)return null;
  // Interleave positions so the cheap screen sees multiple places on the body.
  return {points,variance};
}

function matchInterior(view,model,texture,prior,now){
  const basis=vector(model,view),anchor={x:model.tip.x*(view.w-1),y:model.tip.y*(view.h-1)};
  const center=prior??anchor,elapsed=prior?clamp(now-prior.now,0,85):0;
  const predicted={x:center.x+(prior?.vx??0)*elapsed,y:center.y+(prior?.vy??0)*elapsed};
  const radius=Math.min(view.w,view.h)*.235,poses=[];
  const orientations=prior?[prior.angle,basis.angle,basis.angle-.15,basis.angle+.15]:[basis.angle];
  const angleKeys=new Set();
  for(const angle of orientations){
    const key=Math.round(angle*28);
    if(angleKeys.has(key))continue;
    angleKeys.add(key);
    const dx=Math.cos(angle),dy=Math.sin(angle),len=basis.len;
    const samples=texture.points.map(p=>{
      const x=Math.round((p.along*dx-p.side*dy)*len),y=Math.round((p.along*dy+p.side*dx)*len);
      return {...p,off:x+view.w*y,x,y};
    });
    let minX=0,minY=0,maxX=view.w-1,maxY=view.h-1;
    for(const p of samples){minX=Math.max(minX,-p.x);minY=Math.max(minY,-p.y);maxX=Math.min(maxX,view.w-1-p.x);maxY=Math.min(maxY,view.h-1-p.y);}
    poses.push({angle,len,samples,minX,minY,maxX,maxY});
  }
  let winner=null;
  for(const pose of poses){
    const {samples}=pose;
    const x0=Math.max(pose.minX,Math.floor(Math.min(center.x,predicted.x)-radius)),x1=Math.min(pose.maxX,Math.ceil(Math.max(center.x,predicted.x)+radius));
    const y0=Math.max(pose.minY,Math.floor(Math.min(center.y,predicted.y)-radius)),y1=Math.min(pose.maxY,Math.ceil(Math.max(center.y,predicted.y)+radius));
    const nearAnchor=prior && Math.hypot(anchor.x-center.x,anchor.y-center.y)>radius;
    const boxes=[[x0,y0,x1,y1]];
    if(nearAnchor)boxes.push([Math.max(pose.minX,Math.floor(anchor.x-6)),Math.max(pose.minY,Math.floor(anchor.y-6)),Math.min(pose.maxX,Math.ceil(anchor.x+6)),Math.min(pose.maxY,Math.ceil(anchor.y+6))]);
    for(const [left,top,right,bottom] of boxes)for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
      const base=x+y*view.w;
      let early=0;
      const bias=view.lum[base+samples[1].off]-samples[1].light;
      if(Math.abs(bias)>44)continue;
      for(let j=1;j<samples.length;j+=7){
        const p=samples[j];early+=Math.abs(view.lum[base+p.off]-p.light-bias);
      }
      if(early>Math.ceil(samples.length/7)*14)continue;
      let absolute=0,total=0,ss=0,observedSum=0,observedSq=0;
      for(const p of samples){
        const k=base+p.off,light=view.lum[k],change=light-p.light;
        absolute+=(Math.abs(view.red[k]-p.red)+2*Math.abs(view.green[k]-p.green)+Math.abs(view.blue[k]-p.blue))*.25;
        total+=change;ss+=change*change;observedSum+=light;observedSq+=light*light;
      }
      const count=samples.length;
      const residual=Math.max(0,ss/count-(total/count)**2),variance=observedSq/count-(observedSum/count)**2;
      const exposure=Math.abs(total/count);
      const difference=Math.max(0,absolute/count-Math.min(40,exposure)*.75);
      if(variance<texture.variance*.35 || residual>texture.variance*.80+8 || difference>15)continue;
      const error=Math.sqrt(residual)*.75+difference*.44;
      if(error>12.5)continue;
      const score=error+Math.min(3,Math.hypot(x-predicted.x,y-predicted.y)/radius*1.5)+Math.abs(basis.angle-pose.angle)*3;
      if(!winner || score<winner.score)winner={x,y,angle:pose.angle,len:pose.len,score,error,confidence:clamp(1-error/38,.63,.99)};
    }
  }
  return winner;
}

function output(view,pose,extent,tipEnd){
  const x=pose.x/(view.w-1),y=pose.y/(view.h-1);
  const length=pose.fullLen??pose.len*extent;
  const otherX=clamp((pose.x+Math.cos(pose.angle)*length)/(view.w-1),0,1);
  const otherY=clamp((pose.y+Math.sin(pose.angle)*length)/(view.h-1),0,1);
  if((tipEnd==='upper' && otherY<y)||(tipEnd==='lower' && otherY>y))
    return {x:otherX,y:otherY,otherX:x,otherY:y,confidence:pose.confidence,
      tipMeasured:Boolean(pose.fullLen)&&!pose.otherEstimated,...(pose.otherEstimated?{estimated:true}:{})};
  return {x,y,otherX,otherY,confidence:pose.confidence,
    tipMeasured:Boolean(pose.fullLen)&&!pose.estimated,...(pose.estimated?{estimated:true}:{})};
}

// Measure narrow foreground components against recent image history. A moved
// pen leaves pixels which have changed and still have two opposing flanks.
// Uncovering the wall behind the pen changes pixels but produces no such ridge.
function measuredShafts(view) {
  const {w,h,lum}=view,unit=Math.min(w,h),n=w*h;
  if(!view.mask){
    view.mask=new Uint8Array(n);view.queue=new Int32Array(n);
    view.floor=new Uint8Array(n);view.ceiling=new Uint8Array(n);
  }
  const mask=view.mask,queue=view.queue;
  mask.fill(0);
  const histogram=new Uint32Array(32);
  for(let i=0;i<n;i++)histogram[lum[i]>>3]++;
  let bucket=0;
  for(let i=1;i<histogram.length;i++)if(histogram[i]>histogram[bucket])bucket=i;
  const simple=(histogram[bucket]+(histogram[bucket-1]||0)+(histogram[bucket+1]||0))/n>.966;
  const radius=Math.max(3,Math.round(unit*.032)),diagonal=Math.round(radius*.707);
  const offsets=[radius,radius*w,diagonal*(w+1),diagonal*(w-1)];
  const {floor,ceiling}=view;
  let changed=0;
  for(let y=radius;y<h-radius;y++)for(let x=radius;x<w-radius;x++){
    const i=y*w+x,g=lum[i];
    if(!view.hasPrev){floor[i]=g;ceiling[i]=g;}
    // Polarity ties the change to the material still present in this frame.
    const darker=ceiling[i]-g,brighter=g-floor[i];
    ceiling[i]=Math.max(g,ceiling[i]-1);floor[i]=Math.min(g,floor[i]+1);
    if(!simple && darker<12 && brighter<12)continue;
    let strongest=9,polarity=0;
    for(const o of offsets){
      const a=lum[i-o]-g,b=lum[i+o]-g;
      const dark=Math.min(a,b),light=-Math.max(a,b);
      if(dark>strongest && (simple || darker>=12)){strongest=dark;polarity=1;}
      if(light>strongest && (simple || brighter>=12)){strongest=light;polarity=2;}
    }
    if(polarity){mask[i]=polarity;changed++;}
  }
  if(changed<12 || changed>n*.22)return [];
  const out=[],neighbors=[-1,1,-w,w,-w-1,-w+1,w-1,w+1];
  for(let start=0;start<n;start++){
    const bit=mask[start];if(!bit)continue;
    let used=1,sx=0,sy=0,sxx=0,syy=0,sxy=0,active=0;
    queue[0]=start;mask[start]=0;
    for(let j=0;j<used;j++){
      const k=queue[j],x=k%w,y=(k-x)/w;
      sx+=x;sy+=y;sxx+=x*x;syy+=y*y;sxy+=x*y;
      if(view.hasPrev && Math.abs(lum[k]-view.prev[k])>12)active++;
      for(const o of neighbors)if(mask[k+o]===bit){mask[k+o]=0;queue[used++]=k+o;}
    }
    if(used<14 || used>n*.035)continue;
    const cx=sx/used,cy=sy/used,xx=sxx/used-cx*cx,yy=syy/used-cy*cy,xy=sxy/used-cx*cy;
    const span=Math.hypot(xx-yy,2*xy),major=(xx+yy+span)*.5,minor=Math.max(.16,(xx+yy-span)*.5);
    if(major<unit*unit*.00028 || major/minor<13)continue;
    let angle=.5*Math.atan2(2*xy,xx-yy);
    const dx=Math.cos(angle),dy=Math.sin(angle);
    let min=Infinity,max=-Infinity;
    for(let j=0;j<used;j++){
      const k=queue[j],x=k%w,y=(k-x)/w,t=(x-cx)*dx+(y-cy)*dy;
      min=Math.min(min,t);max=Math.max(max,t);
    }
    const length=max-min,width=used/(1+length);
    if(length<unit*.088 || length>unit*.70 || width<.68 || width>unit*.070 || length/width<4.8)continue;
    // A picture-frame edge or a reflection can split a moving shaft. Follow
    // the actual material beyond each component end across small interruptions.
    const centerSamples=[];
    for(let j=0;j<7;j++)centerSamples.push(at(view,cx+dx*(min+length*(.2+.1*j)),cy+dy*(min+length*(.2+.1*j))));
    const ink=[view.red,view.green,view.blue].map(channel=>median(centerSamples.map(i=>channel[i])));
    function extend(t,sign){
      const side=Math.max(2,width*.85+1),sideX=-dy*side,sideY=dx*side;
      const reach=Math.min(unit*.22,length*.62);
      let last=0,run=0;
      for(let d=1;d<=reach;d++){
        const x=cx+(t+sign*d)*dx,y=cy+(t+sign*d)*dy;
        if(x<side+1 || x>=w-side-1 || y<side+1 || y>=h-side-1)break;
        const k=at(view,x,y),a=at(view,x-sideX,y-sideY),b=at(view,x+sideX,y+sideY);
        const left=colorDistance(view,k,a),right=colorDistance(view,k,b);
        const similarity=(Math.abs(view.red[k]-ink[0])+2*Math.abs(lum[k]-(ink[0]+2*ink[1]+ink[2])*.25)+Math.abs(view.blue[k]-ink[2]))*.25;
        if(similarity<23 && Math.min(left,right)>6 && Math.max(left,right)>12){
          if(++run>=2)last=d;
        }else{
          run=0;
          if(d-last>Math.max(4,width*1.65))break;
        }
      }
      return t+sign*last;
    }
    const low=extend(min,-1),high=extend(max,1);
    const sx0=cx+dx*low,sy0=cy+dy*low,sx1=cx+dx*high,sy1=cy+dy*high;
    function endScore(x,y,direction){
      const sign=bit===1?1:-1;
      let clearance=0,taper=0,grip=0,marker=0;
      for(const dist of [2,4,6]){
        const ahead=at(view,x+dx*direction*dist,y+dy*direction*dist);
        const side=width*.85+2,sideX=-dy*side,sideY=dx*side;
        const a=at(view,x+sideX,y+sideY),b=at(view,x-sideX,y-sideY);
        const inside=at(view,x-dx*direction*dist,y-dy*direction*dist);
        clearance+=Math.min(70,Math.max(-20,(lum[ahead]-lum[inside])*sign))
           - .50*Math.min(70,Math.abs(lum[ahead]-(lum[a]+lum[b])*.5));
      }
      for(let j=0;j<used;j++){
        const p=queue[j],px=p%w,py=(p-px)/w;
        const along=direction*((x-px)*dx+(y-py)*dy);
        if(along>=0 && along<3.7)taper++;
      }
      // Check the area immediately beyond the shaft. Skin beyond this end
      // identifies a grip even when the pen is held sideways or upside down.
      for(const step of [1,2,3])for(const side of [-1,0,1]){
        const p=at(view,x+width*(dx*direction*step-dy*side),y+width*(dy*direction*step+dx*side));
        const r=view.red[p],g=view.green[p],b=view.blue[p];
        if(r-g>17 && g-b>5 && r-b>32)grip++;
        // A vivid cap attached to a neutral barrel identifies the playing
        // end even if the colored section is wider than the pencil itself.
        else if(Math.max(r,g,b)-Math.min(r,g,b)>65)marker++;
      }
      for(const depth of [.5,1.2,2])for(const side of [-.4,0,.4]){
        const p=at(view,x+width*(-dx*direction*depth-dy*side),y+width*(-dy*direction*depth+dx*side));
        const r=view.red[p],g=view.green[p],b=view.blue[p];
        if(Math.max(r,g,b)-Math.min(r,g,b)>Math.max(65,Math.max(...ink)-Math.min(...ink)+35) &&
          !(r-g>17 && g-b>5))marker++;
      }
      return clearance/3 - Math.min(10,taper/3.7)*8-grip*8+marker*24;
    }
    const first=endScore(sx0,sy0,-1),second=endScore(sx1,sy1,1);
    let tip={x:sx0,y:sy0},other={x:sx1,y:sy1};
    // Pixel quantization can leave the two ends of a thin, plain stick
    // indistinguishable. Keep the downward playing end as a stable tie-break
    // for upright sticks. A cap, taper or visible grip takes precedence.
    const upright=Math.abs(sy1-sy0)>Math.abs(sx1-sx0)*1.2;
    if(Math.abs(second-first)<2 && upright ? sy1>sy0 : second>first){[tip,other]=[other,tip];angle+=Math.PI;}
    const activity=active/used;
    out.push({...tip,other,angle,len:high-low,activity,measured:true,confidence:clamp(.62+length/(unit*1.6)+activity*.10,.62,.99),
      score:Math.min(length/unit,.5)*106+Math.min(length/width,23)*1.2+Math.min(1,activity*2)*18});
  }
  return out.sort((a,b)=>b.score-a.score);
}

function staticProposals(view,staticShafts){
  if(!staticShafts)return [];
  return staticShafts().map(c=>{
    const x=c.x*(view.w-1),y=c.y*(view.h-1),other={x:c.otherX*(view.w-1),y:c.otherY*(view.h-1)};
    const length=Math.hypot(other.x-x,other.y-y);
    const nx=(y-other.y)/length,ny=(other.x-x)/length;
    const width=Math.max(2,c.minor*Math.min(view.w,view.h));
    // An oblique trace along the outside of a bookcase can appear narrow
    // from one side. Require two comparable edges on multiple shaft sections.
    let supported=0;
    for(let j=0;j<14;j++){
      const t=.075+j*.06,px=x+(other.x-x)*t,py=y+(other.y-y)*t;
      const center=at(view,px,py);
      const a=colorDistance(view,center,at(view,px+width*nx,py+width*ny));
      const b=colorDistance(view,center,at(view,px-width*nx,py-width*ny));
      if(Math.min(a,b)>Math.max(6,.25*Math.max(a,b)))supported++;
    }
    if(supported<7)return null;
    return {x,y,other,len:length,angle:Math.atan2(other.y-y,other.x-x),
      score:c.strength,cap:true,activity:0,confidence:c.confidence};
  }).filter(Boolean);
}

function captureAutomatic(view,pose){
  // Materialize the tiny working image only when acquiring a new shaft.
  if(view.captureBytes?.length!==view.w*view.h*4)view.captureBytes=new Uint8ClampedArray(view.w*view.h*4);
  const bytes=view.captureBytes;
  if(!view.capturePixelsReady){
    for(let i=0;i<view.lum.length;i++){
      const k=i*4;bytes[k]=view.red[i];bytes[k+1]=view.green[i];bytes[k+2]=view.blue[i];bytes[k+3]=255;
    }
    view.capturePixelsReady=true;
  }
  const tip={x:pose.x/(view.w-1),y:pose.y/(view.h-1)};
  const barrel={x:(pose.x+Math.cos(pose.angle)*pose.len*.60)/(view.w-1),y:(pose.y+Math.sin(pose.angle)*pose.len*.60)/(view.h-1)};
  return sampleShaftReference({width:view.w,height:view.h,data:bytes},tip,barrel);
}

function overlaps(a,b,view){
  const unit=Math.min(view.w,view.h);
  const near=Math.max(4,unit*.034);
  if(Math.hypot(a.x-b.x,a.y-b.y)<near)return true;
  const ux=Math.cos(a.angle),uy=Math.sin(a.angle);
  const vx=Math.cos(b.angle),vy=Math.sin(b.angle);
  if(Math.abs(ux*vy-uy*vx)>.37)return false;
  const px=b.x-a.x,py=b.y-a.y;
  const t0=px*ux+py*uy,t1=t0+b.len*(ux*vx+uy*vy);
  const gap=Math.max(0,Math.min(t0,t1)-a.len,-Math.max(t0,t1));
  const side0=px*uy-py*ux,side1=side0+b.len*(vx*uy-vy*ux);
  const across=Math.min(Math.abs(side0),Math.abs(side1));
  return gap<near*1.6 && across<near;

}
function hueOf(red,green,blue){
  const high=Math.max(red,green,blue),span=high-Math.min(red,green,blue);
  if(span<15 || span<high*.14)return null;
  const sector=red===high?(green-blue)/span:green===high?2+(blue-red)/span:4+(red-green)/span;
  return (sector+6)%6;
}

// Prefer a newly measured complete shaft to moving a template down a
// featureless barrel. Associate it with the previous tip, axis and material.
function followMeasurement(view,slot,proposals,now,model,{color=false,marked=false}={}) {
  const last=slot.pose;
  if(!last)return null;
  const inkHue=color?hueOf(...model.rgb):null;
  const remote=slot.misses>1 && (color || now-last.now>180 && !slot.unproven);
  const limit=Math.min(view.w,view.h)*.22;
  const dt=Math.min(80,now-last.now),px=last.x+last.vx*dt,py=last.y+last.vy*dt;
  let best=null;
  for(const p of proposals){
    const cosine=Math.cos(last.angle-p.angle);
    if(Math.abs(cosine)<(remote?.47:.68) || p.len<last.len*.75 || p.len>last.len*(marked?4.2:2.65))continue;
    const tip=cosine>=0?p:p.other;
    const distance=Math.hypot(tip.x-px,tip.y-py);
    if(distance>limit && !remote)continue;
    const axis=cosine>=0?p.angle:p.angle+Math.PI;
    let material=0,hueMatches=0;
    for(const t of [.22,.4,.62]){
      const i=at(view,tip.x+Math.cos(axis)*p.len*t,tip.y+Math.sin(axis)*p.len*t),rgb=model.rgb;
      if(inkHue!==null){
        const hue=hueOf(view.red[i],view.green[i],view.blue[i]);
        if(hue!==null && Math.min(Math.abs(hue-inkHue),6-Math.abs(hue-inkHue))<.50)hueMatches++;
      }
      material+=(Math.abs(view.red[i]-rgb[0])+2*Math.abs(view.green[i]-rgb[1])+Math.abs(view.blue[i]-rgb[2]))*.25;
    }
    material/=3;
    if(material>43 || (inkHue!==null && hueMatches<2))continue;
    const measured={x:tip.x,y:tip.y,len:marked?last.len:p.len*.60,fullLen:p.len,angle:axis};
    // Reject a fixed lookalike before ranking. Otherwise it can repeatedly
    // outrank the real pen returning a little farther from its stale position.
    if(color && !colorArrivalMatches(view,model,last,measured))continue;
    if(remote && !color){
      // A moved plain pen can return outside the local search window. A second
      // similar line which has stayed in the room must not acquire its number.
      const full=last.fullLen??last.len*model.extent;
      if(material>24 || Math.abs(cosine)<.84 || p.len<full*.73 || p.len>full*1.32)continue;
      const pose={x:tip.x,y:tip.y,angle:axis,len:p.len*.60};
      if(!arrivalEvidence(view,pose,model))continue;
    }
    const score=distance*.33+material*.38+9*(1-Math.abs(cosine))+Math.abs(p.len/(last.len/.60)-1)*5;
    if(!best || score<best.score){
      best={...measured,score,error:0,confidence:p.confidence};
    }
  }
  return best;
}

// Fit both sides of an established neutral shaft in the current frame, even
// when a slowly moving pen produces almost no frame difference. Matching a
// uniform strip alone cannot locate the tip along its longitudinal axis.
function traceLocalShaft(view,model,prior,now,marked=false){
  const basis=prior??{x:model.tip.x*(view.w-1),y:model.tip.y*(view.h-1),...vector(model,view)};
  const elapsed=prior ? now-prior.now : 0;
  if(elapsed>360)return null;
  const length=basis.fullLen??basis.len*model.extent;
  if(length<11)return null;
  const dt=Math.min(elapsed,65);
  const cx=basis.x+(basis.vx??0)*dt,cy=basis.y+(basis.vy??0)*dt;
  const dx=Math.cos(basis.angle),dy=Math.sin(basis.angle);
  const flank=clamp(model.width*basis.len,2.8,10);
  const search=Math.min(13,Math.max(5,Math.round(length*.20)));
  // A strong hand-marked reference keeps its spatial/length constraint as
  // auto-exposure washes out a thin barrel. Allow such a barrel to lighten
  // while it continues to exhibit both edges over most of its length.
  const allowFaded=marked && model.contrast>=40;
  const sideThreshold=allowFaded?clamp(model.contrast*.11,4.8,12):clamp(model.contrast*.16,5,16);
  const materialLimit=allowFaded?clamp(model.contrast*.85,28,76):clamp(model.contrast*.6,22,55);
  function strength(x,y,nx,ny){
    if(x<flank+1||x>=view.w-flank-1||y<flank+1||y>=view.h-flank-1)return 0;
    const k=at(view,x,y),l=at(view,x-nx*flank,y-ny*flank),r=at(view,x+nx*flank,y+ny*flank);
    const dl=view.lum[l]-view.lum[k],dr=view.lum[r]-view.lum[k];
    if(dl*dr<=0)return 0;
    const a=Math.min(Math.abs(dl),Math.abs(dr)),b=Math.max(Math.abs(dl),Math.abs(dr));
    if(a<sideThreshold || a<b*.19)return 0;
    const difference=(Math.abs(view.red[k]-model.rgb[0])+2*Math.abs(view.green[k]-model.rgb[1])+Math.abs(view.blue[k]-model.rgb[2]))*.25;
    if(difference>materialLimit)return 0;
    return Math.min(a,model.contrast*1.25)+5-Math.min(difference,30)*.18;
  }
  const samples=[];
  for(let j=1;j<=8;j++){
    const t=length*j/10;
    let best=0,offset=0;
    for(let n=-search;n<=search;n++){
      const fit=strength(cx+t*dx-n*dy,cy+t*dy+n*dx,-dy,dx);
      if(fit<=0)continue;
      const score=fit-Math.abs(n)*1.10;
      if(score>best){best=score;offset=n;}
    }
    if(best>0)samples.push({t,offset});
  }
  if(samples.length<5)return null;
  const slopes=[];
  for(const a of samples)for(const b of samples)if(b.t-a.t>=.24*length)slopes.push((b.offset-a.offset)/(b.t-a.t));
  if(!slopes.length)return null;
  const slope=median(slopes),shift=median(samples.map(p=>p.offset-p.t*slope));
  if(Math.abs(slope)>.38 || samples.filter(p=>Math.abs(p.offset-shift-slope*p.t)<2.2).length<5)return null;
  const angle=basis.angle+Math.atan(slope),ux=Math.cos(angle),uy=Math.sin(angle);
  const x0=cx-shift*dy,y0=cy+shift*dx;
  const reach=clamp(Math.round(length*.44),7,28),end=Math.ceil(length)+reach;
  let start=null,last=null,positive=0,bestRun=null;
  // A few pale printed pixels can interrupt the silhouette. Require a
  // contiguous body crossing its middle and independently locate both ends.
  for(let i=-reach;i<=end+3;i++){
    const x=x0+i*ux,y=y0+i*uy;
    const visible=i<=end && [-.8,0,.8].some(n=>strength(x-n*uy,y+n*ux,-uy,ux)>0);
    if(visible){if(start===null)start=i;last=i;positive++;}
    if(start===null || i-last<3)continue;
    const span=last-start+1;
    if(start<length*.53 && last>length*.53 && span>=length*.50 && positive>=span*.80)
      bestRun={start,last,span};
    start=null;positive=0;
  }
  if(!bestRun)return null;
  const {start:low,last:high}=bestRun,observed=high-low;
  if(observed<length*.52 || observed>length*1.32 || low===-reach || high===end)return null;
  const deficit=length-observed;
  const tipClip=deficit>Math.max(5,length*.17) && Math.abs(high-length)+2<Math.abs(low)*.69;
  const gripClip=deficit>Math.max(5,length*.17) && Math.abs(low)+2<Math.abs(high-length)*.69;
  if(deficit>Math.max(5,length*.17) && !tipClip && !gripClip)return null;
  const t=tipClip?high-length:low;
  return {x:x0+t*ux,y:y0+t*uy,angle,len:basis.len,fullLen:tipClip||gripClip?length:observed,
    estimated:tipClip,otherEstimated:gripClip,confidence:tipClip||gripClip?.56:.86,score:0,error:0};
}

function lane(){return {ref:null,auto:null,pose:null,pending:null,misses:0,nextSweep:0};}
function confirm(slot,pose,now,nearSeed){
  const prev=slot.pose;
  if(pose.estimated && (!prev || now-slot.lastMeasured>160))return false;
  if(!prev || slot.misses || now-prev.now>220){
    const seed=slot.pending;
    if(!nearSeed && (!seed || now<=seed.now || now-seed.now>620 ||
      Math.hypot(seed.x-pose.x,seed.y-pose.y)>Math.max(12,pose.len*.45))){
      slot.pending={...pose,now};return false;
    }
  }
  const dt=prev?now-prev.now:0;
  const vx=dt>0 && dt<180 && !slot.misses ? clamp((pose.x-prev.x)/dt,-1.7,1.7) : 0;
  const vy=dt>0 && dt<180 && !slot.misses ? clamp((pose.y-prev.y)/dt,-1.7,1.7) : 0;
  if(!pose.estimated)slot.lastMeasured=now;
  slot.pose={...pose,vx,vy,now};slot.pending=null;slot.misses=0;
  return true;
}

/** Two independent measured positions, or null for lanes with insufficient evidence. */
export function createShaftVision(){
  let store={},slots,lastTime,lastSize;
  function reset(){slots=[lane(),lane()];lastTime=-Infinity;lastSize='';store.hasPrev=false;}
  reset();
  function update(frame,now,{references=[],enabled=[true,true],tipEnd='auto',staticShafts=null}={}){
    const result=[null,null];
    if(!validFrame(frame)||!Number.isFinite(now)){reset();return result;}
    const size=frame.width+'x'+frame.height;
    if(now<=lastTime || now-lastTime>650 || size!==lastSize)reset();
    lastTime=now;lastSize=size;
    const view=normalizedFrame(store,frame);
    if(!view)return result;
    const needsAutomatic=slots.some((slot,i)=>enabled[i] && !references[i]);
    const moving=needsAutomatic || slots.some(slot=>slot.ref && slot.misses)?measuredShafts(view):[];
    const chromatic=references.map(ref=>ref && validShaftReference(ref) &&
      Math.max(...ref.rgb)-Math.min(...ref.rgb)>=24 && hueOf(...ref.rgb)!==null);
    const colored=needsAutomatic || chromatic.some(Boolean)?findColorShafts(view).filter(c=>c.score>=65):[];
    const active=moving.filter(c=>c.activity>.22);
    const picks=[];
    let proposals=null,stationary=null;
    const knownModels=new Map();
    function usable(candidates,taken){
      for(const candidate of candidates){
        if(taken.some(other=>overlaps(candidate,other,view)))continue;
        if(!knownModels.has(candidate))knownModels.set(candidate,captureAutomatic(view,candidate));
        const reference=knownModels.get(candidate);
        if(reference)return {candidate,reference};
      }
      return null;
    }
    for(let i=0;i<2;i++){
      let slot=slots[i];
      const ref=references[i]??null;
      if(!enabled[i] || slot.ref!==ref){slot=slots[i]=lane();slot.ref=ref;}
      if(!enabled[i])continue;
      const model=ref || slot.auto;
      if(!model || !validShaftReference(model))continue;
      const color=Boolean(slot.ink || chromatic[i]);
      let pose=color?followMeasurement(view,slot,colored,now,model,{color:true,marked:Boolean(ref)}):null;
      if(!pose && !color){
        const measured=!ref || slot.misses ? followMeasurement(view,slot,moving,now,model,{marked:Boolean(ref)}) : null;
        const last=slot.pose;
        const brisk=last && measured && Math.hypot(measured.x-last.x,measured.y-last.y)>Math.max(3.6,last.len*.10);
        const intact=last && measured && measured.fullLen>(last.fullLen??last.len*model.extent)*.87;
        const distinctCap=model.strip.slice(0,3).some(ink=>Math.max(...ink)-Math.min(...ink)>55 && delta(ink,model.rgb)>35);
        if(intact && (brisk || distinctCap))pose=measured;
        else pose=traceLocalShaft(view,model,last,now,Boolean(ref))??measured;
      }
      if(!pose && ref && slot.texture)pose=matchInterior(view,ref,slot.texture,slot.pose,now);
      // A confirmed chromatic barrel must still have the matching hue and two
      // measured edges. Soft matching elsewhere would transfer its number to
      // the room when the player takes this pen out of view.
      if(!pose && (ref || !slot.ink))pose=findPose(view,model,slot.pose,now,false);
      if(!pose && ref && (!slot.pose||slot.misses>1) && now>=slot.nextSweep){
        slot.nextSweep=now+110;pose=findPose(view,ref,null,now,true);
      }
      let movedPatch=false;
      if(ref && !color && pose && !pose.fullLen && slot.pose && !slot.misses && now-slot.pose.now<160){
        // A patch can locate a moving plain barrel without locating its end.
        // After a sideways jump, measure both ends on the newly found line
        // before using a patch halfway down the barrel as a playing height.
        const last=slot.pose,nx=-Math.sin(last.angle),ny=Math.cos(last.angle);
        const across=(pose.x-last.x)*nx+(pose.y-last.y)*ny;
        if(Math.abs(across)>Math.max(3,last.len*.14) && Math.abs(across)<last.len*1.40){
          const seed={...last,x:last.x+across*nx,y:last.y+across*ny,vx:0,vy:0,now};
          movedPatch=true;pose=traceLocalShaft(view,model,seed,now,true);
        }
      }
      if(!color && pose && !pose.fullLen && slot.misses && slot.pose && !slot.texture){
        // A uniform calibrated strip can match halfway along the barrel after
        // a gap. Re-establish its actual ends before declaring a new tip.
        const seed={...pose,fullLen:slot.pose.fullLen??vector(model,view).len*model.extent,
          vx:0,vy:0,now};
        pose=traceLocalShaft(view,model,seed,now,Boolean(ref));
      }
      // The reference-patch fallback must obey the same destination evidence
      // as complete colored components, including automatically assigned pens.
      if(color && pose && !colorArrivalMatches(view,model,slot.pose,pose))pose=null;
      if((ref || !slot.unproven) && pose && slot.pose){
        const jump=Math.hypot(pose.x-slot.pose.x,pose.y-slot.pose.y);
        const atMark=ref && Math.hypot(pose.x-ref.tip.x*(view.w-1),pose.y-ref.tip.y*(view.h-1))<3;
        // Two visible ends alone cannot transfer a marked identity to a
        // stationary lookalike elsewhere when its actual pen is removed.
        const relocated=ref && !color && jump>Math.max(12,slot.pose.len*.65);
        const patchJump=(!pose.fullLen || movedPatch) && jump>Math.max(4.5,model.width*pose.len);
        if(!atMark && (relocated || patchJump) &&
           ((patchJump && pose.error>19) || !arrivalEvidence(view,pose,model)))pose=null;
      }
      if(pose){
        // One-frame reacquisition at the original hand-marked point is safe:
        // both the spatial annotation and present pixels agree.
        const nearSeed=Boolean(ref && !slot.pose && Math.hypot(pose.x-ref.tip.x*(view.w-1),pose.y-ref.tip.y*(view.h-1))<4);
        // A wide search by a missing pen must not take the neighbouring
        // player's shaft away from a continuously observed, confirmed track.
        const travel=slot.pose ? Math.hypot(pose.x-slot.pose.x,pose.y-slot.pose.y) : Infinity;
        const nearby=slot.pose && now-slot.pose.now<450 && travel<Math.max(6,pose.len*.35);
        const continuing=nearby && !slot.misses && !pose.estimated;
        picks.push({i,pose,model,nearSeed,continuing,nearby:Boolean(nearby || nearSeed)});
      }
    }
    picks.sort((a,b)=>Number(Boolean(slots[b.i].ref))-Number(Boolean(slots[a.i].ref)) ||
      Number(b.continuing)-Number(a.continuing) || Number(b.nearby)-Number(a.nearby) || a.pose.error-b.pose.error);
    // An unmoving line can be mistaken for a barrel on startup. Relinquish
    // its automatic lane when a separate, clearly moving shaft appears.
    const newMotion=active.filter(c=>!picks.some(p=>overlaps(c,p.pose,view)));
    if(newMotion.length && picks.length===2){
      const replaceable=picks.filter(p=>!slots[p.i].ref && slots[p.i].unproven &&
        !active.some(c=>overlaps(c,p.pose,view)))
        .sort((a,b)=>(slots[a.i].ink?1:0)-(slots[b.i].ink?1:0));
      for(const p of replaceable.slice(0,newMotion.length)){
        picks.splice(picks.indexOf(p),1);slots[p.i]=lane();
      }
    }
    const taken=[];
    for(const pick of picks){
      const {i,model,nearSeed}=pick,slot=slots[i];
      let pose=pick.pose,segment={...pose,len:pose.fullLen??pose.len*model.extent};
      if(taken.some(other=>overlaps(other,segment,view))){
        // After two similar marked pens cross, both can rank the continuing
        // shaft first. Retry the missing lane against separate, moving shafts
        // while its last observation still constrains its length and angle.
        if(!slot.ref || chromatic[i] || !slot.pose || !slot.misses || now-slot.lastMeasured>650)continue;
        const full=slot.pose.fullLen??slot.pose.len*model.extent;
        const alternatives=moving.filter(candidate=>candidate.len>full*.73 && candidate.len<full*1.32 &&
          Math.abs(Math.sin(candidate.angle-slot.pose.angle))<.29 &&
          !taken.some(other=>overlaps(other,candidate,view)));
        pose=followMeasurement(view,slot,alternatives,now,model,{marked:true});
        if(!pose || !arrivalEvidence(view,pose,model))continue;
        segment={...pose,len:pose.fullLen};
        if(taken.some(other=>overlaps(other,segment,view)))continue;
      }
      taken.push(segment);
      if(slots[i].origin && Math.hypot(pose.x-slots[i].origin.x,pose.y-slots[i].origin.y)>4 &&
         active.some(c=>overlaps(c,pose,view)))slots[i].unproven=false;
      if(confirm(slots[i],pose,now,nearSeed)){
        if(nearSeed && !slots[i].texture)slots[i].texture=sampleInterior(view,model,pose);
        result[i]=output(view,pose,model.extent,tipEnd);
      }
    }
    for(let i=0;i<2;i++){
      const slot=slots[i];
      if(!enabled[i]||result[i])continue;
      slot.misses++;
      if(slot.ref || (slot.auto && (slot.ink || !slot.unproven)))continue;
      if(slot.auto && slot.pose && now-slot.pose.now<240)continue;
      proposals??=[...colored.filter(c=>c.activity>.20),...active,...colored,...moving];
      let found=usable(proposals,taken);
      if(!found){
        stationary??=staticProposals(view,staticShafts);
        found=usable(stationary,taken);
      }
      if(!found){slot.pending=null;slot.auto=null;slot.pose=null;continue;}
      const {candidate,reference}=found;
      taken.push(candidate);
      if(!confirm(slot,candidate,now,false))continue;
      slot.auto=reference;
      slot.origin={x:candidate.x,y:candidate.y};slot.unproven=candidate.activity<.19;slot.ink=Boolean(candidate.colorShaft);
      const basis=vector(reference,view);
      slot.pose.fullLen=candidate.len;slot.pose.len=basis.len;slot.pose.angle=basis.angle;
      result[i]=output(view,slot.pose,reference.extent,tipEnd);
    }
    view.prev.set(view.lum);view.hasPrev=true;
    return result;
  }
  return {reset,update};
}

// Compare the two sides of a neutral shaft under the current exposure. The
// relative contrasts can agree even when the whole pen becomes much paler.
function markedInkMatches(view,i,chroma){
  const r=view.red[i]-view.green[i],b=view.blue[i]-view.green[i],length=Math.hypot(r,b);
  return length>=Math.max(10,chroma.length*.16) && (r*chroma.r+b*chroma.b)>=length*chroma.length*.88;
}
function markedColoredBodyVisible(view,ref,pose,x,y,polarity,chroma){
  if(ref.extent<1.3)return true;
  const edge=Math.max(2,ref.width*pose.len*1.35),nx=-Math.sin(pose.angle),ny=Math.cos(pose.angle);
  // An occluder can expose a sharp edge halfway down the barrel. Require
  // the marked body's remaining extent before accepting that as its free end.
  // The matcher must measure this material now; its old length is not evidence.
  for(const fraction of [1.08,Math.min(ref.extent*.85,2.05)]){
    const sx=x+pose.dx*fraction,sy=y+pose.dy*fraction;
    if(sx<edge+1 || sy<edge+1 || sx>=view.w-edge-1 || sy>=view.h-edge-1)return false;
    const k=at(view,sx,sy);
    if(!markedInkMatches(view,k,chroma))return false;
    const a=(view.lum[at(view,sx+nx*edge,sy+ny*edge)]-view.lum[k])*polarity;
    const b=(view.lum[at(view,sx-nx*edge,sy-ny*edge)]-view.lum[k])*polarity;
    if(Math.min(a,b)<4)return false;
  }
  return true;
}
function markedTipProfileError(view,ref,pose,base,tipContrast,polarity,chroma=null){
  const ratios=[];
  let asymmetry=0,total=0;
  for(const j of [2,3,4,5,6,7]){
    const sample=pose.samples[j],i=base+sample.i,center=view.lum[i];
    const left=(view.lum[base+sample.left]-center)*polarity;
    const right=(view.lum[base+sample.right]-center)*polarity;
    if(Math.min(left,right)<clamp(ref.contrast*.16,5,16))continue;
    if(chroma){
      // The measured barrel must retain the marked ink. A red/blue/green
      // neighbour cannot inherit the number merely by sharing its silhouette.
      if(!markedInkMatches(view,i,chroma))continue;
    }else if(Math.max(view.red[i],view.green[i],view.blue[i])-Math.min(view.red[i],view.green[i],view.blue[i])>46)continue;
    const [a,b]=ref.lateral[j];
    if(Math.min(a,b)<8)continue;
    const contrast=(left+right)*.5;
    ratios.push(contrast/((a+b)*.5));
    total+=contrast;asymmetry+=Math.min(25,Math.abs(left-right)*.3);
  }
  if(ratios.length<4)return Infinity;
  const scale=median(ratios);
  if(scale<.18 || scale>2.6 || tipContrast<clamp(ref.contrast*scale*.37,5,30))return Infinity;
  const spread=ratios.reduce((sum,value)=>sum+Math.abs(value-scale),0)/ratios.length;
  return asymmetry/ratios.length+28*spread+Math.abs(tipContrast-total/ratios.length)*.13-1.6*ratios.length;
}

// The room overview can reduce a marked pencil to less than one pixel. Read
// its local camera crop, retaining the free-end transition as well as both
// sides. A continuous background line or a missing tip cannot pass on shape alone.
export function createMarkedTipDetail(){
  const state={};
  return function measure(frame,ref,tip,barrel){
    if(!validFrame(frame) || !goodPoint(tip) || !goodPoint(barrel))return null;
    let view=normalizedFrame(state,frame);
    if(!view)return null;
    // Thin colored pens disappear when the room image is reduced to 240 px
    // just as neutral pencils do. Use the marked ink's chromatic contrast in
    // the native crop; luminance alone misses inks as bright as the background.
    // This is a measurement of current pixels, never a predicted drum tip.
    const r=ref.rgb[0]-ref.rgb[1],b=ref.rgb[2]-ref.rgb[1],length=Math.hypot(r,b);
    const chroma=Math.max(...ref.rgb)-Math.min(...ref.rgb)>40 ? {r,b,length} : null;
    const project=rgb=>128+((rgb[0]-rgb[1])*r+(rgb[2]-rgb[1])*b)/(2*length);
    if(chroma){
      const count=view.w*view.h;
      if(state.chroma?.length!==count)state.chroma=new Float32Array(count);
      for(let i=0;i<count;i++)state.chroma[i]=128+
        ((view.red[i]-view.green[i])*r+(view.blue[i]-view.green[i])*b)/(2*length);
      view={...view,lum:state.chroma};
    }
    const cx=tip.x*(view.w-1),cy=tip.y*(view.h-1);
    const dx=barrel.x*(view.w-1)-cx,dy=barrel.y*(view.h-1)-cy,len=Math.hypot(dx,dy);
    if(len<9)return null;
    const angle=Math.atan2(dy,dx),radius=clamp(Math.round(len*.2),5,10);
    const outer=ref.strip[0],inner=ref.strip[2];
    const signedEnd=chroma ? project(outer)-project(inner) :
      ((outer[0]-inner[0])+2*(outer[1]-inner[1])+outer[2]-inner[2])*.25;
    if(Math.abs(signedEnd)<9)return null;
    let best=null;
    const polarity=Math.sign(signedEnd);
    function fitAround(reach){
      for(const turn of [0,-.065,.065,-.14,.14]){
        const pose=penTransform(view,ref,angle+turn,len);
        const ux=pose.dx/len,uy=pose.dy/len;
        const offset=d=>Math.round(ux*d)+Math.round(uy*d)*view.w;
        const farDistance=clamp(len*.09,3,7);
        const near=offset(clamp(len*.05,2,4)),far=offset(farDistance);
        const padX=Math.ceil(Math.abs(ux)*farDistance),padY=Math.ceil(Math.abs(uy)*farDistance);
        const rx=Math.ceil(Math.abs(ux)*reach+Math.abs(uy)*radius),ry=Math.ceil(Math.abs(uy)*reach+Math.abs(ux)*radius);
        const x0=Math.max(pose.minX,Math.round(cx)-rx,padX),x1=Math.min(pose.maxX,Math.round(cx)+rx,view.w-1-padX);
        const y0=Math.max(pose.minY,Math.round(cy)-ry,padY),y1=Math.min(pose.maxY,Math.round(cy)+ry,view.h-1-padY);
        for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
          const lateral=(x-cx)*uy-(y-cy)*ux,along=(x-cx)*ux+(y-cy)*uy;
          if(Math.abs(lateral)>radius || Math.abs(along)>reach || (reach>radius && Math.abs(along)<=radius))continue;
          const k=y*view.w+x;
          const contrast=(view.lum[k-near]+view.lum[k-far]-view.lum[k+near]-view.lum[k+far])*.5*Math.sign(signedEnd);
          if(contrast<clamp(Math.abs(signedEnd)*.15,6,15))continue;
          const error=markedTipProfileError(view,ref,pose,k,contrast,Math.sign(signedEnd),chroma);
          if(!(error<=17))continue;
          if(chroma && !markedColoredBodyVisible(view,ref,pose,x,y,polarity,chroma)){
            // Moving the hand up the grip shortens the visible lower body
            // without hiding the free tip. Keep that currently measured cap
            // only very close to the seed; a new edge farther down the barrel
            // still needs the full remaining body, so covering the tip cannot
            // relocate it. The transition and four ink cross-sections above
            // are required in either case.
            if(Math.hypot(x-cx,y-cy)>clamp(len*.055,2,3))continue;
          }
          // Reject an interior point that resembles a cap under blur: a pencil
          // must not have two material edges continuing beyond its free end.
          let continuation=0;
          const flank=clamp(ref.width*len+2,3,11);
          for(const back of [Math.max(7,len*.16),Math.max(13,len*.29),Math.max(19,len*.4)]){
            const bx=x-ux*back,by=y-uy*back;
            if(bx<flank+2 || by<flank+2 || bx>=view.w-flank-2 || by>=view.h-flank-2)continue;
            for(let side=-Math.ceil(flank);side<=Math.ceil(flank);side+=2){
              const mx=bx-uy*side,my=by+ux*side,m=view.lum[at(view,mx,my)];
              const a=(view.lum[at(view,mx-uy*flank,my+ux*flank)]-m)*polarity;
              const b=(view.lum[at(view,mx+uy*flank,my-ux*flank)]-m)*polarity;
              if(Math.min(a,b)>Math.max(5,.24*contrast)){continuation++;break;}
            }
          }
          if(continuation>=2)continue;
          const score=error+.36*Math.hypot(x-cx,y-cy)+Math.abs(turn)*6-.06*Math.min(contrast,Math.abs(signedEnd));
          if(!best || score<best.score)best={x,y,angle:pose.angle,len,score,confidence:clamp(1-error/38,.55,.97)};
        }
      }
    }
    fitAround(radius);
    if(!best)fitAround(clamp(Math.ceil(len*.91),18,56));
    return best ? output(view,best,ref.extent,'auto') : null;
  };
}
