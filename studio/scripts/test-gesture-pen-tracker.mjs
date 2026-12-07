import test from 'node:test';
import {sampleShaftReference} from '../Resources/gesture-player/pen-shaft-vision.mjs';
import assert from 'node:assert/strict';
import {createPenTracker,penStrikeTarget,samplePenColor,samplePenOutline,validPenOutline,samplePenFocus,validPenFocus,cropPenPixels} from '../Resources/gesture-player/pen-tracker.mjs';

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

test('colour calibration samples coloured caps and neutral shafts, rejecting a plain wall or empty frame',()=>{
  const frame=scene([{x:.2,y:.55,marker:cyan},{x:.8,y:.55,marker:pink}]);
  assert.deepEqual(samplePenColor(frame,.2,.55),cyan);assert.deepEqual(samplePenColor(frame,.8,.55),pink);
  assert.deepEqual(samplePenColor(frame,.2,.45),black);assert.equal(samplePenColor(frame,.5,.8),null);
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
  const uncalibrated=createPenTracker({mode:'color'});const first=sample(uncalibrated,pen(.4,.4),0);
  assert.equal(first.pens.filter(Boolean).length,1);assert.deepEqual(first.hits,[]);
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

test('short wrist rolls stay inside one drum and land once per downstroke at multiple camera rates',()=>{
  for(const fps of [24,30,60,90]){
    const tracker=createPenTracker(colors), hits=[];
    for(let i=0;i<=fps;i++){
      const time=i*1000/fps;
      // The entire roll stays below the old top-edge trigger.
      const y=.75-.036*Math.cos(2*Math.PI*4*time/1000);
      hits.push(...sample(tracker,[{x:.24,y,marker:cyan}],time).hits.map(h=>h.zoneId));
    }
    assert.deepEqual(hits,Array(4).fill('left'),'fps='+fps);
  }
});

test('open lanes play at different heights and a diagonal downstroke can land in the neighbouring lane',()=>{
  const lanes=[{id:'a',x:0,y:0,width:.5,height:1},{id:'b',x:.5,y:0,width:.5,height:1}];
  const tracker=createPenTracker(colors),hits=[];
  for(const [time,x,y] of [[0,.42,.35],[25,.44,.355],[50,.51,.40],[75,.54,.47],
      [100,.55,.50],[130,.59,.45],[165,.67,.40],[200,.68,.45],[245,.68,.52],
      [300,.68,.51],[340,.68,.52]]){
    hits.push(...sample(tracker,[{x,y,marker:cyan}],time,lanes).hits);
  }
  assert.deepEqual(hits.map(h=>h.zoneId),['b','b']);
  const idle=createPenTracker(colors);
  const hover=[.27,.31,.37,.41,.48,.56,.64,.70].flatMap((x,i)=>
    sample(idle,[{x,y:.71+(i%2)*.008,marker:cyan}],i*33,lanes).hits);
  assert.deepEqual(hover,[],'sweeping across lanes or holding a pen is silent');
});

test('aiming uses the same soft fringe as a hit, while gaps between equally near pieces remain neutral',()=>{
  const tracker=createPenTracker(colors),shortZones=[{id:'snare',x:.2,y:.4,width:.3,height:.3}];
  assert.equal(penStrikeTarget({x:.54,y:.54},shortZones),'snare');
  assert.equal(penStrikeTarget({x:.59,y:.54},shortZones),null);
  assert.equal(penStrikeTarget({x:.50,y:.7},zones),null);
  assert.equal(penStrikeTarget(null,shortZones),null);
  sample(tracker,[{x:.54,y:.5,marker:cyan}],0,shortZones);
  const [r]=sample(tracker,[{x:.54,y:.56,marker:cyan}],40,shortZones).hits;
  assert.equal(r.zoneId,'snare');
});

test('a fast pass across two drumheads still reports the first one and softer taps produce lower MIDI velocity',()=>{
  const heads=[{id:'snare',x:.1,y:.55,width:.8,height:.04},{id:'kick',x:.1,y:.62,width:.8,height:.08}];
  function down(a,b,dt,layout){
    const tr=createPenTracker(colors);
    sample(tr,[{x:.35,y:a,marker:cyan}],0,layout);
    return sample(tr,[{x:.35,y:b,marker:cyan}],dt,layout).hits;
  }
  const [fast]=down(.48,.68,50,heads);
  assert.equal(fast.zoneId,'snare');
  const [soft]=down(.67,.71,60,zones);
  assert.equal(soft.zoneId,'left');
  assert.ok(soft.velocity<fast.velocity);
});

test('a short tap near the outgoing rim plays its tom, while a stroke through that rim can reach the snare below',()=>{
  const kit=[{id:'tom',x:.28,y:.32,width:.22,height:.18},{id:'snare',x:.2,y:.6,width:.25,height:.21}];
  function play(ys){
    const tr=createPenTracker(colors);
    return ys.flatMap((y,i)=>sample(tr,[{x:.34,y,marker:cyan}],i*40,kit).hits.map(h=>h.zoneId));
  }
  assert.deepEqual(play([.41,.465,.465,.465,.41]),['tom']);
  assert.deepEqual(play([.41,.465,.52,.575,.63,.68,.68]),['snare']);
  assert.deepEqual(play([.41,.465,.41,.465,.41]),['tom','tom']);
});

test('a spatial drum sounds just above its own rim while the space between neighbouring drums stays silent',()=>{
  const snare={id:'snare',x:.20,y:.60,width:.25,height:.21,aimAbove:.14};
  const tom={id:'tom',x:.62,y:.6,width:.25,height:.21,aimAbove:.14};
  const kit=[snare,tom];
  const pulse=(tracker,x,y,t)=>sample(tracker,[{x,y,marker:cyan}],t,kit).hits.map(hit=>hit.zoneId);
  assert.equal(penStrikeTarget({x:.32,y:.49},kit),'snare');
  assert.equal(penStrikeTarget({x:.74,y:.49},kit),'tom');
  assert.equal(penStrikeTarget({x:.53,y:.49},kit),null);
  assert.equal(penStrikeTarget({x:.32,y:.40},kit),null);
  const upper=createPenTracker(colors);
  assert.deepEqual(pulse(upper,.32,.48,0),[]);
  assert.deepEqual(pulse(upper,.32,.53,40),['snare']);
  const second=createPenTracker(colors);
  assert.deepEqual(pulse(second,.74,.48,0),[]);
  assert.deepEqual(pulse(second,.74,.53,40),['tom']);
});

test('a measured stop after positioning rearms the next downstroke without a preliminary lift',()=>{
  const tracker=createPenTracker(colors);
  const lane=[{id:'snare',x:0,y:0,width:1,height:1}];
  const play=(y,t)=>sample(tracker,[{x:.32,y,marker:cyan}],t,lane).hits.map(hit=>hit.zoneId);
  const attacks=[];
  for(const [t,y] of [[0,.52],[35,.57],[70,.63],[105,.65]])attacks.push(...play(y,t));
  assert.deepEqual(attacks,['snare']);
  for(let t=140;t<=560;t+=35)assert.deepEqual(play(.65,t),[],'holding at the new height stays silent');
  for(const [t,y] of [[595,.67],[630,.70],[665,.74]])attacks.push(...play(y,t));
  assert.deepEqual(attacks,['snare','snare']);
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

// A shaded green barrel and a backlit grip against cabinet and window edges.
// This is procedurally drawn and contains no camera photographs.
function markerScene({tip=.4,hand=true,ink=[133,177,112],x=.7,marks=true}={}) {
  const w=240,h=180, marksList=marks ? [[18,40,4,73,[70,70,64]],[152,24,3,72,[55,57,53]],[211,52,3,53,[75,71,70]]] : [];
  const frame=scene([],marksList,w,h);
  const start=Math.round(tip*h),end=start+43,left=Math.round(x*w);
  function set(px,py,rgb) {if(px>=0 && px<w && py>=0 && py<h) frame.data.set([...rgb,255],(py*w+px)*4);}
  for(let y=start;y<=end;y++)for(let d=-3;d<=3;d++) {
    const shift=.63+.34*(d+3)/6;
    set(left+d-Math.floor((y-start)/21),y,ink.map(channel=>Math.round(channel*shift)));
  }
  if(hand)for(let y=end+1;y<end+22;y++)for(let px=left-15;px<left+12;px++)set(px,y,[143,103,82]);
  return frame;
}

test('an upright shaded coloured barrel displaces still architectural edges and follows the free end to a strike',()=>{
  const tracker=createPenTracker();
  for(const [time,tip] of [[0,.39],[32,.44],[64,.53],[96,.64]]) {
    const {pens,hits}=tracker.update(markerScene({tip}),time,zones);
    assert.equal(pens.filter(Boolean).length,1,'one visible pen');
    const point=pens.find(Boolean);
    close(point.x,.70);close(point.y,tip,.025);
    assert.deepEqual(hits.map(h=>h.zoneId),tip>.60?['right']:[]);
  }
  // The closed hand/skin-colour cue disappears. Keep the same physical end
  // and do not jump an entire barrel length during a stationary hold.
  const held=tracker.update(markerScene({tip:.64,hand:false}),128,zones);
  close(held.pens.find(Boolean).y,.64,.025);
  assert.deepEqual(held.hits,[]);
});

test('explicit upper and lower end work in both modes and changing ends clears strike history',()=>{
  const frame=markerScene({tip:.43,hand:false});
  const swatch=samplePenColor(frame,.699,.46);
  assert.ok(swatch);
  for (const mode of ['shape','color']){
    const tracker=createPenTracker({mode,colors:[swatch,null],tipEnd:'upper'});
    close(tracker.update(frame,0,zones).pens.find(Boolean).y,.43);
    tracker.configure({tipEnd:'lower'});
    const result=tracker.update(frame,38,zones);
    close(result.pens.find(Boolean).y,.43+43/180);
    assert.deepEqual(result.hits,[]);
  }
});

test('sampling a barrel chooses the tapped pen over a same-colour pen on the other side',()=>{
  const frame=scene([{x:.25,y:.62,ink:cyan},{x:.75,y:.62,ink:cyan}]);
  const tracker=createPenTracker({mode:'color',colors:[cyan,null],tipEnd:'lower'});
  tracker.anchor(0,{x:.75,y:.48});
  const {pens,hits}=tracker.update(frame,0,zones);
  close(pens[0].x,.75);
  assert.equal(pens[1],null);assert.deepEqual(hits,[]);
});

test('a dark shaft entering a cluttered room remains tracked when held still',()=>{
  const tracker=createPenTracker();
  const edges=[{x:.12,y:.72},{x:.44,y:.79},{x:.9,y:.71}];
  assert.equal(sample(tracker,edges,0).pens.filter(Boolean).length,0);
  for(const time of [32,64,96,128]){
    const result=sample(tracker,[...edges,{x:.73,y:.54}],time);
    assert.equal(result.pens.filter(Boolean).length,1);
    close(result.pens.find(Boolean).x,.73);assert.deepEqual(result.hits,[]);
  }
});

test('a pale translucent barrel can be sampled but an isolated colour speck is not a swatch',()=>{
  const pale=[161,184,157];
  const frame=scene([{x:.7,y:.59,ink:pale}],[[30,40,1,1,pale]]);
  assert.equal(samplePenColor(frame,30/159,40/119),null);
  const swatch=samplePenColor(frame,.7,.47);
  assert.deepEqual(swatch,pale);
  const tracker=createPenTracker({mode:'color',colors:[swatch,null],tipEnd:'upper'});
  const {pens}=tracker.update(frame,0);
  assert.ok(pens[0]);close(pens[0].x,.7);
});

test('sample a glossy stripe from its surrounding coloured barrel, and reject a large flat patch of that colour',()=>{
  const ink=[143,191,163];
  const frame=scene([],[[40,24,9,54,ink],[44,25,1,52,[245,246,244]],[90,0,69,119,ink]]);
  assert.deepEqual(samplePenColor(frame,44/159,50/119),ink);
  assert.equal(samplePenColor(frame,115/159,62/119),null);
});

test('a translucent stripe showing the coloured wall still samples the neighbouring barrel',()=>{
  const wall=[221,188,162],ink=[76,162,92];
  const frame=scene([],[[0,0,240,180,wall],[70,30,5,55,ink],[72,30,1,55,wall]],240,180);
  const color=samplePenColor(frame,72/239,60/179);
  assert.deepEqual(color,ink);
  assert.equal(samplePenColor(frame,.8,.4),null);
  const tracker=createPenTracker({mode:'color',colors:[color,null]});
  const result=tracker.update(frame,0);
  close(result.pens[0].x,72/239);
  assert.equal(result.pens[1],null);
});

test('long neutral shafts can be calibrated by luminance without tracking light walls or dark squares',()=>{
  for(const ink of [[32,32,32],[247,246,245]]){
    const frame=scene([{x:.7,y:.59,ink}],[[32,34,11,11,ink]]);
    assert.deepEqual(samplePenColor(frame,.7,.46),ink);
    assert.equal(samplePenColor(frame,.22,.32),null);
    const tracker=createPenTracker({mode:'color',colors:[ink,null]});
    const {pens}=tracker.update(frame,0);
    close(pens[0].x,.7);close(pens[0].y,.59);
    assert.equal(pens[1],null);
  }
});

for (const [fps,period] of [[30,125],[30,100],[60,125],[60,100]]) test(
  'two pens play clean '+(1000/period)+' Hz rolls at '+fps+' FPS, automatically and after sampling',()=>{
  for(const options of [{mode:'color'},colors,{mode:'shape'}]){
    const tracker=createPenTracker(options),hits=[[],[]];
    for(let frame=0;frame<2*fps;frame++){
      const time=frame*1000/fps;
      const y=p=>.59-.078*Math.cos(p*Math.PI*2/period);
      const pens=[{x:.25,y:y(time),marker:cyan},{x:.76,y:y(time),marker:pink}];
      for(const hit of sample(tracker,pens,time).hits)hits[hit.pen].push(hit.zoneId);
    }
    const expected=2000/period;
    assert.deepEqual(hits[0],Array(expected).fill('left'),JSON.stringify(options));
    assert.deepEqual(hits[1],Array(expected).fill('right'),JSON.stringify(options));
    for(let frame=2*fps;frame<2*fps+6;frame++){
      const still=sample(tracker,[{x:.25,y:.52,marker:cyan},{x:.76,y:.52,marker:pink}],frame*1000/fps);
      assert.deepEqual(still.hits,[]);
    }
  }
});

const darkGrey=[168,170,166],lightGrey=[188,189,190],wall=[178,180,177];
const faintFrame=(tips=[],marks=[])=>scene([],[[0,0,160,120,wall],...tips.map(([x,y,ink])=>[x-1,y-24,3,25,ink]),...marks]);
const imagePoint=(x,y)=>({x:x/159,y:y/119});

test('a pale grey shaft blended into the wall is playable from a single sample or two marked points',()=>{
  const pens=[[40,58,darkGrey],[120,58,lightGrey]],frame=faintFrame(pens);
  const middle=imagePoint(40,44),tip=imagePoint(120,58);
  assert.equal(samplePenColor(frame,middle.x,middle.y),null);
  const left=samplePenOutline(frame,middle),right=samplePenOutline(frame,tip,imagePoint(120,42));
  assert.ok(validPenOutline(left));assert.ok(validPenOutline(right));
  assert.equal(left.polarity,-1);assert.equal(right.polarity,1);
  const tracker=createPenTracker({mode:'color',outlines:[left,right]});
  const hits=[[],[]];
  for(let i=0;i<120;i++){
    const y=Math.round(67-11*Math.cos(i*Math.PI/3));
    const result=tracker.update(faintFrame([[40,y,darkGrey],[120,y,lightGrey]]),i*1000/60,zones);
    for(const h of result.hits)hits[h.pen].push(h.zoneId);
  }
  assert.deepEqual(hits,[Array(20).fill('left'),Array(20).fill('right')]);
  assert.deepEqual(tracker.update(faintFrame(),2000,zones),{pens:[null,null],hits:[]});
  // Stored outline polarity distinguishes the sticks even on opposite sides.
  tracker.reset();
  const crossed=tracker.update(faintFrame([[120,58,darkGrey],[40,58,lightGrey]]),2100,zones);
  close(crossed.pens[0].x,.75);close(crossed.pens[1].x,.25);
});

test('marking the exposed upper tip overrides the default lower end for this shaft alone',()=>{
  const frame=faintFrame([[42,69,darkGrey]]);
  const upper=samplePenOutline(frame,imagePoint(42,45),imagePoint(42,59));
  assert.ok(validPenOutline(upper));
  const tracker=createPenTracker({mode:'color',outlines:[upper,upper]});
  const {pens,hits}=tracker.update(frame,0,zones);
  assert.equal(pens.filter(Boolean).length,1);close(pens.find(Boolean).y,45/119);
  assert.deepEqual(hits,[]);
});

test('Automatic restores a close-up and an outline on two stationary low-contrast shafts',()=>{
  const frame=faintFrame([[38,67,darkGrey],[119,62,lightGrey]]);
  const tip=imagePoint(38,43),mid=imagePoint(38,56);
  const closeup=samplePenFocus(frame,tip,mid);
  const outline=samplePenOutline(frame,imagePoint(119,38),imagePoint(119,53));
  assert.ok(closeup && outline);
  const tracker=createPenTracker({mode:'shape',focusRefs:[closeup,null],outlines:[null,outline]});
  const {pens,hits}=tracker.update(frame,0,zones);
  close(pens[0].x,tip.x);close(pens[0].y,tip.y);
  close(pens[1].x,119/159);close(pens[1].y,38/119);
  assert.deepEqual(hits,[]);
});

test('Automatic uses one marked pen and continues to find an unmarked pen in its own slot',()=>{
  const frame=faintFrame([[115,65,darkGrey]],[[35,33,4,32,black]]);
  const outline=samplePenOutline(frame,imagePoint(115,41),imagePoint(115,55));
  assert.ok(outline);
  for(const slot of [0,1]){
    const outlines=[null,null];outlines[slot]=outline;
    const tracker=createPenTracker({mode:'shape',outlines});
    const {pens,hits}=tracker.update(frame,0,zones);
    close(pens[slot].x,115/159);close(pens[slot].y,41/119);
    close(pens[1-slot].x,37/159);assert.deepEqual(hits,[]);
    const alone=tracker.update(faintFrame([[115,65,darkGrey]]),32,zones);
    assert.ok(alone.pens[slot]);assert.equal(alone.pens[1-slot],null);
  }
});

test('flat walls, a single boundary and two points marked across different faint shafts do not calibrate',()=>{
  const blank=faintFrame([],[[0,0,76,120,darkGrey]]);
  for(const x of [30,75,80])assert.equal(samplePenOutline(blank,imagePoint(x,45),imagePoint(x,65)),null);
  const frame=faintFrame([[25,58,darkGrey],[125,58,lightGrey]]);
  assert.equal(samplePenOutline(frame,imagePoint(25,58),imagePoint(125,42)),null);
  assert.equal(samplePenOutline(frame,imagePoint(25,58),imagePoint(25,58)),null);
  assert.equal(validPenOutline({rgb:darkGrey,contrast:3}),false);
});

test('unsampled faint pens start on motion, hold a stationary cursor and disappear without a phantom hit',()=>{
  const tracker=createPenTracker({mode:'shape'});
  const marks=[[78,20,4,28,lightGrey]];
  assert.deepEqual(tracker.update(faintFrame([],marks),0,zones),{pens:[null,null],hits:[]});
  for(const ms of [33,66,99,132]){
    const result=tracker.update(faintFrame([[40,58,darkGrey],[120,58,lightGrey]],marks),ms,zones);
    assert.equal(result.pens.filter(Boolean).length,2);assert.deepEqual(result.hits,[]);
  }
  assert.deepEqual(tracker.update(faintFrame([],marks),165,zones),{pens:[null,null],hits:[]});
});

test('a camera exposure change cannot acquire the stationary edge of a faint object as a pen',()=>{
  const tracker=createPenTracker();
  const dim=faintFrame([],[[50,40,3,27,darkGrey]]);
  const bright={...dim,data:Uint8ClampedArray.from(dim.data,(n,i)=>i%4===3 ? n : n+18)};
  assert.deepEqual(tracker.update(dim,0,zones),{pens:[null,null],hits:[]});
  assert.deepEqual(tracker.update(bright,33,zones),{pens:[null,null],hits:[]});
});

function roomFrame(sticks=[],clutter=true){
  const w=640,h=480,wall=[197,198,195],green=[65,115,95],marks=[[0,0,w,h,wall]];
  if(clutter)for(let i=0;i<23;i++)marks.push([280+i%11*32,40+Math.floor(i/11)*128,6,68,green]);
  for(const [x,y,color=green] of sticks)marks.push([x,y-42,2,43,color]);
  return scene([],marks,w,h);
}

test('nearby source pixels recover a two-pixel pen rejected by full-room colour and outline sampling',()=>{
  const full=roomFrame([[155,244]]),tip={x:155.5/640,y:244/480},middle={x:155.5/640,y:218/480};
  assert.equal(samplePenColor(full,middle.x,middle.y),null);
  assert.equal(samplePenOutline(full,tip,middle),null);
  assert.equal(samplePenFocus(full,{x:.10,y:.3},{x:.10,y:.2}),null,'A marked wall is still a wall');
  const ref=samplePenFocus(full,tip,middle);
  assert.ok(validPenFocus(ref));assert.equal(ref.upper,false);
  const tr=createPenTracker({mode:'color',focusRefs:[ref,null]});
  const blank=scene(),hits=[];
  const run=(sticks,time)=>{
    const room=roomFrame(sticks);
    const result=tr.update(blank,time,zones,box=>cropPenPixels(room,box));
    hits.push(...result.hits);return result;
  };
  for(const [i,y] of [244,252,262,275,295,309].entries()){
    const pen=run([[155+i*3,y]],i*29).pens[0];
    assert.ok(pen);close(pen.x,(155+i*3)/640,.008);close(pen.y,y/480,.008);
  }
  assert.deepEqual(hits.map(h=>[h.pen,h.zoneId]),[[0,'left']]);
  assert.deepEqual(run([],200).pens,[null,null]);assert.ok(tr.regions[0]);
  assert.deepEqual(run([[170,300]],230).hits,[],'Reacquisition below a pad cannot create a strike');
});

test('a colour cap and its close-up barrel keep one identity while two neighbouring pens can roll together',()=>{
  const width=320,height=240,background=new Uint8ClampedArray(width*height*4);
  for(let i=0;i<background.length;i+=4)background.set([221,221,211,255],i);
  function cappedFrame(x,y,penCount){
    const data=background.slice();
    for(let pen=0;pen<penCount;pen++){
      const tx=(x+pen*.07)*width,ty=y*height,cap=pen ? pink : cyan;
      // A narrow pale collar separates the coloured cap from the dark shaft.
      for(let py=Math.floor(ty-44);py<=Math.ceil(ty+7);py++)for(let px=Math.floor(tx-7);px<=Math.ceil(tx+7);px++){
        const dx=px+.5-tx,dy=py+.5-ty;
        const color=dx*dx+dy*dy<=36 ? cap : Math.abs(dx)<2 && dy< -10 && dy> -43 ? black : null;
        if(color)data.set([...color,255],4*(py*width+px));
      }
    }
    return {data,width,height};
  }
  for(const penCount of [1,2]){
    const tr=createPenTracker({mode:'color',tipEnd:'lower'}),hits=[];
    for(let time=0,i=0;time<2400;time+=[24,32,20,26][i++%4]){
      const elapsed=time-865,phase=elapsed%360;
      const travel=elapsed<0 || elapsed>=1440 ? 0 : Math.max(0,Math.min(1,phase/100,(280-phase)/100));
      const frame=cappedFrame(time<450 ? .625 : .32,(time<450 ? .24 : .64)+.095*travel,penCount);
      const result=tr.update(frame,time,zones,box=>cropPenPixels(frame,box));
      if(elapsed<0)continue;
      assert.equal(result.pens.filter(Boolean).length,penCount,'physical pen count at '+time+' ms');
      hits.push(...result.hits);
    }
    const playingIds=new Set(hits.map(hit=>hit.pen));
    assert.equal(playingIds.size,penCount);
    for(const id of playingIds)assert.deepEqual(hits.filter(h=>h.pen===id).map(h=>h.zoneId),Array(4).fill('left'));
  }
});

test('a narrow moving pen can be acquired automatically in native-resolution windows before sampling',()=>{
  const tracker=createPenTracker(),wide=scene();
  const on=(x,t)=>{
    const room=roomFrame(x===null ? [] : [[x,195]],false);
    return tracker.update(wide,t,[],box=>cropPenPixels(room,box));
  };
  for(let t=0;t<360;t+=60)assert.deepEqual(on(null,t).pens,[null,null]);
  let found=null;
  for(let t=360;t<1050;t+=60)found=on(125+Math.floor((t-360)/60)*2,t).pens.find(Boolean)||found;
  assert.ok(found);close(found.y,195/480,.012);
});

test('a slow camera can search for a moved reference across frames without inventing a drum crossing',()=>{
  const original=roomFrame([[155,244]],false),wide=scene();
  const ref=samplePenFocus(original,{x:155.5/640,y:244/480},{x:155.5/640,y:216/480});
  const tracker=createPenTracker({mode:'color',focusRefs:[ref,null]});
  const at=(x,y,t)=>{
    const frame=roomFrame([[x,y]],false);
    return tracker.update(wide,t,zones,box=>cropPenPixels(frame,box));
  };
  const movedX=470;
  let found,now=0;
  for(;now<30000;now+=300){
    const result=at(movedX,200,now);
    assert.deepEqual(result.hits,[]);
    if(result.pens[0]){found=result.pens[0];break;}
  }
  assert.ok(found,'slow but fresh frames must advance the search');
  close(found.x,movedX/640,.012);
  const next=at(movedX,305,now+300);
  assert.deepEqual(next.hits,[],'a 300ms hole cannot establish a strike');
});

test('a stationary marked pen anywhere in the camera is confirmed from new frames after a large move during calibration',()=>{
  const original=roomFrame([[155,244]],false),zero=scene(),empty=roomFrame([],false);
  const ref=samplePenFocus(original,{x:155.5/640,y:244/480},{x:155.5/640,y:216/480});
  assert.ok(validPenFocus(ref));
  for(const legacy of [false,true]){
    const model={...ref};if(legacy){delete model.signature;delete model.alternate;}
    const tracker=createPenTracker({mode:'color',focusRefs:[model,null]});
    const shifted=roomFrame([[470,305]],false);
    const step=(full,t)=>tracker.update(zero,t,zones,box=>cropPenPixels(full,box));
    const first=step(shifted,0);
    assert.deepEqual(first,{pens:[null,null],hits:[]},'a single distant glimpse must be silent');
    assert.deepEqual(step(empty,30).pens,[null,null]);
    let firstLock=-1;
    for(let frame=2;frame<=150;frame++){
      const result=step(shifted,frame*30);
      assert.deepEqual(result.hits,[],'reacquiring a stationary pen below the pad must not strike');
      if(result.pens[0]){close(result.pens[0].x,470/640,.012);close(result.pens[0].y,305/480,.012);firstLock=frame;break;}
    }
    assert.ok(firstLock>2,'previously saved and fresh references must both find the stationary pen');
    assert.deepEqual(step(empty,(firstLock+1)*30).pens,[null,null]);
  }
});

test('a partly covered grey shaft can rotate and relocate without sounding on the jump',()=>{
  const initial=faintFrame([[40,58,darkGrey]]),tip=imagePoint(40,58),mid=imagePoint(40,44);
  const ref=samplePenFocus(initial,tip,mid);assert.ok(ref);
  const moved=faintFrame();
  for(let j=0;j<15;j++)for(let i=-1;i<=1;i++){
    const x=117+i+Math.floor(j*.5),y=80-j;
    moved.data.set([...darkGrey,255],4*(y*moved.width+x));
  }
  const tracker=createPenTracker({mode:'color',focusRefs:[ref,null]});
  for(let i=0;i<160;i++){
    const result=tracker.update(moved,i*30,zones);
    assert.deepEqual(result.hits,[]);
    if(result.pens[0]){close(result.pens[0].x,117/160,.025);close(result.pens[0].y,80/120,.025);return;}
  }
  assert.fail('a change of both framing and visible shaft length prevented reacquisition');
});

test('a focused colour pen keeps its tip when its hue fades and only its outline matches',()=>{
  const original=roomFrame([[155,244]],false),faded=roomFrame([[155,244,[90,90,90]]],false),wide=scene();
  const ref=samplePenFocus(original,{x:155.5/640,y:244/480},{x:155.5/640,y:216/480});
  assert.ok(ref.alternate && !ref.outline);
  for(const model of [ref,{...ref,alternate:null}]){
    const tracker=createPenTracker({mode:'color',focusRefs:[model,null]});
    const step=(frame,time)=>tracker.update(wide,time,zones,box=>cropPenPixels(frame,box));
    assert.ok(step(original,0).pens[0]);
    const {pens,hits}=step(faded,17);
    assert.deepEqual(hits,[]);
    if(model.alternate){assert.ok(pens[0]);close(pens[0].x,155.5/640,.008);close(pens[0].y,244/480,.008);}
    else assert.equal(pens[0],null);
  }
});

test('two glossy dark barrels crossing a patterned background keep their marked free ends, including legacy highlight samples',()=>{
  const w=240,h=180,positions=[[50,42, .13],[134,44,-.60]];
  function rehearsal(drop,visible=true,exposure=1){
    const frame=scene([],[],w,h);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      let v=185+x*.12;
      if(x>105 && x<179 && y>66)v=76+16*Math.sin(x*.27);
      if((x>12 && x<17 && y<52) || (x>180 && x<187 && y<78))v=80;
      if(visible)for(const [px,py,slope] of positions){
        const depth=y-py-drop,offset=x-(px+slope*depth);
        if(depth<0 || depth>49 || Math.abs(offset)>Math.min(3.3,1.3+depth*.42))continue;
        v=depth<9 ? 45 : depth<17 ? 86 : 53;
        if(offset>1 && depth>12 && depth<37)v=139;
      }
      const p=4*(y*w+x);frame.data[p]=v*exposure;frame.data[p+1]=(v-5)*exposure;frame.data[p+2]=(v-9)*exposure;
    }
    return frame;
  }
  const first=rehearsal(0),tips=positions.map(([x,y])=>({x:x/w,y:y/h}));
  const models=positions.map(([x,y,slope],id)=>samplePenOutline(first,tips[id],{x:(x+slope*22)/w,y:(y+22)/h}));
  assert.ok(models.every(validPenOutline));
  for(const mode of ['shape','color']){
    const tracker=createPenTracker({mode,outlines:[models[0],{...models[1],contrast:3,polarity:1}]});
    tips.forEach((p,id)=>tracker.anchor(id,p));
    for(const [i,dy] of [0,1,4,10,16].entries()){
      const result=tracker.update(rehearsal(dy,true,.92),i*33);
      assert.deepEqual(result.hits,[]);
      for(const [id,p] of result.pens.entries()){
        assert.ok(p);close(p.x,tips[id].x,.025);close(p.y,tips[id].y+dy/h,.030);
      }
    }
    const gone=tracker.update(rehearsal(16,false,.92),180);
    assert.deepEqual(gone,{pens:[null,null],hits:[]});
  }
});

// Two marked grey shafts filmed at 320 × 240. Their tips move across fractional
// pixels, and each half swing is sampled at the actual camera frame rate.
function wristCamera(){
  const width=320,height=240,wall=new Uint8ClampedArray(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const light=190+Math.round(x/64);wall.set([light,light+1,light,255],4*(y*width+x));
  }
  const xs=[92,211],rest=.68,dxs=[-6,6];
  function render(tips,{side=0,tilt=0,capMask=0}={}){
    const data=wall.slice();
    for(const [k,fraction] of tips.entries()){
      if(fraction===null)continue;
      const x=xs[k]+side,y=fraction*height,dx=dxs[k]+tilt,dy=-46,len=Math.hypot(dx,dy);
      for(let j=Math.floor(y+dy-3);j<=Math.ceil(y+2);j++){
        for(let i=Math.floor(x+Math.min(0,dx)-3);i<=Math.ceil(x+Math.max(0,dx)+3);i++){
          const along=((i-x)*dx+(j-y)*dy)/len,across=((i-x)*dy-(j-y)*dx)/len;
          const alpha=Math.max(0,Math.min(1,2.05-Math.abs(across),along+.5-(k===0?capMask:0),len+.5-along));
          const index=(i+j*width)*4;
          for(let c=0;c<3;c++)data[index+c]+=(100+20*k+(c===1?1:0)-data[index+c])*alpha;
        }
      }
    }
    return {data,width,height};
  }
  const pixel=(x,y)=>({x:x/(width-1),y:y/(height-1)}),first=render([rest,rest]);
  const shaftRefs=xs.map((x,k)=>sampleShaftReference(first,pixel(x,rest*height),pixel(x+dxs[k]/2,rest*height-23)));
  const camera=createPenTracker({mode:'shaft',shaftRefs});
  return {rest,sample(tips,ms,options){
    const frame=render(tips,options);
    if(!options?.detail)return camera.update(frame,ms,zones,box=>cropPenPixels(frame,box));
    const detail=render(options.detail,{side:options.side,tilt:options.tilt});
    const pixels=new Uint32Array(detail.data.buffer);
    return camera.update(frame,ms,options.zones??zones,box=>{
      const width=Math.round(box.width*detail.width*2),height=Math.round(box.height*detail.height*2);
      const close=new Uint32Array(width*height);
      for(let y=0;y<height;y++)for(let x=0;x<width;x++){
        const px=Math.floor(box.x*detail.width+x/2),py=Math.floor(box.y*detail.height+y/2);
        close[y*width+x]=pixels[py*detail.width+px];
      }
      return {width,height,data:new Uint8ClampedArray(close.buffer)};
    });
  }};
}

test('wide and detailed measurements distinguish a settled pen from a continuing downstroke',()=>{
  for(const settling of [true,false]){
    const camera=wristCamera(),hits=[];
    for(let i=0;i<59;i++){
      const first=Math.max(0,Math.min(1,(i-4)/4)),second=Math.max(0,Math.min(1,(i-25)/4));
      const drift=settling ? 0 : .0018*Math.max(0,Math.min(17,i-8));
      const lift=Math.max(0,Math.min(1,(i-32)/4)),last=Math.max(0,Math.min(1,(i-39)/4));
      const y=camera.rest+.065*first+drift+.046*second-.060*lift+.042*last;
      // The close-up and wide fits can disagree on the tapered cap by a few
      // camera pixels. Keep both observations while varying the actual stroke.
      const offset=i>=8 && i<25 ? [0,-.007,-.001,-.006][i%4] : 0;
      const r=camera.sample([y,camera.rest],i*33,{detail:[y+offset,camera.rest]});
      for(const hit of r.hits){
        assert.deepEqual([hit.pen,hit.zoneId],[0,'left']);
        hits.push(i);
      }
    }
    const windows=settling ? [[5,8],[26,30],[40,44]] : [[5,8],[40,44]];
    assert.equal(hits.length,windows.length,'Observed frames '+hits.join(','));
    windows.forEach(([start,end],i)=>assert.ok(hits[i]>=start && hits[i]<=end));
  }
});

test('compact single and alternating wrist rolls produce one measured hit per downstroke at 30 and 60 FPS',()=>{
  for(const fps of [30,60])for(const [hands,rate,travel] of [[1,5,.018],[1,7.5,.022],[1,10,.022],[2,10,.022],[2,15,.022]]){
    const camera=wristCamera(),num=12,period=hands/rate,hitTimes=[];
    for(let frame=0;frame<=Math.ceil((num/rate+period+1)*fps);frame++){
      const time=frame/fps-.4;
      const ys=[0,1].map(k=>{
        const local=time-k/rate,cycle=Math.floor((local+1e-9)/period);
        if(k>=hands || local<0 || cycle*hands+k>=num)return camera.rest;
        return camera.rest+travel*(1-Math.cos(2*Math.PI*local/period))/2;
      });
      const r=camera.sample(ys,(time+.4)*1000);
      for(const hit of r.hits)hitTimes.push({...hit,time});
    }
    const name=hands+' hand(s), '+rate+' hits/s, '+fps+' fps';
    assert.equal(hitTimes.length,num,name);
    for(const [i,hit] of hitTimes.entries()){
      assert.equal(hit.pen,i%hands,name+' pen identity');
      assert.equal(hit.zoneId,i%hands===0?'left':'right',name+' instrument');
      const phase=(hit.time-i/rate)/period;
      assert.ok(phase>=0 && phase<=.65,name+' beat '+i+' occurs on its own downstroke, phase '+phase);
    }
  }
});

test('short tip tremor, sideways travel, rocking about a fixed tip and reappearing are silent',()=>{
  const camera=wristCamera(),fps=30;
  for(let i=0;i<168;i++){
    const theta=2*Math.PI*i/7,wave=(1-Math.cos(theta))/2;
    const tips=[camera.rest,camera.rest];
    let side=0,tilt=0;
    if(i<35)tips[0]+=.007*wave;
    else if(i<70)side=14*wave;
    else if(i<105)tilt=15*wave;
    else if(i<126)tips[0]=null;
    else tips[0]+=.07;
    const {hits}=camera.sample(tips,i*1000/fps,{side,tilt});
    assert.deepEqual(hits,[],'Quiet frame '+i);
  }
});

test('one marked pen can move silently between two toms and play the arriving head',()=>{
  const toms=[{id:'mid',x:.17,y:.62,width:.085,height:.16},{id:'high',x:.255,y:.62,width:.085,height:.16}];
  for(const [rate,fps] of [[4,30],[6,30],[8,60]])for(const playing of [false,true]){
    const camera=wristCamera(),hits=[],num=12;
    let previous=0;
    for(let i=0;i<Math.ceil(fps*(num/rate+.8));i++){
      const beat=(i/fps-.4)*rate;
      const which=Math.max(0,Math.min(num-1,Math.floor(beat)));
      const phase=beat<0?0:beat>=num?1:beat-which;
      const slide=which===num-1?0:Math.max(0,Math.min(1,(phase-.67)/.31));
      const ease=slide*slide*(3-2*slide);
      const side=-20.5*(which%2?1-ease:ease);
      const y=camera.rest+(playing && phase<.67?.05*Math.sin(Math.PI*phase/.67)**2:0);
      // On a fast lateral transit, a tapered grey cap can disappear from the
      // downsampled room image while it remains visible in the native crop.
      const capMask=Math.abs(side-previous)>6 ? 4 : 0;
      previous=side;
      const tips=[y,null],observed=camera.sample(tips,i*1000/fps,{side,capMask,detail:tips,zones:toms});
      for(const hit of observed.hits)hits.push([Math.floor(beat),hit.zoneId]);
    }
    const expected=playing?Array.from({length:num},(_,i)=>[i,i%2?'mid':'high']):[];
    assert.deepEqual(hits,expected,rate+' tom transfers/second');
  }
});
