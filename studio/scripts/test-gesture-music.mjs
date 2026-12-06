import {test} from "node:test";
import assert from "node:assert/strict";
import {createGestureMapper, createPairedGestureMapper, scales} from "../Resources/gesture-player/music.mjs";

const camera = {width:640, height:480};
function hand(x, y, aperture, side="Left", aspect=4/3) {
  // Coordinates are from an unmirrored camera. The public y parameter is upward.
  const points = Array.from({length:21}, () => ({x, y:1-y, z:0}));
  points[0].y += 0.08;
  points[9].y -= 0.08;
  points[8].x += aperture * 1.5 * 0.16 / aspect;
  return {points, side};
}
function result(...hands) {
  return {landmarks:hands.map(hand => hand.points),
          handedness:hands.map(hand => [{categoryName:hand.side, score:0.98}])};
}
function palm(x, y, aperture, anatomy, label=anatomy) {
  const sample=hand(x,y,aperture,label);
  const across=anatomy==="Left" ? .05 : -.05;
  sample.points[5].x+=across;
  sample.points[17].x-=across;
  return sample;
}
const pitchList = frame => frame.pitches.map(event => event.pitch);
const degreeY = (index, length) => 0.15 + 0.70 * index / length;

test("closed arrival, mid-band, release and re-entry require an observed open hand", () => {
  const m = createGestureMapper({mirror:false});
  const frame = aperture => m.update(result(hand(.5,.5,aperture)), camera);
  assert.deepEqual(frame(.13).pitches,[]);
  assert.equal(frame(.45).hands[0].armed,true);
  assert.deepEqual(frame(.27).pitches,[]);
  assert.equal(frame(.13).pitches.length,1);
  assert.equal(frame(.27).pitches.length,1);
  assert.deepEqual(frame(.4).pitches,[]);
  assert.equal(frame(.13).pitches.length,1);
  assert.deepEqual(m.update(result()), {hands:[], pitches:[], helpers:[], ambiguous:false});
  assert.deepEqual(frame(.13).pitches,[]);
  frame(.45);
  assert.equal(frame(.13).pitches.length,1);
  assert.deepEqual(m.reset().pitches,[]);
  assert.deepEqual(frame(.13).pitches,[]);
});

test("pinch distance accounts for camera aspect and palm size", () => {
  for (const aspect of [0.6, 1, 16/9]) {
    const m = createGestureMapper();
    const opts = {width:1200*aspect,height:1200};
    m.update(result(hand(.5,.5,.40,"Left",aspect)),opts);
    assert.equal(m.update(result(hand(.5,.5,.15,"Left",aspect)),opts).pitches.length,1);
    assert.equal(m.update(result(hand(.5,.5,.36,"Left",aspect)),opts).pitches.length,0);
  }
});

test("two independent performers' hands can own the same pitch and release independently", () => {
  const m = createGestureMapper({layout:"twoNotes", mirror:false});
  const a = (x,ap) => hand(x,.5,ap,"Left");
  const b = (x,ap) => hand(x,.5,ap,"Right");
  m.update(result(a(.22,.5),b(.75,.5)),camera);
  const both = m.update(result(b(.75,.12),a(.22,.12)),camera);
  assert.deepEqual(both.pitches.map(h=>h.slot),[0,1]);
  assert.equal(both.pitches[0].pitch,both.pitches[1].pitch);
  const remaining = m.update(result(b(.75,.12)),camera);
  assert.deepEqual(remaining.pitches,[both.pitches[1]]);
  const rejoin = m.update(result(a(.24,.12),b(.74,.12)),camera);
  assert.deepEqual(rejoin.pitches,[both.pitches[1]]);
});

test("mirroring assigns a single hand to the proper displayed slot", () => {
  const m = createGestureMapper({layout:"noteHelper",mirror:true});
  const frame = m.update(result(hand(.10,.5,.50)),camera);
  assert.equal(frame.hands[0].x,.9);
  assert.equal(frame.hands[0].role,"helper");
  assert.equal(frame.helpers.length,1);
  assert.equal(frame.pitches.length,0);
  assert.deepEqual(m.update(result(),camera).helpers,[]);
});

test("high-confidence handedness keeps note and helper roles through crossing and detector reordering", () => {
  const m = createGestureMapper({layout:"noteHelper",mirror:false});
  const a=(x,ap) => hand(x,.48,ap,"Left");
  const b=x => hand(x,.58,.45,"Right");
  m.update(result(a(.30,.48),b(.70)),camera);
  m.update(result(b(.58),a(.42,.12)),camera);
  const crossed = m.update(result(b(.43),a(.57,.12)),camera);
  assert.equal(crossed.pitches[0].slot,0);
  assert.equal(crossed.helpers[0].slot,1);
  assert.equal(crossed.hands[0].x,.57);
  assert.equal(crossed.hands[1].x,.43);
});

test("ambiguous overlapping hands release and do not rearm a held gesture", () => {
  const m = createGestureMapper({layout:"twoNotes",mirror:false});
  const both = (x0,x1,ap) => result(hand(x0,.52,ap,""),hand(x1,.52,ap,""));
  m.update(both(.30,.7,.45),camera);
  assert.equal(m.update(both(.38,.62,.12),camera).pitches.length,2);
  const ambiguous = m.update(both(.49,.51,.12),camera);
  assert.equal(ambiguous.ambiguous,true);
  assert.deepEqual(ambiguous.pitches,[]);
  assert.deepEqual(m.update(both(.30,.7,.12),camera).pitches,[]);
});

test("a hand replacing a tracked hand cannot inherit its pinch", () => {
  const m = createGestureMapper();
  m.update(result(hand(.5,.5,.48,"Left")),camera);
  assert.equal(m.update(result(hand(.5,.5,.12,"Left")),camera).pitches.length,1);
  assert.deepEqual(m.update(result(hand(.5,.5,.12,"Right")),camera).pitches,[]);
});

test("a single contrary side label on a continuously visible playing palm keeps the note and its owner", () => {
  const mapper=createGestureMapper({mirror:false,noteGapMS:250});
  const frame=(at,x,aperture,label)=>mapper.update(result(palm(x,.5,aperture,"Left",label)),{...camera,timestamp:at});
  frame(0,.5,.48,"Left");
  const held=frame(45,.5,.12,"Left");
  const wobble=frame(90,.52,.12,"Right");
  assert.deepEqual(wobble.pitches,held.pitches);
  assert.equal(wobble.hands[0].trackID,held.hands[0].trackID);
  assert.equal(wobble.hands[0].identity,"Left");
  assert.deepEqual(frame(135,.52,.12,"Left").pitches,held.pitches);
  assert.deepEqual(frame(180,.52,.48,"Right").pitches,[]);
});

test("side corrections cannot start notes or bridge changed anatomy, distant palms, missing frames or persistent labels", () => {
  for (const changed of ["unplayed","opposite palm","jump","missing","slow","persistent"]) {
    const mapper=createGestureMapper({mirror:false,noteGapMS:250});
    const frame=(at,...samples)=>mapper.update(result(...samples),{...camera,timestamp:at});
    frame(0,palm(.5,.5,.48,"Left"));
    if (changed!=="unplayed") assert.equal(frame(45,palm(.5,.5,.12,"Left")).pitches.length,1);
    if (changed==="missing") frame(65);
    const conflict=palm(changed==="jump"?.74:.5,.5,.12,changed==="opposite palm"?"Right":"Left","Right");
    if (changed==="persistent") {
      assert.equal(frame(65,conflict).pitches.length,1);
      const uncertain=palm(.5,.5,.12,"Left","");
      frame(75,uncertain);
    }
    assert.deepEqual(frame(changed==="slow"?200:90,conflict).pitches,[],changed);
  }
});

test("two separated held notes keep their slots when both labels flip for one frame in reverse detector order", () => {
  const mapper=createGestureMapper({layout:"twoNotes",mirror:false,noteGapMS:250});
  const frame=(at,...samples)=>mapper.update(result(...samples),{...camera,timestamp:at});
  frame(0,palm(.25,.3,.48,"Left"),palm(.75,.7,.48,"Right"));
  const held=frame(45,palm(.25,.3,.12,"Left"),palm(.75,.7,.12,"Right"));
  const glitch=frame(90,palm(.74,.7,.12,"Right","Left"),palm(.26,.3,.12,"Left","Right"));
  assert.deepEqual(glitch.pitches,held.pitches);
  assert.deepEqual(glitch.hands.map(h=>[h.identity,h.trackID]),held.hands.map(h=>[h.identity,h.trackID]));
  assert.deepEqual(frame(135,palm(.74,.7,.48,"Right"),palm(.26,.3,.12,"Left")).pitches,[held.pitches[0]]);
});

test("pitch hysteresis holds a boundary while pinched but permits deliberate movement", () => {
  const m=createGestureMapper({root:57});
  const sample=(pos,ap) => m.update(result(hand(.5,degreeY(pos,7),ap)),camera);
  sample(2.48,.45);
  assert.deepEqual(pitchList(sample(2.48,.12)),[61]);
  assert.deepEqual(pitchList(sample(2.54,.12)),[61]);
  assert.deepEqual(pitchList(sample(2.71,.12)),[62]);
});

test("quarter-tone, Arabic Rast and 53-comma degrees preserve fractional pitch", () => {
  for(const [key,degree,expected] of [["quarterTone",1,60.5],["neutral24",2,63.5],
                                      ["rast53",2,60+12*17/53],["ussak53",1,60+12*8/53]]) {
    const m = createGestureMapper({scale:key});
    const h = ap => hand(.5,degreeY(degree,scales[key].steps.length),ap);
    m.update(result(h(.45)),camera);
    assert.deepEqual(pitchList(m.update(result(h(.12)),camera)),[expected]);
  }
});

test("scale thirds preserve cents and wrap across the octave; explicit qualities transpose from a fractional root", () => {
  const play = (degree,chord) => {
    const m = createGestureMapper({layout:"chord",scale:"neutral24",root:60,chord});
    const h = ap => hand(.5,degreeY(degree,7),ap);
    m.update(result(h(.45)),camera);
    return pitchList(m.update(result(h(.12)),camera));
  };
  assert.deepEqual(play(0,"auto"),[60,63.5,67]);
  assert.deepEqual(play(6,"auto"),[70.5,74,77]);
  assert.deepEqual(play(2,"minor"),[63.5,66.5,70.5]);
  assert.deepEqual(play(2,"sus4"),[63.5,68.5,70.5]);
});

test("two helpers preserve independent slot, value and loss", () => {
  const m = createGestureMapper({layout:"twoHelpers",mirror:false});
  let frame=m.update(result(hand(.25,.15,.5,"Left"),hand(.75,.85,.5,"Right")),camera);
  assert.equal(frame.helpers[0].slot,0);
  assert.ok(frame.helpers[0].value<.000001);
  assert.ok(frame.helpers[1].value>.999999);
  assert.deepEqual(frame.pitches,[]);
  frame=m.update(result(hand(.75,.80,.5,"Right")),camera);
  assert.deepEqual(frame.helpers.map(h=>h.slot),[1]);
});

test("invalid observations produce a release instead of an extrapolated pitch", () => {
  const m = createGestureMapper();
  m.update(result(hand(.5,.5,.45)),camera);
  m.update(result(hand(.5,.5,.1)),camera);
  const bad=hand(.5,.5,.1);
  bad.points[4].x=NaN;
  assert.deepEqual(m.update(result(bad),camera).hands,[]);
  assert.deepEqual(m.update(result(hand(.5,.5,.1)),camera).pitches,[]);
  assert.deepEqual(m.update(result(hand(.5,.5,.45)),{width:0,height:10}).hands,[]);
});
test("swapped chord and helper start on the chosen screen sides", () => {
  const m=createGestureMapper({layout:"chordHelper",swap:true,mirror:false});
  const frame=m.update(result(hand(.2,.5,.5,"Left"),hand(.8,.5,.5,"Right")),camera);
  assert.deepEqual(frame.hands.map(h => [h.slot,h.role]),[[0,"helper"],[1,"chord"]]);
  const playing=m.update(result(hand(.2,.6,.5,"Left"),hand(.8,.5,.1,"Right")),camera);
  assert.equal(playing.pitches.length,3);
  assert.ok(playing.pitches.every(n=>n.slot===1));
  assert.equal(playing.helpers[0].slot,0);
});

test("recognized palm beyond the frame gets placement guidance and immediately releases its note", () => {
  for (const mirror of [false,true]) {
    const mapper=createGestureMapper({mirror});
    mapper.update(result(hand(.1,.6,.5)),camera);
    assert.equal(mapper.update(result(hand(.07,.6,.1)),camera).pitches.length,1);
    const clipped=mapper.update(result(hand(-.02,.6,.1)),camera);
    assert.equal(clipped.framingHint,"center");
    assert.deepEqual(clipped.hands,[]);
    assert.deepEqual(clipped.pitches,[]);
    const returning=mapper.update(result(hand(.05,.6,.1)),camera);
    assert.equal(returning.framingHint,undefined);
    assert.equal(returning.hands.length,1);
    assert.deepEqual(returning.pitches,[]);
    assert.equal(mapper.update(result(),camera).framingHint,undefined);
  }
});

test("two visible estimates can guide a clipped hand while the playable Helper continues", () => {
  const mapper=createGestureMapper({layout:"noteHelper",mirror:false});
  const frame=mapper.update(result(hand(-.03,.5,.5,"Left"),hand(.75,.6,.5,"Right")),camera);
  assert.equal(frame.framingHint,"center");
  assert.deepEqual(frame.hands.map(h=>h.role),["helper"]);
  assert.equal(frame.helpers.length,1);
  assert.deepEqual(frame.pitches,[]);
});

test("a tiny real-landmark estimate gives a nearer-palm hint, malformed and blank frames stay silent", () => {
  const paired=createPairedGestureMapper(1,"helper",1);
  const small=hand(.5,.5,.45);
  for(const point of small.points) {
    point.x=.5+(point.x-.5)*.1;
    point.y=.5+(point.y-.5)*.1;
  }
  const far=paired(result(small),camera);
  assert.equal(far.framingHint,"closer");
  assert.deepEqual(far.hands,[null]);
  assert.equal(paired(result(),camera).framingHint,undefined);
  small.points[0].y=NaN;
  assert.equal(paired(result(small),camera).framingHint,undefined);
});

test("standalone hand loss holds only the missing voice until its own deadline", () => {
  const mapper = createGestureMapper({layout:"twoNotes", mirror:false, noteGapMS:120});
  const capture = (time, ...hands) => mapper.update(result(...hands), {...camera, timestamp:time});
  const left = aperture => hand(.23,.31,aperture,"Left");
  const right = aperture => hand(.76,.74,aperture,"Right");
  capture(0, left(.5), right(.5));
  const both = capture(45, left(.12), right(.12)).pitches;
  assert.equal(both.length,2);
  assert.deepEqual(capture(90,right(.12)).pitches,both);
  assert.deepEqual(capture(135,left(.12),right(.5)).pitches,[both[0]]);
  capture(185,right(.5));
  assert.deepEqual(capture(230,right(.12)).pitches,both);
  assert.deepEqual(mapper.expireMissing(254),null);
  assert.deepEqual(mapper.expireMissing(255).pitches,[both[1]]);
  assert.deepEqual(capture(275,left(.12),right(.12)).pitches,[both[1]]);
  assert.deepEqual(capture(300,left(.5),right(.5)).pitches,[]);
  capture(340,left(.12),right(.12));
  capture(385,right(.12));
  mapper.reset();
  assert.equal(mapper.expireMissing(600),null);
  assert.deepEqual(capture(620,left(.12),right(.12)).pitches,[]);
});

test("a miss never adopts an unrelated hand, invents an unallocated note, or delays a visible release", () => {
  const capture = (m,time,...hands) => m.update(result(...hands),{...camera,timestamp:time});
  const left = (x,aperture) => hand(x,.5,aperture,"");
  const m = createGestureMapper({mirror:false,noteGapMS:120});
  capture(m,0,left(.25,.5)); capture(m,45,left(.25,.12)); capture(m,90);
  assert.deepEqual(capture(m,135,left(.54,.12)).pitches,[]);
  capture(m,180,left(.54,.5)); capture(m,225,left(.54,.12));
  assert.deepEqual(m.update(result(),{...camera,timestamp:270,notesAllocated:false}).pitches,[]);
  capture(m,315,left(.54,.5)); capture(m,360,left(.54,.12)); capture(m,405);
  assert.deepEqual(capture(m,450,left(.54,.5)).pitches,[]);
  capture(m,495,left(.54,.12));
  assert.deepEqual(capture(m,540,left(1.15,.12)).pitches,[]);
});

test("paired note deadlines use capture time, keep reported landmarks current, and reset stale hand ownership", () => {
  const paired=createPairedGestureMapper(2,"notes",8);
  const capture=(time,...hands)=>paired(result(...hands),{...camera,timestamp:time});
  const left=aperture=>hand(.22,.31,aperture,"Left"), right=aperture=>hand(.77,.74,aperture,"Right");
  capture(0,left(.5),right(.5));
  const both=capture(80,left(.12),right(.12)).hands;
  const miss=capture(160,right(.12));
  assert.deepEqual(miss.hands,both);
  assert.deepEqual(miss.landmarks.map(h=>h.slot),[1]);
  assert.equal(miss.nextNoteExpiry,280);
  assert.deepEqual(capture(240,left(.12),right(.12)).hands,both);
  capture(320,left(.12));capture(400);
  assert.equal(paired.expireMissing(439),null);
  const one=paired.expireMissing(440);
  assert.deepEqual(one.hands,[both[0],null]);assert.equal(one.nextNoteExpiry,520);
  assert.deepEqual(paired.reset().hands,[null,null]);
  assert.equal(paired.expireMissing(520),null);
  assert.deepEqual(capture(530,left(.12),right(.12)).hands,[null,null]);
});
