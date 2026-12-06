// SPDX-License-Identifier: AGPL-3.0-or-later
// Coordinates refer to the camera image before any CSS mirror. y increases downwards.
const speeds = {soft:0.30, normal:0.52, firm:0.85};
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
    this.faintMotion=new Uint8Array(w*h);this.motion=new Uint8Array(w*h);this.hasHistory=false;
    this.integral=new Uint32Array((w+1)*(h+1));this.queue=new Int32Array(w*h);
  }
  prepareOutline(frame) {
    this.buffers(frame);
    const {width:w,height:h}=this,n=w*h;
    this.faintMotion.fill(0);
    if(this.outlineRGB?.length!==n*4)this.outlineRGB=new Uint8Array(n*4);
    const rgba=this.outlineRGB,src=frame.data;
    for(let y=0;y<h;y++){
      const row=Math.floor((y+.5)*frame.height/h)*frame.width;
      for(let x=0;x<w;x++){
        const offset=4*(row+Math.floor((x+.5)*frame.width/w)),i=y*w+x,p=i*4;
        const r=src[offset],g=src[offset+1],b=src[offset+2];
        rgba[p]=r;rgba[p+1]=g;rgba[p+2]=b;rgba[p+3]=(77*r+150*g+29*b)>>8;
        this.warm[i]=r>45 && r>g*1.09 && g>b*1.03 && r-b>14 ? 1 : 0;
      }
    }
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
        if(shape) {
          this.colourMask[i]=data[p+3]>=128?shaftColour(r,g,b):0;
          const peak=Math.max(r,g,b),chroma=peak-Math.min(r,g,b);
          this.saturated[i]=chroma>35 && chroma>peak*.45 ? 1 : 0;
          const luminance=(77*r+150*g+29*b)>>8;
          const change=this.hasHistory ? Math.abs(luminance-grey[i]) : 0;
          this.motion[i]=change>=20 ? 1 : 0;this.faintMotion[i]=change>=5 ? 1 : 0;movingArea+=this.faintMotion[i];
          grey[i]=luminance;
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
    if(!shape)return;
    // Exposure changes across the frame must not turn room edges into moving pens.
    if(movingArea>mask.length*.45)this.faintMotion.fill(0);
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
        else if(shape || autoColors)movingPixels+=this.motion[i];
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
  return {point:null,upper:null,band:0,time:-Infinity,born:null,moved:false,vx:0,vy:0,missed:false,armed:new Set(),lastHit:-Infinity,deepest:null};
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

function choose(candidates,tracks,now,anchors) {
  const predictions=tracks.map(t=>t.point?predicted(t,now):null);
  const scores=tracks.map((t,id)=>candidates.map(c=>{
    if(!(c.group&(1<<id)))return -Infinity;
    if(!t.point) {
      const fromTap=anchors[id]?distanceToShaft(anchors[id],c):0;
      return 1+c.confidence*.20+c.activity*.5+(c.colourShaft ? .20 : 0)-Math.min(1,fromTap*5)
        +(id===0 ? .006 : 0)+(id===0 ? 1-c.x : c.x)*.002;
    }
    if(t.band && c.band && Math.min(Math.abs(t.band-c.band),7-Math.abs(t.band-c.band))>1)return -Infinity;
    c=trackedEnd(c,t);
    const elapsed=(now-t.time)/1000,d=distance(predictions[id],c);
    // A stroke reverses near its apex. Prediction decides ambiguous identities;
    // distance from the last observed tip also admits a physically close reversal.
    const sameColor=c.group!==3 || (c.band && c.band===t.band);
    const reach=.095+Math.min(elapsed,.13)*(sameColor ? 6.5 : 3.8);
    if(Math.min(d,distance(t.point,c))>reach)return -Infinity;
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
    if(t.deepest-p.y>=.035 && prior && p.y<prior.y)t.deepest=null;
  }
  let winner=null,first=Infinity;
  for(const zone of zones){
    if(!zone)continue;
    const {x,y,width,height,id}=zone;
    if(id==null || ![x,y,width,height].every(Number.isFinite) || width<=0 || height<=0)continue;
    if(p.y<=y-Math.min(.045,Math.max(.022,height*.16)) && p.x>=x-.025 && p.x<=x+width+.025 && t.deepest===null)t.armed.add(id);
    if(!prior || t.missed || now-t.lastHit<45 || t.deepest!==null || !t.armed.has(id) || dt<=0 || dt>.15)continue;
    const dy=p.y-prior.y;
    if(prior.y>=y || p.y<y || dy/dt<minSpeed)continue;
    const fraction=(y-prior.y)/dy,atX=prior.x+fraction*(p.x-prior.x);
    if(atX<x || atX>x+width || fraction>=first)continue;
    first=fraction;winner={zoneId:id,velocity:clamp(.26+.28*dy/dt,.25,1)};
  }
  if(winner){t.lastHit=now;t.deepest=p.y;t.armed.clear();}
  return winner;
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
      if(nearby.length && now-seed.time<=230)return nearby[0];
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
    return {rgb:rgb || outline.rgb,outline,width:box.width,height:box.height,tip:{x:tip.x,y:tip.y},
      dx:box.x+box.width/2-tip.x,dy:box.y+box.height/2-tip.y,
      length:Math.hypot(tip.x-tip.otherX,tip.y-tip.otherY),upper:c.upper};
  }
  return null;
}

/** One detector per camera stream. Input uses the ImageData shape without a DOM dependency. */
export function createPenTracker(options={}) {
  let mode='shape',tipEnd='auto',colors=[null,null],outlines=[null,null],minSpeed=speeds.normal;
  const closeDetectors=[new Candidates(),new Candidates()],searchers=[new FocusSearch(),new FocusSearch()];
  let focusRefs=[null,null],regions=[null,null],foundAt=[null,null];
  let autoRefs=[null,null],tiles=[],tileIndex=0,nextSweep=0;
  let tracks,lastTime,lastPens,frameWidth,frameHeight;
  let anchors=[null,null];
  const detector=new Candidates();
  function reset(){
    searchers.forEach(search=>search.reset());autoRefs=[null,null];tiles=[];tileIndex=0;nextSweep=0;
    foundAt=[null,null];regions=[null,null];anchors=[null,null];tracks=[track(),track()];lastTime=-Infinity;lastPens=[null,null];
    frameWidth=0;frameHeight=0;detector.hasHistory=false;
  }
  function configure(input={}) {
    if(input.mode==='color' || input.mode==='shape')mode=input.mode;
    if(['auto','upper','lower'].includes(input.tipEnd))tipEnd=input.tipEnd;
    if(Array.isArray(input.colors))colors=[0,1].map(i=>validRGB(input.colors[i])?[...input.colors[i]]:null);
    if(Array.isArray(input.outlines))outlines=[0,1].map(i=>validPenOutline(input.outlines[i]) ? input.outlines[i] : null);
    if(Array.isArray(input.focusRefs))focusRefs=[0,1].map(i=>validPenFocus(input.focusRefs[i]) ? input.focusRefs[i] : null);
    if(Object.hasOwn(speeds,input.sensitivity))minSpeed=speeds[input.sensitivity];
    reset();
  }
  function update(frame,now,zones=[],readArea=null) {
    if(!validFrame(frame)||!Number.isFinite(now)){reset();return {pens:[null,null],hits:[]};}
    if(Number.isFinite(lastTime) && (now<lastTime || now-lastTime>180 || frame.width!==frameWidth || frame.height!==frameHeight))reset();
    if(now===lastTime)return {pens:lastPens,hits:[]};
    lastTime=now;frameWidth=frame.width;frameHeight=frame.height;
    for(let i=0;i<2;i++)if(now-tracks[i].time>320)tracks[i]=track();
    const useOutlines=mode==='color' && outlines.some(Boolean);
    const useFocus=mode==='color' && focusRefs.some(Boolean);
    const autoColors=mode==='color' && !colors.some(Boolean) && !useOutlines && !useFocus;
    detector.label(frame,useOutlines ? colors.map((rgb,i)=>outlines[i] ? null : rgb) : colors,mode==='shape' || autoColors);
    let candidates=detector.components(mode==='shape' || autoColors,tipEnd);
    if(useOutlines){
      detector.prepareOutline(frame);
      for(const [id,model] of outlines.entries()){
        if(!model)continue;
        for(const c of detector.outlines(model,tipEnd)){
          const same=candidates.find(existing=>sameShaft(c,existing) || sameShaft(existing,c));
          if(same)same.group|=1<<id;
          else candidates.push({...c,group:1<<id});
        }
      }
    }
    if(autoColors) {
      const shafts=candidates;
      const coloured=detector.components(false,tipEnd,true,true);
      // A brightly coloured cap can be tracked before calibration. In a busy
      // room require it to touch a shaft, move, or continue an established track.
      candidates=coloured.filter(c=>c.shaft || coloured.length<=2 || (c.saturated && (c.activity>.32 ||
        shafts.some(s=>Math.min(distance(c,s),Math.hypot(c.x-s.otherX,c.y-s.otherY))<.033))) ||
        tracks.some(t=>t.point && t.band===c.band && distance(t.point,c)<.035));
    }
    if(mode==='shape') {
      const coloured=detector.components(true,tipEnd,true);
      // A reflection or a dark groove in a coloured shaft produces a second
      // narrow component inside it. Suppress duplicate views of one pen.
      candidates=candidates.filter(c=>!coloured.some(s=>sameShaft(c,s)));
      candidates=[...coloured,...candidates];
    }
    // A door frame or a narrow music stand can resemble a stationary pen. Let
    // newly moving shafts acquire slots occupied by objects that have never moved.
    if(mode==='shape' && candidates.some(c=>c.activity>.45 && tracks.every(t=>!t.point || distance(t.point,c)>.05))){
      for(let i=0;i<2;i++){
        const t=tracks[i];
        if(t.point && !t.moved && now-t.born>=220 &&
            candidates.some(c=>c.activity<.10 && distance(t.point,c)<.025))tracks[i]=track();
      }
    }
    // In a busy room more than two straight background edges can resemble
    // pens. A distinct coloured shaft or a moving dark shaft can acquire a
    // slot. A previously confirmed pen can hold still without dropping out.
    if(mode==='shape' && candidates.length>2) candidates=candidates.filter(c=>c.colourShaft || c.activity>.24 ||
      tracks.some(t=>t.point && t.moved && distance(t.point,trackedEnd(c,t))<.06));
    if((mode==='shape' || autoColors) && candidates.length<2){
      const extra=detector.faintShafts(tipEnd).filter(c=>
        (c.activity>.25 || tracks.some(t=>t.outline && t.point && distance(t.point,trackedEnd(c,t))<.065))
        && !candidates.some(other=>sameShaft(c,other) || sameShaft(other,c)
          || (!other.shaft && distanceToShaft(other,c)<.035)));
      candidates.push(...extra);
    }
    if(readArea && (mode==='shape' || autoColors) && candidates.length<2 && now>=nextSweep){
      const slot=autoRefs.findIndex((ref,id)=>!ref && (!tracks[id].point || tracks[id].missed));
      if(slot>=0){
        const index=tileIndex++%6,x=[.19,.50,.81][index%3],y=index<3 ? .31 : .69;
        const box=penWindow(.38,.62,x,y);
        const scanner=tiles[index]??=new Candidates();
        const ref=discoverThinPen(scanner,readArea(box),box,tipEnd);
        if(ref && !candidates.some(c=>distanceToShaft(ref.tip,c)<.035) && !autoRefs.some(other=>other && distance(other.tip,ref.tip)<.045)){
          autoRefs[slot]=ref;foundAt[slot]=ref.tip;
        }
        nextSweep=now+48;
      }
    }
    const searchRefs=useFocus ? focusRefs : autoRefs;
    if(searchRefs.some(Boolean)){
      for(const [id,ref] of searchRefs.entries()){
        if(!ref)continue;
        const bit=1<<id;
        const whole=useFocus ? candidates.filter(c=>c.group&bit) : [];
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
            return other.point && !other.missed && distance(other.point,c)<.032;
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
          if(same)same.group|=bit;else candidates.push({...c,group:bit});
        }
      }
    }
    const picks=choose(candidates,tracks,now,anchors);
    const pens=[null,null],hits=[];
    for(let id=0;id<2;id++){
      const t=tracks[id],c=candidates[picks[id]];
      if(!c && autoRefs[id] && now-(autoRefs[id].seen??now)>480){autoRefs[id]=null;regions[id]=null;foundAt[id]=null;}
      if(autoRefs[id])autoRefs[id].seen=c ? now : (autoRefs[id].seen??now);
      if(!c){t.missed=true;t.armed.clear();t.deepest=null;continue;}
      anchors[id]=null;
      const endpoint=trackedEnd(c,t);
      const point={id,x:endpoint.x,y:endpoint.y,confidence:endpoint.confidence};
      if(searchRefs[id])foundAt[id]=point;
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
      t.outline=Boolean(c.outline);t.band=c.band;t.upper=endpoint.upper;t.point=point;t.time=now;t.missed=false;pens[id]=point;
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
