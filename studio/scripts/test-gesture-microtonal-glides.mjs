// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGestureOutput} from '../Resources/gesture-player/output.mjs';

function clock(t) {
  let now=0;
  const pending=new Map();
  t.mock.method(performance,'now',()=>now);
  t.mock.method(globalThis,'setTimeout',(fn,delay)=>{pending.set(fn,now+delay);return fn;});
  t.mock.method(globalThis,'clearTimeout',fn=>pending.delete(fn));
  return ms=>{
    const end=now+ms;
    while (pending.size) {
      const [fn,due]=[...pending].sort((a,b)=>a[1]-b[1])[0];
      if (due>end) break;
      now=due;pending.delete(fn);fn();
    }
    now=end;
  };
}
async function midi(t,options={}) {
  const tick=clock(t),messages=[];
  const port={state:'connected',id:'test',send:bytes=>messages.push(bytes)};
  const out=await createGestureOutput({mode:'midi',port,microtonal:true,midiTuning:'poly',helperTarget:'camera',...options});
  return {out,port,tick,messages};
}
const play=(out,...entries)=>out.update(entries.map(([,n])=>n),null,{melodies:new Map(entries)});
const bend=([,lo,hi])=>lo+(hi<<7);
function pitches(messages,ch) {
  let note=null,offset=0;
  const samples=[];
  for (const bytes of messages) {
    const [status,key]=bytes;
    if (status===0xe0+ch) offset=(bend(bytes)-8192)/4096;
    else if (status===0x90+ch) note=key;
    else if (status===0x80+ch) {assert.equal(key,note);note=null;}
    else continue;
    if (note!==null) samples.push(note+offset);
  }
  return samples;
}
function near(a,b,tolerance=1/4096) {assert.ok(Math.abs(a-b)<=tolerance,a+' vs '+b);}

test('53-EDO held melody is monotone in sounding cents, including key changes and reversals',async t=>{
  const {out,messages,tick}=await midi(t,{midiTuning:'melody'});
  const run=[0,9,13,22,26,31,26,31,35,31].map(n=>67+12*n/53);
  let last=run[0];
  play(out,[1,last]);
  for (const target of run.slice(1)) {
    const start=pitches(messages,0).length-1;
    play(out,[1,target]);tick(15);
    play(out,[1,target]);tick(21); // a new frame cannot restart the same slide
    const samples=pitches(messages,0).slice(start);
    assert.ok(samples.length>=8);
    near(samples[0],last);near(samples.at(-1),target);
    for (let i=1;i<samples.length;i++) assert.ok((samples[i]-samples[i-1])*(target-last)>=0);
    last=target;
  }
  assert.ok(messages.some(([s])=>s===0x80));
  await out.close();
  assert.deepEqual(messages.at(-1),[0xe0,0,64]);
});

test('two hands cross on their own channels, reverse from current cents and retain pitch controls',async t=>{
  const {out,messages,tick}=await midi(t);
  play(out,[7,60.25],[9,62.25]);
  play(out,[7,61.75],[9,60.75]);tick(12);
  near(pitches(messages,1).at(-1),60.25+1.5*10/36);
  const before=62.25-1.5*12/36;
  play(out,[7,61.75],[9,62.5]);
  near(pitches(messages,2).at(-1),before);
  tick(5);
  near(pitches(messages,2).at(-1),before+(62.5-before)*5/36,2/4096);
  tick(31);
  near(pitches(messages,1).at(-1),61.75);
  near(pitches(messages,2).at(-1),62.5);
  assert.equal(messages.filter(([s])=>(s&0xf0)===0x90).length,2,'no restrike inside the bend range');
  out.panelControl('pitch',1);
  near(pitches(messages,1).at(-1),63.25);
  near(pitches(messages,2).at(-1),64);
  assert.ok(messages.every(([,a,b])=>[a,b].every(x=>Number.isInteger(x)&&x>=0&&x<=127)));
  await out.close();
});

for (const mode of ['poly','melody']) {
  const ch=mode==='poly'?1:0;
  test(mode+' retargets faster than the MIDI timer follow the sounding ramp with wheel offset',async t=>{
    const {out,messages,tick}=await midi(t,{midiTuning:mode});
    let from=60.25;
    play(out,[7,from]);out.panelControl('pitch',-.5);
    for (const target of [61.85,61.25,60.25,61.75,61.15,60.75]) {
      play(out,[7,target]);
      near(pitches(messages,ch).at(-1),from-.75);
      tick(3);from+=(target-from)*3/36;
    }
    tick(40);
    near(pitches(messages,ch).at(-1),60);
    out.panelControl('pitch',0);
    near(pitches(messages,ch).at(-1),60.75);
    assert.equal(messages.filter(([s])=>s===0x90+ch).length,1);
    await out.close();
  });

  test(mode+' pedal holds a released slide without attacking the destination or sending late bends',async t=>{
    const {out,messages,tick}=await midi(t,{midiTuning:mode});
    play(out,[1,60.25]);play(out,[1,69.25]);tick(6);
    out.panelControl('sustain',1);play(out);
    near(pitches(messages,ch).at(-1),61.75);
    const count=messages.length;
    out.panelControl('pitch',1);tick(100);
    assert.equal(messages.length,count);
    assert.equal(messages.filter(([s])=>s===0x90+ch).length,1);
    play(out,[2,69.25]);tick(50);
    assert.equal(messages.filter(([s])=>s===0x90+ch).length,2);
    near(pitches(messages,ch).at(-1),70.75);
    out.panelControl('sustain',0);play(out);
    assert.deepEqual(messages.slice(-2),[[0x80+ch,69,0],[0xe0+ch,0,64]]);
    await out.close();
  });

  test(mode+' lift beyond the current bend range keeps the last playable bend and original key',async t=>{
    const {out,messages,tick}=await midi(t,{midiTuning:mode});
    play(out,[1,60.25]);play(out,[1,72.25]);tick(9);
    const last=pitches(messages,ch).at(-1);
    out.panelControl('sustain',1);play(out);tick(100);
    near(pitches(messages,ch).at(-1),last);
    out.panelControl('sustain',0);
    assert.deepEqual(messages.filter(([s])=>s>>4===8 || s>>4===9),[[0x90+ch,60,90],[0x80+ch,60,0]]);
    await out.close();
  });

  test(mode+' sustained notes without an interrupted glide still follow the wheel',async t=>{
    const {out,messages}=await midi(t,{midiTuning:mode});
    play(out,[1,60.25]);out.panelControl('sustain',1);play(out);
    out.panelControl('pitch',-.5);
    near(pitches(messages,ch).at(-1),59.5);
    out.panelControl('pitch',0);
    near(pitches(messages,ch).at(-1),60.25);
    await out.close();
  });
}

test('no software glide over CC65, re-pinch, common voices, sustained notes or ordinary chord changes',async t=>{
  const {out,messages,tick}=await midi(t);
  out.panelControl('glideTime',.4);out.panelControl('portamento',1);
  play(out,[1,60.25]);play(out,[1,61.25]);
  assert.ok(messages.some(([s,cc,v])=>s===0xb1&&cc===65&&v===127));
  assert.ok(!messages.some(m=>m[0]===0xe1&&bend(m)===8192));
  near(pitches(messages,1).at(-1),61.25);
  out.panelControl('portamento',0);
  play(out,[2,62.25]);
  near(pitches(messages,1).at(-1),62.25);
  out.updateSource('accompaniment:arp',[62.25]);
  play(out,[2,62.5]);
  near(pitches(messages,1).at(-1),62.25);
  near(pitches(messages,2).at(-1),62.5);
  out.panelControl('sustain',1);
  play(out,[2,63.25]);
  near(pitches(messages,3).at(-1),63.25);
  out.panelControl('sustain',0);
  out.update([64.25,67.25]);out.update([65.25,68.25]);
  const count=messages.length;tick(1000);assert.equal(messages.length,count);
  await out.close();
});

test('release, panic and disconnect cancel pending slide messages and clean up the original port',async t=>{
  const {out,port,messages,tick}=await midi(t);
  for (const release of [()=>out.update([]),()=>out.silence(),()=>out.setNoteRange({low:60,high:71})]) {
    play(out,[1,61.25]);play(out,[1,62.25]);tick(10);release();
    const count=messages.length;tick(100);assert.equal(messages.length,count);
    assert.deepEqual(messages.at(-1),[0xe1,0,64]);
  }
  play(out,[1,61.25]);play(out,[1,62.25]);port.state='disconnected';tick(10);
  assert.throws(()=>out.silence(),/Reconnect/);
  port.state='connected';out.silence(port);
  assert.deepEqual(messages.slice(-2),[[0x81,61,0],[0xe1,0,64]]);
  await out.close();
});

function audio() {
  const oscillators=[];
  const param=()=>({value:0,events:[],cancelScheduledValues(){},setTargetAtTime(value){this.target=value;},
    setValueAtTime(...event){this.events.push(event);},exponentialRampToValueAtTime(...event){this.events.push(event);}});
  const node=()=>({frequency:param(),detune:param(),gain:param(),Q:param(),connect(){},disconnect(){},start(){},stop(){}});
  return {state:'running',currentTime:0,oscillators,createGain:node,createBiquadFilter:node,close(){},
    createOscillator(){const osc=node();oscillators.push(osc);return osc;}};
}
test('the microtonal synth and MIDI apply matching wheel cents before and during a note',async t=>{
  const {out,messages}=await midi(t);
  const context=audio();
  const synth=await createGestureOutput({mode:'synth',microtonal:true,audioFactory:()=>context});
  for (const device of [out,synth]) {device.panelControl('pitch',-1);play(device,[1,60.25]);}
  const osc=context.oscillators[1];
  near(osc.detune.value,-150);
  near(60.25+osc.detune.value/100,pitches(messages,1).at(-1));
  for (const wheel of [-.2,0,.5,1]) {
    for (const device of [out,synth]) device.panelControl('pitch',wheel);
    near(60.25+osc.detune.target/100,pitches(messages,1).at(-1));
  }
  await synth.close();await out.close();
  const standard=audio(),plain=await createGestureOutput({mode:'synth',audioFactory:()=>standard});
  plain.panelControl('pitch',-1);plain.update([60]);near(standard.oscillators[1].detune.value,-200);
  await plain.close();
});
test('synth freezes a sustained slide at lift and a new pinch starts at the intended pitch',async()=>{
  const context=audio(),hz=p=>440*2**((p-69)/12);
  const out=await createGestureOutput({mode:'synth',microtonal:true,audioFactory:()=>context});
  play(out,[1,60.25]);play(out,[1,69.25]);
  context.currentTime=.006;
  out.panelControl('sustain',1);play(out);
  const {events}=context.oscillators[1].frequency;
  near(events.at(-1)[0],hz(61.75));near(events.at(-1)[1],.006);
  context.currentTime=.1;play(out,[2,69.25]);
  assert.equal(context.oscillators.length,3);
  near(context.oscillators[2].frequency.value,hz(69.25));
  await out.close();
});
test('synth retargets from the actual fractional frequency during a reversal and respects manual time',async()=>{
  const context=audio(),hz=p=>440*2**((p-69)/12);
  const out=await createGestureOutput({mode:'synth',microtonal:true,audioFactory:()=>context});
  play(out,[1,60.25]);play(out,[1,61.75]);
  const {events}=context.oscillators[1].frequency;
  near(events[0][0],hz(60.25));near(events[1][0],hz(61.75));near(events[1][1],.036);
  context.currentTime=.018;play(out,[1,60.5]);
  near(events[2][0],hz(61));near(events[3][0],hz(60.5));
  context.currentTime=.1;
  out.panelControl('glideTime',.5);out.panelControl('portamento',1);
  play(out,[1,61.75]);near(events[4][0],hz(60.5));near(events[5][1],.1+.6*64/127);
  out.updateSources({camera:{pitches:[]},'accompaniment:arp':{pitches:[58.75]}});
  assert.equal(events.length,6);
  assert.equal(context.oscillators.length,3); // LFO + melody + separate backing note
  await out.close();
});
