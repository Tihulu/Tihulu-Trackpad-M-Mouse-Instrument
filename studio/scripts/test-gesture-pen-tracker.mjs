import test from 'node:test';
import assert from 'node:assert/strict';
import {createPenTracker,samplePenColor} from '../Resources/gesture-player/pen-tracker.mjs';

const black=[35,38,42], cyan=[5,212,210], pink=[232,43,143];
const zones=[{id:'left',x:.05,y:.6,width:.42,height:.28},{id:'right',x:.53,y:.6,width:.42,height:.28}];

function scene(sticks=[],marks=[],w=160,h=120) {
  const data=new Uint8ClampedArray(w*h*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=(y*w+x)*4,l=190+Math.round(30*x/w);
    data.set([l,l+2,l+4,255],i);
  }
  function rect(x,y,width,height,rgb){
    for(let b=Math.max(0,y);b<Math.min(h,y+height);b++)for(let a=Math.max(0,x);a<Math.min(w,x+width);a++)data.set(rgb,(b*w+a)*4);
  }
  for(const {x,y,ink=black,marker,slant=0} of sticks){
    const tx=Math.round(w*x),ty=Math.round(h*y);
    for(let j=0;j<32;j++)rect(tx-1+Math.round(slant*j/32),ty-j,3,1,ink);
    if(marker)rect(tx-2,ty-2,5,5,marker);
  }
  for(const cell of marks)rect(...cell);
  return {data,width:w,height:h};
}
const sample=(tracker,pens,now,z=zones)=>tracker.update(scene(pens),now,z);
const close=(a,b,tolerance=.025)=>assert.ok(Math.abs(a-b)<tolerance,a+' should be near '+b);
const colors={mode:'color',colors:[cyan,pink]};

test('colour calibration samples the selected physical swatch and declines a neutral barrel or empty frame',()=>{
  const frame=scene([{x:.2,y:.55,marker:cyan},{x:.8,y:.55,marker:pink}]);
  assert.deepEqual(samplePenColor(frame,.2,.55),cyan);assert.deepEqual(samplePenColor(frame,.8,.55),pink);
  assert.equal(samplePenColor(frame,.2,.45),null);assert.equal(samplePenColor(frame,.5,.8),null);
  assert.equal(samplePenColor(frame,-.01,.5),null);assert.equal(samplePenColor(null,.4,.4),null);
});

test('two separate colours retain pen IDs even when the right pen starts on the left; same-frame strikes remain independent',()=>{
  const tr=createPenTracker(colors);const sticks=y=>[{x:.74,y,marker:cyan},{x:.22,y,marker:pink}];
  for(const [time,y] of [[0,.45],[32,.45],[64,.49],[96,.55]])assert.equal(sample(tr,sticks(y),time).hits.length,0);
  const {pens,hits}=sample(tr,sticks(.635),128);close(pens[0].x,.74);close(pens[1].x,.22);
  assert.deepEqual(hits.map(h=>[h.pen,h.zoneId]),[[0,'right'],[1,'left']]);
  for(const hit of hits)assert.ok(hit.velocity>0 && hit.velocity<=1);
  for(const [time,y] of [[160,.64],[192,.58],[224,.602],[256,.585],[288,.602]])assert.equal(sample(tr,sticks(y),time).hits.length,0);
  sample(tr,sticks(.48),320);sample(tr,sticks(.55),352);
  assert.equal(sample(tr,sticks(.635),384).hits.length,2,'lifting and a new downward crossing rearm both sticks');
});

test('plain dark shafts use their lower ends, independently of compact dark clutter, without colour samples',()=>{
  const tr=createPenTracker();
  const sticks=y=>[{x:.21,y,slant:6},{x:.78,y,ink:[62,60,64],slant:-5}];
  for(const [time,y] of [[0,.4],[34,.49],[68,.55]]){
    const {pens,hits}=tr.update(scene(sticks(y),[[68,61,26,23,black],[20,92,90,2,black]]),time,zones);
    assert.equal(hits.length,0);close(pens[0].x,.21);close(pens[1].x,.78);close(pens[0].y,y);
  }
  const {hits}=sample(tr,sticks(.66),102);assert.deepEqual(hits.map(h=>h.zoneId),['left','right']);
  const blank=tr.update(scene([],[[60,76,20,23,black],[10,30,90,2,black]]),136,zones);
  assert.deepEqual(blank,{pens:[null,null],hits:[]});
});

test('moving shafts take priority over never-moving pen-shaped background objects',()=>{
  const tr=createPenTracker();
  const clutter=[{x:.1,y:.8},{x:.9,y:.8}];
  for(let now=0;now<=260;now+=40)sample(tr,clutter,now);
  const feed=(y,time)=>sample(tr,[...clutter,{x:.26,y},{x:.72,y}],time);
  const {pens,hits}=feed(.42,280);
  assert.deepEqual(hits,[]);close(pens[0].x,.26);close(pens[1].x,.72);
  feed(.48,320);feed(.54,360);
  assert.deepEqual(feed(.65,400).hits.map(h=>h.zoneId),['left','right']);
});

for(const mode of ['shape','color'])test(mode+' tracks identical pens through left/right exchange and suppresses an inseparable overlap',()=>{
  const tr=createPenTracker({mode,colors:[pink,pink]});
  const sticks=(x1,x2,y)=>[x1,x2].map(x=>({x,y,...(mode==='color'?{marker:pink}:{})}));
  for(const [i,[x1,x2]] of [[.23,.77],[.29,.71],[.36,.64],[.43,.57]].entries()){
    const {pens}=sample(tr,sticks(x1,x2,.52),i*32);
    close(pens[0].x,x1);close(pens[1].x,x2);
  }
  const overlap=sample(tr,sticks(.5,.5,.60),128);
  assert.deepEqual(overlap,{pens:[null,null],hits:[]});
  const separated=sample(tr,sticks(.57,.43,.63),160);
  close(separated.pens[0].x,.57);close(separated.pens[1].x,.43);
  assert.deepEqual(separated.hits,[],'reacquisition below the strike line cannot produce a hit');
  const next=sample(tr,sticks(.63,.37,.65),192);close(next.pens[0].x,.63);close(next.pens[1].x,.37);
});

test('occlusion, paused video, swapped calibration and a fresh frame reset contact without a phantom hit',()=>{
  const tr=createPenTracker(colors), pen=(x,y)=>[{x,y,marker:cyan}];
  sample(tr,pen(.26,.48),100);sample(tr,[],130);
  assert.deepEqual(sample(tr,pen(.26,.65),160).hits,[]);
  assert.deepEqual(sample(tr,pen(.26,.43),220).hits,[]);
  assert.deepEqual(sample(tr,pen(.26,.65),880).hits,[]);
  tr.configure({colors:[pink,cyan]});
  const changed=sample(tr,pen(.26,.64),920);
  assert.equal(changed.pens[0],null);assert.ok(changed.pens[1]);assert.equal(changed.hits.length,0);
  tr.reset();assert.deepEqual(tr.update(null,960,zones),{pens:[null,null],hits:[]});
  const uncalibrated=createPenTracker({mode:'color'});assert.deepEqual(sample(uncalibrated,pen(.4,.4),0).pens,[null,null]);
});

test('a rotated stream and a repeated video timestamp cannot generate a hit',()=>{
  const tr=createPenTracker(colors);
  sample(tr,[{x:.3,y:.49,marker:cyan}],100);
  const turn=y=>scene([{x:.3,y,marker:cyan}],[],120,160);
  assert.deepEqual(tr.update(turn(.64),132,zones).hits,[]);
  tr.update(turn(.50),166,zones);
  assert.equal(tr.update(turn(.64),200,zones).hits.length,1);
  assert.deepEqual(tr.update(turn(.64),200,zones).hits,[]);
});

test('contact needs downward speed, a preceding lift and a crossing inside the zone',()=>{
  const tr=createPenTracker(colors);
  let now=0;
  const feed=(x,y)=>{const r=sample(tr,[{x,y,marker:cyan}],now);now+=60;return r.hits;};
  assert.deepEqual(feed(.17,.65),[],'appearing inside');
  assert.deepEqual(feed(.17,.52),[]);
  for(const y of [.53,.54,.55,.56,.57,.58,.59,.60,.61,.62])assert.deepEqual(feed(.17,y),[],'slow drift');
  feed(.25,.5);feed(.38,.51);feed(.50,.52);
  assert.deepEqual(feed(.50,.64),[],'gap between zones');
  assert.deepEqual(feed(.42,.65),[],'sideways entrance below strike line');
  feed(.4,.5);assert.equal(feed(.4,.65)[0].zoneId,'left');
});

test('one downstroke cannot hit two vertically stacked rows; fast and slow thresholds differ',()=>{
  const rows=[{id:'upper',x:.1,y:.5,width:.6,height:.14},{id:'lower',x:.1,y:.62,width:.6,height:.15}];
  function run(sensitivity){
    const tr=createPenTracker({...colors,sensitivity});const hits=[];
    for(const [now,y] of [[0,.44],[100,.47],[180,.51],[230,.57],[280,.64]]){
      hits.push(...sample(tr,[{x:.33,y,marker:cyan}],now,rows).hits);
    }
    return hits.map(h=>h.zoneId);
  }
  assert.deepEqual(run('soft'),['upper']);assert.deepEqual(run('firm'),['lower']);
});
