import test from "node:test";
import assert from "node:assert/strict";
import {AirDrumGesture, createDrumSynth, drumKit, drumBanks, drumVoices, drumName, drumSound} from "../Resources/gesture-player/drums.mjs";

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

const arm = gesture => {
  gesture.sample(motion(0), 0);
  assert.equal(gesture.sample(motion(0), 70).state, "ready");
};

test("flow response follows measured rebounds without holding still between strikes", () => {
  const gesture = new AirDrumGesture();
  arm(gesture);
  const hits=[];
  for (let beat=0;beat<12;beat++) {
    const time=80+beat*100;
    const strike=gesture.sample(motion(12),time);
    if(strike.state==="hit") hits.push(time);
    assert.equal(strike.phase,"strike");
    assert.equal(gesture.sample(motion(4),time+16).state,"waiting");
    assert.equal(gesture.sample(motion(-5),time+32).state,"waiting");
    const rebound=gesture.sample(motion(-8),time+48);
    assert.equal(rebound.state,"waiting"); // The lift is silent.
    assert.equal(rebound.phase,"rebound");
    gesture.sample(motion(-3.5),time+64);
    gesture.sample(motion(4),time+80);
  }
  assert.equal(hits.length,12);
  assert.ok(hits.slice(1).every((time,i)=>time-hits[i]===100));
});

test("sensor cadence and rotated grips preserve one hit per complete stroke", () => {
  for(const [hz,period] of [[30,200],[60,100],[100,125],[120,100]]) {
    for(const direction of [[1,0,0],[0,-1,0],[.6,0,.8]]) {
      const gesture=new AirDrumGesture();arm(gesture);
      const times=[];
      // Seven sampled cycles include a rising threshold before each next peak.
      for(let i=0;i<=Math.floor(6*period*hz/1000);i++) {
        const time=i*1000/hz;
        const magnitude=12*Math.cos(2*Math.PI*time/period);
        const [x,y,z]=direction.map(axis=>axis*magnitude);
        if(gesture.sample({x,y,z},80+time).state==="hit") times.push(time);
      }
      assert.equal(times.length,7,`${hz} Hz / ${period} ms / ${direction}`);
      assert.ok(times.slice(1).every((time,i)=>time-times[i]>=75));
    }
  }
});

test("a rebound, decaying bounce and sustained force do not double a strike", () => {
  const traces=[
    [[12,80],[20,96],[19,140],[10,230],[20,350]],
    [[18,80],[-14,112],[-10,128],[-5,160],[-2,200]],
    [[18,80],[-12,112],[-6,128],[4,160],[7,180],[-4,210],[-3,226],[5,260]],
  ];
  for(const trace of traces) {
    const gesture=new AirDrumGesture();arm(gesture);
    assert.equal(trace.filter(([x,time])=>gesture.sample(motion(x),time).state==="hit").length,1);
  }
});

test("one corrupt reverse sample and duplicate timestamps cannot arm a return", () => {
  for(const duplicate of [false,true]) {
    const gesture=new AirDrumGesture();arm(gesture);
    assert.equal(gesture.sample(motion(12),80).state,"hit");
    assert.equal(gesture.sample(motion(-16),128).state,"waiting");
    if(duplicate) assert.equal(gesture.sample(motion(-16),128).state,"waiting");
    assert.equal(gesture.sample(motion(12),180).state,"waiting");
  }
  const gesture=new AirDrumGesture();arm(gesture);
  assert.equal(gesture.sample(motion(12),70).state,"ready");
  assert.equal(gesture.sample(motion(12),80).state,"hit");
});

test("a too-early shake crossing is consumed and cannot become a delayed hit", () => {
  const gesture=new AirDrumGesture();arm(gesture);
  assert.equal(gesture.sample(motion(14),80).state,"hit");
  gesture.sample(motion(-8),96);
  gesture.sample(motion(-9),112);
  assert.equal(gesture.sample(motion(16),128).state,"waiting");
  assert.equal(gesture.sample(motion(18),176).state,"waiting");
  assert.equal(gesture.sample(motion(20),240).state,"waiting");
});

test("sideways shaking invalidates a prepared return instead of choosing a new axis", () => {
  const gesture=new AirDrumGesture();arm(gesture);
  gesture.sample(motion(14),80);
  gesture.sample(motion(-6),112);
  gesture.sample(motion(-8),128);
  assert.equal(gesture.sample({x:1,y:15,z:0},160).state,"waiting");
  assert.equal(gesture.sample(motion(14),180).state,"waiting");
  gesture.sample(motion(0),200);
  gesture.sample(motion(0),270);
  assert.equal(gesture.sample({x:0,y:14,z:0},280).state,"hit");
});

test("rebound evidence expires and an idle grip requires a fresh quiet baseline", () => {
  const gesture=new AirDrumGesture();arm(gesture);
  gesture.sample(motion(14),80);
  gesture.sample(motion(-6),112);
  gesture.sample(motion(-8),128);
  gesture.sample(motion(4),240);
  assert.equal(gesture.sample(motion(14),320).state,"waiting");
  gesture.sample(motion(4),500);
  const idle=gesture.sample(motion(-12),740);
  assert.equal(idle.phase,"arming");
  gesture.sample(motion(-12),760);
  assert.equal(gesture.sample(motion(14),800).state,"waiting");
});

test("invalid, backwards and stale samples discard even a confirmed rebound", () => {
  for(const interrupt of [
    gesture=>gesture.sample(motion(NaN),144),
    gesture=>gesture.sample(motion(-8),120),
    gesture=>gesture.sample(motion(-8),600),
    gesture=>gesture.reset(),
  ]) {
    const gesture=new AirDrumGesture();arm(gesture);
    gesture.sample(motion(14),80);
    gesture.sample(motion(-6),112);
    gesture.sample(motion(-8),128);
    interrupt(gesture);
    assert.notEqual(gesture.sample(motion(14),650).state,"hit");
    gesture.sample(motion(0),670);
    gesture.sample(motion(0),740);
    assert.equal(gesture.sample(motion(14),750).state,"hit");
  }
});

test("quiet response retains isolated-hit rearming and configuration is atomic", () => {
  const gesture=new AirDrumGesture(8,{response:"quiet"});arm(gesture);
  gesture.sample(motion(14),80);
  gesture.sample(motion(-6),112);
  gesture.sample(motion(-8),128);
  assert.equal(gesture.sample(motion(14),180).state,"waiting");
  gesture.sample(motion(0),200);
  assert.equal(gesture.sample(motion(0),270).state,"ready");
  assert.equal(gesture.sample(motion(14),280).state,"hit");
  gesture.configure(6);
  assert.equal(gesture.response,"quiet");
  assert.throws(()=>gesture.configure(11,{response:"unsupported"}),/response/);
  assert.equal(gesture.threshold,6);
  gesture.configure(8,{response:"rebound"});
  assert.equal(gesture.response,"rebound");
  assert.equal(gesture.sample(motion(14),300).state,"waiting");
});

test("flow preserves sensitivity and expressive velocity after an accent", () => {
  for(const threshold of [6,8,11]) {
    const gesture=new AirDrumGesture(threshold);arm(gesture);
    const accent=gesture.sample(motion(36),80);
    gesture.sample(motion(-12),112);
    gesture.sample(motion(-10),128);
    const ghost=gesture.sample(motion(threshold+.1),180);
    assert.equal(ghost.state,"hit");
    assert.ok(ghost.velocity<accent.velocity);
    assert.ok(ghost.velocity>=.45 && ghost.velocity<=1);
  }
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


test("factory kits retain the four legacy mappings and give every new slot an audible GM route",async()=>{
  const legacy={studio:"snare",house:"clap",jazz:"rim",hand:"clap"};
  const kits=new Set(), quickPads=new Set(), available=new Set();
  const context=audio(), synth=createDrumSynth(()=>context);
  await synth.resume();
  for(const kit of drumBanks) {
    assert.ok(!kits.has(kit.id));kits.add(kit.id);
    const pads=drumKit.map(({id})=>drumSound(kit.id,id));
    assert.ok(!quickPads.has(pads.join()),"Duplicate kit: "+kit.id);
    quickPads.add(pads.join());
    if(Object.hasOwn(legacy,kit.id))assert.equal(pads[1],legacy[kit.id]);
    else assert.equal(new Set(pads.map(id=>drumVoices[id].note)).size,8,kit.id+" has a duplicate pad");
    for(const id of [...pads,...Object.values(kit.sounds)]) {
      if(available.has(id))continue;
      const {note}=drumVoices[id];
      assert.ok(Number.isInteger(note)&&note>=35&&note<=81);
      for(const lang of ["en","tr"])assert.ok(drumName(id,lang).trim().length>0);
      const before=context.sources.length;synth.hit(id,.8);
      const sources=context.sources.slice(before);
      assert.ok(sources.length>0&&sources.length<=4,id);
      assert.ok(sources.every(v=>v.started&&v.stopAt>10&&v.stopAt<11),id);
      available.add(id);
    }
  }
  assert.ok(kits.size>=20);
  for(const key of Object.keys(legacy))assert.ok(kits.has(key));
  assert.ok(available.size>=80);
  assert.deepEqual(available,new Set(Object.keys(drumVoices)),"Unreachable voice");
  assert.equal(drumSound("retired","snare"),"snare");
  assert.throws(()=>synth.hit("constructor"),/Invalid/);
  assert.throws(()=>synth.hit(["darbukaDum"]),/Invalid/);
  await synth.close();
  assert.ok(context.sources.every(v=>v.detached));
});

test("a closed hat chokes every open-hat layer after switching kits, keeping unrelated tails",async()=>{
  const context=audio(), synth=createDrumSynth(()=>context);
  await synth.resume();
  synth.hit("darbukaDum");
  const drum=[...context.sources];
  synth.hit("metalOpen");
  const ringing=context.sources.slice(drum.length);
  assert.ok(ringing.length>1 && ringing.every(v=>!v.detached));
  synth.hit("trapHat");
  assert.ok(ringing.every(v=>v.detached));
  assert.ok(drum.every(v=>!v.detached));
  for(let n=0;n<60;n++)synth.hit("clap808");
  assert.ok(context.sources.filter(v=>!v.detached).length<=24);
  await synth.close();
  assert.ok(context.sources.every(v=>v.detached));
});
