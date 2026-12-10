// SPDX-License-Identifier: AGPL-3.0-or-later
import {createShaftVision, createMarkedTipDetail, validShaftReference} from "./pen-shaft-vision.33741e00779f7290767c12852936c378bb28a33d.mjs";

// Coordinates refer to the camera image before any CSS mirror. y increases downwards.
// A slower camera can still confirm a saved tip on successive decoded frames.
export const penReacquireGapMs = 650;
const speeds = {soft:0.26, normal:0.42, firm:0.85};
const clamp = (v,lo,hi) => Math.max(lo,Math.min(v,hi));
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const hueDistance = (a,b) => Math.min(Math.abs(a-b),360-Math.abs(a-b));
const validRGB = rgb => Array.isArray(rgb) && rgb.length===3 && rgb.every(c=>Number.isFinite(c)&&c>=0&&c<=255);

function hue(r,g,b,allowShade=false) {
  const hi=Math.max(r,g,b), span=hi-Math.min(r,g,b);
  if (hi<30 || span<(allowShade ? 9 : 22) || span/hi<(allowShade ? .075 : .24)) return null;
  const sector=hi===r ? (g-b)/span : hi===g ? 2+(b-r)/span : 4+(r-g)/span;
  return (sector*60+360)%360;
}

// Broad bands keep a translucent barrel connected as the background and exposure change.
// Calibration also checks that a pale swatch occupies several adjacent pixels.
function shaftColour(r,g,b) {
  const hi=Math.max(r,g,b), span=hi-Math.min(r,g,b);
  if(hi<43 || span<16 || span/hi<.15)return 0;
  const sector=hi===r ? (g-b)/span : hi===g ? 2+(b-r)/span : 4+(r-g)/span;
  const angle=(sector*60+360)%360;
  if(angle<11 || angle>=335)return 4;
  if(angle<49)return 5;
  if(angle<69)return 6;
  if(angle<162)return 7;
  if(angle<204)return 8;
  if(angle<255)return 9;
  return 10;
}

function validFrame(frame) {
  return frame && Number.isSafeInteger(frame.width) && Number.isSafeInteger(frame.height)
    && frame.width>=3 && frame.height>=3 && frame.data?.length>=frame.width*frame.height*4;
}

/** Sample the colour at a physical tip, barrel or band, including a pale translucent barrel. */
export function samplePenColor(frame,x,y) {
  if (!validFrame(frame) || ![x,y].every(v=>Number.isFinite(v)&&v>=0&&v<=1)) return null;
  const {width,height,data}=frame;
  const cx=Math.round(x*(width-1)),cy=Math.round(y*(height-1));
  const offset=(cy*width+cx)*4;
  if(data[offset+3]<128)return null;
  const radius=clamp(Math.round(Math.min(width,height)*.018),2,12);
  // A glossy pen often reflects a white stripe at the exact tap. Look for a
  // small coherent patch nearby without accepting a single compression speck.
  const points=[];
  for(let sy=Math.max(0,cy-radius);sy<=Math.min(height-1,cy+radius);sy++){
    for(let sx=Math.max(0,cx-radius);sx<=Math.min(width-1,cx+radius);sx++){
      const i=(sy*width+sx)*4,h=hue(data[i],data[i+1],data[i+2],true);
      const d2=(sx-cx)**2+(sy-cy)**2;
      if(data[i+3]>=128 && h!==null && d2<=radius*radius)points.push({i,h,d2});
    }
  }
  points.sort((a,b)=>a.d2-b.d2);
  const triedHues=[];
  for(const candidate of points){
    if(candidate.d2>(radius*.85)**2)break;
    if(triedHues.some(h=>hueDistance(h,candidate.h)<=23))continue;
    const cluster=points.filter(p=>hueDistance(candidate.h,p.h)<=23);
    if(cluster.length<Math.max(3,radius))continue;
    triedHues.push(candidate.h);
    const rgb=[0,1,2].map(c=>{
      const values=cluster.map(p=>data[p.i+c]).sort((a,b)=>a-b);
      return values[Math.floor(values.length/2)];
    });
    // A translucent or glossy barrel can show the colour of the background
    // under the finger. Check the adjacent barrel colour if that was a wall.
    if(sampleOnPen(frame,x,y,rgb))return rgb;
  }
  const neutral=[data[offset],data[offset+1],data[offset+2]];
  return hue(...neutral,true)===null && sampleOnPen(frame,x,y,neutral) ? neutral : null;
}

// Check the sampled position against an actual candidate. Sampling a large
// uniform wall can give a perfectly good RGB value but no playable cursor.
function sampleOnPen(frame,x,y,rgb) {
  const detector=new Candidates();
  detector.label(frame,[rgb,null],false);
  return detector.components(false,'auto').some(c=>distanceToShaft({x,y},c)<Math.max(.022,c.minor*.8));
}

// A narrow shaft is often a distinct local ridge even when the whole wall and
// the pen fall in the same hue/luminance band. Save only this small geometric
// description and an RGB swatch. No camera image leaves the frame callback.
export function validPenOutline(model) {
  return model && validRGB(model.rgb) && Number.isInteger(model.channel) && model.channel>=0 && model.channel<=3
    && Number.isFinite(model.radius) && model.radius>=.008 && model.radius<=.085
    && Number.isFinite(model.contrast) && model.contrast>=3 && model.contrast<=40
    && (model.polarity===-1 || model.polarity===1)
    && Number.isFinite(model.length) && model.length>=.035 && model.length<=1.2
    && (!model.direction || (Number.isFinite(model.direction.x) && Number.isFinite(model.direction.y)
      && Math.abs(Math.hypot(model.direction.x,model.direction.y)-1)<.02));
}

export function samplePenOutline(frame,point,barrel=null) {
  const validPoint=p=>p && [p.x,p.y].every(v=>Number.isFinite(v) && v>=0 && v<=1);
  if(!validFrame(frame) || !validPoint(point) || (barrel && !validPoint(barrel)))return null;
  const detector=new Candidates();
  detector.prepareOutline(frame);
  let direction=null,mid=point;
  if(barrel){
    const dx=point.x-barrel.x,dy=point.y-barrel.y,len=Math.hypot(dx,dy);
    if(len<.035 || len>.8)return null;
    direction={x:dx/len,y:dy/len};
    mid={x:(point.x+barrel.x)/2,y:(point.y+barrel.y)/2};
  }
  // With two explicit marks, verify that a dark free end points back through
  // the barrel. It can cross hair or a patterned wall without staying one blob.
  if(barrel){
    const exposed=detector.exposedShafts(frame).find(c=>distance(c,point)<.025 && distanceToShaft(barrel,c)<.024
      && (c.x-c.otherX)*direction.x+(c.y-c.otherY)*direction.y>0);
    if(exposed){
      const rgb=shaftSignature(frame,exposed)[1];
      return {rgb,channel:3,radius:exposed.minor,contrast:12,polarity:-1,
        length:Math.hypot(exposed.x-exposed.otherX,exposed.y-exposed.otherY),direction};
    }
  }
  const at=(x,y)=>4*(clamp(Math.round(y*(frame.height-1)),0,frame.height-1)*frame.width
    +clamp(Math.round(x*(frame.width-1)),0,frame.width-1));
  const unit=Math.min(frame.width,frame.height);
  const seeds=barrel ? [.5,.3,.75].map(f=>({x:point.x+(barrel.x-point.x)*f,y:point.y+(barrel.y-point.y)*f})) : [mid];
  const nearby=.008*unit;
  for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
    seeds.push({x:mid.x+dx*nearby/frame.width,y:mid.y+dy*nearby/frame.height});
  }
  for(const seed of seeds){
    const i=at(seed.x,seed.y);
    if(frame.data[i+3]<128)continue;
    const rgb=[frame.data[i],frame.data[i+1],frame.data[i+2]];
    const value=(offset,channel)=>channel===3 ? (77*frame.data[offset]+150*frame.data[offset+1]+29*frame.data[offset+2])/256 : frame.data[offset+channel];
    // Measure a pair of edges on each side of the shaft. Use the strongest
    // channel and preserve polarity to distinguish two similar grey pens.
    for(const radius of [.017,.032,.057]){
      let signal=0,channel=3;
      const rx=radius*unit/frame.width,ry=radius*unit/frame.height;
      for(const k of [3,0,1,2])for(const [dx,dy] of [[rx,0],[0,ry],[rx*.71,ry*.71],[rx*.71,-ry*.71]]){
        const center=value(i,k),a=center-value(at(seed.x+dx,seed.y+dy),k),b=center-value(at(seed.x-dx,seed.y-dy),k);
        const level=a*b>0 ? Math.sign(a)*Math.min(Math.abs(a),Math.abs(b)) : 0;
        if(Math.abs(level)>Math.abs(signal)){signal=level;channel=k;}
      }
      if(Math.abs(signal)<5)continue;
      const model={rgb,channel,radius,contrast:clamp(Math.round(Math.abs(signal)*.38),3,40),polarity:Math.sign(signal),length:.04,direction};
      const matches=detector.outlines(model,'auto').filter(c=>{
        const length=Math.hypot(c.x-c.otherX,c.y-c.otherY);
        return length>=.045 && distanceToShaft(mid,c)<Math.max(.016,c.minor*.85)
          && (!barrel || (distanceToShaft(point,c)<.035 && distanceToShaft(barrel,c)<.035
             && Math.min(distance(point,c),Math.hypot(point.x-c.otherX,point.y-c.otherY))<.055));
      }).sort((a,b)=>distanceToShaft(mid,a)-distanceToShaft(mid,b));
      if(matches.length){
        const c=matches[0];
        model.length=Math.hypot(c.x-c.otherX,c.y-c.otherY);
        return model;
      }
    }
  }
  return null;
}

// Reuse the detection buffers. At most 256×256 pixels are processed per video frame.
class Candidates {
  constructor() {this.width=0;}
  buffers(frame) {
    const ratio=Math.min(1,256/Math.max(frame.width,frame.height));
    const w=Math.max(3,Math.round(frame.width*ratio)),h=Math.max(3,Math.round(frame.height*ratio));
    if(this.width===w && this.height===h)return;
    this.width=w;this.height=h;
    this.mask=new Uint8Array(w*h);this.colourMask=new Uint8Array(w*h);this.saturated=new Uint8Array(w*h);this.warm=new Uint8Array(w*h);this.grey=new Uint8Array(w*h);
    this.faintMotion=new Uint8Array(w*h);this.motion=new Uint8Array(w*h);this.hasHistory=false;this.hasOutlineHistory=false;
    this.integral=new Uint32Array((w+1)*(h+1));this.queue=new Int32Array(w*h);
  }
  prepareOutline(frame) {
    this.buffers(frame);
    const {width:w,height:h}=this,n=w*h;
    this.faintMotion.fill(0);
    if(this.outlineRGB?.length!==n*4)this.outlineRGB=new Uint8Array(n*4);
    const rgba=this.outlineRGB,src=frame.data;
    let movingArea=0;
    for(let y=0;y<h;y++){
      const row=Math.floor((y+.5)*frame.height/h)*frame.width;
      for(let x=0;x<w;x++){
        const offset=4*(row+Math.floor((x+.5)*frame.width/w)),i=y*w+x,p=i*4;
        const r=src[offset],g=src[offset+1],b=src[offset+2];
        const light=(77*r+150*g+29*b)>>8;
        this.faintMotion[i]=this.hasOutlineHistory && Math.abs(light-rgba[p+3])>=5 ? 1 : 0;
        movingArea+=this.faintMotion[i];
        rgba[p]=r;rgba[p+1]=g;rgba[p+2]=b;rgba[p+3]=light;
        this.warm[i]=r>45 && r>g*1.09 && g>b*1.03 && r-b>14 ? 1 : 0;
      }
    }
    if(movingArea>n*.45)this.faintMotion.fill(0);
    this.hasOutlineHistory=true;
  }
  outlines(model,tipEnd) {
    const {width:w,height:h,outlineRGB:rgb,mask}=this;
    const radius=Math.max(2,Math.round(model.radius*Math.min(w,h))),diag=Math.max(1,Math.round(radius*.71));
    const offsets=[4*radius,4*w*radius,4*(w+1)*diag,4*(w-1)*diag];
    const [r,g,b]=model.rgb,channel=model.channel,cut=model.contrast;
    mask.fill(0);
    // Require two edges of like polarity across the barrel. A wall or a single
    // boundary cannot produce the ridge even when it matches the sample RGB.
    for(let y=radius;y<h-radius;y++)for(let x=radius;x<w-radius;x++){
      const i=y*w+x,p=i*4;
      if(Math.abs(rgb[p]-r)+Math.abs(rgb[p+1]-g)+Math.abs(rgb[p+2]-b)>150)continue;
      const q=p+channel,value=rgb[q];
      for(const offset of offsets){
        const left=value-rgb[q-offset],right=value-rgb[q+offset];
        if(left*model.polarity>=cut && right*model.polarity>=cut){mask[i]=1;break;}
      }
    }
    this.neutralMask=0;
    const out=this.components(false,tipEnd,false,false,true).filter(c=>{
      const length=Math.hypot(c.otherX-c.x,c.otherY-c.y);
      return c.shaft && length>=Math.max(.035,model.length*.45) && (model.length<=.04 || length<model.length*2.2)
        && c.minor<=model.radius*2.2;
    });
    if(tipEnd==='auto' && model.direction)for(const c of out){
      if((c.x-c.otherX)*model.direction.x+(c.y-c.otherY)*model.direction.y<0){
        [c.x,c.otherX]=[c.otherX,c.x];[c.y,c.otherY]=[c.otherY,c.y];c.upper=!c.upper;
      }
    }
    return out;
  }
  // Trace a dark barrel from an exposed end. A metal clip, a hand behind the pen,
  // or a reflection can divide the barrel into several colour components. Test
  // its two flanks along an axis instead of requiring one connected colour.
  exposedShafts(frame,hints=null) {
    this.buffers(frame);
    const {width:w,height:h}=this,unit=Math.min(w,h);
    if(this.rayWidth!==w || this.rayHeight!==h){
      this.rayWidth=w;this.rayHeight=h;
      this.rayGrey=new Uint8Array(w*h);this.lumaBins=new Uint32Array(256);
      this.rays=[];
      const scale=unit/180;
      for(let degrees=0;degrees<360;degrees+=7.5){
        const angle=degrees*Math.PI/180,dx=Math.cos(angle),dy=Math.sin(angle);
        if(Math.abs(dy)<.50)continue; // flatter pens remain on the component detector
        const offset=(along,across=0)=>Math.round(scale*(along*dx-across*dy))+w*Math.round(scale*(along*dy+across*dx));
        for(const radius of [3,5,7]){
          const stations=[3,6,9,12,15,18,22,26,30,34,38,42,46,50];
          this.rays.push({dx,dy,radius,bucket:Math.round(degrees/45)%8,
            before:[offset(-2),offset(-4,-radius),offset(-4,radius),offset(-6)],
            start:[offset(1),offset(2),offset(3)],sides:[offset(2,-radius),offset(2,radius)],
            shoulders:[offset(-1,-radius*.82),offset(-1,radius*.82),offset(-2,-radius*1.3),offset(-2,radius*1.3)],
            stations:stations.map(s=>({length:s*scale,at:offset(s),left:offset(s,-radius),right:offset(s,radius)}))
          });
        }
      }
    }
    const lum=this.rayGrey,src=frame.data,bins=this.lumaBins;
    bins.fill(0);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const p=4*(Math.floor((y+.5)*frame.height/h)*frame.width+Math.floor((x+.5)*frame.width/w));
      const value=(77*src[p]+150*src[p+1]+29*src[p+2])>>8;
      lum[y*w+x]=value;bins[value]++;
    }
    // Keep contrast thresholds consistent across the camera's exposure changes.
    // The bright-room percentile is robust to a single lamp or specular highlight.
    let bright=0,count=0;
    while(bright<255 && count+bins[bright]<lum.length*.90)count+=bins[bright++];
    const gain=clamp(217/Math.max(1,bright),.8,1.5);
    if(Math.abs(gain-1)>.025)for(let i=0;i<lum.length;i++)lum[i]=Math.min(255,Math.round(lum[i]*gain));
    const margin=Math.ceil(unit*.06),step=Math.max(1,Math.round(unit/90));
    const directions=Array.from({length:8},(_,i)=>{
      const a=i*Math.PI/4;
      const along=Math.round(step*Math.cos(a))+w*Math.round(step*Math.sin(a));
      const cross=Math.round(step*Math.sin(a))-w*Math.round(step*Math.cos(a));
      return {along,cross,seeds:[]};
    });
    // Once both tips are established, follow their current and predicted
    // positions. A missed observation reopens the wide search on the next frame.
    const windows=hints?.map(([last,next])=>({
      left:Math.max(margin,Math.floor((Math.min(last.x,next.x)-.11)*w)),
      right:Math.min(w-margin,Math.ceil((Math.max(last.x,next.x)+.11)*w)),
      top:Math.max(margin,Math.floor((Math.min(last.y,next.y)-.17)*h)),
      bottom:Math.min(h-margin,Math.ceil((Math.max(last.y,next.y)+.17)*h))
    })) || [{left:margin,right:w-margin,top:margin,bottom:h-margin}];
    for(const box of windows)for(let y=box.top;y<box.bottom;y++)for(let x=box.left;x<box.right;x++){
      const p=y*w+x,a=lum[p-step],b=lum[p+step],c=lum[p-step*w],d=lum[p+step*w];
      if(Math.min(a,b,c,d)>=115 || Math.max(a,b,c,d)-Math.min(a,b,c,d)<=13)continue;
      for(const {along,cross,seeds} of directions){
        const back=lum[p-along],front=lum[p+along];
        if(back-front>6 && Math.abs(lum[p-2*along-cross]-lum[p-2*along+cross])<26)seeds.push(p);
      }
    }
    const found=[];
    for(const ray of this.rays){
      const {dx,dy,start,before,shoulders,sides}=ray;
      for(const p of directions[ray.bucket].seeds){
        const a=lum[p+before[0]],b=lum[p+before[1]],c=lum[p+before[2]],d=lum[p+before[3]];
        const background=Math.min(a,b,c,d),spread=Math.max(a,b,c,d)-background;
        if(spread>=9)continue;
        const ink=(lum[p+start[0]]+lum[p+start[1]]+lum[p+start[2]])/3,contrast=background-ink;
        if(contrast<=13 || ink>=110 || Math.min(lum[p+sides[0]],lum[p+sides[1]])-ink<=8 ||
            shoulders.some(i=>lum[p+i]<background-12))continue;
        const x=p%w,y=(p-x)/w;
        let support=0,ridge=0,side=0,variation=0,low=255,high=0,best=0,extent=0;
        for(let i=0;i<ray.stations.length;i++){
          const s=ray.stations[i],xx=x+s.length*dx,yy=y+s.length*dy;
          if(xx<margin || xx>=w-margin || yy<margin || yy>=h-margin)break;
          const value=lum[p+s.at],left=lum[p+s.left]-value,right=lum[p+s.right]-value;
          const weak=Math.min(left,right),strong=Math.max(left,right),n=i+1;
          support+=.5*Number(weak>9)+.5*Number(strong>16 && weak>=-28);
          ridge+=clamp(weak,-10,48);side+=clamp(strong,-10,64);variation+=Math.abs(value-ink);
          if(value<145 && weak>4 && strong>16){low=Math.min(low,value);high=Math.max(high,value);}
          // A uniform strip may be a blind or trim. The ordinary motion detector
          // can still acquire it when it moves. This path looks for mixed material.
          if((i!==6 && i!==8 && i!==10 && i!==13) || support/n<=.66 || high-low<16)continue;
          const score=Math.sqrt(s.length*180/unit)*(support/n)*(5+Math.min(ridge/n,40)*.12+Math.min(side/n,50)*.11)
            +Math.min(contrast,80)*.13-variation/n*.14-spread*.15;
          if(score>best){best=score;extent=s.length;}
        }
        if(best<58)continue;
        found.push({x:(x+.5)/w,y:(y+.5)/h,otherX:(x+extent*dx+.5)/w,otherY:(y+extent*dy+.5)/h,
          upper:dy>0,minor:ray.radius/180,shaft:true,band:0,group:3,confidence:.96,activity:0,strength:best});
      }
    }
    const distinct=[];
    for(const c of found.sort((a,b)=>b.strength-a.strength)){
      if(distinct.some(other=>distance(c,other)<.035 || (distanceToShaft(c,other)<.045 && distanceToShaft(other,c)<.085)
        || (distanceToShaft(c,other)<.035 && distanceToShaft({x:c.otherX,y:c.otherY},other)<.09)
        || sameShaft(c,other) || sameShaft(other,c)))continue;
      distinct.push(c);
      if(distinct.length===8)break;
    }
    return distinct;
  }
  faintShafts(tipEnd) {
    const {grey,mask,width:w,height:h}=this;
    const r=Math.max(2,Math.round(Math.min(w,h)*.028));
    mask.fill(0);
    // Motion distinguishes a low-contrast shaft from the room's static trim.
    // Keep ridges of opposite brightness in separate connected components.
    const vertical=w*r;
    for(let y=r;y<h-r;y++)for(let x=r;x<w-r;x++){
      const i=y*w+x,center=grey[i];
      for(let axis=0;axis<2;axis++){
        const offset=axis ? vertical : r;
        const left=center-grey[i-offset],right=center-grey[i+offset];
        const level=Math.min(Math.abs(left),Math.abs(right));
        if(left*right>0 && level>=5 && level<=30){mask[i]=left>0 ? 1 : 2;break;}
      }
    }
    this.neutralMask=0;
    return this.components(false,tipEnd,false,false,true).filter(c=>c.shaft && c.minor<=.065
      && Math.hypot(c.x-c.otherX,c.y-c.otherY)>=.085).map(c=>({...c,group:3,band:0,outline:true}));
  }
  gripCoverage(x,y,ux,uy,thickness) {
    const width=this.width,height=this.height;
    const reach=clamp(thickness,3,Math.min(width,height)*.075);
    let warm=0,total=0;
    for(const along of [.7,1.4,2.2]) for(const across of [-1.3,-.65,0,.65,1.3]) {
      const px=Math.round(x+(ux*along-uy*across)*reach),py=Math.round(y+(uy*along+ux*across)*reach);
      if(px<0 || py<0 || px>=width || py>=height)continue;
      total++;warm+=this.warm[py*width+px];
    }
    return total?warm/total:0;
  }
  label(frame,profiles,shape) {
    this.buffers(frame);
    const {width:w,height:h,grey,mask,integral}=this,{data}=frame,stride=w+1;
    const targets=profiles.map(rgb=>validRGB(rgb)?hue(...rgb,true):null);
    // Nearby swatches describe the same class. A single component cannot become two pens.
    const neutral=profiles.map((rgb,i)=>validRGB(rgb) && targets[i]===null
      ? (77*rgb[0]+150*rgb[1]+29*rgb[2])/256 : null);
    this.neutralMask=(neutral[0]===null ? 0 : 1) | (neutral[1]===null ? 0 : 2);
    const sharedGrey=neutral.every(n=>n!==null) && Math.abs(neutral[0]-neutral[1])<28;
    const shared=targets.every(v=>v!==null) && hueDistance(...targets)<36;
    let movingArea=0;
    for(let y=0;y<h;y++){
      const sy=Math.min(frame.height-1,Math.floor((y+.5)*frame.height/h));
      let rowSum=0;
      for(let x=0;x<w;x++){
        const i=y*w+x,sx=Math.min(frame.width-1,Math.floor((x+.5)*frame.width/w));
        const p=(sy*frame.width+sx)*4,r=data[p],g=data[p+1],b=data[p+2];mask[i]=0;
        this.warm[i]=r>45 && r>g*1.09 && g>b*1.03 && r-b>14 ? 1 : 0;
        // A saved color identifies material, not the physical object. Keep
        // arrival evidence in color mode too, so a missing pen cannot hand its
        // number to a same-colored object that has been in the room all along.
        const luminance=(77*r+150*g+29*b)>>8;
        const change=this.hasHistory ? Math.abs(luminance-grey[i]) : 0;
        this.motion[i]=change>=20 ? 1 : 0;this.faintMotion[i]=change>=5 ? 1 : 0;movingArea+=this.faintMotion[i];
        grey[i]=luminance;
        if(shape) {
          this.colourMask[i]=data[p+3]>=128?shaftColour(r,g,b):0;
          const peak=Math.max(r,g,b),chroma=peak-Math.min(r,g,b);
          this.saturated[i]=chroma>35 && chroma>peak*.45 ? 1 : 0;
          rowSum+=grey[i];integral[(y+1)*stride+x+1]=integral[y*stride+x+1]+rowSum;
          if(data[p+3]>=128 && grey[i]<160 && Math.max(r,g,b)-Math.min(r,g,b)<65)mask[i]=3;
        } else if(data[p+3]>=128) {
          const h=hue(r,g,b,true);
          if(h===null) {
            if(this.neutralMask) {
              const light=(77*r+150*g+29*b)/256;
              const first=neutral[0]===null?Infinity:Math.abs(light-neutral[0]);
              const second=neutral[1]===null?Infinity:Math.abs(light-neutral[1]);
              if(Math.min(first,second)<=32)mask[i]=sharedGrey?3:first<=second?1:2;
            }
            continue;
          }
          const d0=targets[0]===null?Infinity:hueDistance(h,targets[0]);
          const d1=targets[1]===null?Infinity:hueDistance(h,targets[1]);
          if(Math.min(d0,d1)<=29)mask[i]=shared?3:d0<=d1?1:2;
        }
      }
    }
    this.hasHistory=true;
    if(movingArea>mask.length*.45){this.motion.fill(0);this.faintMotion.fill(0);}
    if(!shape)return;
    // Exposure changes across the frame must not turn room edges into moving pens.
    // A shaft must be darker than a neighbourhood wider than the shaft itself.
    const radius=Math.max(4,Math.round(Math.min(w,h)*.052));
    for(let y=0;y<h;y++){
      const top=Math.max(0,y-radius)*stride,bottom=Math.min(h,y+radius+1)*stride;
      for(let x=0;x<w;x++){
        const i=y*w+x;if(!mask[i])continue;
        const l=Math.max(0,x-radius),r=Math.min(w,x+radius+1);
        const sum=integral[bottom+r]-integral[top+r]-integral[bottom+l]+integral[top+l];
        if(sum/(r-l)/((bottom-top)/stride)-grey[i]<25)mask[i]=0;
      }
    }
  }
  components(shape,tipEnd,colourShaft=false,autoColors=false,outline=false,limit=14) {
    const {width:w,height:h,queue}=this,unit=Math.min(w,h);
    const mask=colourShaft ? this.colourMask : this.mask;
    const out=[];
    for(let seed=0;seed<mask.length;seed++){
      const group=mask[seed];if(!group)continue;
      let head=0,size=1,sx=0,sy=0,sxx=0,syy=0,sxy=0,movingPixels=0,saturatedPixels=0;
      queue[0]=seed;mask[seed]=0;
      while(head<size){
        const i=queue[head++],x=i%w,y=(i-x)/w;
        sx+=x;sy+=y;sxx+=x*x;syy+=y*y;sxy+=x*y;
        if(autoColors)saturatedPixels+=this.saturated[i];
        if(outline)movingPixels+=this.faintMotion[i];
        else movingPixels+=this.motion[i];
        for(let ny=Math.max(0,y-1);ny<=Math.min(h-1,y+1);ny++){
          for(let nx=Math.max(0,x-1);nx<=Math.min(w-1,x+1);nx++){
            const next=ny*w+nx;
            if(mask[next]===group){mask[next]=0;queue[size++]=next;}
          }
        }
      }
      const minArea=Math.max(shape ? 8 : 4,unit*unit*(shape ? .0004 : .00016));
      const maxArea=w*h*(shape ? .044 : .032);
      if(size<minArea || size>maxArea)continue;
      const cx=sx/size,cy=sy/size,xx=sxx/size-cx*cx,yy=syy/size-cy*cy,xy=sxy/size-cx*cy;
      const spread=Math.hypot(xx-yy,2*xy);
      const major=Math.sqrt(Math.max(0,(xx+yy+spread)/2)*12);
      const minor=Math.max(1,Math.sqrt(Math.max(0,(xx+yy-spread)/2)*12));
      const aspect=major/minor,shaft=aspect>=3.2;
      if(!shape && !autoColors && (group & ~this.neutralMask)===0 && (!shaft || major<unit*.095))continue;
      if(shape && (!shaft || major<unit*.105 || minor>unit*.092))continue;
      // Coloured kit edges and folds can be long, thin lines. A barrel occupies
      // a two-dimensional strip around its axis, even when only partly visible.
      if(colourShaft && shaft && (minor<Math.max(1.6,unit*.009) || size<major*minor*.48))continue;
      if(autoColors && (shaft ? major<unit*.105 || minor>unit*.092 : major>unit*.12 || size<major*minor*.5))continue;
      if(!shape && !outline && shaft && minor<1.3)continue;
      if(!shape && !shaft && (major>unit*.21 || size<.33*major*minor))continue;
      if(major>unit*.9)continue;
      let tipX=cx,tipY=cy,otherX=cx,otherY=cy,upper=null;
      if(shaft){
        const angle=Math.atan2(2*xy,xx-yy)/2;
        // The end facing away from the grip can point either up or down.
        if(shape && !colourShaft && Math.abs(Math.sin(angle))<.25)continue;
        const sign=angle<0?-1:1,ux=Math.cos(angle)*sign,uy=Math.sin(angle)*sign;
        let top=Infinity,bottom=-Infinity;
        for(let j=0;j<size;j++){
          const i=queue[j],x=i%w,y=(i-x)/w,d=(x-cx)*ux+(y-cy)*uy;
          top=Math.min(top,d);bottom=Math.max(bottom,d);
        }
        let tx=0,ty=0,tn=0,bx=0,by=0,bn=0;
        const band=Math.max(1,major*.055);
        for(let j=0;j<size;j++){
          const i=queue[j],x=i%w,y=(i-x)/w,d=(x-cx)*ux+(y-cy)*uy;
          if(d<=top+band){tx+=x;ty+=y;tn++;}
          if(d>=bottom-band){bx+=x;by+=y;bn++;}
        }
        tx/=tn;ty/=tn;bx/=bn;by/=bn;
        // With no directional cue, keep the original tip-down convention.
        // An upright barrel usually ends at a hand below it. Compare the warm
        // colour around each end, outside the shape itself. Explicit end choice
        // also works with gloves, unusual lighting or a bare background.
        upper=tipEnd==='upper' || (tipEnd==='auto' &&
          this.gripCoverage(bx,by,ux,uy,minor)-this.gripCoverage(tx,ty,-ux,-uy,minor)>.20);
        tipX=upper?tx:bx;tipY=upper?ty:by;otherX=upper?bx:tx;otherY=upper?by:ty;
      }
      const confidence=shaft?clamp(.52+aspect*.032,.54,.96):clamp(.50+size/(unit*.75),.55,.95);
      const activity=Math.min(1,movingPixels/size*4);
      out.push({group:colourShaft?3:group,x:(tipX+.5)/w,y:(tipY+.5)/h,confidence,activity,colourShaft,shaft,saturated:saturatedPixels>size*.5,
        otherX:(otherX+.5)/w,otherY:(otherY+.5)/h,minor:minor/unit,band:colourShaft?group:0,upper});
    }
    return out.sort((a,b)=>(Number(b.shaft)-Number(a.shaft))*.3+b.confidence+b.activity*.5-a.confidence-a.activity*.5).slice(0,limit);
  }
}

// Keep a short greyscale description of a confirmed exposed tip and the first
// part of its barrel. Comparing measured pixels lets a fast stroke cross hair
// or a hand even while one of its two flanks blends into the new background.
function rememberTip(frame,c) {
  const {width:w,height:h,data}=frame,unit=Math.min(w,h);
  const dx=(c.otherX-c.x)*w,dy=(c.otherY-c.y)*h,length=Math.hypot(dx,dy);
  if(!length)return null;
  const ux=dx/length,uy=dy/length,x=Math.floor(c.x*w),y=Math.floor(c.y*h),points=[];
  for(const along of [-2,0,2,4,7,10,14,18,22]){
    for(const cross of [-1,0,1]){
      const sx=Math.round((along*ux-cross*uy)*unit/180),sy=Math.round((along*uy+cross*ux)*unit/180);
      if(x+sx<0 || x+sx>=w || y+sy<0 || y+sy>=h)return null;
      const i=4*((y+sy)*w+x+sx);
      points.push({offset:4*(sy*w+sx),value:(77*data[i]+150*data[i+1]+29*data[i+2])>>8});
    }
  }
  const values=points.map(p=>p.value);
  if(Math.max(...values)-Math.min(...values)<20)return null;
  return {points,w,h,tip:c};
}

function followTip(frame,template,prior,next) {
  const {w,h,tip,points}=template,{data}=frame;
  if(frame.width!==w || frame.height!==h)return null;
  const margin=Math.ceil(.14*Math.min(w,h));
  const x0=Math.max(margin,Math.floor(Math.min(prior.x,next.x)*w-w*.075)),x1=Math.min(w-margin,Math.ceil(Math.max(prior.x,next.x)*w+w*.075));
  const y0=Math.max(margin,Math.floor(Math.min(prior.y,next.y)*h-h*.13)),y1=Math.min(h-margin,Math.ceil(Math.max(prior.y,next.y)*h+h*.13));
  let best=Infinity,match=null;
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
    const base=4*(y*w+x);let sum=0;
    for(const p of points){
      const i=base+p.offset,luma=(77*data[i]+150*data[i+1]+29*data[i+2])>>8;
      sum+=Math.min(45,Math.abs(luma-p.value));
      if(sum>points.length*12)break;
    }
    const nx=(x+.5)/w,ny=(y+.5)/h,cost=sum/points.length+8*Math.hypot(nx-next.x,ny-next.y);
    if(cost>=12 || cost>=best)continue;
    best=cost;match={...tip,x:nx,y:ny,otherX:nx+tip.otherX-tip.x,otherY:ny+tip.otherY-tip.y};
  }
  return match;
}

function selectPenEnd(c,choice) {
  if(choice==='auto' || (choice==='upper')===c.upper)return c;
  return {...c,x:c.otherX,y:c.otherY,otherX:c.x,otherY:c.y,upper:!c.upper};
}

function sameShaft(a,b) {
  const dx=b.otherX-b.x,dy=b.otherY-b.y,len=Math.hypot(dx,dy);
  if(!len)return false;
  function onAxis(x,y){
    const fraction=((x-b.x)*dx+(y-b.y)*dy)/(len*len);
    return fraction>=-.12 && fraction<=1.12 &&
      Math.abs((x-b.x)*dy-(y-b.y)*dx)/len<Math.max(.012,b.minor*.7);
  }
  return onAxis(a.x,a.y) && onAxis(a.otherX,a.otherY);
}

function track() {
  return {point:null,shaftEnd:null,upper:null,band:0,time:-Infinity,born:null,moved:false,guided:false,vx:0,vy:0,missed:false,strokeStart:null,history:[],lastHit:-Infinity,deepest:null};
}
function predicted(track,now) {
  const t=clamp((now-track.time)/1000,0,.09);
  return {x:track.point.x+t*track.vx,y:track.point.y+t*track.vy};
}

// Keep the chosen end of a held shaft across frames. Flickering light near a hand
// must not jump the cursor an entire pen length and synthesize a downward strike.
function trackedEnd(candidate,track) {
  if(track.upper===null || candidate.upper===null || track.upper===candidate.upper)return candidate;
  return {...candidate,x:candidate.otherX,y:candidate.otherY,otherX:candidate.x,otherY:candidate.y,upper:track.upper};
}

function distanceToShaft(point,candidate) {
  const dx=candidate.otherX-candidate.x,dy=candidate.otherY-candidate.y;
  const lengthSquared=dx*dx+dy*dy;
  const fraction=lengthSquared ? clamp(((point.x-candidate.x)*dx+(point.y-candidate.y)*dy)/lengthSquared,0,1) : 0;
  return Math.hypot(point.x-candidate.x-fraction*dx,point.y-candidate.y-fraction*dy);
}

// A cap and its dark barrel can be separate components. The cap centre may
// extend several pixels beyond the detected barrel. Look along its axis and
// near either end, keeping a neighbouring, parallel pen outside that width.
function capOnShaft(cap,shaft) {
  if(!cap.saturated || cap.shaft || !shaft.shaft)return false;
  const dx=shaft.x-shaft.otherX,dy=shaft.y-shaft.otherY;
  const length=Math.hypot(dx,dy);
  if(!length)return false;
  const x=cap.x-shaft.otherX,y=cap.y-shaft.otherY;
  const along=(x*dx+y*dy)/length,across=Math.abs(x*dy-y*dx)/length;
  const endMargin=Math.min(.07,.018+cap.minor);
  return Math.min(Math.abs(along),Math.abs(length-along))<=endMargin &&
    across<=Math.min(.034,.004+(cap.minor+shaft.minor)*.45);
}

function choose(candidates,tracks,now,anchors) {
  const predictions=tracks.map(t=>t.point?predicted(t,now):null);
  const scores=tracks.map((t,id)=>candidates.map(c=>{
    if(!(c.group&(1<<id)))return -Infinity;
    // If both lanes see one shaft, its saved outline or close-up keeps the
    // number assigned by the player. A second matching shaft is still free.
    const guideBonus=(c.guide & (1<<id)) ? 3 : 0;
    if(!t.point) {
      const fromTap=anchors[id]?distanceToShaft(anchors[id],c):0;
      return 1+guideBonus+c.confidence*.20+c.activity*.5+(c.colourShaft ? .20 : 0)-Math.min(1,fromTap*5)
        +(id===0 ? .006 : 0)+(id===0 ? 1-c.x : c.x)*.002;
    }
    if(t.band && c.band && Math.min(Math.abs(t.band-c.band),7-Math.abs(t.band-c.band))>1)return -Infinity;
    c=trackedEnd(c,t);
    const elapsed=(now-t.time)/1000,d=distance(predictions[id],c);
    // Let an established pen rest, but require newly observed material before
    // relocating its identity. Proximity to an extrapolated path alone is not
    // evidence that an unmoving room object is the missing stick.
    if(distance(t.point,c)>.065 && c.activity<.10 && !c.guide)return -Infinity;
    // A stroke reverses near its apex. Prediction decides ambiguous identities;
    // distance from the last observed tip also admits a physically close reversal.
    const sameColor=c.group!==3 || (c.band && c.band===t.band);
    const reach=.095+Math.min(elapsed,.13)*(sameColor ? 6.5 : 3.8);
    if(Math.min(d,distance(t.point,c))>reach)return -Infinity;
    return 2.5+guideBonus-d*4+c.confidence*.15;
  }));
  // Never guess which indistinguishable pen remained in a merged blob. Preserve
  // both predicted identities for a short occlusion; reappearances must arm again.
  const usable=candidates.map(()=>true);
  if(tracks.every(t=>t.point) && distance(predictions[0],predictions[1])<.19){
    const nearby=candidates.map((c,i)=>({c,i})).filter(({c})=>c.group===3 && predictions.some(p=>distance(p,c)<.18));
    if(nearby.length===1 && predictions.every(p=>distance(p,nearby[0].c)<.13))usable[nearby[0].i]=false;
  }
  let best=-Infinity,pair=[-1,-1];
  for(let a=-1;a<candidates.length;a++){
    if(a>=0&&!usable[a])continue;
    for(let b=-1;b<candidates.length;b++){
      if(b>=0&&(!usable[b]||a===b))continue;
      const score=(a<0?0:scores[0][a])+(b<0?0:scores[1][b]);
      if(score>best){best=score;pair=[a,b];}
    }
  }
  return pair;
}

function validZone(zone) {
  return zone && zone.id!=null && Number.isFinite(zone.x) && Number.isFinite(zone.y) &&
    Number.isFinite(zone.width) && Number.isFinite(zone.height) && zone.width>0 && zone.height>0;
}

// Both the aiming light and the stroke detector use the unmirrored camera tip.
// Exact footprints win. Just outside a head, leave a generous side margin,
// but keep the midpoint of a real gap between two heads neutral.
export function penStrikeTarget(point,zones) {
  if(!point || !Number.isFinite(point.x) || !Number.isFinite(point.y))return null;
  let inside=null,centerDistance=Infinity,near=null,best=Infinity,second=Infinity;
  for(const zone of zones){
    if(!validZone(zone))continue;
    const dx=Math.max(zone.x-point.x,0,point.x-zone.x-zone.width);
    const dy=Math.max(zone.y-point.y,0,point.y-zone.y-zone.height);
    if(!dx && !dy){
      const d=((point.x-zone.x)/zone.width-.5)**2+((point.y-zone.y)/zone.height-.5)**2;
      if(d<centerDistance){centerDistance=d;inside=zone.id;}
    }else {
      const marginX=clamp(zone.width*.26,.026,.07);
    const rim=clamp(zone.height*.18,.018,.044);
    const marginY=point.y<zone.y && Number.isFinite(zone.aimAbove) ? Math.max(rim,zone.aimAbove) : rim;
      if((dx/marginX)**2+(dy/marginY)**2>1)continue;
      const d=Math.hypot(dx,dy);
      if(d<best){second=best;best=d;near=zone.id;}
      else second=Math.min(second,d);
    }
  }
  return inside ?? (second-best>.012 ? near : null);
}

function resetStroke(t) {
  t.strokeStart=null;
  t.nearExit=null;
  t.deepest=null;
  t.resting=null;
  t.liftedAt=-Infinity;
  t.history.length=0;
}

function heldAtContact(anchor,p,shaft){
  if(!anchor)return false;
  if(!shaft || !anchor.shaft)return Math.abs(p.y-anchor.y)<=.004 && Math.abs(p.x-anchor.x)<=.008;
  // A close-up can move a few pixels along a thin cap at rest. Allow this
  // only while the independent wide fit holds both ends of that same shaft.
  const old=anchor.shaft;
  return Math.abs(p.y-anchor.y)<=.014 && Math.abs(p.x-anchor.x)<=.012 &&
    Math.abs(shaft.y-old.y)<=.0068 && Math.abs(shaft.x-old.x)<=.008 &&
    Math.abs(shaft.otherY-old.otherY)<=.010 && Math.abs(shaft.otherX-old.otherX)<=.010;
}

function strike(t,p,now,zones,minSpeed,shaft=null,hasDetail=false) {
  const prior=t.point,elapsed=now-t.time;
  if(!prior || t.missed || elapsed<=0 || elapsed>180 || !zones.length){
    resetStroke(t);
    t.strokeStart=p;
    t.history.push({point:p,time:now,shaft});
    return null;
  }
  const history=t.history;
  // Fit speed to observed travel over a short window. A single pixel on a
  // high-frame-rate webcam must not turn hand tremor into a loud hit.
  while(history.length>1 && now-history[0].time>110)history.shift();
  history.push({point:p,time:now,shaft});
  const travel=.019+minSpeed*.014;
  // A compact wrist stroke needs a shorter lift than a swept rim crossing.
  // Treat a measured lift and its ensuing fall as separate phases per pen.
  const compactTravel=.009+minSpeed*.0075;
  const rebound=.0075+minSpeed*.007;
  if(history.some(s=>s.point.y-p.y>=rebound && s.point.y-p.y>Math.abs(s.point.x-p.x)*.95))t.liftedAt=now;
  if(t.deepest!==null){
    t.deepest=Math.max(t.deepest,p.y);
    if(t.deepest-p.y<rebound){
      // A player can reposition, pause, and begin another downstroke at that
      // height. Require a stationary interval so a slow descent or the brief
      // bottom of an ordinary beat cannot rearm the same gesture.
      const guide=hasDetail ? shaft : null;
      if(!heldAtContact(t.resting,p,guide))t.resting={x:p.x,y:p.y,shaft:guide,since:now};
      if(now-t.resting.since<230)return null;
    }
    t.resting=null;
    t.deepest=null;
    t.strokeStart=p;
    history.splice(0,history.length-1);
    return null;
  }
  // Near the outgoing edge of a positioned drum, an in-place tap and a
  // pass toward a lower drum can have exactly the same first sample.
  // Resolve just those taps on a stop/reversal or a short dwell.
  if(t.nearExit){
    const pending=t.nearExit;
    if(p.y>pending.bottom || penStrikeTarget(p,zones)!==pending.zoneId)t.nearExit=null;
    else if(p.y<=prior.y+.004 || now-pending.time>=95){
      t.nearExit=null;
      t.lastHit=pending.time;
      t.deepest=Math.max(prior.y,p.y);
      if(t.deepest-p.y>=rebound){t.deepest=null;t.strokeStart=p;history.splice(0,history.length-1);}
      return {zoneId:pending.zoneId,velocity:pending.velocity};
    }else return null;
  }
  // A fresh downbeat can start inside the same head after a lift, or from
  // rest after moving sideways into position. It need not cross a box edge.
  const dy=p.y-prior.y;
  if(!t.strokeStart || dy<-.002 || Math.abs(p.x-prior.x)>Math.abs(dy)*2+.012)t.strokeStart=p;
  if(Math.abs(dy)<.002 && history.length>1 && now-history[0].time>=65 &&
      history.every(s=>Math.abs(p.y-s.point.y)<.004))t.strokeStart=p;
  const drop=p.y-t.strokeStart.y;
  if(dy<=0 || drop<compactTravel || now-t.lastHit<45)return null;
  let speed=0,compactSpeed=0;
  for(const s of history){
    const fall=p.y-s.point.y,side=Math.abs(p.x-s.point.x);
    if(fall>=Math.min(travel,.017) && fall>=side*.45){
      speed=Math.max(speed,1000*fall/(now-s.time));
    }
    if(fall>=compactTravel*.70 && side<=fall*.65+.0015){
      compactSpeed=Math.max(compactSpeed,1000*fall/(now-s.time));
    }
  }
  if(drop<travel || speed<minSpeed){
    if(compactSpeed<minSpeed*.38 || Math.abs(p.x-t.strokeStart.x)>drop*.65+.0015)return null;
    const target=penStrikeTarget(p,zones);
    if(target===null || target!==penStrikeTarget(t.strokeStart,zones))return null;
    const head=zones.find(zone=>zone?.id===target);
    if(t.strokeStart.y<head.y && p.y>=head.y)return null;
    // A moving grey barrel can make a native close-up pick a slightly
    // different cap pixel during sideways travel. Its independently fitted
    // shaft should also show the fall, without swinging sideways about a
    // stationary playing tip.
    const start=history.find(s=>s.point===t.strokeStart)??history[0];
    if(shaft && start.shaft){
      const guideFall=shaft.y-start.shaft.y;
      const guideSide=Math.abs(shaft.x-start.shaft.x);
      const farSide=Math.abs(shaft.otherX-start.shaft.otherX);
      if(guideFall<compactTravel*.70 || guideSide>drop*.78+.003 ||
         farSide>Math.max(.017,drop*1.05))return null;
    }
    // The first small tap needs measured movement towards the contact.
    // For repeats the preceding lift already confirms a reversal.
    if(now-t.liftedAt>170){
      let falling=0,quiet=history.length>=3;
      for(let i=0;i<history.length-1;i++){
        const sample=history[i];
        if(sample.time>=start.time && history[i+1].point.y-sample.point.y>=.0025)falling++;
        if(distance(sample.point,t.strokeStart)>.004)quiet=false;
      }
      if(falling<2 && !quiet)return null;
    }
    speed=compactSpeed;
  }

  // Sweep the last measured segment so a quick stroke can cross a whole
  // drum between frames. Only the first intersected rim sounds.
  let first=Infinity,id=null;
  for(const zone of zones){
    if(!validZone(zone) || prior.y>=zone.y || p.y<zone.y)continue;
    const fraction=(zone.y-prior.y)/dy;
    const x=prior.x+fraction*(p.x-prior.x);
    if(x<zone.x || x>zone.x+zone.width || fraction>=first)continue;
    first=fraction;id=zone.id;
  }
  const velocity=clamp(.22+.30*speed,.25,1);
  if(id===null){
    const target=penStrikeTarget(p,zones);
    if(target===null)return null;
    const head=zones.find(zone=>zone?.id===target);
    const startedBeside=t.strokeStart.y>=head.y && t.strokeStart.y<=head.y+head.height;
    if(!startedBeside && target!==penStrikeTarget(t.strokeStart,zones))return null;
    const bottom=head.y+head.height;
    if(p.y>bottom)return null;
    if(head.height<1 && bottom-p.y<Math.min(head.height*.35,.01+speed*.075)){
      t.nearExit={zoneId:target,velocity,bottom,time:now};
      return null;
    }
    id=target;
  }
  t.lastHit=now;
  t.deepest=p.y;
  return {zoneId:id,velocity};
}

// Work in source-camera coordinates even when the preview is mirrored. A
// close-up can retain a two-pixel tip which disappears in the full-room image.
function penWindow(width,height,cx,cy) {
  return {x:clamp(cx-width/2,0,1-width),y:clamp(cy-height/2,0,1-height),width,height};
}

export function cropPenPixels(frame,box) {
  const sx=Math.floor(box.x*frame.width),sy=Math.floor(box.y*frame.height);
  const sw=Math.min(frame.width-sx,Math.max(1,Math.round(box.width*frame.width)));
  const sh=Math.min(frame.height-sy,Math.max(1,Math.round(box.height*frame.height)));
  const data=new Uint8ClampedArray(sw*sh*4);
  for(let row=0;row<sh;row++){
    const from=((sy+row)*frame.width+sx)*4;
    data.set(frame.data.subarray(from,from+sw*4),row*sw*4);
  }
  return {data,width:sw,height:sh};
}

function inWindow(p,box){return {x:(p.x-box.x)/box.width,y:(p.y-box.y)/box.height};}
function inScene(c,box){
  return {...c,x:box.x+c.x*box.width,y:box.y+c.y*box.height,
    otherX:box.x+c.otherX*box.width,otherY:box.y+c.otherY*box.height,minor:c.minor*Math.min(box.width,box.height)};
}
function searchPenWindow(detector,pixels,ref,tipEnd) {
  if(ref.outline){
    detector.prepareOutline(pixels);
    return detector.outlines(ref.outline,tipEnd);
  }
  detector.label(pixels,[ref.rgb,null],false);
  return detector.components(false,tipEnd,false,false,false,48);
}

// Sample the interior of the observed shaft at four stations. This compact colour
// signature distinguishes similar background edges without retaining the picture.
function shaftSignature(frame,c) {
  const {width,height,data}=frame;
  return [.12,.30,.52,.73].map(f=>{
    const x=clamp(Math.floor((c.x+(c.otherX-c.x)*f)*width),0,width-1);
    const y=clamp(Math.floor((c.y+(c.otherY-c.y)*f)*height),0,height-1);
    const i=(y*width+x)*4;return [data[i],data[i+1],data[i+2]];
  });
}
function appearanceCost(a,b) {
  const delta=a.map((channel,i)=>channel-b[i]);
  const light=(delta[0]+delta[1]+delta[2])/3;
  return Math.max(...delta.map(v=>Math.abs(v-light)))+.45*Math.abs(light);
}
function validSignature(value){return Array.isArray(value) && value.length===4 && value.every(validRGB);}
function matchAppearance(pixels,local,ref) {
  const measured=shaftSignature(pixels,local);
  const compare=reverse=>measured.map((v,i)=>appearanceCost(v,ref.signature?.[reverse ? 3-i : i] ?? ref.rgb))
    .sort((a,b)=>a-b)[2];
  return Math.min(compare(false),compare(true));
}

// A global hint never goes directly to the strike detector. Recheck it in a
// source-resolution window, then confirm that same physical target on a second
// decoded frame. In the absence of a wide-view hint, overlapping tiles cover
// the whole camera, including stationary pens that moved during calibration.
class FocusSearch {
  constructor(){this.reset();}
  reset(){this.tile=0;this.wide=0;this.next=0;this.pending=null;}
  relocate(ref,whole,now,inspect,occupied){
    if(this.pending){
      const seed=this.pending;this.pending=null;
      const nearby=inspect(seed.box,true).filter(c=>!occupied(c) && distance(c,seed.point)<.075)
        .sort((a,b)=>distance(a,seed.point)-distance(b,seed.point));
      if(nearby.length && now-seed.time<=penReacquireGapMs)return nearby[0];
    }
    if(now<this.next)return null;
    this.next=now+34;
    const boxes=[];
    if(whole.length){
      const c=whole[this.wide++%whole.length];
      boxes.push(penWindow(ref.width,ref.height,(c.x+c.otherX)/2,(c.y+c.otherY)/2));
    }
    const nx=1+Math.ceil((1-ref.width)/(ref.width*.64)),ny=1+Math.ceil((1-ref.height)/(ref.height*.64));
    const i=this.tile++%(nx*ny);
    boxes.push({x:(1-ref.width)*(i%nx)/Math.max(1,nx-1),y:(1-ref.height)*Math.floor(i/nx)/Math.max(1,ny-1),width:ref.width,height:ref.height});
    for(const box of boxes){
      const found=inspect(box,true).filter(c=>!occupied(c)).sort((a,b)=>a.cost-b.cost);
      if(!found.length)continue;
      // Equally plausible separate objects in the same region are ambiguous.
      if(found.length>1 && found[1].cost-found[0].cost<3 && distance(found[0],found[1])>.09)continue;
      this.pending={point:found[0],box,time:now};break;
    }
    return null;
  }
}
export function validPenFocus(ref) {
  const unit=n=>Number.isFinite(n) && n>=0 && n<=1;
  return Boolean(ref && validRGB(ref.rgb) && (!ref.outline || validPenOutline(ref.outline))
    && (!ref.alternate || validPenOutline(ref.alternate)) && (!ref.signature || validSignature(ref.signature))
    && [ref.width,ref.height].every(n=>unit(n) && n>=.12)
    && unit(ref.tip?.x) && unit(ref.tip?.y) && Number.isFinite(ref.dx) && Math.abs(ref.dx)<=ref.width
    && Number.isFinite(ref.dy) && Math.abs(ref.dy)<=ref.height && unit(ref.length) && ref.length>=0
    && [null,true,false].includes(ref.upper));
}
export function samplePenFocus(frame,point,barrel=null) {
  const validPoint=p=>p && [p.x,p.y].every(n=>Number.isFinite(n) && n>=0 && n<=1);
  if(!validFrame(frame) || !validPoint(point) || (barrel && (!validPoint(barrel) || distance(point,barrel)<.025)))return null;
  const detector=new Candidates(),mid=barrel ? {x:(point.x+barrel.x)/2,y:(point.y+barrel.y)/2} : point;
  const span=barrel ? Math.hypot((barrel.x-point.x)*frame.width,(barrel.y-point.y)*frame.height) : 0;
  for(const fraction of [.31,.48,.70]){
    const side=Math.max(Math.min(frame.width,frame.height)*fraction,2.6*span);
    const box=penWindow(clamp(side/frame.width,.12,.94),clamp(side/frame.height,.12,.94),mid.x,mid.y);
    const pixels=cropPenPixels(frame,box),picked=inWindow(point,box),shaft=barrel && inWindow(barrel,box);
    const swatch=shaft ? {x:(picked.x+shaft.x)/2,y:(picked.y+shaft.y)/2} : picked;
    const rgb=samplePenColor(pixels,swatch.x,swatch.y);
    const outline=rgb ? null : samplePenOutline(pixels,picked,shaft);
    if(!rgb && !outline)continue;
    const ref={rgb:rgb || outline.rgb,outline};
    const nearby=searchPenWindow(detector,pixels,ref,'auto').filter(c=>distanceToShaft(picked,c)<.066
      && (!shaft || (c.shaft && distanceToShaft(shaft,c)<.066)))
      .sort((a,b)=>distanceToShaft(swatch,a)-distanceToShaft(swatch,b));
    if(!nearby.length)continue;
    const c=inScene(nearby[0],box);
    const reverse=barrel && distance(point,c)>Math.hypot(point.x-c.otherX,point.y-c.otherY);
    const tip=reverse ? {x:c.otherX,y:c.otherY} : {x:c.x,y:c.y};
    const alternate=rgb && shaft ? samplePenOutline(pixels,picked,shaft) : null;
    const local=nearby[0];
    const signature=shaftSignature(pixels,reverse ? {...local,x:local.otherX,y:local.otherY,otherX:local.x,otherY:local.y} : local);
    const result={...ref,alternate,signature,width:box.width,height:box.height,tip,dx:box.x+box.width/2-tip.x,dy:box.y+box.height/2-tip.y,
      length:Math.hypot(c.x-c.otherX,c.y-c.otherY),upper:barrel && c.upper!==null ? (reverse ? !c.upper : c.upper) : null};
    if(validPenFocus(result))return result;
  }
  return null;
}

// Revisit overlapping windows while the wide view has no lock. Per-window
// history means an unmoving blind or shelf cannot acquire a slot during the sweep.
function discoverThinPen(detector,pixels,box,tipEnd) {
  detector.label(pixels,[null,null],true);
  const shafts=[...detector.components(true,tipEnd),...detector.components(true,tipEnd,true),...detector.faintShafts(tipEnd)];
  for(const c of shafts){
    if(!c.shaft || c.activity<.26 || c.minor*Math.min(box.width,box.height)>.018)continue;
    if([c.x,c.y,c.otherX,c.otherY].some(n=>n<.025 || n>.975))continue;
    const mid={x:(c.x+c.otherX)/2,y:(c.y+c.otherY)/2};
    const rgb=samplePenColor(pixels,mid.x,mid.y),outline=rgb ? null : samplePenOutline(pixels,mid);
    if(!rgb && !outline)continue;
    const tip=inScene(c,box);
    return {rgb:rgb || outline.rgb,outline,width:box.width,height:box.height,tip,
      dx:box.x+box.width/2-tip.x,dy:box.y+box.height/2-tip.y,
      length:Math.hypot(tip.x-tip.otherX,tip.y-tip.otherY),upper:c.upper};
  }
  return null;
}

/** One detector per camera stream. Input uses the ImageData shape without a DOM dependency. */
export function createPenTracker(options={}) {
  let mode='shape',tipEnd='auto',colors=[null,null],outlines=[null,null],minSpeed=speeds.normal;
  const shaftVision=createShaftVision();
  let shaftRefs=[null,null];
  let detailHistory=[null,null],partialShafts=[null,null];
  const detailMatchers=[createMarkedTipDetail(),createMarkedTipDetail()];
  const closeDetectors=[new Candidates(),new Candidates()],searchers=[new FocusSearch(),new FocusSearch()];
  let focusRefs=[null,null],regions=[null,null],foundAt=[null,null];
  let autoRefs=[null,null],tiles=[],tileIndex=0,nextSweep=0;
  let tipTemplates=[null,null];
  let tracks,lastTime,lastPens,frameWidth,frameHeight;
  let anchors=[null,null];
  const detector=new Candidates();
  function reset(){
    shaftVision.reset();detailHistory=[null,null];partialShafts=[null,null];
    tipTemplates=[null,null];
    searchers.forEach(search=>search.reset());autoRefs=[null,null];tiles=[];tileIndex=0;nextSweep=0;
    foundAt=[null,null];regions=[null,null];anchors=[null,null];tracks=[track(),track()];lastTime=-Infinity;lastPens=[null,null];
    frameWidth=0;frameHeight=0;detector.hasHistory=false;detector.hasOutlineHistory=false;
  }
  function configure(input={}) {
    if(['shaft','shape','color'].includes(input.mode))mode=input.mode;
    if(Array.isArray(input.shaftRefs))shaftRefs=[0,1].map(id=>validShaftReference(input.shaftRefs[id]) ? input.shaftRefs[id] : null);
    if(['auto','upper','lower'].includes(input.tipEnd))tipEnd=input.tipEnd;
    if(Array.isArray(input.colors))colors=[0,1].map(i=>validRGB(input.colors[i])?[...input.colors[i]]:null);
    if(Array.isArray(input.outlines))outlines=[0,1].map(i=>validPenOutline(input.outlines[i]) ? input.outlines[i] : null);
    if(Array.isArray(input.focusRefs))focusRefs=[0,1].map(i=>validPenFocus(input.focusRefs[i]) ? input.focusRefs[i] : null);
    if(Object.hasOwn(speeds,input.sensitivity))minSpeed=speeds[input.sensitivity];
    reset();
  }
  function markedTipDetail(id,wide,frame,now,readArea) {
    const ref=shaftRefs[id],last=detailHistory[id];
    if(!readArea || !ref || wide?.estimated || tipEnd!=='auto')return null;
    const baseLength=Math.hypot((ref.barrel.x-ref.tip.x)*frame.width,(ref.barrel.y-ref.tip.y)*frame.height);
    if(ref.width*baseLength>3.5)return null;
    if(last && now-last.time>210 && !wide)return null;
    const previous=last && now-last.time<=210 ? last : null;
    let seed=previous || wide || ref.tip;
    const axis=previous || (wide && !wide.estimated ? wide : null);
    let dx=ref.barrel.x-ref.tip.x,dy=ref.barrel.y-ref.tip.y;
    if(axis){
      const span=Math.hypot((axis.otherX-axis.x)*frame.width,(axis.otherY-axis.y)*frame.height);
      if(span<1)return null;
      dx=(axis.otherX-axis.x)*baseLength/span;dy=(axis.otherY-axis.y)*baseLength/span;
    }
    if(previous && wide){
      // A quick sideways transfer can carry the shaft out of the native
      // tip search. The wide fit can locate its line even when the cap
      // temporarily matches halfway along the barrel. Transport the old
      // tip across that line, then measure its actual end in this frame.
      const nx=-dy*frame.height/baseLength,ny=dx*frame.width/baseLength;
      const across=(wide.x-previous.x)*frame.width*nx+(wide.y-previous.y)*frame.height*ny;
      if(Math.abs(across)>Math.max(2.8,baseLength*.10) && Math.abs(across)<baseLength*1.35){
        seed={x:previous.x+across*nx/frame.width,y:previous.y+across*ny/frame.height};
      }
    }
    const barrel={x:seed.x+dx,y:seed.y+dy};
    const box=penWindow(clamp(Math.abs(dx)+.18,.20,.58),clamp(Math.abs(dy)+.19,.20,.58),
      seed.x+dx*.45,seed.y+dy*.45);
    const pixels=readArea(box);
    if(!validFrame(pixels) || Math.min(pixels.width/(box.width*frame.width),pixels.height/(box.height*frame.height))<1.4)return null;
    const point=detailMatchers[id](pixels,ref,inWindow(seed,box),inWindow(barrel,box));
    if(!point)return null;
    return {x:box.x+point.x*box.width,y:box.y+point.y*box.height,
      otherX:box.x+point.otherX*box.width,otherY:box.y+point.otherY*box.height,confidence:point.confidence};
  }
  function update(frame,now,zones=[],readArea=null) {
    if(!validFrame(frame)||!Number.isFinite(now)){reset();return {pens:[null,null],hits:[]};}
    if(Number.isFinite(lastTime)){
      const elapsed=now-lastTime;
      if(elapsed<0 || elapsed>penReacquireGapMs || frame.width!==frameWidth || frame.height!==frameHeight)reset();
      else if(elapsed>180){
        // Distant frames cannot prove a drum crossing. Keep the camera search
        // position and its pending appearance check, but disarm both sticks.
        anchors=lastPens.map((pen,i)=>pen ?? anchors[i]);
        tracks=[track(),track()];
      }
    }
    if(now===lastTime)return {pens:lastPens,hits:[]};
    lastTime=now;frameWidth=frame.width;frameHeight=frame.height;
    for(let i=0;i<2;i++)if(now-tracks[i].time>320){
      // Retain visual identity during loss while discarding its motion and
      // strike state. Clearing the whole track let static decor acquire the
      // freed number a third of a second after the actual pen disappeared.
      tracks[i].vx=0;tracks[i].vy=0;tracks[i].missed=true;resetStroke(tracks[i]);
    }
    if(mode==='shaft'){
      const wide=shaftVision.update(frame,now,{references:shaftRefs,enabled:[true,true],tipEnd,staticShafts:()=>detector.exposedShafts(frame)});
      const details=wide.map((observation,id)=>markedTipDetail(id,observation,frame,now,readArea));
      const observations=wide.map((observation,id)=>{
        const detail=details[id],other=details[1-id] || wide[1-id];
        if(!detail || (other && distance(detail,other)<.033))return observation;
        const ink=shaftRefs[id]?.rgb;
        if(observation?.tipMeasured && ink && Math.max(...ink)-Math.min(...ink)>40){
          // A complete colored wide measurement already locates the ink's end.
          // Refine its pixel rounding, but never replace that end with an
          // attractive cap-like patch farther down the same barrel. A faint
          // neutral cap can disappear from the wide image during motion; its
          // detailed crop still remains authoritative.
          const error=Math.hypot((detail.x-observation.x)*frame.width,(detail.y-observation.y)*frame.height);
          if(error>2.2)return observation;
        }
        return detail;
      });
      const hits=[],estimates=[null,null];
      lastPens=observations.map((observation,id)=>{
        const state=tracks[id];
        // After the tip is covered, a sharp occluder edge can look like a
        // cap in a detailed crop. A point partway along the last visible
        // shaft must not become a downstroke when the genuine tip returns.
        if(observation?.estimated)partialShafts[id]={...observation,time:now};
        const partial=partialShafts[id];
        if(partial && now-partial.time>210)partialShafts[id]=null;
        if(partialShafts[id] && observation && !observation.estimated){
          const dx=(partial.otherX-partial.x)*frame.width,dy=(partial.otherY-partial.y)*frame.height;
          const len=Math.hypot(dx,dy),x=(observation.x-partial.x)*frame.width,y=(observation.y-partial.y)*frame.height;
          const along=(x*dx+y*dy)/Math.max(1,len),across=Math.abs(x*dy-y*dx)/Math.max(1,len);
          if(along>Math.max(3,len*.13) && along<len*1.2 && across<Math.max(3,len*.12))observation=null;
          else partialShafts[id]=null;
        }
        if(!observation || observation.estimated){
          if(observation)estimates[id]={id,x:observation.x,y:observation.y};
          state.missed=true;resetStroke(state);
          return null;
        }
        if(shaftRefs[id])detailHistory[id]={...observation,time:now};
        const {x,y,confidence}=observation;
        const point={id,x,y,confidence};
        // A marked shaft may first reappear partway along its barrel after
        // a camera stall. Establish a fresh measured baseline on the next
        // frame, so correcting that first endpoint cannot produce a beat.
        const acquiring=Boolean(shaftRefs[id]) && now-state.time>180;
        if(acquiring)resetStroke(state);
        else {
          const hit=strike(state,point,now,Array.isArray(zones) ? zones : [],minSpeed,wide[id],observation===details[id]);
          if(hit)hits.push({pen:id,...hit});
        }
        state.point=point;state.time=now;state.missed=acquiring;
        return point;
      });
      return {pens:lastPens,hits,estimates};
    }
    // In Automatic, a marked outline or close-up identifies that particular pen.
    // Free slots still use shape and motion, including when a bare shaft loses
    // the colour of its cap. Two marked pens need only the sampled detector.
    const guidedMask=(outlines[0] || focusRefs[0] ? 1 : 0) | (outlines[1] || focusRefs[1] ? 2 : 0);
    const shape=mode==='shape' && guidedMask!==3;
    const useOutlines=outlines.some(Boolean);
    const autoColors=mode==='color' && !colors.some(Boolean) && !guidedMask;
    detector.label(frame,useOutlines ? colors.map((rgb,i)=>outlines[i] ? null : rgb) : colors,shape || autoColors);
    let candidates=detector.components(shape || autoColors,tipEnd);
    const roomShaftCount=candidates.length;
    if(autoColors) {
      const shafts=candidates;
      const coloured=detector.components(false,tipEnd,true,true);
      // A brightly coloured cap can be tracked before calibration. In a busy
      // room require it to touch a shaft, move, or continue an established track.
      candidates=coloured.filter(c=>c.shaft || coloured.length<=2 || (c.saturated && (c.activity>.32 ||
        shafts.some(s=>Math.min(distance(c,s),Math.hypot(c.x-s.otherX,c.y-s.otherY))<.033))) ||
        tracks.some(t=>t.point && t.band===c.band && distance(t.point,c)<.035));
    }
    if(shape) {
      const coloured=detector.components(true,tipEnd,true);
      // A reflection or a dark groove in a coloured shaft produces a second
      // narrow component inside it. Suppress duplicate views of one pen.
      candidates=candidates.filter(c=>!coloured.some(s=>sameShaft(c,s)));
      candidates=[...coloured,...candidates];
    }
    // A door frame or a narrow music stand can resemble a stationary pen. Let
    // newly moving shafts acquire uncalibrated slots occupied by objects that
    // have never moved. A player-selected pen may rest while the other returns.
    if(shape && candidates.some(c=>c.activity>.45 && tracks.every(t=>!t.point || distance(t.point,c)>.05))){
      for(let i=0;i<2;i++){
        const t=tracks[i];
        if(t.point && !t.moved && !t.guided && now-t.born>=220 &&
            candidates.some(c=>c.activity<.10 && distance(t.point,c)<.025))tracks[i]=track();
      }
    }
    // In a busy room more than two straight background edges can resemble
    // pens. A distinct coloured shaft or a moving dark shaft can acquire a
    // slot. A previously confirmed pen can hold still without dropping out.
    const complexRoom=(shape || autoColors) && (roomShaftCount>2 || candidates.length>2);
    if(shape && candidates.length>2) candidates=candidates.filter(c=>c.colourShaft || c.activity>.24 ||
      tracks.some(t=>t.point && t.moved && distance(t.point,trackedEnd(c,t))<.06));
    if((shape || autoColors) && candidates.length<2){
      const extra=detector.faintShafts(tipEnd).filter(c=>
        (c.activity>.25 || tracks.some(t=>t.outline && t.point && distance(t.point,trackedEnd(c,t))<.065))
        && !candidates.some(other=>sameShaft(c,other) || sameShaft(other,c)
          || (!other.shaft && distanceToShaft(other,c)<.035)));
      candidates.push(...extra);
    }
    // A long reflective pen can span several disconnected colour regions. Scan
    // for its exposed tip when the wide view is cluttered or a dark shaft was
    // explicitly marked. Uncomplicated colour-cap performances keep their path.
    const darkGuides=[0,1].map(id=>{
      const ref=focusRefs[id];
      // A dark green or purple pen can have a clear hue even when it is too
      // narrow for the wide view. Its close-up already has an outline fallback.
      if(ref && !ref.outline && hue(...ref.rgb)!==null)return false;
      const model=outlines[id] || ref?.outline || ref?.alternate;
      const rgb=model?.rgb || ref?.rgb;
      return rgb && Math.max(...rgb)<145 && (!model || model.polarity<0 || model.direction);
    });
    const rayHints=tracks.every(t=>t.ray && t.point && !t.missed) ? tracks.map(t=>[t.point,predicted(t,now)]) : null;
    const traced=(complexRoom || darkGuides.some(Boolean)) ? detector.exposedShafts(frame,rayHints) : [];
    if(complexRoom && traced.length){
      const colors=candidates.filter(c=>c.colourShaft && (c.band===4 || c.band>=7) && c.minor>.013);
      const dark=traced.filter(ray=>!colors.some(c=>distanceToShaft(c,ray)<.045 || distanceToShaft(ray,c)<.045));
      const other=candidates.filter(c=>!colors.includes(c) && (c.activity>.25 || c.saturated) &&
        !traced.some(ray=>distanceToShaft(c,ray)<.065 || distanceToShaft(ray,c)<.065));
      candidates=[...colors,...dark.map(c=>selectPenEnd(c,tipEnd)),...other];
    }
    if(complexRoom)candidates=candidates.filter(c=>{
      // A clipped, nearly horizontal band along the frame boundary is common
      // on clothing and furniture. It has no free end visible to acquire.
      const atBorder=[c.x,c.y,c.otherX,c.otherY].some(n=>n<.014 || n>.986);
      return !c.shaft || !atBorder || Math.abs(c.y-c.otherY)>Math.abs(c.x-c.otherX)*.24;
    });
    const roomCandidates=shape ? candidates : [];
    if(shape && guidedMask)candidates=candidates.map(c=>({...c,group:c.group & ~guidedMask})).filter(c=>c.group);
    if(useOutlines){
      detector.prepareOutline(frame);
      for(const [id,model] of outlines.entries()){
        if(!model)continue;
        for(const c of detector.outlines(model,tipEnd)){
          const same=candidates.find(existing=>sameShaft(c,existing) || sameShaft(existing,c));
          if(same && shape)Object.assign(same,c,{group:same.group | (1<<id),guide:1<<id});
          else if(same)same.group|=1<<id;
          else candidates.push({...c,group:1<<id,guide:shape ? 1<<id : 0});
        }
      }
    }
    if(readArea && (shape || autoColors) && candidates.length<2 && now>=nextSweep){
      const slot=autoRefs.findIndex((ref,id)=>!ref && !(guidedMask & (1<<id)) && (!tracks[id].point || tracks[id].missed));
      if(slot>=0){
        const index=tileIndex++%6,x=[.19,.50,.81][index%3],y=index<3 ? .31 : .69;
        const box=penWindow(.38,.62,x,y);
        const scanner=tiles[index]??=new Candidates();
        const ref=discoverThinPen(scanner,readArea(box),box,tipEnd);
        if(ref && !candidates.some(c=>distanceToShaft(ref.tip,c)<.035 || capOnShaft(c,ref.tip)) && !autoRefs.some(other=>other && distance(other.tip,ref.tip)<.045)){
          autoRefs[slot]=ref;foundAt[slot]=ref.tip;
        }
        nextSweep=now+48;
      }
    }
    const searchRefs=focusRefs.map((ref,id)=>ref || autoRefs[id]);
    if(searchRefs.some(Boolean)){
      for(const [id,ref] of searchRefs.entries()){
        if(!ref)continue;
        const bit=1<<id,useFocus=Boolean(focusRefs[id]);
        const whole=shape && useFocus ? roomCandidates : useFocus ? candidates.filter(c=>c.group&bit) : [];
        if(useFocus)candidates=candidates.map(c=>({...c,group:c.group&~bit})).filter(c=>c.group);
        const t=tracks[id],last=foundAt[id] || ref.tip;
        const cx=t.point && !t.missed ? predicted(t,now) : last;
        const box=penWindow(ref.width,ref.height,cx.x+ref.dx,cx.y+ref.dy);
        regions[id]=box;
        const end=tipEnd==='auto' && ref.upper!==null ? (ref.upper?'upper':'lower') : tipEnd;
        const inspect=(window,remote)=>{
          const pixels=readArea ? readArea(window) : cropPenPixels(frame,window);
          const matches=[];
          function assess(candidates){
            for(const local of candidates){
              if(local.x<.012 || local.x>.988 || local.y<.012 || local.y>.988)continue;
              const c=inScene(local,window),len=Math.hypot(c.x-c.otherX,c.y-c.otherY);
              if(!remote && !t.point && distance(c,last)>.55*Math.max(window.width,window.height))continue;
              if(ref.length>.02 ? len<ref.length*(remote ? .32 : .28) || len>ref.length*1.95 : c.shaft)continue;
              const cost=matchAppearance(pixels,local,ref);
              if(useFocus && cost>(remote ? 33 : 53))continue;
              matches.push({...c,cost:cost+12*Math.abs(Math.log((len+.01)/(ref.length+.01)))});
            }
          }
          const scanner=closeDetectors[id];
          assess(searchPenWindow(scanner,pixels,ref,end));
          // A clean colour-and-length match already measures this shaft. Reserve the
          // second pixel pass for faded, partially covered or otherwise uncertain pens.
          const locked=t.point && !t.missed && !remote;
          if(ref.alternate && !(locked && matches.some(c=>c.cost<=20))){
            scanner.prepareOutline(pixels);
            assess(scanner.outlines(ref.alternate,end).filter(local=>{
              const c=inScene(local,window);
              return !matches.some(other=>sameShaft(c,other) || sameShaft(other,c));
            }));
          }
          return matches;
        };
        let seen=inspect(box,false);
        if(useFocus && seen.length){
          // The closest edge to the old tap need not be the pen. Compare its
          // measured appearance with every other local candidate before any
          // proximity-based assignment. A weak first lock keeps searching.
          const best=Math.min(...seen.map(c=>c.cost));
          const ceiling=Math.min(best+10,(t.point && !t.missed) ? 55 : 34);
          seen=seen.filter(c=>c.cost<=ceiling);
        }
        if(useFocus && !seen.length){
          const occupied=c=>{
            const other=tracks[1-id];
            // A free lane can notice a moved pen before its saved close-up
            // confirms it. Only another calibrated lane can claim that object.
            return (!shape || (guidedMask & (1<<(1-id)))) && other.point && !other.missed && distance(other.point,c)<.032;
          };
          const confirmed=searchers[id].relocate(ref,whole,now,inspect,occupied);
          if(confirmed){
            tracks[id]=track();anchors[id]=confirmed;foundAt[id]=confirmed;
            seen=[confirmed];
          }
        } else if(seen.length)searchers[id].pending=null;
        for(const c of seen){
          const same=candidates.find(other=>sameShaft(c,other) || sameShaft(other,c)
            || (!c.shaft && !other.shaft && distance(c,other)<.015));
          if(same && shape && useFocus)Object.assign(same,c,{group:same.group | bit,guide:bit});
          else if(same){
            if(!(shape && !useFocus && same.guide))same.group|=bit;
          }else candidates.push({...c,group:bit,guide:shape && useFocus ? bit : 0});
        }
      }
    }
    for(let id=0;id<2;id++){
      if(!darkGuides[id]){
        const t=tracks[id],template=tipTemplates[id];
        if(!template || !t.point || !t.ray)continue;
        const matched=followTip(frame,template,t.point,predicted(t,now));
        if(matched){
          const bit=1<<id;
          candidates=candidates.filter(c=>!sameShaft(c,matched) && !sameShaft(matched,c))
            .map(c=>({...c,group:c.group & ~bit})).filter(c=>c.group);
          candidates.push({...matched,group:bit});
        }
        continue;
      }
      const ref=focusRefs[id],model=outlines[id] || ref?.outline || ref?.alternate;
      const prior=tracks[id].point || anchors[id] || ref?.tip || tipTemplates[id]?.tip;
      // Without a recent position, leave global reacquisition to its two-frame
      // confirmation. A remembered swatch alone can also match decor.
      if(!prior)continue;
      const bit=1<<id,expected=model?.rgb || ref.rgb;
      // Reject a jump to an unrelated fragment even if it has the saved
      // highlight colour. A subsequent local observation may resume immediately.
      const t=tracks[id];
      const projected=t.point ? predicted(t,now) : prior;
      const reach=t.point ? .09+Math.min(.09,(now-t.time)/1000)*1.1 : .16;
      const near=c=>Math.min(distance(c,prior),distance(c,projected))<reach;
      if(model?.direction && !ref){
        candidates=candidates.map(c=>{
          if(!(c.group&bit))return c;
          const dx=c.x-c.otherX,dy=c.y-c.otherY,length=Math.hypot(dx,dy);
          const aligned=length && Math.abs(dx*model.direction.x+dy*model.direction.y)/length>.42;
          return near(c) && aligned ? c : {...c,group:c.group & ~bit};
        }).filter(c=>c.group);
      }
      let match=traced.filter(c=>near(c) &&
        (!model?.direction || (c.x-c.otherX)*model.direction.x+(c.y-c.otherY)*model.direction.y>0) &&
        appearanceCost(shaftSignature(frame,c)[1],expected)<39)
        .sort((a,b)=>distance(a,prior)-distance(b,prior))[0];
      const template=tipTemplates[id];
      if(template){
        const observed=followTip(frame,template,prior,projected);
        if(observed && (!match || distance(match,observed)>.035))match=observed;
        if(!observed && !match && t.ray)candidates=candidates.map(c=>({...c,group:c.group & ~bit})).filter(c=>c.group);
      }
      if(match && !template)tipTemplates[id]=rememberTip(frame,match);
      if(!match)continue;
      candidates=candidates.filter(c=>c!==match && !sameShaft(c,match) && !sameShaft(match,c))
        .map(c=>({...c,group:c.group & ~bit})).filter(c=>c.group);
      candidates.push({...selectPenEnd(match,tipEnd),group:bit,guide:bit});
    }
    if(autoColors){
      const caps=candidates.filter(c=>c.saturated && !c.shaft);
      candidates=candidates.filter(c=>!c.shaft || !caps.some(cap=>capOnShaft(cap,c)));
    }
    const picks=choose(candidates,tracks,now,anchors);
    const pens=[null,null],hits=[];
    for(let id=0;id<2;id++){
      const t=tracks[id],c=candidates[picks[id]];
      if(!c && autoRefs[id] && now-(autoRefs[id].seen??now)>480){autoRefs[id]=null;regions[id]=null;foundAt[id]=null;}
      if(autoRefs[id])autoRefs[id].seen=c ? now : (autoRefs[id].seen??now);
      if(!c){t.missed=true;resetStroke(t);continue;}
      t.guided ||= Boolean(anchors[id] || colors[id] || outlines[id] || focusRefs[id]);
      anchors[id]=null;
      const endpoint=trackedEnd(c,t);
      const point={id,x:endpoint.x,y:endpoint.y,confidence:endpoint.confidence};
      if(searchRefs[id])foundAt[id]=point;
      // When a cap disappears, classic tracking can see a longer shaft without
      // either physical end moving. A large change in projected shaft length
      // with a stationary far end and unchanged direction is not a downbeat.
      const far=endpoint.upper!=null ? {x:endpoint.otherX,y:endpoint.otherY} : null;
      if(far && t.shaftEnd && t.point && distance(far,t.shaftEnd)<.008){
        const oldX=t.point.x-t.shaftEnd.x,oldY=t.point.y-t.shaftEnd.y;
        const newX=point.x-far.x,newY=point.y-far.y;
        const oldLength=Math.hypot(oldX,oldY),newLength=Math.hypot(newX,newY);
        if(oldLength>.07 && Math.abs(newLength-oldLength)>Math.max(.022,oldLength*.12) &&
            Math.abs(oldX*newY-oldY*newX)<oldLength*newLength*.08)t.missed=true;
      }
      t.shaftEnd=far;
      const hit=strike(t,point,now,Array.isArray(zones)?zones:[],minSpeed);
      if(hit)hits.push({pen:id,...hit});
      if(t.point && !t.missed){
        if(distance(t.point,point)>.008)t.moved=true;
        const dt=(now-t.time)/1000;
        t.vx=clamp(.4*t.vx+.6*(point.x-t.point.x)/dt,-4,4);
        t.vy=clamp(.4*t.vy+.6*(point.y-t.point.y)/dt,-4,4);
      } else {t.vx=0;t.vy=0;}
      if(c.activity>.24)t.moved=true;
      if(t.born===null)t.born=now;
      if(c.strength && !darkGuides[id] && (!tipTemplates[id] || !t.ray))tipTemplates[id]=rememberTip(frame,c);
      t.ray=Boolean(c.strength);t.outline=Boolean(c.outline);t.band=c.band;t.upper=endpoint.upper;t.point=point;t.time=now;t.missed=false;pens[id]=point;
    }
    lastPens=pens;
    return {pens,hits};
  }
  configure(options);
  function anchor(id,point) {
    if((id===0 || id===1) && point && Number.isFinite(point.x) && Number.isFinite(point.y))anchors[id]={x:point.x,y:point.y};
  }
  return {configure,reset,update,anchor,get regions(){return regions;}};
}
