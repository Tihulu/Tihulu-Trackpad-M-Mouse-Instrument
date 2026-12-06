// SPDX-License-Identifier: AGPL-3.0-or-later
// Coordinates refer to the camera image before any CSS mirror. y increases downwards.
const speeds = {soft:0.30, normal:0.52, firm:0.85};
const clamp = (v,lo,hi) => Math.max(lo,Math.min(v,hi));
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const hueDistance = (a,b) => Math.min(Math.abs(a-b),360-Math.abs(a-b));
const validRGB = rgb => Array.isArray(rgb) && rgb.length===3 && rgb.every(c=>Number.isFinite(c)&&c>=0&&c<=255);

function hue(r,g,b) {
  const hi=Math.max(r,g,b), span=hi-Math.min(r,g,b);
  if (hi<34 || span<22 || span/hi<.24) return null;
  const sector=hi===r ? (g-b)/span : hi===g ? 2+(b-r)/span : 4+(r-g)/span;
  return (sector*60+360)%360;
}

function validFrame(frame) {
  return frame && Number.isSafeInteger(frame.width) && Number.isSafeInteger(frame.height)
    && frame.width>=3 && frame.height>=3 && frame.data?.length>=frame.width*frame.height*4;
}

/** Sample a saturated tip, barrel or band. A neutral/dim swatch is unsuitable for colour tracking. */
export function samplePenColor(frame,x,y) {
  if (!validFrame(frame) || ![x,y].every(v=>Number.isFinite(v)&&v>=0&&v<=1)) return null;
  const {width,height,data}=frame;
  const cx=Math.round(x*(width-1)),cy=Math.round(y*(height-1));
  const offset=(cy*width+cx)*4;
  const target=hue(data[offset],data[offset+1],data[offset+2]);
  if (target===null || data[offset+3]<128) return null;
  const channels=[[],[],[]],radius=clamp(Math.round(Math.min(width,height)/120),1,4);
  for(let sy=Math.max(0,cy-radius);sy<=Math.min(height-1,cy+radius);sy++){
    for(let sx=Math.max(0,cx-radius);sx<=Math.min(width-1,cx+radius);sx++){
      const i=(sy*width+sx)*4,h=hue(data[i],data[i+1],data[i+2]);
      if(data[i+3]<128 || h===null || hueDistance(target,h)>24)continue;
      for(let c=0;c<3;c++)channels[c].push(data[i+c]);
    }
  }
  return channels.map(v=>v.sort((a,b)=>a-b)[Math.floor(v.length/2)]);
}

// Reuse the detection buffers. At most 256×256 pixels are processed per video frame.
class Candidates {
  constructor() {this.width=0;}
  buffers(frame) {
    const ratio=Math.min(1,256/Math.max(frame.width,frame.height));
    const w=Math.max(3,Math.round(frame.width*ratio)),h=Math.max(3,Math.round(frame.height*ratio));
    if(this.width===w && this.height===h)return;
    this.width=w;this.height=h;
    this.mask=new Uint8Array(w*h);this.grey=new Uint8Array(w*h);
    this.motion=new Uint8Array(w*h);this.hasHistory=false;
    this.integral=new Uint32Array((w+1)*(h+1));this.queue=new Int32Array(w*h);
  }
  label(frame,profiles,shape) {
    this.buffers(frame);
    const {width:w,height:h,grey,mask,integral}=this,{data}=frame,stride=w+1;
    const targets=profiles.map(rgb=>validRGB(rgb)?hue(...rgb):null);
    // Nearby swatches describe the same class. A single component cannot become two pens.
    const shared=targets.every(v=>v!==null) && hueDistance(...targets)<36;
    for(let y=0;y<h;y++){
      const sy=Math.min(frame.height-1,Math.floor((y+.5)*frame.height/h));
      let rowSum=0;
      for(let x=0;x<w;x++){
        const i=y*w+x,sx=Math.min(frame.width-1,Math.floor((x+.5)*frame.width/w));
        const p=(sy*frame.width+sx)*4,r=data[p],g=data[p+1],b=data[p+2];mask[i]=0;
        if(shape) {
          const luminance=(77*r+150*g+29*b)>>8;
          this.motion[i]=this.hasHistory && Math.abs(luminance-grey[i])>=20 ? 1 : 0;
          grey[i]=luminance;
          rowSum+=grey[i];integral[(y+1)*stride+x+1]=integral[y*stride+x+1]+rowSum;
          if(data[p+3]>=128 && grey[i]<160 && Math.max(r,g,b)-Math.min(r,g,b)<65)mask[i]=3;
        } else if(data[p+3]>=128) {
          const h=hue(r,g,b);if(h===null)continue;
          const d0=targets[0]===null?Infinity:hueDistance(h,targets[0]);
          const d1=targets[1]===null?Infinity:hueDistance(h,targets[1]);
          if(Math.min(d0,d1)<=23)mask[i]=shared?3:d0<=d1?1:2;
        }
      }
    }
    if(!shape)return;
    this.hasHistory=true;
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
  components(shape) {
    const {mask,width:w,height:h,queue}=this, unit=Math.min(w,h);
    const out=[];
    for(let seed=0;seed<mask.length;seed++){
      const group=mask[seed];if(!group)continue;
      let head=0,size=1,sx=0,sy=0,sxx=0,syy=0,sxy=0,movingPixels=0;
      queue[0]=seed;mask[seed]=0;
      while(head<size){
        const i=queue[head++],x=i%w,y=(i-x)/w;
        sx+=x;sy+=y;sxx+=x*x;syy+=y*y;sxy+=x*y;
        if(shape)movingPixels+=this.motion[i];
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
      if(shape && (!shaft || major<unit*.105 || minor>unit*.092))continue;
      if(!shape && !shaft && (major>unit*.21 || size<.33*major*minor))continue;
      if(major>unit*.9)continue;
      let tipX=cx,tipY=cy;
      if(shaft){
        const angle=Math.atan2(2*xy,xx-yy)/2;
        // A plain shaft has no directional texture. Use its lower end; a near-horizontal
        // shaft has no reliable striking end. A compact coloured cap uses its centre.
        if(Math.abs(Math.sin(angle))<.25)continue;
        const sign=angle<0?-1:1,ux=Math.cos(angle)*sign,uy=Math.sin(angle)*sign;
        let projection=-Infinity;
        for(let j=0;j<size;j++){
          const i=queue[j],x=i%w,y=(i-x)/w;
          projection=Math.max(projection,(x-cx)*ux+(y-cy)*uy);
        }
        let ex=0,ey=0,n=0;const end=projection-Math.max(1,major*.055);
        for(let j=0;j<size;j++){
          const i=queue[j],x=i%w,y=(i-x)/w;
          if((x-cx)*ux+(y-cy)*uy>=end){ex+=x;ey+=y;n++;}
        }
        tipX=ex/n;tipY=ey/n;
      }
      const confidence=shaft?clamp(.52+aspect*.032,.54,.96):clamp(.50+size/(unit*.75),.55,.95);
      const activity=Math.min(1,movingPixels/size*4);
      out.push({group,x:(tipX+.5)/w,y:(tipY+.5)/h,confidence,activity});
    }
    return out.sort((a,b)=>b.confidence+b.activity*.5-a.confidence-a.activity*.5).slice(0,14);
  }
}

function track() {
  return {point:null,time:-Infinity,born:null,moved:false,vx:0,vy:0,missed:false,armed:new Set(),lastHit:-Infinity,deepest:null};
}
function predicted(track,now) {
  const t=clamp((now-track.time)/1000,0,.09);
  return {x:track.point.x+t*track.vx,y:track.point.y+t*track.vy};
}

function choose(candidates,tracks,now) {
  const predictions=tracks.map(t=>t.point?predicted(t,now):null);
  const scores=tracks.map((t,id)=>candidates.map(c=>{
    if(!(c.group&(1<<id)))return -Infinity;
    if(!t.point)return 1+c.confidence*.20+c.activity*.5+(id===0 ? .006 : 0)+(id===0 ? 1-c.x : c.x)*.002;
    const elapsed=(now-t.time)/1000,d=distance(predictions[id],c);
    // A stroke reverses near its apex. Prediction decides ambiguous identities;
    // distance from the last observed tip also admits a physically close reversal.
    if(Math.min(d,distance(t.point,c))>.095+Math.min(elapsed,.13)*2.9)return -Infinity;
    return 2.5-d*4+c.confidence*.15;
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

function strike(t,p,now,zones,minSpeed) {
  const prior=t.point,dt=(now-t.time)/1000;
  if(t.deepest!==null){
    t.deepest=Math.max(t.deepest,p.y);
    if(t.deepest-p.y>=.042 && now-t.lastHit>=95)t.deepest=null;
  }
  let winner=null,first=Infinity;
  for(const zone of zones){
    if(!zone)continue;
    const {x,y,width,height,id}=zone;
    if(id==null || ![x,y,width,height].every(Number.isFinite) || width<=0 || height<=0)continue;
    if(p.y<=y-Math.min(.045,Math.max(.022,height*.16)) && p.x>=x-.025 && p.x<=x+width+.025 && t.deepest===null)t.armed.add(id);
    if(!prior || t.missed || t.deepest!==null || !t.armed.has(id) || dt<=0 || dt>.15)continue;
    const dy=p.y-prior.y;
    if(prior.y>=y || p.y<y || dy/dt<minSpeed)continue;
    const fraction=(y-prior.y)/dy,atX=prior.x+fraction*(p.x-prior.x);
    if(atX<x || atX>x+width || fraction>=first)continue;
    first=fraction;winner={zoneId:id,velocity:clamp(.26+.28*dy/dt,.25,1)};
  }
  if(winner){t.lastHit=now;t.deepest=p.y;t.armed.clear();}
  return winner;
}

/** One detector per camera stream. Input uses the ImageData shape without a DOM dependency. */
export function createPenTracker(options={}) {
  let mode='shape',colors=[null,null],minSpeed=speeds.normal;
  let tracks,lastTime,lastPens,frameWidth,frameHeight;
  const detector=new Candidates();
  function reset(){
    tracks=[track(),track()];lastTime=-Infinity;lastPens=[null,null];
    frameWidth=0;frameHeight=0;detector.hasHistory=false;
  }
  function configure(input={}) {
    if(input.mode==='color' || input.mode==='shape')mode=input.mode;
    if(Array.isArray(input.colors))colors=[0,1].map(i=>validRGB(input.colors[i])?[...input.colors[i]]:null);
    if(Object.hasOwn(speeds,input.sensitivity))minSpeed=speeds[input.sensitivity];
    reset();
  }
  function update(frame,now,zones=[]) {
    if(!validFrame(frame)||!Number.isFinite(now)){reset();return {pens:[null,null],hits:[]};}
    if(now<lastTime || now-lastTime>180 || frame.width!==frameWidth || frame.height!==frameHeight)reset();
    if(now===lastTime)return {pens:lastPens,hits:[]};
    lastTime=now;frameWidth=frame.width;frameHeight=frame.height;
    for(let i=0;i<2;i++)if(now-tracks[i].time>320)tracks[i]=track();
    detector.label(frame,colors,mode==='shape');
    const candidates=detector.components(mode==='shape');
    // A door frame or a narrow music stand can resemble a stationary pen. Let
    // newly moving shafts acquire slots occupied by objects that have never moved.
    if(mode==='shape' && candidates.some(c=>c.activity>.45 && tracks.every(t=>!t.point || distance(t.point,c)>.05))){
      for(let i=0;i<2;i++){
        const t=tracks[i];
        if(t.point && !t.moved && now-t.born>=220 &&
            candidates.some(c=>c.activity<.10 && distance(t.point,c)<.025))tracks[i]=track();
      }
    }
    const picks=choose(candidates,tracks,now);
    const pens=[null,null],hits=[];
    for(let id=0;id<2;id++){
      const t=tracks[id],c=candidates[picks[id]];
      if(!c){t.missed=true;t.armed.clear();t.deepest=null;continue;}
      const point={id,x:c.x,y:c.y,confidence:c.confidence};
      const hit=strike(t,point,now,Array.isArray(zones)?zones:[],minSpeed);
      if(hit)hits.push({pen:id,...hit});
      if(t.point && !t.missed){
        if(distance(t.point,point)>.008)t.moved=true;
        const dt=(now-t.time)/1000;
        t.vx=clamp(.4*t.vx+.6*(point.x-t.point.x)/dt,-4,4);
        t.vy=clamp(.4*t.vy+.6*(point.y-t.point.y)/dt,-4,4);
      } else {t.vx=0;t.vy=0;}
      if(t.born===null)t.born=now;
      t.point=point;t.time=now;t.missed=false;pens[id]=point;
    }
    lastPens=pens;
    return {pens,hits};
  }
  configure(options);
  return {configure,reset,update};
}
