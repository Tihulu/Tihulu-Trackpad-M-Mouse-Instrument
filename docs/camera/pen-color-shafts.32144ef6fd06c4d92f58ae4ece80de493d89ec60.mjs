// SPDX-License-Identifier: AGPL-3.0-or-later
// Propose elongated colored barrels in a small, unmirrored video frame. Uses
// chroma for grouping, then measures both sides of the same object along its axis.
const clamp=(n,low,high)=>Math.max(low,Math.min(high,n));
function hueCode(r,g,b){
  const hi=Math.max(r,g,b),lo=Math.min(r,g,b),span=hi-lo;
  if(span<13 || span<hi*.16 || hi<30)return 0;
  const sector=hi===r ? (g-b)/span : hi===g ? 2+(b-r)/span : 4+(r-g)/span;
  return 1+Math.round((sector+6)*30)%180;
}
function hueGap(a,b){const d=Math.abs(a-b);return Math.min(d,180-d);}
function estimateBarrel(view,points,count){
  const {w,h}=view,unit=Math.min(w,h);
  let sx=0,sy=0,sxx=0,syy=0,sxy=0,chroma=0,distinctInk=0,moving=0;
  for(let i=0;i<count;i++){
    const p=points[i],x=p%w,y=Math.floor(p/w);
    sx+=x;sy+=y;sxx+=x*x;syy+=y*y;sxy+=x*y;
    const r=view.red[p],g=view.green[p],b=view.blue[p];
    const span=Math.max(r,g,b)-Math.min(r,g,b);
    chroma+=span;
    if(span>=27)distinctInk++;
    if(view.hasPrev && Math.abs(view.prev[p]-view.lum[p])>12)moving++;
  }
  // A dark neutral barrel can have a brown cast along only its lower half.
  // It needs a complete geometric tip measurement before claiming a number.
  if(chroma/count<21 || distinctInk/count<.17)return null;
  const cx=sx/count,cy=sy/count,xx=sxx/count-cx*cx,xy=sxy/count-cx*cy,yy=syy/count-cy*cy;
  const difference=Math.hypot(xx-yy,2*xy);
  if((xx+yy+difference)<10*Math.max(.35,xx+yy-difference))return null;
  const angle=Math.atan2(2*xy,xx-yy)/2,dx=Math.cos(angle),dy=Math.sin(angle);
  let low=Infinity,high=-Infinity;
  for(let i=0;i<count;i++){
    const p=points[i],t=(p%w-cx)*dx+(Math.floor(p/w)-cy)*dy;
    low=Math.min(low,t);high=Math.max(high,t);
  }
  const len=high-low;
  if(len<Math.max(8,.062*unit) || len>unit*.95 || len*len/count<2.65)return null;
  const bins=8,left=Array(bins).fill(Infinity),right=Array(bins).fill(-Infinity),samples=Array(bins).fill(0);
  for(let i=0;i<count;i++){
    const p=points[i],x=p%w-cx,y=Math.floor(p/w)-cy;
    const j=clamp(Math.floor(((x*dx+y*dy)-low)*bins/len),0,bins-1);
    const side=y*dx-x*dy;
    left[j]=Math.min(left[j],side);right[j]=Math.max(right[j],side);samples[j]++;
  }
  const widths=left.map((v,i)=>right[i]-v+1),typical=[...widths].sort((a,b)=>a-b)[4];
  if(samples.includes(0)||typical<1.8||typical>unit*.082||len/typical<2.8)return null;
  if(widths.slice(1,-1).some(v=>v<typical*.33||v>typical*1.85))return null;
  let straight=0;
  for(let i=1;i<bins-1;i++)straight+=Math.abs((left[i]+right[i])/2)/typical;
  if(straight/(bins-2)>.37)return null;
  function end(t,index){
    const side=(right[index]+left[index])*.5;
    return {x:cx+t*dx-side*dy,y:cy+t*dy+side*dx};
  }
  const a=end(low,0),b=end(high,bins-1);
  function grip(point,sign){
    let skin=0;
    for(const t of [.7,1.5,2.5])for(const n of [-.8,0,.8]){
      const x=Math.round(point.x+typical*(sign*dx*t-dy*n));
      const y=Math.round(point.y+typical*(sign*dy*t+dx*n));
      if(x<0||y<0||x>=w||y>=h)continue;
      const p=x+w*y,r=view.red[p],g=view.green[p],blue=view.blue[p];
      if(r>g*1.13 && g>=blue*.97 && r-blue>21)skin++;
    }
    return skin;
  }
  // A visible grip or a taper identifies the open end. When either end is
  // equally plausible the upper one matches the camera kit's resting pose.
  const gripA=grip(a,-1),gripB=grip(b,1);
  const endA=(gripB-gripA)*.6+(widths[7]-widths[0])/typical*2+(b.y-a.y)/len*1.5>=0;
  // A strip running along the edge of the video cannot show both flanks.
  // Keep genuine pens that enter from an edge and extend into the image.
  const clearance=Math.max(typical,unit*.026);
  if(Math.max(a.x,b.x)<clearance || Math.min(a.x,b.x)>w-1-clearance ||
     Math.max(a.y,b.y)<clearance || Math.min(a.y,b.y)>h-1-clearance)return null;
  const tip=endA?a:b,other=endA?b:a;
  const activity=moving/count;
  const score=45+Math.min(22,len/unit*51)+Math.min(15,len/typical)+Math.min(17,chroma/count*.20)
    +Math.min(9,Math.abs(gripB-gripA))+activity*15;
  return {...tip,other,len:Math.hypot(tip.x-other.x,tip.y-other.y),
    angle:Math.atan2(other.y-tip.y,other.x-tip.x),activity,score,cap:true,colorShaft:true,
    width:typical,confidence:clamp(score/110,.55,.98)};
}

// Color compression can split the cap from the lower barrel. Extend along the
// fitted axis only while the ink remains visible between two nearby flanks.
function extendBarrel(view,shaft,seed){
  const {w,h}=view,dx=Math.cos(shaft.angle),dy=Math.sin(shaft.angle);
  const side=shaft.width*.85+1;
  function matches(x,y){
    const p=Math.round(x)+Math.round(y)*w;
    const code=hueCode(view.red[p],view.green[p],view.blue[p]);
    return code>0 && hueGap(seed,code)<=19;
  }
  function extend(end,sign){
    let kept=0,missing=0;
    const max=Math.min(Math.min(w,h)*.22,shaft.len*1.45);
    for(let step=1;step<=max;step++){
      const x=end.x+sign*step*dx,y=end.y+sign*step*dy;
      if(x<side||x>=w-side||y<side||y>=h-side)break;
      const inside=matches(x,y) || matches(x-dy,y+dx) || matches(x+dy,y-dx);
      const wide=matches(x+side*dy,y-side*dx) && matches(x-side*dy,y+side*dx);
      if(inside&&!wide){kept=step;missing=0;}
      else if(++missing>=3)break;
    }
    return {x:end.x+sign*kept*dx,y:end.y+sign*kept*dy};
  }
  const tip=extend(shaft,-1),other=extend(shaft.other,1);
  const length=Math.hypot(other.x-tip.x,other.y-tip.y);
  return {...shaft,...tip,other,len:length,score:shaft.score+Math.min(9,(length-shaft.len)*.35)};
}

export function findColorShafts(view){
  const {w,h}=view,total=w*h;
  const hues=new Uint8Array(total),queue=new Int32Array(total);
  for(let p=0;p<total;p++)hues[p]=hueCode(view.red[p],view.green[p],view.blue[p]);
  // Keep hue-consistent interiors. Single-pixel edges on shelves, text and
  // dividers must not join a barrel to a different object or form one by themselves.
  const raw=hues.slice();
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
    const p=x+y*w,ink=raw[p];
    if(!ink)continue;
    const near=q=>raw[q] && hueGap(raw[q],ink)<16;
    if(!(near(p-1)||near(p+1)) || !(near(p-w)||near(p+w)) ||
      Number(Boolean(near(p-1)))+Number(Boolean(near(p+1)))+Number(Boolean(near(p-w)))+Number(Boolean(near(p+w)))<3)
      hues[p]=0;
  }
  const result=[];
  for(let p=0;p<total;p++){
    const seed=hues[p];
    if(!seed)continue;
    let end=1;queue[0]=p;hues[p]=0;
    for(let i=0;i<end;i++){
      const at=queue[i],x=at%w;
      visit(at-w);visit(at+w);
      if(x)visit(at-1);
      if(x+1<w)visit(at+1);
    }
    function visit(q){
      if(q<0||q>=total || !hues[q] || hueGap(hues[q],seed)>15)return;
      hues[q]=0;queue[end++]=q;
    }
    if(end<16 || end>total*.050)continue;
    const candidate=estimateBarrel(view,queue,end);
    if(candidate)result.push({...candidate,hue:seed,points:queue.slice(0,end)});
  }
  // Video reflections and changes of exposure can divide a single colored
  // barrel. Refit touching, collinear components using the actual pixels.
  const combined=[];
  for(let i=0;i<result.length;i++)for(let j=i+1;j<result.length;j++){
    const a=result[i],b=result[j];
    if(hueGap(a.hue,b.hue)>24 || Math.abs(Math.sin(a.angle-b.angle))>.30)continue;
    const reach=Math.max(a.width,b.width)*1.9;
    if(![a,a.other].some(p=>[b,b.other].some(q=>Math.hypot(p.x-q.x,p.y-q.y)<reach)))continue;
    const points=new Int32Array(a.points.length+b.points.length);
    points.set(a.points);points.set(b.points,a.points.length);
    const shaft=estimateBarrel(view,points,points.length);
    if(shaft && shaft.len>Math.max(a.len,b.len)*1.18)combined.push(shaft);
  }
  const extended=result.map(c=>extendBarrel(view,c,c.hue));
  const ranked=[...combined,...extended].filter(c=>c.len>=Math.min(w,h)*.09 && c.len/c.width>=3.5)
    .map(c=>{
      // A flat run of nearly one-pixel screen/room trim can match a swatch
      // perfectly. Prioritize the visibly broad colored body of a marker.
      const precisionEdge=Math.abs(Math.sin(2*c.angle))<.23 && c.width<2.9 && c.activity<.16;
      const score=c.score+(Math.min(c.width,6)-2)*2-(precisionEdge?35:0);
      return {x:c.x,y:c.y,other:c.other,len:c.len,angle:c.angle,activity:c.activity,score,
        cap:true,colorShaft:true,confidence:c.confidence};
    }).sort((a,b)=>b.score-a.score);
  const distinct=[];
  for(const candidate of ranked){
    const covered=distinct.some(longer=>{
      if(Math.abs(Math.sin(candidate.angle-longer.angle))>.30)return false;
      const dx=longer.other.x-longer.x,dy=longer.other.y-longer.y;
      const onShaft=p=>{
        const t=((p.x-longer.x)*dx+(p.y-longer.y)*dy)/(longer.len*longer.len);
        return t>-.15 && t<1.15 && Math.abs((p.x-longer.x)*dy-(p.y-longer.y)*dx)/longer.len<4;
      };
      return onShaft(candidate) && onShaft(candidate.other);
    });
    if(!covered)distinct.push(candidate);
    if(distinct.length===6)break;
  }
  return distinct;
}
