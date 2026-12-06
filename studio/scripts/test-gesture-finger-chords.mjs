import test from "node:test";
import assert from "node:assert/strict";
import {
  layouts, scales, createGestureMapper, createPairedGestureMapper,
  getGestureLegend, getFingerChordChoices, defaultFingerSlots, jazzFingerSlots,
  normalizeChordSlot, convertChordSlot, maximumChordNotes, replacePersonalScales
} from "../Resources/gesture-player/music.mjs";
import {createExpressiveHelperBank} from "../Resources/gesture-player/expressive-helpers.mjs";
import {createGestureOutput} from "../Resources/gesture-player/output.mjs";
import {createSongDraft,compileSong} from "../Resources/gesture-player/song-library.mjs";

function landmarks(count, {angle=0, mirror=false, cx=.5, cy=.62, width=640, height=480,bentPinch=null} = {}) {
  const p = Array.from({length:21}, () => [0,0]);
  p[1]=[-.24,-.3];p[2]=[-.47,-.48];
  p[3]=count===5?[-.67,-.65]:[-.44,-.65];
  p[4]=count===5?[-.86,-.74]:[-.25,-.76];
  const knuckles=[[-.4,-.9],[0,-1],[.27,-.94],[.54,-.8]];
  for(let f=0;f<4;f++) {
    const [x,y]=knuckles[f], i=5+4*f;
    p[i]=[x,y];p[i+1]=[x,y-.32];
    p[i+2]=[x+.025,y-(f<count?.54:.19)];
    p[i+3]=[x+.02,y-(f<count?.78:.04)];
  }
  if (bentPinch) {
    const target=bentPinch==="bend"?8:12;
    p[target]=target===8?[-.28,-1.2]:[.12,-1.21];
    p[4]=[...p[target]];
  }
  return p.map(([x,y]) => {
    const rx=x*Math.cos(angle)-y*Math.sin(angle),ry=x*Math.sin(angle)+y*Math.cos(angle);
    return {x:cx+.13*rx*(mirror?-1:1)*height/width,y:cy+.13*ry};
  });
}
const sample = (mapper, count, time, opts={}) => mapper.update(
  {landmarks:[landmarks(count,opts)]}, {width:opts.width||640,height:opts.height||480,timestamp:time}
);
const pitches = f => f.pitches.map(item=>item.pitch);
const approx = (a,b) => assert.ok(Math.abs(a-b)<1e-8, `${a} vs ${b}`);

test("one through five fingers and fist are invariant under rotation, mirror and viewport aspect",()=>{
  for(const mirror of [false,true]) for(const angle of [-1,0,1]) for(const size of [[640,480],[320,586]]) {
    const mapper=createGestureMapper({layout:"fingerChords",mirror});
    for(let count=0;count<=5;count++){
      const opts={angle, mirror, width:size[0],height:size[1]};
      const t=count*300;
      assert.equal(sample(mapper,count,t,opts).hands[0].count,count);
      const frame=sample(mapper,count,t+120,opts);
      assert.equal(frame.hands[0].stableCount,count);
      assert.deepEqual(pitches(frame),count?getGestureLegend().fingers[count-1].pitches:[]);
    }
  }
});
test("only a stable change switches harmony; fist and loss release and rearm the same slot",()=>{
  const map=createGestureMapper({layout:"fingerChords"});
  assert.deepEqual(pitches(sample(map,1,0)),[]);
  assert.deepEqual(pitches(sample(map,1,110)),[60,64,67]);
  sample(map,2,130);
  assert.deepEqual(pitches(sample(map,2,150)),[60,64,67]);
  sample(map,3,170);
  assert.deepEqual(pitches(sample(map,3,270)),[64,67,71]);
  sample(map,0,290);
  assert.deepEqual(pitches(sample(map,0,390)),[]);
  sample(map,3,440);
  assert.deepEqual(pitches(sample(map,3,550)),[64,67,71]);
  assert.deepEqual(map.update({landmarks:[]}).pitches,[]);
  assert.deepEqual(pitches(sample(map,3,580)),[]);
});
test("a single side error on a slow visible finger chord is bounded by the chosen hold and 250 ms",()=>{
  for (const [gap,interval,keep] of [[250,165,true],[250,249,true],[120,165,false],[1000,250,false]]) {
    const mapper=createGestureMapper({layout:"fingerChords",noteGapMS:gap});
    const frame=(timestamp,side)=>mapper.update({
      landmarks:[landmarks(3)], handedness:[[{categoryName:side,score:.99}]]
    },{width:640,height:480,timestamp});
    frame(0,"Left");
    const held=frame(110,"Left");
    assert.deepEqual(pitches(held),[64,67,71]);
    assert.deepEqual(pitches(frame(110+interval,"Right")),keep?pitches(held):[]);
    if (keep) assert.deepEqual(pitches(frame(120+interval,"Right")),[]);
  }
});
test("same finger chord yields stable voices and two continuous same-hand axes",()=>{
  const map=createGestureMapper({layout:"expressiveChords"});
  sample(map,2,0);
  const low=sample(map,2,110);
  const high=sample(map,2,230,{cy:.44,angle:.35});
  assert.deepEqual(pitches(low),[62,65,69]);
  assert.deepEqual(pitches(high),pitches(low));
  assert.ok(high.hands[0].expression>low.hands[0].expression);
  assert.ok(Math.abs(high.hands[0].filter-low.hands[0].filter)>.1);
  const helper=createGestureMapper({layout:"multiHelper"});
  sample(helper,3,0);const frame=sample(helper,3,110);
  assert.equal(frame.hands[0].stableCount,3);assert.deepEqual(pitches(frame),[]);
});
test("presets use exact pitch arrays for fingers and display labels, tuned degrees survive",()=>{
  assert.deepEqual(getGestureLegend().fingers.map(s=>s.label),["C","Dm","Em","F","G"]);
  assert.deepEqual(getGestureLegend({chordSlots:jazzFingerSlots}).fingers.map(s=>s.label),["Dm7","G7","Cmaj7","Fmaj7","Am7"]);
  const opts={scale:"ussak53",root:57,chordSlots:["2/7","5/7","1/7","4/7","6/7"]};
  const legend=getGestureLegend(opts);
  const map=createGestureMapper({layout:"fingerChords",...opts});sample(map,1,0);
  const frame=sample(map,1,101);
  assert.deepEqual(pitches(frame),legend.fingers[0].pitches);
  assert.equal(frame.hands[0].chordLabel,legend.fingers[0].label);
  assert.ok(pitches(frame).some(p=>!Number.isInteger(p)));
  assert.throws(()=>getGestureLegend({chordSlots:["xyz",...defaultFingerSlots.slice(1)]}),RangeError);
});
test("on-camera lane boundaries cover the whole image and follow the actual held pinch",()=>{
  for(const scale of Object.keys(scales)) {
    const legend=getGestureLegend({scale}), lanes=legend.lanes;
    assert.equal(lanes.length,scales[scale].steps.length+(scales[scale].octavePeriodic ? 1 : 0));
    assert.equal(lanes[0].maxY,1);assert.equal(lanes.at(-1).minY,0);
    for(let i=1;i<lanes.length;i++)approx(lanes[i].maxY,lanes[i-1].minY);
    for(const lane of lanes) {
      const map=createGestureMapper({scale});
      const p=landmarks(5);
      const old=[0,5,9,13,17].reduce((sum,j)=>sum+p[j].y,0)/5;
      for(const pt of p)pt.y+=lane.y-old;
      map.update({landmarks:[p]});p[4]={...p[8]};
      const frame=map.update({landmarks:[p]});
      assert.equal(frame.hands[0].degree,lane.degree);
      assert.equal(frame.hands[0].pitchLabel,lane.label);
      assert.deepEqual(pitches(frame),[lane.pitch]);
    }
  }
});
test("all existing layouts and the paired note event format remain available",()=>{
  for(const id of ["note","chord","twoNotes","noteHelper","chordHelper","twoHelpers","helper"]) assert.ok(layouts[id]);
  const paired=createPairedGestureMapper(1,"notes",8),p=landmarks(5);
  assert.deepEqual(paired({landmarks:[p]},{}).hands,[null]);
  p[4]={...p[8]};
  const actual=paired({landmarks:[p]},{}).hands[0];
  assert.ok(actual.height>=0&&actual.height<=1&&Number.isInteger(actual.key));
});

test("finite references stop at documented degrees in melody, pinched and finger chords", () => {
  const reference = "ar.jins-sikah";
  const guide = getGestureLegend({scale:reference});
  assert.deepEqual(guide.lanes.map(lane => lane.pitch), [60,61.5,63.5]);
  assert.deepEqual(guide.lanes.map(lane => lane.pitches), [[60,63.5],[61.5],[63.5]]);
  assert.deepEqual(guide.fingers.map(finger => finger.pitches), [[60,63.5],[61.5],[63.5],[],[]]);
  const slots = getFingerChordChoices({scale:reference});
  assert.equal(slots.length, 56);
  assert.equal(slots.find(slot => slot.id === "5/7").label, "Degree 5 · Scale seventh · Outside reference");
  const map = createGestureMapper({scale:reference, layout:"fingerChords"});
  sample(map, 1, 0);
  assert.deepEqual(pitches(sample(map, 1, 110)), [60,63.5]);
  sample(map, 5, 230);
  assert.deepEqual(pitches(sample(map, 5, 340)), []);
  const wide = getGestureLegend({scale:"americas.bolivia-m0045", root:57});
  approx(wide.lanes.at(-1).pitch, 57+23.94);
  assert.deepEqual(wide.lanes.at(-1).pitches, [wide.lanes.at(-1).pitch]);
  // Even a fixed-quality override cannot play beyond a measured span.
  assert.deepEqual(getGestureLegend({scale:reference, chord:"major"}).lanes.at(-1).pitches, [63.5]);
});

test("the last playable MIDI root has a single visible lane and no out-of-range finger assignments", () => {
  const {lanes, fingers} = getGestureLegend({scale:"edo.128", root:127});
  assert.equal(lanes.length, 1);
  assert.deepEqual([lanes[0].minY, lanes[0].y, lanes[0].maxY], [0,.5,1]);
  assert.deepEqual(lanes[0].pitches, [127]);
  assert.deepEqual(fingers.map(finger => finger.pitches), [[127],[],[],[],[]]);
});

test("dense tuning windows keep every exact degree reachable with consistent finger chords", () => {
  for (const scale of ["edo.53", "edo.128"]) {
    const all = getGestureLegend({scale});
    const collected = [];
    for (let firstDegree=0; firstDegree<all.lanes.length; firstDegree+=8) {
      const options = {scale, firstDegree, degreeCount:8};
      const guide = getGestureLegend(options);
      assert.ok(guide.lanes.length<=8);
      assert.equal(guide.lanes[0].maxY,1);
      assert.equal(guide.lanes.at(-1).minY,0);
      collected.push(...guide.lanes.map(lane=>lane.pitch));
      const map=createGestureMapper(options), pose=landmarks(5);
      const initial=[0,5,9,13,17].reduce((sum,index)=>sum+pose[index].y,0)/5;
      for (const point of pose) point.y += guide.lanes[0].y-initial;
      map.update({landmarks:[pose]});pose[4]={...pose[8]};
      assert.deepEqual(pitches(map.update({landmarks:[pose]})),[guide.lanes[0].pitch]);
      const choices=getFingerChordChoices({scale,firstDegree});
      assert.deepEqual(choices.find(choice=>choice.id==="1/3").pitches,guide.fingers[0].pitches);
    }
    assert.deepEqual(collected,all.lanes.map(lane=>lane.pitch));
  }
  for (const options of [{firstDegree:-1},{firstDegree:.5},{degreeCount:0},{degreeCount:130}])
    assert.throws(()=>getGestureLegend(options),RangeError);
});

test("moving a three-finger chord nearer changes the depth control independently of height and wrist angle", () => {
  const map = createGestureMapper({layout:"expressiveChords", mirror:true});
  function sampleSize(size, time) {
    const pose = landmarks(3, {angle:.18});
    const center = key => [0,5,9,13,17].reduce((sum,i) => sum + pose[i][key],0)/5;
    const x = center("x"), y = center("y");
    const scaled = pose.map(p => ({x:x+(p.x-x)*size, y:y+(p.y-y)*size}));
    return map.update({landmarks:[scaled]}, {width:640,height:480,timestamp:time});
  }
  sampleSize(.7,0);
  const far = sampleSize(.7,120), near = sampleSize(1.5,200);
  assert.deepEqual(pitches(far),[64,67,71]);
  assert.deepEqual(pitches(near),pitches(far));
  const a=far.hands[0], b=near.hands[0];
  approx(a.expression,b.expression); approx(a.filter,b.filter);
  assert.ok(b.proximity-a.proximity > .5);
});

test("every Helper combination supplies all gesture measurements while keeping the paired height protocol", () => {
  for (const layout of ["helper","multiHelper","noteHelper","chordHelper","twoHelpers","fingerChordHelper"]) {
    for (const swap of [false,true]) {
      const map=createGestureMapper({layout,mirror:false,swap});
      const roles=swap ? [...layouts[layout].roles].reverse() : layouts[layout].roles;
      const points=roles.map((_,slot)=>landmarks(4,{cx:roles.length===1?.5:slot===0?.25:.75}));
      const sides=roles.map((_,slot)=>[{categoryName:slot===0?"Left":"Right",score:.98}]);
      const result={landmarks:points,handedness:sides};
      map.update(result,{timestamp:0});
      const frame=map.update(result,{timestamp:120});
      for (const helper of frame.hands.filter(hand=>["helper","multiHelper"].includes(hand.role))) {
        assert.equal(helper.stableCount,4,layout);
        assert.ok(Number.isFinite(helper.expression) && Number.isFinite(helper.proximity) && Number.isFinite(helper.filter),layout);
        assert.equal(typeof helper.pinched,"boolean");
        assert.equal(typeof helper.sustainPinched,"boolean");
        assert.deepEqual(helper.pitches,[]);
      }
    }
  }
  const paired=createPairedGestureMapper(2,"helper",8);
  const frame=paired({landmarks:[landmarks(4,{cx:.25}),landmarks(4,{cx:.75})]},{timestamp:0});
  assert.ok(frame.hands.every(hand=>hand && Object.keys(hand).sort().join()==="height,key"));
});

test("same-hand bend and sustain gestures hold the selected chord, then debounce a fresh shape; fist still releases", async () => {
  const controllers=["modulation","expression","filter","pitch","sustain"];
  const assignments=[{slot:0,mode:"chord",controllers,sustainMode:"latch"}];
  const map=createGestureMapper({layout:"expressiveChords",mirror:false,helperAssignments:assignments});
  const bank=createExpressiveHelperBank({assignments});
  const port={id:"chord",state:"connected",sent:[],send(bytes){this.sent.push([...bytes]);}};
  const output=await createGestureOutput({mode:"midi",port,controllers,helperTarget:"camera"});
  function perform(count,time,gesture,cx=.5) {
    const points=landmarks(count,{cx});
    if (gesture) points[4]={...points[gesture==="bend"?8:12]};
    const frame=map.update({landmarks:[points]},{timestamp:time});
    output.updateControls(pitches(frame),bank.update(frame.hands));
    return frame;
  }
  perform(4,0);const initial=perform(4,120);
  assert.deepEqual(pitches(initial),[65,69,72]);
  const bend=perform(1,180,"bend");
  assert.equal(bend.hands[0].count,1);assert.equal(bend.hands[0].chordFrozen,true);
  assert.deepEqual(pitches(bend),pitches(initial));
  const moved=perform(1,320,"bend",.61);
  assert.deepEqual(pitches(moved),pitches(initial));
  assert.ok(moved.hands[0].controls.pitch>.5);
  const pedal=perform(3,380,"sustain");
  assert.equal(pedal.hands[0].sustainPinched,true);
  assert.equal(pedal.hands[0].pinched,false);
  assert.equal(pedal.hands[0].controls.sustain,1);
  assert.deepEqual(pitches(pedal),pitches(initial));
  perform(3,520,"sustain");
  assert.equal(port.sent.filter(([s])=>(s>>4)===9).length,3,"an effect gesture reattacked the chord");
  assert.equal(port.sent.filter(([s])=>(s>>4)===8).length,0,"an effect gesture cut the chord");
  assert.deepEqual(pitches(perform(2,560)),pitches(initial));
  assert.deepEqual(pitches(perform(2,640)),pitches(initial));
  const changed=perform(2,670);
  assert.deepEqual(pitches(changed),[62,65,69]);
  assert.equal(changed.hands[0].controls.sustain,1);
  perform(0,720);
  const fist=perform(0,830);
  assert.deepEqual(pitches(fist),[]);assert.equal(fist.hands[0].controls.sustain,0);
  await output.close();
});

test("a curled pinch stays distinct from a tucked fist across rotation, mirroring and camera aspect", () => {
  for (const bentPinch of ["bend","sustain"]) for (const angle of [-1,0,1]) for (const mirror of [false,true])
    for (const [width,height] of [[640,480],[320,586]]) {
      const map=createGestureMapper({layout:"expressiveChords",mirror,controllers:["pitch","sustain"]});
      const opts={angle,mirror,width,height};
      sample(map,1,0,opts);const selected=sample(map,1,120,opts);
      const pinched=sample(map,0,180,{...opts,bentPinch});
      assert.equal(pinched.hands[0].count,0);
      assert.equal(pinched.hands[0].chordFrozen,true);
      assert.equal(pinched.hands[0].fist,false);
      assert.deepEqual(pitches(sample(map,0,400,{...opts,bentPinch})),pitches(selected));
      const opened=sample(map,1,440,opts);
      assert.equal(opened.hands[0].chordFrozen,false);
      assert.equal(opened.hands[0].sustainPinched,false);
      sample(map,0,480,opts);const closed=sample(map,0,590,opts);
      assert.deepEqual(pitches(closed),[]);assert.equal(closed.hands[0].fist,true);
    }
});

test("custom finger chords preserve preset pitch arrays and keep edits independent of the active mapper", () => {
  for (const chordSlots of [defaultFingerSlots,jazzFingerSlots,["1/major","2/minor","3/sus4","4/maj7","5/dom7"]]) {
    const custom=chordSlots.map(normalizeChordSlot);
    const options={scale:"ussak53",root:57,firstDegree:1};
    assert.deepEqual(getGestureLegend({...options,chordSlots:custom}).fingers,getGestureLegend({...options,chordSlots}).fingers);
  }
  assert.deepEqual(normalizeChordSlot("2/7"),{name:"",degree:1,degreeOffsets:[0,2,4,6]});
  const slot={name:"My intervals",degree:0,intervals:[0,3.8,7.02]};
  const chordSlots=[slot,...defaultFingerSlots.slice(1)];
  const map=createGestureMapper({layout:"fingerChords",chordSlots});
  slot.intervals[1]=4;slot.name="Later draft";
  sample(map,1,0);const active=sample(map,1,120);
  assert.deepEqual(pitches(active),[60,63.8,67.02]);
  assert.equal(active.hands[0].chordLabel,"My intervals");
});

test("custom scale degrees keep exact tuning, explicit intervals stay bounded and a chord cannot exceed voice capacity", async () => {
  const offsets={name:"",degree:1,degreeOffsets:[0,1,3]};
  const options={scale:"ussak53",root:57,chordSlots:[offsets,...defaultFingerSlots.slice(1)]};
  const actual=getGestureLegend(options).fingers[0].pitches;
  assert.deepEqual(actual,[1,2,4].map(index=>57+scales.ussak53.steps[index]));
  const finite=getGestureLegend({scale:"ar.jins-sikah",chordSlots:[
    {degree:0,degreeOffsets:[0,1,2]}, {degree:0,intervals:[0,1.5,7]},
    {degree:3,intervals:[0]}, "4/3", "5/3"
  ]}).fingers;
  assert.deepEqual(finite[0].pitches,[60,61.5,63.5]);
  assert.deepEqual(finite[1].pitches,[60,61.5]);
  assert.deepEqual(finite[2].pitches,[]);
  assert.deepEqual(getGestureLegend({root:127,chordSlots:[{degree:0,intervals:[0,.5,1]},...defaultFingerSlots.slice(1)]}).fingers[0].pitches,[127]);
  const maxSlot={degree:0,intervals:Array.from({length:maximumChordNotes},(_,index)=>index)};
  const notes=getGestureLegend({chordSlots:[maxSlot,...defaultFingerSlots.slice(1)]}).fingers[0].pitches;
  const port={id:"custom",state:"connected",sent:[],send(bytes){this.sent.push([...bytes]);}};
  const output=await createGestureOutput({mode:"midi",port,helper:null});
  output.update(notes);assert.equal(port.sent.filter(([status])=>(status>>4)===9).length,12);
  await output.close();
});

test("custom finger chord validation rejects ambiguous, repeated, nonfinite and oversized definitions", () => {
  const invalid=[null,[],{},"8/3",{degree:-1,intervals:[0]}, {degree:.5,intervals:[0]},
    {degree:129,intervals:[0]}, {degree:0,degreeOffsets:[0],intervals:[0]},
    {degree:0,degreeOffsets:[0,.5]}, {degree:0,degreeOffsets:[0,129]},
    {degree:0,intervals:[]}, {degree:0,intervals:[1,3]}, {degree:0,intervals:[0,4,4]},
    {degree:0,intervals:[0,7,4]}, {degree:0,intervals:[0,NaN]}, {degree:0,intervals:[0,Infinity]},
    {degree:0,intervals:[0,128]}, {degree:0,intervals:Array.from({length:13},(_,index)=>index)},
    {degree:0,intervals:[0],name:"x".repeat(81)}, {degree:0,intervals:[0],name:"x\ny"},
    {degree:0,intervals:[0],unsupported:true}];
  for (const slot of invalid) {
    assert.throws(()=>normalizeChordSlot(slot),RangeError);
    assert.throws(()=>getGestureLegend({chordSlots:[slot,...defaultFingerSlots.slice(1)]}),RangeError);
    assert.throws(()=>createGestureMapper({layout:"fingerChords",chordSlots:[slot,...defaultFingerSlots.slice(1)]}),RangeError);
  }
});

test("switching chord representation preserves jazz sevenths and exact fractional notes without quantization", () => {
  const seventh=convertChordSlot("2/7","intervals");
  assert.deepEqual(seventh,{name:"",degree:1,intervals:[0,3,7,10]});
  assert.deepEqual(convertChordSlot(seventh,"degrees"),normalizeChordSlot("2/7"));
  const original={name:"My cents",degree:0,intervals:[0,3.8,7.02]};
  assert.throws(()=>convertChordSlot(original,"degrees"),/exact degrees/);
  assert.deepEqual(original,{name:"My cents",degree:0,intervals:[0,3.8,7.02]});
  const tuning={scale:"ussak53",firstDegree:1};
  const degrees={name:"Makam chord",degree:1,degreeOffsets:[0,1,3]};
  const intervals=convertChordSlot(degrees,"intervals",tuning);
  assert.deepEqual(convertChordSlot(intervals,"degrees",tuning),degrees);
  const before=getGestureLegend({...tuning,root:57,chordSlots:[degrees,...defaultFingerSlots.slice(1)]}).fingers[0].pitches;
  const after=getGestureLegend({...tuning,root:57,chordSlots:[intervals,...defaultFingerSlots.slice(1)]}).fingers[0].pitches;
  assert.equal(after.length,before.length);before.forEach((pitch,index)=>approx(after[index],pitch));
});

test("chord representation conversion rejects notes beyond a finite reference instead of dropping them", () => {
  const tuning={scale:"ar.jins-sikah"};
  const degrees={name:"Finite",degree:0,degreeOffsets:[0,1,2]};
  const intervals=convertChordSlot(degrees,"intervals",tuning);
  assert.deepEqual(intervals,{name:"Finite",degree:0,intervals:[0,1.5,3.5]});
  assert.deepEqual(convertChordSlot(intervals,"degrees",tuning),degrees);
  for (const slot of ["1/3",{degree:3,intervals:[0]},{degree:2,intervals:[0,1]}])
    for (const mode of ["degrees","intervals"])
      assert.throws(()=>convertChordSlot(slot,mode,tuning),/outside this finite/);
  assert.throws(()=>convertChordSlot("1/3","round"),RangeError);
});

test("individual chord voices preserve their own octave and cents independently of the melody root and scale", () => {
  const definition={name:"Independent voicing",notes:[{midi:62,cents:2},{midi:55,cents:0},{midi:59,cents:-13.7}]};
  const original=structuredClone(definition), chordSlots=[definition,...defaultFingerSlots.slice(1)];
  const expected=[62.02,55,58.863];
  for (const options of [{root:67,scale:"major"},{root:57,scale:"ussak53",firstDegree:2},
    {root:90,scale:"ar.jins-sikah"}]) {
    const actual=getGestureLegend({...options,chordSlots}).fingers[0].pitches;
    assert.deepEqual(actual,expected);
    assert.equal(getGestureLegend({...options,chordSlots}).fingers[0].degree,null);
  }
  assert.deepEqual(definition,original);
  const inverted=getGestureLegend({root:67,chordSlots:[{...definition,inversion:1},...defaultFingerSlots.slice(1)]}).fingers[0];
  assert.deepEqual(inverted.pitches,[58.863,62.02,67]);
  const map=createGestureMapper({layout:"fingerChords",root:67,chordSlots});
  definition.notes[0].cents=0;definition.notes[1].midi=67;definition.name="Changed draft";
  sample(map,1,0);const active=sample(map,1,120);
  assert.deepEqual(pitches(active),expected);assert.equal(active.hands[0].chordLabel,"Independent voicing");
  assert.deepEqual(normalizeChordSlot({notes:[{midi:60,cents:-20},{midi:60,cents:20}]}).notes,
    [{midi:60,cents:-20},{midi:60,cents:20}]);
});

test("individual voice and inversion validation rejects ambiguous notes without rounding or dropping voices", () => {
  const invalid=[
    {notes:[]},{notes:[{midi:60,cents:NaN}]},{notes:[{midi:60,cents:Infinity}]},
    {notes:[{midi:60,cents:200.01}]},{notes:[{midi:60,cents:-200.01}]},
    {notes:[{midi:60.5}]},{notes:[{midi:128}]},{notes:[{midi:-1}]},
    {notes:[{midi:0,cents:-.01}]},{notes:[{midi:127,cents:.01}]},
    {notes:[{midi:60},{midi:61,cents:-100}]},{notes:[{midi:60,unknown:true}]},
    {notes:[{midi:60}],degree:0},{notes:[{midi:60}],intervals:[0]},
    {notes:[{midi:60}],inversion:1},{notes:[{midi:60},{midi:64}],inversion:-1},
    {notes:[{midi:60},{midi:64}],inversion:.5},
    {notes:[{midi:120},{midi:124}],inversion:1},
    {notes:[{midi:60},{midi:72}],inversion:1},
    {notes:Array.from({length:13},(_,index)=>({midi:60+index}))}
  ];
  for (const slot of invalid) assert.throws(()=>normalizeChordSlot(slot),RangeError,JSON.stringify(slot));
  assert.deepEqual(normalizeChordSlot({notes:[{midi:2,cents:-200},{midi:125,cents:200}]}).notes,
    [{midi:2,cents:-200},{midi:125,cents:200}]);
  assert.equal(normalizeChordSlot({notes:Array.from({length:12},(_,index)=>({midi:60+index}))}).notes.length,12);
});

test("conversion to individual notes preserves the complete tuning and inversion cannot silently transpose a bass", () => {
  for (const tuning of [{scale:"major",root:67},{scale:"ussak53",root:57,firstDegree:1}]) {
    const original={name:"Exact seventh",degree:1,degreeOffsets:[0,2,4,6]};
    const individual=convertChordSlot(original,"notes",tuning);
    const expected=getGestureLegend({...tuning,chordSlots:[original,...defaultFingerSlots.slice(1)]}).fingers[0].pitches;
    const actual=getGestureLegend({scale:"major",root:100,chordSlots:[individual,...defaultFingerSlots.slice(1)]}).fingers[0].pitches;
    expected.forEach((value,index)=>approx(actual[index],value));
    assert.deepEqual(convertChordSlot(individual,"degrees",tuning),original);
  }
  const individual=convertChordSlot({name:"Cents",degree:0,intervals:[0,3.8,7.02]},"notes",{root:60});
  assert.deepEqual(individual.notes.map(note=>note.midi),[60,64,67]);
  approx(individual.notes[1].cents,-20);approx(individual.notes[2].cents,2);
  const restored=convertChordSlot(individual,"intervals",{root:60});
  restored.intervals.forEach((value,index)=>approx(value,[0,3.8,7.02][index]));
  assert.throws(()=>convertChordSlot(individual,"degrees",{root:60}),/exact degrees/);
  assert.throws(()=>convertChordSlot({notes:[{midi:55},{midi:59},{midi:62}]},"intervals",{root:67}),/absolute bass/);
  assert.deepEqual(convertChordSlot({name:"Inverted",notes:[{midi:60},{midi:64},{midi:67}],inversion:1},"intervals"),
    {name:"Inverted",degree:2,intervals:[0,3,8]});
});

test("live chord-bank replacement is atomic, keeps tracking and does not refresh missing-hand notes", () => {
  const map=createGestureMapper({layout:"fingerChords",noteGapMS:1000});
  sample(map,1,0);const initial=sample(map,1,120), track=initial.hands[0].trackID;
  const replacement={name:"Song bank",notes:[{midi:55},{midi:59,cents:-13.7},{midi:62}]};
  map.setChordSlots([replacement,...defaultFingerSlots.slice(1)]);
  const absent=map.update({landmarks:[]},{timestamp:300});
  assert.deepEqual(pitches(absent),pitches(initial));assert.equal(absent.hands[0].missingUntil,1120);
  assert.equal(map.expireMissing(1119),null);
  assert.deepEqual(pitches(map.update({landmarks:[]},{timestamp:600})),pitches(initial));
  const fresh=sample(map,1,700);
  assert.equal(fresh.hands[0].trackID,track);assert.deepEqual(pitches(fresh),[55,58.863,62]);
  replacement.notes[0].midi=67;
  assert.deepEqual(pitches(sample(map,1,750)),[55,58.863,62]);
  assert.throws(()=>map.setChordSlots(["2/7",null,...defaultFingerSlots.slice(2)]),RangeError);
  assert.deepEqual(pitches(sample(map,1,800)),[55,58.863,62]);
  map.update({landmarks:[]},{timestamp:900});
  map.setChordSlots(defaultFingerSlots);
  assert.equal(map.expireMissing(1799),null);
  assert.deepEqual(pitches(map.expireMissing(1800)),[]);
  assert.deepEqual(pitches(sample(map,1,1850)),[]);
  assert.deepEqual(pitches(sample(map,1,1970)),[60,64,67]);
});

test("a live bank uses the active tuning snapshot after the personal-scale library changes", () => {
  const id="personal.test-live-bank";
  replacePersonalScales({[id]:{name:"Live test",steps:[0,1.8,3.9,5,7,8.8,10.8],octavePeriodic:true}});
  try {
    const map=createGestureMapper({layout:"fingerChords",scale:id});
    sample(map,1,0);sample(map,1,120);
    replacePersonalScales({[id]:{name:"Edited test",steps:[0,2,4,5,7,9,11],octavePeriodic:true}});
    map.setChordSlots(["2/3",...defaultFingerSlots.slice(1)]);
    assert.deepEqual(pitches(sample(map,1,200)),[61.8,65,68.8]);
  } finally {replacePersonalScales({});}
});

test("finger confirmation requires the selected elapsed time and stable frames; the note gap has a fixed upper bound", () => {
  const map=createGestureMapper({layout:"fingerChords",fingerDebounceMS:200,fingerStableFrames:4,noteGapMS:1000});
  assert.deepEqual(pitches(sample(map,2,0)),[]);
  assert.deepEqual(pitches(sample(map,2,100)),[]);
  assert.deepEqual(pitches(sample(map,2,250)),[]);
  assert.deepEqual(pitches(sample(map,2,300)),[62,65,69]);
  sample(map,3,320);sample(map,3,520);sample(map,3,540);
  assert.deepEqual(pitches(sample(map,2,560)),[62,65,69],"an unconfirmed shape replaced the chord");
  const absent=map.update({landmarks:[]},{timestamp:900});
  assert.equal(absent.hands[0].missingUntil,1560);
  assert.equal(map.expireMissing(1559),null);assert.deepEqual(map.expireMissing(1560).pitches,[]);
  for (const config of [{fingerDebounceMS:39},{fingerDebounceMS:501},{fingerDebounceMS:NaN},
    {fingerStableFrames:0},{fingerStableFrames:6},{fingerStableFrames:2.5},{legato:1},{noteGapMS:1001}])
    assert.throws(()=>createGestureMapper(config),RangeError);
});

test("finger chords and a separate melody keep their roles through swapping and non-legato protects shared pitches", () => {
  for (const swap of [false,true]) {
    const chordSlot=swap?1:0,melodySlot=swap?0:1, chordX=swap?.75:.25,melodyX=swap?.25:.75;
    const map=createGestureMapper({layout:"fingerChordMelody",swap,mirror:false,legato:false,helperAssignments:[
      {slot:chordSlot,mode:"chord",controllers:["pitch","sustain"]}
    ]});
    const melody=landmarks(5,{cx:melodyX});
    const palmY=[0,5,9,13,17].reduce((sum,index)=>sum+melody[index].y,0)/5;
    const lane=getGestureLegend().lanes.find(item=>item.pitch===67);
    melody.forEach(point=>point.y+=lane.y-palmY);
    const perform=(count,time,bentPinch=null)=>map.update({landmarks:[landmarks(count,{cx:chordX,bentPinch}),melody]},
      {timestamp:time,width:640,height:480});
    perform(1,0);melody[4]={...melody[8]};const first=perform(1,120);
    assert.deepEqual(first.hands.find(hand=>hand.slot===chordSlot).pitches,[60,64,67]);
    assert.deepEqual(first.hands.find(hand=>hand.slot===melodySlot).pitches,[67]);
    const frozen=perform(0,200,"bend");
    assert.equal(frozen.hands.find(hand=>hand.slot===chordSlot).chordFrozen,true);
    assert.deepEqual(frozen.pitches,first.pitches);
    perform(3,240);const changed=perform(3,360);
    assert.deepEqual(changed.hands.find(hand=>hand.slot===chordSlot).pitches,[64,67,71]);
    assert.deepEqual(changed.rearticulatePitches,[64]);
    assert.equal(perform(3,400).rearticulatePitches,undefined);
    map.setChordSlots(["1/3","2/3",{notes:[{midi:64},{midi:67},{midi:71}]},"4/3","5/3"]);
    assert.equal(perform(3,430).rearticulatePitches,undefined,"an unchanged pitch set was retriggered");
  }
  const legato=createGestureMapper({layout:"fingerChords"});
  sample(legato,1,0);sample(legato,1,120);sample(legato,3,200);
  assert.equal(sample(legato,3,320).rearticulatePitches,undefined);
});

test("all twenty directed finger changes and five holds preserve exact song voicings and shared-tone legato in every style and bank",async()=>{
  let changes=0,holds=0;
  for(const style of ["traditional","quartal","western"]) {
    const song=compileSong({...createSongDraft(),style});
    for(const bank of Object.values(song.banks)) for(let from=1;from<=5;from++) for(let to=1;to<=5;to++) {
      const map=createGestureMapper({layout:"fingerChords",root:100,chordSlots:bank});
      const port={id:"matrix",state:"connected",sent:[],send(bytes){this.sent.push([...bytes]);}};
      const output=await createGestureOutput({mode:"midi",port,microtonal:true,controllers:[],helperTarget:"camera"});
      const perform=(count,time)=>{
        const frame=sample(map,count,time);
        output.updateControls(pitches(frame),{});
        return pitches(frame);
      };
      perform(from,0);const initial=perform(from,120),initialSet=new Set(initial);
      const before=port.sent.length;
      assert.deepEqual(perform(to,180),initial,"a single changed shape bypassed debounce");
      const next=perform(to,300),nextSet=new Set(next);
      const expected=bank[to-1].notes.map(note=>note.midi+note.cents/100);
      assert.deepEqual(next,expected,`${style} ${from}→${to} changed a voice's tuning or octave`);
      const transition=port.sent.slice(before);
      assert.equal(transition.filter(([s])=>(s>>4)===9).length,next.filter(pitch=>!initialSet.has(pitch)).length,
        `${style} ${from}→${to} reattacked a common tone`);
      assert.equal(transition.filter(([s])=>(s>>4)===8).length,initial.filter(pitch=>!nextSet.has(pitch)).length,
        `${style} ${from}→${to} cut a common tone`);
      const bends=new Map(),active=new Map();
      for(const [status,a,b] of port.sent) {
        const channel=status&15,key=channel+":"+a;
        if((status>>4)===14)bends.set(channel,(a+(b<<7)-8192)*2/8192);
        if((status>>4)===9)active.set(key,{channel,pitch:a});
        if((status>>4)===8)active.delete(key);
      }
      const actual=[...active.values()].map(note=>note.pitch+(bends.get(note.channel)||0)).sort((a,b)=>a-b);
      const sorted=[...expected].sort((a,b)=>a-b);
      assert.equal(actual.length,sorted.length);
      actual.forEach((value,index)=>assert.ok(Math.abs(value-sorted[index])<.001,`${style} ${from}→${to} MIDI cents`));
      const attacks=port.sent.filter(([s])=>(s>>4)===9).length;
      perform(to,420);perform(to,540);
      assert.equal(port.sent.filter(([s])=>(s>>4)===9).length,attacks,"holding a recognized assignment reattacked it");
      await output.close();
      assert.equal(port.sent.filter(([s])=>(s>>4)===8).length,attacks,"transition cleanup retained an owned voice");
      if(from===to)holds++;else changes++;
    }
  }
  assert.equal(changes,120);assert.equal(holds,30);
});


test("same-hand chord counting reserves only finger gestures bound to enabled Helpers", () => {
  for (const [gesture,bentPinch] of [["indexPinch","bend"],["middlePinch","sustain"]]) {
    for (const id of ["vibrato","expression","sustain"]) {
      const assignment={slot:0,mode:"chord",controllers:[id],gestures:{[id]:gesture}};
      const mapper=createGestureMapper({layout:"expressiveChords",helperAssignments:[assignment]});
      const helpers=createExpressiveHelperBank({assignments:[assignment]});
      helpers.update(sample(mapper,3,0).hands);
      const held=sample(mapper,3,110); helpers.update(held.hands);
      for (const t of [130,260,420]) {
        const frame=sample(mapper,1,t,{bentPinch});
        assert.deepEqual(pitches(frame),pitches(held));assert.equal(frame.hands[0].chordFrozen,true);
        assert.equal(helpers.update(frame.hands)[id],1,id+" follows "+gesture);
      }
      sample(mapper,0,550);assert.deepEqual(pitches(sample(mapper,0,670)),[]);
    }
  }
  const mapper=createGestureMapper({layout:"expressiveChords",helperAssignments:[{slot:0,mode:"chord",
    controllers:["pitch","sustain"],gestures:{pitch:"height",sustain:"wrist",vibrato:"indexPinch"}}]});
  sample(mapper,3,0);sample(mapper,3,110);
  for (const [i,bentPinch] of ["sustain","bend"].entries()) {
    const frame=sample(mapper,1,140+i*120,{bentPinch});assert.equal(frame.hands[0].chordFrozen,false);
  }
});

test("an octave belongs to a single finger, preserves makam intervals and survives editor representation changes", () => {
  const tuning = {scale:"tr.rast", root:55};
  const legacy = normalizeChordSlot("1/7");
  const shifted = {...legacy, octaveOffset:1};
  const fingers = first => getGestureLegend({...tuning, chordSlots:[first,...defaultFingerSlots.slice(1)]}).fingers;
  const base = fingers(legacy);
  const assigned = fingers(shifted);
  const expected = base[0].pitches.map(n => n+12);
  assert.ok(expected.some(n=>!Number.isInteger(n)));
  assert.deepEqual(assigned[0].pitches, expected);
  assert.deepEqual(assigned.slice(1), base.slice(1));
  const mapper = createGestureMapper({...tuning,layout:"fingerChords",chordSlots:[shifted,...defaultFingerSlots.slice(1)]});
  sample(mapper,1,0);
  assert.deepEqual(pitches(sample(mapper,1,120)),expected);
  sample(mapper,2,240);
  assert.deepEqual(pitches(sample(mapper,2,360)),base[1].pitches);
  let slot = shifted;
  for (const mode of ["intervals","notes","degrees"]) {
    slot = convertChordSlot(slot,mode,tuning);
    assert.equal(slot.octaveOffset,1);
    fingers(JSON.parse(JSON.stringify(slot)))[0].pitches.forEach((n,i)=>approx(n,expected[i]));
  }
  assert.deepEqual(normalizeChordSlot("1/7"),legacy);
});

test("inversion and signed per-voice cents retain their intervals when moved by whole octaves", () => {
  const chord={name:"Spread", notes:[{midi:54,cents:-19.25},{midi:62,cents:21.5},{midi:65,cents:-3.125}],inversion:1};
  const played = slot => getGestureLegend({chordSlots:[slot,...defaultFingerSlots.slice(1)]}).fingers[0].pitches;
  for(const offset of [-2,-1,0,1,2]) {
    const restored=normalizeChordSlot(JSON.parse(JSON.stringify({...chord,octaveOffset:offset})));
    assert.deepEqual(restored.notes,chord.notes);
    assert.equal(restored.inversion,1);
    assert.deepEqual(played(restored),played(chord).map(n=>n+12*offset));
  }
  for(const offset of [1.5,"1",NaN,11,-11]) assert.throws(()=>normalizeChordSlot({...chord,octaveOffset:offset}),RangeError);
  for(const [midi,offset] of [[4,-1],[120,1]]) {
    assert.throws(()=>normalizeChordSlot({notes:[{midi}],octaveOffset:offset}),RangeError);
  }
});

test("a register cannot wrap an unavailable scale degree or leave half of a shifted chord at a MIDI boundary", () => {
  function finger(scale,root,definition) {
    return getGestureLegend({scale,root,chordSlots:[definition,...defaultFingerSlots.slice(1)]}).fingers[0].pitches;
  }
  assert.deepEqual(finger("major",9,{degree:0,intervals:[0,4,7],octaveOffset:-1}),[]);
  assert.deepEqual(finger("major",114,{degree:0,intervals:[0,4,7],octaveOffset:1}),[]);
  assert.deepEqual(finger("major",123,{degree:0,intervals:[0,4,7],octaveOffset:-1}),[111,115,118]);
  const finite={degree:0,degreeOffsets:[0,1,2],octaveOffset:-1};
  assert.deepEqual(finger("ar.jins-sikah",60,finite),[48,49.5,51.5]);
  assert.deepEqual(finger("ar.jins-sikah",60,{...finite,degree:3}),[]);
});

test("height-lane chord register follows the pinched voicing independently of melody, finger assignments and the other hand's Helper", () => {
  const tuning={scale:"tr.rast",root:55};
  const original=getGestureLegend(tuning);
  const high=getGestureLegend({...tuning,chordOctaveOffset:1});
  assert.deepEqual(high.fingers,original.fingers);
  for(const [i,lane] of high.lanes.entries()) {
    assert.equal(lane.pitch,original.lanes[i].pitch);
    assert.deepEqual(lane.pitches,original.lanes[i].pitches.map(p=>p+12));
  }
  function play(offset) {
    const map=createGestureMapper({...tuning,layout:"chordHelper",mirror:false,chordOctaveOffset:offset});
    const chordHand=landmarks(5,{cx:.25}),helperHand=landmarks(4,{cx:.75});
    const found={landmarks:[chordHand,helperHand],handedness:[[{categoryName:"Left",score:.98}],[{categoryName:"Right",score:.98}]]};
    map.update(found,{timestamp:0});
    chordHand[4]={...chordHand[8]};
    return map.update(found,{timestamp:120});
  }
  const before=play(0),after=play(1);
  assert.ok(before.pitches.length>1);
  assert.deepEqual(pitches(after),pitches(before).map(p=>p+12));
  assert.ok(before.helpers.length);
  assert.deepEqual(after.helpers,before.helpers);
});
