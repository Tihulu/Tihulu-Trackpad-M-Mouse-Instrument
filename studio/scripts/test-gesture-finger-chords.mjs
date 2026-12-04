import test from "node:test";
import assert from "node:assert/strict";
import {
  layouts, scales, createGestureMapper, createPairedGestureMapper,
  getGestureLegend, defaultFingerSlots, jazzFingerSlots
} from "../Resources/gesture-player/music.mjs";

function landmarks(count, {angle=0, mirror=false, cx=.5, cy=.62, width=640, height=480} = {}) {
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
    assert.equal(lanes.length,scales[scale].steps.length+1);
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
