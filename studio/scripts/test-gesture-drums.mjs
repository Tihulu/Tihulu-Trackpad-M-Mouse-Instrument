import test from "node:test";
import assert from "node:assert/strict";
import {AirDrumGesture, createDrumSynth, drumKit} from "../Resources/gesture-player/drums.mjs";

const motion = x => ({x, y:0, z:0});

test("air strike requires quiet samples, threshold crossing, and fresh rearming", () => {
  const gesture = new AirDrumGesture();
  assert.equal(gesture.sample(motion(10), 0).state, "waiting");
  assert.equal(gesture.sample(motion(0), 10).state, "waiting");
  assert.equal(gesture.sample(motion(0), 79).state, "waiting");
  assert.equal(gesture.sample(motion(0), 80).state, "ready");
  const strike = gesture.sample(motion(12), 90);
  assert.equal(strike.state, "hit");
  assert.ok(strike.velocity >= .45 && strike.velocity <= 1);
  assert.equal(gesture.sample(motion(20), 91).state, "waiting");
  assert.equal(gesture.sample(motion(0), 100).state, "waiting");
  assert.equal(gesture.sample(motion(0), 180).state, "waiting");
  assert.equal(gesture.sample(motion(0), 220).state, "ready");
  assert.equal(gesture.sample(motion(10), 230).state, "hit");
});

test("sensor gaps, invalid numbers and backwards time require a new quiet interval", () => {
  for (const invalid of [null, {x:null, y:0, z:0}, motion(NaN), motion(Infinity), motion(101)]) {
    const gesture = new AirDrumGesture();
    gesture.sample(motion(0), 0); gesture.sample(motion(0), 70);
    assert.equal(gesture.sample(invalid, 75).state, "invalid");
    assert.equal(gesture.sample(motion(10), 80).state, "waiting");
  }
  const gesture = new AirDrumGesture();
  gesture.sample(motion(0), 0); gesture.sample(motion(0), 70);
  assert.equal(gesture.sample(motion(10), 471).state, "waiting");
  gesture.sample(motion(0), 480); gesture.sample(motion(0), 550);
  assert.equal(gesture.sample(motion(10), 549).state, "waiting");
});

test("changing selected drum or sensitivity cannot inherit an armed stroke", () => {
  const gesture = new AirDrumGesture();
  gesture.sample(motion(0), 0); gesture.sample(motion(0), 70);
  gesture.reset();
  assert.equal(gesture.sample(motion(10), 80).state, "waiting");
  gesture.sample(motion(0), 90); gesture.sample(motion(0), 160);
  gesture.configure(6);
  assert.equal(gesture.sample(motion(7), 170).state, "waiting");
  gesture.sample(motion(0), 180); gesture.sample(motion(0), 250);
  assert.equal(gesture.sample(motion(7), 260).state, "hit");
  assert.throws(() => gesture.configure(0), /sensitivity/);
});

function audio() {
  const sources = [], connections = [];
  const parameter = () => ({value:0, setValueAtTime(value){this.value=value;}, exponentialRampToValueAtTime(){}});
  const node = () => ({connect(target){connections.push([this,target]);}, disconnect(){this.detached=true;}});
  const source = () => {
    const value = {...node(), frequency:parameter(), start(){this.started=true;}, stop(at){this.stopAt=at;}};
    sources.push(value); return value;
  };
  const context = {
    state:"suspended", currentTime:10, sampleRate:100, destination:{}, sources,
    resume:async function(){this.state="running";}, close:async function(){this.state="closed";},
    createGain:() => ({...node(),gain:parameter()}),
    createBiquadFilter:() => ({...node(), frequency:parameter()}),
    createBuffer:(channels,length) => ({getChannelData:() => new Float32Array(length)}),
    createBufferSource:source, createOscillator:source
  };
  return context;
}

test("every local drum schedules a finite self-contained voice", async () => {
  const context = audio(), synth = createDrumSynth(() => context);
  await synth.resume();
  for (const drum of drumKit) synth.hit(drum.id);
  assert.equal(context.sources.length, 9);
  assert.ok(context.sources.every(source => source.started));
  assert.ok(context.sources.filter(source => !source.detached).every(source =>
    source.stopAt > 10 && source.stopAt < 11));
  synth.silence();
  assert.ok(context.sources.every(source => source.detached));
  await synth.close();
  assert.equal(context.state, "closed");
  assert.throws(() => synth.hit("kick"), /Enable sound/);
});

test("rapid hits bound live nodes and a closed hat chokes the previous open hat", async () => {
  const context = audio(), synth = createDrumSynth(() => context);
  await synth.resume();
  synth.hit("openHat"); const open = context.sources[0];
  synth.hit("hat"); assert.equal(open.detached, true);
  for (let i=0; i<100; i++) synth.hit("snare");
  assert.equal(context.sources.filter(source => !source.detached).length, 24);
  await synth.close();
  assert.ok(context.sources.every(source => source.detached));
});

test("audio suspension requires explicit resumption and blocked contexts remain releasable", async () => {
  const context = audio(), synth = createDrumSynth(() => context);
  await synth.resume();
  context.state = "interrupted";
  assert.throws(() => synth.hit("kick"), /Audio paused/);
  assert.equal(context.sources.length, 0);
  await synth.resume(); synth.hit("kick");
  assert.equal(context.sources.length, 1);
  assert.throws(() => synth.hit("unknown"), /Invalid/);
  assert.throws(() => synth.hit("kick", NaN), /Invalid/);
  await synth.close();
  const blocked = audio(); blocked.resume = async () => {};
  const blockedSynth = createDrumSynth(() => blocked);
  await assert.rejects(blockedSynth.resume(), /Allow audio/);
  await blockedSynth.close();
  assert.equal(blocked.state, "closed");
});
