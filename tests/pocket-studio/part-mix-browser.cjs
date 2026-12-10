// SPDX-License-Identifier: AGPL-3.0-or-later
// node tests/pocket-studio/part-mix-browser.cjs http://localhost:8000/mobile-studio/
const assert = require('node:assert/strict');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function liveChord(page) {
  await page.evaluate(()=>{
    const connect=AudioNode.prototype.connect;
    AudioNode.prototype.connect=function(target,...args){
      if(target instanceof AudioDestinationNode){
        const analyser=this.context.createAnalyser();
        analyser.fftSize=1024;
        connect.call(this,analyser);
        const buffer=new Float32Array(analyser.fftSize);
        window.audible=()=>{
          analyser.getFloatTimeDomainData(buffer);
          return buffer.some(v=>Math.abs(v)>.0001);
        };
      }
      return connect.call(this,target,...args);
    };
  });
  const listen=expected=>page.waitForFunction(value=>window.audible?.()===value,expected,{timeout:5000});
  await page.click('#audio-start');
  await page.click('#latch');
  await page.click('[data-chord="0"]');
  await listen(true);
  for(const [slider,level] of [['#chords-volume','100'],['#global-volume','72']]){
    await page.fill(slider,'0');
    await listen(false);
    await page.fill(slider,level);
    await listen(true);
  }
  await page.click('#panic');
  await page.click('#latch');
}

async function controls(page) {
  const read=id=>page.inputValue('#'+id);
  const slide=(id,value)=>page.fill('#'+id,String(value));
  const choose=(id,item)=>page.selectOption('#'+id,item);
  const levels=()=>Promise.all(['chords','arp','bass','rhythm','global'].map(id=>read(id+'-volume')));
  assert.deepEqual(await levels(),['100','100','100','100','72']);
  for(const width of [320,390,768,1240]) {
    await page.setViewportSize({width,height:840});
    assert.ok(await page.evaluate(()=>{
      const box=id=>document.getElementById(id).getBoundingClientRect();
      return box('global-volume').bottom<=box('tempo').top && document.documentElement.scrollWidth<=innerWidth &&
        [...document.querySelectorAll('[data-mix-level]')].every(el=>el.offsetWidth>=66 && el.getBoundingClientRect().right<=innerWidth);
    }),String(width));
  }
  await slide('global-volume',53);
  await choose('chord-sound','felt-piano');
  await choose('arp-sound','kalimba');
  await choose('bass-sound','jazz-hollow');
  await slide('chords-volume',78);
  await slide('arp-volume',44);
  await slide('bass-volume',29);
  await slide('rhythm-volume',0);
  await page.click('[data-tab=drums]');
  await choose('drum-tone','davul');
  assert.equal(await read('rhythm-tone'),'davul');
  await choose('rhythm-tone','deep808');
  assert.equal(await page.isChecked('#rhythm-follow'),false);
  await choose('drum-tone','frame');
  assert.equal(await read('rhythm-tone'),'deep808');
  await page.reload();
  assert.deepEqual(await levels(),['78','44','29','0','53']);
  await page.click('#lang');
  await page.setViewportSize({width:320,height:720});
  await page.click('#mixer-open');
  assert.equal(await read('volume'),'53');
  assert.equal(await page.textContent('#part-mix-title'),'Dahili enstrümanlar');
  assert.ok(await page.evaluate(()=>document.getElementById('mixer').scrollWidth<=document.getElementById('mixer').clientWidth));
  for(const [id,sound,value] of [['chords','felt-piano','78'],['arp','kalimba','44'],['bass','jazz-hollow','29'],['rhythm','deep808','0']]) {
    assert.equal(await read('mix-'+id+'-sound'),sound);
    assert.equal(await read('mix-'+id+'-volume'),value);
  }
  await choose('mix-chords-sound','bouzouki');
  await slide('mix-bass-volume',66);
  await page.check('#mix-rhythm-follow');
  await slide('volume',0);
  await page.click('#mixer-close');
  assert.equal(await read('chord-sound'),'bouzouki');
  assert.equal(await read('rhythm-tone'),'frame');
  assert.equal(await page.isChecked('#rhythm-follow'),true);
  assert.deepEqual(await levels(),['78','44','66','0','0']);
  await page.setViewportSize({width:1000,height:840});
  await page.click('#table-toggle');
  await page.click('#table-setup');
  await choose('table-bank-group','1');
  assert.deepEqual(await levels(),['100','100','100','100','0']);
  await slide('arp-volume',32);
  await choose('rhythm-tone','cinematic');
  await choose('table-bank-group','0');
  assert.deepEqual(await levels(),['78','44','66','0','0']);
  assert.equal(await read('rhythm-tone'),'frame');
  await choose('table-bank-group','1');
  assert.deepEqual(await levels(),['100','32','100','100','0']);
  assert.equal(await read('rhythm-tone'),'cinematic');
}

async function audio(page) {
  // Render through the real compressor and output. The same sustained note
  // must fade up and down while volume changes, without a fresh key press.
  const data=await page.evaluate(async()=>{
    const {MusicEngine,MIX_PARTS}=await import('./music.js');
    const {SoundEngine}=await import('./audio.js');
    const result=[];
    for(const part of MIX_PARTS) {
      const sr=24000,ctx=new OfflineAudioContext(1,sr*1.44,sr);
      Object.defineProperty(ctx,'state',{get:()=>'running'});
      const audio=new SoundEngine({AudioContext:class {constructor(){return ctx;}}});
      const engine=new MusicEngine({audio});
      for(let i=0;i<4;i++)audio.setControl(i,'reverb',0);
      engine.setPartLevel(part,0);
      engine.setRhythmTone('deep808');
      if(!await audio.start())throw Error(audio.lastError);
      engine.running=true;
      const play=seat=>{
        if(part==='rhythm')engine.drum('kick',104,'backing',seat);
        else engine._on(part,'test'+seat,60,100,false,seat);
      };
      play(0);
      if(part==='chords')audio.setControl(0,'tapeWow',.5);
      const [up,down,other,master,live]=[.18,.45,.73,.95,1.16].map(t=>ctx.suspend(t));
      const render=ctx.startRendering();
      await up;engine.setPartLevel(part,1);if(part==='rhythm')play(0);await ctx.resume();
      await down;engine.setPartLevel(part,0);await ctx.resume();
      await other;play(1);await ctx.resume();
      await master;engine.setVolume(0);await ctx.resume();
      await live;engine.setVolume(1);
      if(part==='rhythm'){
        engine.setPartLevel(part,0,1);
        engine.drum('snare',112,'live',0);
      }
      await ctx.resume();
      const samples=(await render).getChannelData(0);
      const rms=(a,b)=>Math.sqrt(samples.slice(a*sr,b*sr).reduce((sum,x)=>sum+x*x,0)/((b-a)*sr));
      result.push({part,initial:rms(.02,.17),up:rms(.24,.41),down:rms(.65,.72),other:rms(.77,.91),
        master:rms(1.11,1.15),restored:rms(1.19,1.29)});
    }
    return result;
  });
  assert.equal(data.length,4);
  for(const row of data) {
    assert.ok(row.initial<.00001 && row.down<.00005 && row.master<.00005,JSON.stringify(row));
    assert.ok(row.up>.001 && row.other>.001 && row.restored>.001,JSON.stringify(row));
  }
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  try {
    const page=await browser.newPage();
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(process.argv[2]);
    await liveChord(page);
    await controls(page);
    await audio(page);
    assert.deepEqual(errors,[]);
    console.log('PASS Pocket mix: four independent faders, held notes, sequencer vs live kit, Tabletop, master, EN/TR layout and reload.');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
