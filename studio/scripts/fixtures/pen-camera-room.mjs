// SPDX-License-Identifier: AGPL-3.0-or-later
// Procedural sensor and downsampled camera frames with thin colored/neutral
// pens, front-of-shaft grips, exposure blur and optional persistent room clutter.
const w=640,h=480,ow=240,oh=180;
const pos=(x,y)=>({x:x/(w-1),y:y/(h-1)});
const base=[{x:170,y:130,dx:13,dy:115},{x:468,y:135,dx:-14,dy:113}];
const swatches={gray:[[58,61,57],[68,63,61]],colored:[[40,139,73],[154,53,85]]};
function frame({dy=[0,0],dx=[0,0],visible=[true,true],width=2.7,color='colored',grip=100,blur=0,clutter=false,noise=0,frameId=0}={}){
 const data=new Uint8ClampedArray(w*h*4);
 const blend=(a,b,c)=>a.map((x,i)=>Math.round(x+c*(b[i]-x)));
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const grain=(((x*109+y*137+frameId*noise*29)%17)-8)*.16;
  const light=173+y*.055+grain;
  let rgb=[light+5,light+2,light-3];
  if(clutter){
   if(x>265&&x<370&&y>35&&y<240)rgb=(x<272||x>362||y<42||y>232)?[65,59,52]:[124,132,142];
   if(x>519&&x<618&&y>245&&y<432)rgb=Math.floor(x/9)%3===0?[62,126,76]:Math.floor(x/11)%3===1?[145,58,79]:[82,74,63];
   if(x>60&&x<91&&y>50&&y<270)rgb=[51,128,73];
  }
  for(let id=0;id<2;id++){
   if(!visible[id])continue;
   const pen=base[id],px=x-pen.x-dx[id],py=y-pen.y-dy[id];
   const ux=pen.dx/pen.dy;
   let coverage=0;
   const n=blur?7:1;
   for(let b=0;b<n;b++){
    const offset=blur*(b/(n-1)-.5)||0;
    const along=py-offset;
    const radius=Math.min(width/2,.45+Math.max(0,along)*.32);
    if(along>=0&&along<=pen.dy)coverage+=Math.max(0,Math.min(1,radius+.5-Math.abs(px-along*ux)))/n;
   }
   if(coverage){
    const ink=swatches[color][id];
    rgb=blend(rgb,ink,coverage);
   }
   // The grip covers the lower body in front of the physical shaft. Different
   // grip depths preserve the true free end but vary the amount of visible pen.
   const handX=pen.x+dx[id]+grip*ux,handY=pen.y+dy[id]+grip+23;
   if(((x-handX)/27)**2+((y-handY)/25)**2<1)rgb=[157+((x+y)%3),116,92];
  }
  data.set([...rgb.map(v=>Math.max(0,Math.min(255,Math.round(v)))),255],4*(y*w+x));
 }
 const sensor={width:w,height:h,data},overview={width:ow,height:oh,data:new Uint8ClampedArray(ow*oh*4)};
 for(let y=0;y<oh;y++)for(let x=0;x<ow;x++){
  // 3x3 area integration approximates the browser's resize at noninteger scale.
  const sx=(x+.5)*w/ow,sy=(y+.5)*h/oh,k=4*(y*ow+x);
  for(let c=0;c<3;c++){
   let sum=0;
   for(let yy=-1;yy<=1;yy++)for(let xx=-1;xx<=1;xx++)sum+=data[4*(Math.min(h-1,Math.max(0,Math.floor(sy+yy)))*w+Math.min(w-1,Math.max(0,Math.floor(sx+xx))))+c];
   overview.data[k+c]=Math.round(sum/9);
  }
  overview.data[k+3]=255;
 }
 return {sensor,overview};
}

export {frame,base,pos};
