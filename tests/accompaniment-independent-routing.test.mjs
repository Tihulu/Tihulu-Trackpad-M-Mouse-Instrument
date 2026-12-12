// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizePartRoutes,resolvePartRoute} from '../docs/shared/accompaniment-part-routes.mjs';
import {Performance} from '../docs/gamepad-studio/performance.js';

test('independent outputs keep their own port/channel and constrain GM drums',()=>{
  const routes=normalizePartRoutes({
    arp:{mode:'both',port:'synth-out',channel:5,voice:'cinema-strings'},
    bass:{mode:'midi',port:'bass-out',channel:7},
    drums:{mode:'midi',port:'drum-out',channel:2},
  });
  assert.equal(routes.arp.channel,5);
  assert.equal(routes.bass.channel,7);
  assert.equal(routes.drums.channel,10);
  assert.equal(resolvePartRoute(routes,'arp',{}).internal,true);
  assert.equal(resolvePartRoute(routes,'bass',{}).internal,false);
  assert.equal(resolvePartRoute(routes,'drums',{}).port,'drum-out');
  assert.equal(normalizePartRoutes({arp:{mode:'bogus',channel:10},bass:{port:'bass-out',channel:99}}).arp.channel,3);
  assert.equal(normalizePartRoutes({arp:{mode:'bogus',channel:10},bass:{port:'bass-out',channel:99}}).bass.channel,4);
  assert.equal(resolvePartRoute({},'arp',{mode:'follow',output:'original',channel:1}).output,'original');
});

test('each Gamepad sequence retains its original MIDI owner when routes change',()=>{
  const notes=[],sound=[],players=[{id:0,role:'pads',padPreset:'custom',channel:2,midiOutput:'original',output:'both',
    velocity:100,kit:'studio',worldBank:{midi:'nearest'},
    accompaniment:{routes:{
      arp:{mode:'both',port:'synth-out',channel:5,voice:'cinema-strings'},
      bass:{mode:'midi',port:'bass-out',channel:7,voice:'bass'},
      drums:{mode:'both',port:'drum-out',channel:10,voice:'studio'},
    }}
  }];
  const midi={noteOn:(...args)=>{notes.push(['on',...args]);return true;},noteOff:(...args)=>{notes.push(['off',...args]);return true;},
    tuning:{voices:new Map()},melody:{voices:new Map()}};
  const audio={noteOn:(...args)=>sound.push(['on',...args]),noteOff:(...args)=>sound.push(['off',...args]),
    playDrum:(...args)=>sound.push(['drum',...args]),setKit:()=>{},stopPlayer:()=>{}};
  const engine=new Performance({audio,midi,getPlayers:()=>players});
  engine.running=true;
  engine.sequenceNoteOn(0,64,100,'ar-1','synth');
  engine.sequenceNoteOn(0,40,90,'ba-1','bass');
  assert.deepEqual(notes.filter(x=>x[0]==='on').map(x=>[x[1],x[2]]),[['synth-out',5],['bass-out',7]]);
  assert.equal(sound.find(x=>x[0]==='on')?.[5],'cinema-strings');
  players[0].accompaniment.routes.arp.port='changed-out';
  players[0].accompaniment.routes.bass.channel=8;
  engine.releaseAccompaniment(0);
  assert.deepEqual(notes.filter(x=>x[0]==='off').map(x=>[x[1],x[2]]),[['synth-out',5],['bass-out',7]]);
});

test('MPE main player does not override an independent microtonal arp channel',()=>{
  const sends=[],players=[{id:0,role:'pads',padPreset:'custom',channel:2,midiOutput:'original',output:'both',
    velocity:100,kit:'studio',worldBank:{midi:'mpe',members:[2,3,4,5,6,7,8]},
    accompaniment:{routes:{arp:{mode:'midi',port:'independent',channel:5,voice:'synth'}}}
  }];
  const midi={noteOn:(...args)=>{sends.push(['on',...args]);return true;},noteOff:(...args)=>{sends.push(['off',...args]);return true;},
    tuning:{voices:new Map()},melody:{voices:new Map()}};
  const audio={noteOn:()=>{},noteOff:()=>{}};
  const engine=new Performance({audio,midi,getPlayers:()=>players});
  engine.running=true;
  engine.sequenceNoteOn(0,60.25,100,'tuned-arp','synth');
  const on=sends.find(x=>x[0]==='on');
  assert.equal(on[1],'independent');
  assert.equal(on[2],5);
  assert.equal(on[3],60.25);
  assert.equal(on[7],'voices');
  assert.ok(on[6].includes(6) && !on[6].includes(5));
  players[0].accompaniment.routes.arp.channel=7;
  engine.sequenceNoteOff(0,60.25,'tuned-arp');
  const off=sends.find(x=>x[0]==='off');
  assert.deepEqual(off.slice(1,4),['independent',5,60.25]);
});

test('drum sequence uses channel 10 on its own selected bus',()=>{
  const notes=[],sounds=[],player={id:0,role:'drums',channel:1,midiOutput:'main',output:'both',velocity:100,kit:'studio',
    accompaniment:{routes:{drums:{mode:'both',port:'percussion',channel:10,voice:'studio'}}}};
  const midi={noteOn:(...args)=>notes.push(['on',...args]),noteOff:(...args)=>notes.push(['off',...args]),
    tuning:{voices:new Map()},melody:{voices:new Map()}};
  const audio={playDrum:(...args)=>sounds.push(args),setKit:()=>{},noteOn:()=>{},noteOff:()=>{}};
  const engine=new Performance({audio,midi,getPlayers:()=>[player]});
  engine.running=true;
  engine.drumStep(0,{id:'kick',note:36,velocity:110});
  assert.equal(notes[0][1],'percussion');
  assert.equal(notes[0][2],10);
  assert.equal(sounds.length,1);
  engine.releaseAccompaniment(0);
});
