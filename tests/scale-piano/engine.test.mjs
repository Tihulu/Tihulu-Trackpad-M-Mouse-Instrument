// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {PianoEngine,PIANO_CHANNELS,PIANO_PRESETS,PIANO_GROUPS,parseMIDI} from '../../docs/scale-piano/engine.js';

const bends=rows=>rows.filter(([s])=>s>>4===14);
const attacks=rows=>rows.filter(([s])=>s>>4===9);
const word=row=>row[1]+128*row[2];
function setup(channels=PIANO_CHANNELS){
  const messages=[],status=[];
  const output={id:'logic',state:'connected',send:bytes=>messages.push([...bytes])};
  const engine=new PianoEngine({onStatus:t=>status.push(t),createContext:()=>{throw Error('Unexpected synth');}});
  engine.configure({mode:'midi',output,channels});
  return {engine,output,messages,status};
}
test('parses native velocity, signed wheel endpoints, pedal and ignores unsupported/malformed traffic',()=>{
  assert.deepEqual(parseMIDI([0x92,60,0]),{type:'noteoff',channel:3,note:60,velocity:0});
  assert.deepEqual(parseMIDI([0xe1,127,127]),{type:'control',channel:2,control:'pitch',value:1});
  for(const [lo,hi,value] of [[0,0,-1],[0,64,0]])assert.equal(parseMIDI([0xe0,lo,hi]).value,value);
  for(const data of [[],[0xf0,0,0],[0x90,60],[0x90,128,0],[0x90,0,-1],[0xb0,2,24],[0xf8]])assert.equal(parseMIDI(data),null);
});
test('independent tuned chord, RPN range, wheel and CC expression on the MPE lower zone',()=>{
  const {engine,messages}=setup();
  const notes=[55,58-5.660377/100,62+1.886792/100];
  for(const [i,note] of notes.entries())engine.noteOn(String(i),note,88);
  const on=attacks(messages);assert.deepEqual(on,[[0x91,55,88],[0x92,58,88],[0x93,62,88]]);
  for(const [i,note] of notes.entries()){
    const ch=i+1, initial=messages.slice(0,messages.indexOf(on[i]));
    const range=initial.filter(([s,cc])=>s===0xb0+ch && [101,100,6,38].includes(cc));
    assert.deepEqual(range.map(x=>x.slice(1)),[[101,0],[100,0],[6,12],[38,0],[101,127],[100,127]]);
    assert.ok(Math.abs((word(bends(initial).filter(([s])=>s===0xe0+ch).at(-1))-8192)/8192*12-(note-Math.round(note)))<.001);
  }
  messages.length=0;engine.handleMIDI([0xe6,127,127]);
  assert.equal(bends(messages).length,3);
  for(const [i,note] of notes.entries())assert.ok(Math.abs((word(bends(messages)[i])-8192)*12/8191-2-(note-Math.round(note)))<.001);
  engine.handleMIDI([0xb5,11,39]);engine.control('modulation',91);
  assert.deepEqual(messages.slice(-2),[[0xb0,11,39],[0xb0,1,91]]);
  engine.configure({bendRange:12});assert.equal(engine.receiverRange,13);
  assert.equal(messages.filter(([s,cc,v])=>(s>>4)===11&&cc===6&&v===13).length,3);
  engine.panic();assert.equal(engine.activeCount,0);
  for(const ch of [1,2,3])assert.deepEqual(bends(messages).filter(([s])=>s===0xe0+ch).at(-1).slice(1),[0,64]);
});
test('MPE can reuse a released member under sustain, but never takes one from a held key',()=>{
  const {engine,messages,status}=setup([2,3]);
  engine.handleMIDI([0x90,60,75],{mapNote:n=>n+.27});engine.control('sustain',127);
  engine.handleMIDI([0x80,60,30],{mapNote:()=>null});
  assert.ok(messages.some(x=>x[0]===0x81&&x[1]===60));
  engine.noteOn('touch',62.24);
  assert.deepEqual(attacks(messages).at(-1),[0x92,62,96]);
  messages.length=0;
  assert.equal(engine.noteOn('touch2',66.05),true);
  assert.deepEqual(messages,[[0xe1,34,64],[0x91,66,96]]);
  assert.deepEqual(status,[]);
  assert.equal(engine.noteOn('excess',70.18),false);
  assert.equal(engine.held.has('excess'),false);
  assert.equal(engine.activeCount,2);assert.equal(status.length,1);
  assert.equal(messages.length,2,'no MIDI traffic when every member is physically held');
  const before=messages.length;engine.control('pitch',-.5);
  assert.deepEqual(bends(messages.slice(before)).map(x=>x[0]).sort(),[0xe1,0xe2]);
  engine.noteOff('touch2');
  engine.control('sustain',0);engine.noteOn('after',68.2);
  assert.deepEqual(attacks(messages).at(-1),[0x91,68,96]);
});
test('a long microtonal pedal phrase has a tuned attack and one release per press',()=>{
  const {engine,messages,status}=setup();
  const usb={source:'usb',mapNote:n=>n+(n%7-3)*.073};
  engine.handleMIDI([0xb3,64,127],usb);
  engine.control('sustain',127,'panel');
  for(let i=0;i<240;i++){
    const n=40+i%36;
    engine.handleMIDI([0x93,n,88],usb);
    const [bend,on]=messages.slice(-2);
    assert.ok(PIANO_CHANNELS.includes((on[0]&15)+1));
    assert.deepEqual(on,[0x90+(bend[0]&15),n,88]);
    assert.equal(bend[0]>>4,14);
    assert.ok(Math.abs((word(bend)-8192)*12/8192-(usb.mapNote(n)-n))<.001);
    engine.handleMIDI(i%2?[0x83,n,64]:[0x93,n,0],usb);
    assert.deepEqual(messages.at(-1),[on[0]-16,n,0]);
    assert.ok(engine.activeCount<=PIANO_CHANNELS.length);
  }
  engine.handleMIDI([0xb3,64,0],usb);
  assert.equal(engine.controls.sustain,127);
  assert.ok(!messages.some(([s,c,v])=>s>>4===11 && (c===120||c===123||c===64&&v<64)));
  assert.equal(attacks(messages).length,240);
  assert.equal(messages.filter(([s])=>s>>4===8).length,240);
  engine.releaseControl('panel');
  assert.deepEqual(messages.at(-1),[0xb0,64,0]);
  assert.equal(engine.activeCount,0);assert.deepEqual(status,[]);
});
test('repeated keys and matching bends reuse safe members, cleanup cannot touch their new owners',()=>{
  const {engine,messages}=setup([2,3]);
  engine.control('sustain',127);
  engine.noteOn('old:1',60.25);engine.noteOff('old:1');
  engine.noteOn('old:2',60.25);engine.noteOff('old:2');
  engine.noteOn('old:3',62.15);engine.noteOff('old:3');
  engine.noteOn('held',67.15);
  assert.deepEqual(attacks(messages).map(([s])=>s),[0x91,0x91,0x92,0x92]);
  messages.length=0;engine.releaseSource('old:');
  assert.deepEqual(messages,[[0xb1,120,0]]);
  engine.control('sustain',0);
  assert.equal(engine.activeCount,1);
  engine.noteOff('held');assert.deepEqual(messages.at(-1),[0x82,67,0]);
});
test('a failed member Note Off is cleaned up without lifting the common pedal',()=>{
  const {engine,output,messages}=setup([2,3]);
  engine.control('sustain',127);
  engine.noteOn('a',60);engine.noteOn('b',64);engine.noteOff('b');
  const send=output.send;
  output.send=()=>{throw Error('transient send failure');};
  engine.noteOff('a');output.send=send;
  messages.length=0;engine.noteOn('c',60);
  assert.ok(messages.some(([s,c])=>s===0xb1&&c===120));
  assert.ok(!messages.some(([s,cc])=>s===0xb0&&cc===64 || (s&15)===2));
  assert.deepEqual(attacks(messages),[[0x91,60,96]]);
  engine.panic();assert.equal(engine.activeCount,0);
  assert.deepEqual(messages.filter(([s,c])=>s===0xb0&&c===64),[[0xb0,64,0]]);
});
test('a missed CC64 is retried before key-up without clearing held members on the next attack',()=>{
  const {engine,output,messages}=setup([2,3]);
  engine.noteOn('bass',48);engine.noteOn('a',60);
  const send=output.send;
  output.send=()=>{throw Error('transient send failure');};
  engine.handleMIDI([0xb2,64,127]);output.send=send;
  messages.length=0;engine.noteOff('a');engine.noteOn('b',62);
  assert.deepEqual(messages,[[0xb0,64,127],[0x82,60,0],[0xe2,0,64],[0x92,62,96]]);
  engine.noteOff('b');engine.handleMIDI([0xb2,64,0]);engine.noteOff('bass');
  assert.deepEqual(messages.slice(-3),[[0x82,62,0],[0xb0,64,0],[0x81,48,0]]);
  assert.equal(engine.activeCount,0);
});
test('raw key ownership survives mapping changes, input disconnect clears only its own controls and voices',()=>{
  const {engine,messages}=setup();let target=60.5;
  const usb={source:'usb-A',mapNote:()=>target};
  engine.handleMIDI([0x91,64,123],usb);engine.handleMIDI([0xb1,64,127],usb);
  engine.noteOn('touch:3',61.5);
  target=null;engine.handleMIDI([0x91,64,0],usb);
  engine.control('sustain',127); // the on-screen pedal now owns the control
  engine.handleMIDI([0xe1,32,40],usb);engine.releaseSource('usb-A:');
  assert.equal(engine.controls.pitch,0);assert.equal(engine.controls.sustain,127);
  assert.ok(engine.held.has('touch:3'));assert.equal(engine.activeCount,1);
  assert.ok(messages.some(([s,n])=>s===0x81&&n===61));
  engine.control('sustain',0);engine.noteOff('touch:3');assert.equal(engine.activeCount,0);
});
test('identical pitches from different input owners and separate channels never release each other',()=>{
  const {engine,messages}=setup();
  const options={source:'keyboard',mapNote:()=>61.28};
  engine.handleMIDI([0x90,60,75],options);engine.handleMIDI([0x91,60,61],options);engine.noteOn('screen:4',61.28);
  assert.equal(new Set(attacks(messages).map(([s])=>s)).size,3);
  engine.handleMIDI([0x90,60,0],options);engine.handleMIDI([0xb1,123,0],options);
  assert.equal(engine.activeCount,1);assert.ok(engine.held.has('screen:4'));
  engine.noteOff('screen:4');assert.equal(engine.activeCount,0);
});
test('CC121 retires only that source’s controls, keeping held keys and their microtuning',()=>{
  const {engine,messages}=setup();
  const usb={source:'keys',mapNote:key=>key+.25};
  const input=(...data)=>engine.handleMIDI(data,usb);
  input(0xe1,127,127);input(0xb1,64,127);input(0xb1,11,43);
  input(0x91,60,100);input(0x81,60,0);
  input(0x91,64,100);
  messages.length=0;
  assert.deepEqual(input(0xb1,121,0),{type:'reset',channel:2});
  assert.equal(engine.activeCount,1);assert.ok(engine.held.has('keys:2:64'));
  assert.equal(engine.controls.sustain,0);assert.equal(engine.controls.expression,127);
  assert.equal(engine.wheelSemitones,0);
  assert.deepEqual(bends(messages).map(m=>m[0]),[0xe2]);
  assert.ok(!messages.some(([s])=>s>>4===8 || s>>4===9));
  input(0x91,62,100);
  assert.ok(Math.abs((word(messages.at(-2))-8192)*1200/8191-25)<.08);
  input(0xe2,0,32);input(0xb2,64,127);
  input(0xe1,127,127);input(0xb1,64,127);input(0xb1,121,0);
  assert.equal(engine.controls.sustain,127);assert.equal(engine.wheelSemitones,-1);
  assert.equal(engine.held.size,2);
});
test('a bridge returning false queues a missed release and retries only a missed wheel update',()=>{
  const {engine,messages,output}=setup([2,3]);
  engine.noteOn('a',60.25);engine.noteOn('b',63.8);
  messages.length=0;
  const send=output.send;
  output.send=bytes=>bytes[0]===0xe1 || bytes[0]===0x81 ? false : send(bytes);
  engine.control('pitch',.5);engine.control('pitch',.5);
  assert.deepEqual(messages.map(m=>m[0]),[0xe2]);
  output.send=send;engine.control('pitch',.5);
  assert.deepEqual(messages.map(m=>m[0]),[0xe2,0xe1]);
  output.send=()=>false;engine.noteOff('a');output.send=send;
  messages.length=0;engine.noteOn('c',66.2);
  assert.ok(messages.some(([s,cc])=>s===0xb1 && cc===120));
  assert.ok(!messages.some(([s])=>(s&15)===2));
  assert.deepEqual(attacks(messages),[[0x91,66,96]]);
});
test('a failed MIDI-only melody attack never resurfaces on release of the next key',()=>{
  const {engine,messages,output}=setup();
  engine.configure({midiTuning:'melody'});
  const send=output.send;output.send=()=>false;
  assert.equal(engine.noteOn('a',60.25),false);
  assert.equal(engine.held.size,0);assert.equal(engine.activeCount,0);
  output.send=send;engine.noteOn('b',64.25);engine.noteOff('b');
  assert.deepEqual(attacks(messages),[[0x90,64,96]]);
});
test('a lost pedal-up can be repeated and panic still silences and centers its members',()=>{
  const {engine,output,messages}=setup([2]);
  const send=output.send;
  engine.noteOn('a',60.25);engine.control('sustain',127);engine.noteOff('a');
  messages.length=0;output.send=()=>false;engine.control('sustain',0);
  output.send=send;engine.control('sustain',0);engine.control('sustain',0);
  assert.deepEqual(messages,[[0xb0,64,0]]);
  engine.noteOn('b',63.8);engine.control('sustain',127);
  output.send=m=>m[0]===0xb0 && m[1]===64 ? false : send(m);
  messages.length=0;engine.panic();
  assert.deepEqual(messages.filter(([s])=>(s&15)===1),[[0x81,64,0],[0xb1,120,0],[0xb1,123,0],[0xe1,0,64]]);
  output.send=send;messages.length=0;engine.noteOn('c',64.1);
  assert.ok(messages.some(([s,cc,v])=>s===0xb1 && cc===6 && v===12));
});
test('reroute cleans the former destination; missed releases on disconnected port are flushed before reuse',()=>{
  const {engine,output,messages}=setup();
  engine.noteOn('x',61.5);output.state='disconnected';engine.noteOff('x');
  const other=[];engine.configure({output:{id:'other',send:m=>other.push(m)}});
  engine.noteOn('y',66.22);output.state='connected';messages.length=0;engine.configure({output});
  assert.ok(other.some(([s,n])=>s===0x81&&n===66));
  engine.noteOn('z',67.123);
  const firstAttack=messages.findIndex(x=>x[0]===0x91);
  assert.ok(firstAttack>0);
  assert.ok(messages.slice(0,firstAttack).some(([s,cc])=>s===0xb1&&cc===120));
});
test('new sounds append after the original 128 stable IDs in host program order',()=>{
  const legacy=['grand-piano','electric-piano','drawbar-organ','baglama','oud','kanun-sampled','kanun','ney',
    'tanbur','kemence','mey','analog-lead','warm-pad','pulse-keys','sub-bass','bright-piano','upright-piano',
    'reed-electric-piano','clavinet','harpsichord','church-organ','reed-organ','accordion','nylon-guitar',
    'steel-guitar','muted-guitar','harp','mandolin','violin','viola','cello','string-ensemble','flute',
    'clarinet','oboe','bassoon','trumpet','french-horn','trombone','marimba','vibraphone','glockenspiel',
    'tubular-bell','celesta','finger-bass','picked-bass','acoustic-bass','glass-pad','soft-lead','saw-pad'];
  legacy.push(
    'cura','divan-sazi','cumbus','kabak-kemane','yayli-tanbur','kaval','zurna',
    'tulum','sitar','sarod','bouzouki-warm','charango','koto','shamisen',
    'balalaika','santur','clean-electric','jazz-guitar','funk-guitar','chorus-guitar','overdrive-guitar',
    'fuzz-guitar','choir-ah','choir-oo','chamber-choir','vocal-air','vocoder','kalimba-bright',
    'handpan','steel-pan','music-box','wood-block','crystal-bowl','felt-grand','tack-piano',
    'fm-keys','harmonica','bandoneon','pizzicato','double-bass','piccolo','alto-sax',
    'tenor-sax','bass-clarinet','muted-trumpet','tuba',
    'selpe-baglama','lavta','elektro-saz','cogur','g-clarinet','bas-kaval','sipsi','rebap',
    'tar','setar','dombra','kora','fretless-bass','slap-bass','reese-bass','rubber-bass',
    'suitcase-ep','toy-piano','harmonium','combo-organ','duduk','shakuhachi','tape-strings','sul-tasto',
    'tongue-drum','bonang','crotales','xylophone','celeste-pad','sync-lead','ribbon-lead','dark-poly');
  assert.deepEqual(PIANO_PRESETS.slice(0,legacy.length).map(p=>p.id),legacy);
  assert.equal(PIANO_PRESETS.length,141);
  assert.equal(PIANO_PRESETS[140].id,'turkish-oud');
  assert.equal(new Set(PIANO_PRESETS.map(p=>p.id)).size,PIANO_PRESETS.length);
  assert.equal(PIANO_GROUPS.length,15);
  assert.deepEqual(new Set(PIANO_PRESETS.map(p=>p.group)),new Set(PIANO_GROUPS.map(g=>g.id)));
  for(const lang of ['en','tr']){
    const labels=PIANO_PRESETS.map(p=>p.name[lang].trim());
    assert.ok(labels.every(Boolean));
    assert.equal(new Set(labels).size,PIANO_PRESETS.length,lang+' sound names must be distinct');
  }
});

test('Turkish instruments keep their EN and TR labels attached to the correct sound',()=>{
  const expected={
    baglama:'Bağlama',oud:'Ud','kanun-sampled':'Kanun · kayıt',kanun:'Kanun · model',ney:'Ney',
    tanbur:'Tanbur',kemence:'Kemençe',mey:'Mey',cura:'Cura','divan-sazi':'Divan sazı',cumbus:'Cümbüş',
    'kabak-kemane':'Kabak kemane','yayli-tanbur':'Yaylı tanbur',kaval:'Kaval',zurna:'Zurna',tulum:'Tulum',
    'selpe-baglama':'Şelpe bağlama','lavta':'Lavta','elektro-saz':'Elektro saz','cogur':'Çöğür',
    'g-clarinet':'Sol klarnet','bas-kaval':'Bas kaval','sipsi':'Sipsi','rebap':'Rebap','turkish-oud':'Türk Udu',
  };
  const english={...expected,oud:'Oud','kanun-sampled':'Kanun · recorded',kanun:'Kanun · modeled',
    'selpe-baglama':'Bağlama · şelpe','lavta':'Lavta','elektro-saz':'Electric saz','cogur':'Çöğür',
    'g-clarinet':'G clarinet','bas-kaval':'Bass kaval','sipsi':'Sipsi','rebap':'Rebap','turkish-oud':'Turkish Oud'};
  const turkish=PIANO_PRESETS.filter(p=>p.group==='turkish');
  assert.deepEqual(Object.fromEntries(turkish.map(p=>[p.id,p.name.tr])),expected);
  assert.deepEqual(Object.fromEntries(turkish.map(p=>[p.id,p.name.en])),english);
  assert.deepEqual(PIANO_PRESETS.filter(p=>p.kind==='sample').map(p=>[p.id,p.sampleBank]),[['kanun-sampled','kanun']]);
});

test('single-channel melody sends tuning before attack, resumes held keys and centers on release',()=>{
  const {engine,messages}=setup();
  engine.configure({midiTuning:'melody'});
  messages.length=0;
  engine.noteOn('C',60.25,81);
  engine.noteOn('E',64.5,99);
  engine.noteOff('E');
  engine.noteOff('C');
  assert.deepEqual(messages.filter(m=>[0x80,0x90,0xe0].includes(m[0])),[
    [0xe0,0,64],[0xe0,0,72],[0x90,60,81],
    [0x80,60,0],[0xe0,0,48],[0x90,65,99],
    [0x80,65,0],[0xe0,0,72],[0x90,60,81],
    [0x80,60,0],[0xe0,0,64],
  ]);
  assert.ok(messages.every(m=>(m[0]&15)===0));
  assert.ok(messages.some(m=>m.join()==='176,6,2'));
  assert.equal(engine.activeCount,0);
});

test('melody pedal keeps the current gate and releases it before another key can retune it',()=>{
  const {engine,messages}=setup();
  engine.configure({midiTuning:'melody'});
  engine.control('sustain',127);
  engine.noteOn('hold',60.25,80);engine.noteOff('hold');
  assert.ok(!messages.some(m=>m[0]===0x80));
  messages.length=0;engine.noteOn('next',62.5,100);engine.noteOff('next');
  engine.control('pitch',-1);
  engine.control('sustain',0);
  assert.deepEqual(messages,[
    [0x80,60,0],[0xe0,0,48],[0x90,63,100],
    [0xe0,0,0],[0x80,63,0],[0xe0,0,64],
  ]);
  assert.equal(engine.activeCount,0);
});

test('unplugging or switching melody destinations releases pedal-held keys and restores the next physical owner',()=>{
  const {engine,messages}=setup();
  engine.configure({midiTuning:'melody'});
  engine.noteOn('screen',55.25,81);
  engine.handleMIDI([0x94,64,99],{source:'usb',mapNote:()=>64.25});
  messages.length=0;engine.releaseSource('usb:');
  assert.deepEqual(messages,[[0x80,64,0],[0xe0,0,72],[0x90,55,81]]);
  engine.control('sustain',127);engine.noteOff('screen');
  messages.length=0;engine.configure({midiTuning:'poly'});
  assert.ok(messages.some(m=>m.join()==='128,55,0'));
  assert.ok(messages.some(m=>m.join()==='224,0,64'));
  messages.length=0;engine.noteOn('next',67.25,81);
  assert.deepEqual(attacks(messages),[[0x91,67,81]]);
  assert.ok(messages.some(m=>m.join()==='177,6,12'));
});
