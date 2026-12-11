// SPDX-License-Identifier: AGPL-3.0-or-later
import assert from 'node:assert/strict';
import test from 'node:test';
import {cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

// Mirror the production editor directory names. Its /camera/scale-catalog.mjs
// comes from the gesture-player source when the web assets are packaged.
const resources = fileURLToPath(new URL('../Resources/',import.meta.url));
const root = mkdtempSync(join(tmpdir(),'tihulu-gamepad-tuning-'));
process.on('exit',()=>rmSync(root,{recursive:true,force:true}));
writeFileSync(join(root,'package.json'),JSON.stringify({type:'module'}));
// Core settings share note-range validation with the MIDI panel resources.
for(const folder of ['gamepad-studio','shared','mobile-studio'])
  cpSync(join(resources,folder),join(root,folder),{recursive:true});
mkdirSync(join(root,'camera'));
cpSync(join(resources,'gesture-player/scale-catalog.mjs'),join(root,'camera/scale-catalog.mjs'));
const load = name => import(pathToFileURL(join(root,'gamepad-studio',name)));
const {createPlayer,rolePreset} = await load('core.js');
const {normalizeBank,tonesForDegree} = await load('world-bank.js');
const {Performance} = await load('performance.js');
const {MidiManager} = await load('midi.js');

const players=()=>[0,1,2,3].map(id=>({...rolePreset('pads',id,createPlayer(id)),channel:id+1,midiOutput:'port',output:'both'}));
function rig(){
  const out=[],freq=[],ports=new Map([['port',{id:'port',name:'Test',state:'connected',send:d=>out.push([...d])}]]);
  const midi=new MidiManager();midi.access={outputs:ports,inputs:new Map()};
  const ps=players(),audio={noteOn(n,v,i,owner){freq.push({n,i,owner});},noteOff(){},panic(){},setControl(){},releasePrefix(){}};
  const perf=new Performance({audio,midi,getPlayers:()=>ps});perf.running=true;
  return {perf,midi,ps,out,freq,ports};
}
test('Melody stick bends keep a held Nihavend pad in tune between the built-in sound and the DAW',()=>{
  const {ps,perf,out,freq}=rig();
  const bank=normalizeBank({scale:'tr.nihavend-song53',tonic:67,voicing:'note',midi:'melody'});
  const [from]=tonesForDegree(bank,1), [to]=tonesForDegree(bank,2);
  ps[0].worldBank=bank;
  ps[0].buttons[0]={type:'note',note:from,mode:'hold'};
  ps[0].axes.lx={action:'pitch',mode:'spring',invert:false,sensitivity:1};
  let local=0;
  perf.audio.setControl=(target,action,value)=>{if(target===0 && action==='pitch')local=value;};
  perf.button(0,0,true);
  const note=out.find(m=>m[0]===0x90)[1];
  const travel=(to-from)/1.5;
  for(const raw of [0,travel/2,travel,1,0,-.5,-1,0]){
    perf.axis(0,'lx',raw);
    const [,lo,hi]=out.filter(m=>m[0]===0xe0).at(-1);
    const external=note+(lo+128*hi-8192)/4096;
    const internal=freq[0].n+local*2;
    assert.ok(Math.abs(external-(from+raw*1.5))<.0005);
    assert.ok(Math.abs(internal-external)<.0005,`stick ${raw} produced ${internal} internally and ${external} via MIDI`);
  }
  assert.equal(freq.length,1);
  assert.equal(out.filter(m=>m[0]===0x90).length,1);
  perf.button(0,0,false);
  assert.deepEqual(out.slice(-2),[[0x80,note,0],[0xe0,0,64]]);
});

test('a Voices chord bends as a unit even at both ends of the stick',()=>{
  const {ps,perf,out}=rig(),notes=[64,67.4,69.6];
  ps[0].worldBank=normalizeBank({midi:'voices',members:[5,6]});
  ps[0].buttons[0]={type:'chord',notes,mode:'hold'};
  ps[0].axes.lx={action:'pitch',mode:'spring',invert:false,sensitivity:1};
  let local=0;
  perf.audio.setControl=(target,action,value)=>{if(target===0 && action==='pitch')local=value;};
  perf.button(0,0,true);
  for(const raw of [1,-1,0]){
    perf.axis(0,'lx',raw);
    for(const [index,ch] of [0,4,5].entries()){
      const note=out.find(m=>m[0]===0x90+ch)[1];
      const [,lo,hi]=out.findLast(m=>m[0]===0xe0+ch);
      const external=note+(lo+128*hi-8192)/4096;
      assert.ok(Math.abs(external-(notes[index]+local*2))<.0005,`channel ${ch+1} sounded ${external} at stick ${raw}`);
    }
    assert.equal(local*2,raw*1.5);
  }
  perf.button(0,0,false);
});

test('Voices reserves bend travel for loop notes outside the current pad bank, including sustained notes',()=>{
  for (const heldFirst of [false,true]) for (const sign of [-1,1]) {
    const {ps,perf,out,freq}=rig();
    ps[0].worldBank=normalizeBank({midi:'voices',members:[5,6]});
    ps[0].axes.lx={action:'pitch',mode:'spring',invert:false,sensitivity:1};
    const pitch=67+(sign>0?11:42)*12/53;
    const gesture={slot:0,notes:[pitch],velocity:96};
    let local=0;
    perf.audio.setControl=(target,action,value)=>{if(target===0 && action==='pitch')local=value;};
    if (heldFirst) perf.axis(0,'lx',sign);
    perf.replayGesture('take',gesture);
    const note=out.find(m=>m[0]===0x94)[1];
    function check(raw){
      const [,lo,hi]=out.findLast(m=>m[0]===0xe4);
      const external=note+(lo+128*hi-8192)/4096;
      assert.ok(Math.abs(external-(pitch+raw*1.5))<.0005,'stick '+raw+' sounded '+external+' for '+pitch);
      assert.ok(Math.abs(external-(freq[0].n+local*2))<.0005);
    }
    if (heldFirst) check(sign);
    for(const raw of [sign,0,-sign,0]) {perf.axis(0,'lx',raw);check(raw);}
    perf.setPedal(0,true);
    perf.releaseLoopGesture('take',gesture);
    perf.axis(0,'lx',sign);
    check(sign);
    assert.equal(out.filter(m=>m[0]===0x94).length,1);
    perf.setPedal(0,false);
    perf.axis(0,'lx',0);
    perf.axis(0,'lx',sign);
    assert.equal(local,sign);
  }
});

test('a loop cannot promote an older bend over a centered controller or alter another channel',()=>{
  const {ps,perf,out}=rig();
  ps[0].worldBank=normalizeBank({midi:'voices',members:[5]});
  ps[1].worldBank=normalizeBank({midi:'voices',members:[6]});
  perf.control(0,'pitch',-1,'first');
  perf.control(0,'pitch',0,'last');
  perf.control(1,'pitch',1,'other');
  const gesture={slot:0,notes:[63.25],velocity:96};
  out.length=0;
  perf.replayGesture('take',gesture);
  assert.deepEqual(out,[[0xe4,0,72],[0x94,63,96]]);
  perf.releasePanelControl(0,'last');
  assert.deepEqual(out.slice(-2),[[0xe0,0,16],[0xe4,0,24]]);
  perf.releaseLoopGesture('take',gesture);
  assert.ok(!out.some(m=>(m[0]&15)===1));
});

test('editing another pad cannot change Voices bend range until the stick returns to center',()=>{
  const {ps,perf,out}=rig();
  ps[0].buttons[1]={type:'note',note:62.4,mode:'hold'};
  ps[0].axes.lx={action:'pitch',mode:'spring',invert:false,sensitivity:1};
  perf.button(0,0,true);
  perf.axis(0,'lx',-.5);
  ps[0].buttons[1].note=62;
  perf.axis(0,'lx',-1);
  perf.axis(0,'lx',0);
  perf.axis(0,'lx',-1);
  assert.deepEqual(out.filter(m=>m[0]===0xe0),[[0xe0,0,40],[0xe0,0,16],[0xe0,0,64],[0xe0,0,0]]);
  perf.button(0,0,false);
});

test('internal-only, MPE and standard pitch controls retain full wheel travel',()=>{
  for(const [output,midi] of [['internal','melody'],['both','mpe'],['both','nearest'],['both','voices']]){
    const {ps,perf,out}=rig(),local=[];
    ps[0].worldBank=normalizeBank({midi,members:[5]});
    ps[0].output=output;
    perf.audio.setControl=(...args)=>local.push(args);
    perf.control(0,'pitch',1);
    assert.deepEqual(local,[[0,'pitch',1]]);
    assert.deepEqual(out,output==='internal'?[]:[[0xe0,127,127]]);
  }
});
