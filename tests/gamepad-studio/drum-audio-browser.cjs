// SPDX-License-Identifier: AGPL-3.0-or-later
// Run with node tests/gamepad-studio/drum-audio-browser.cjs and Playwright.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const path = require('node:path');

async function run() {
  const browser = await chromium.launch({executablePath:process.env.CHROME_BIN});
  try {
    const page = await browser.newPage();
    const root = path.resolve(__dirname,'../../docs');
    await page.route('https://studio.test/**', route=>{
      const pathname = new URL(route.request().url()).pathname;
      if (pathname === '/') return route.fulfill({contentType:'text/html',body:'<!doctype html>'});
      return route.fulfill({contentType:'text/javascript',path:path.join(root,pathname)});
    });
    await page.goto('https://studio.test/');
    const result = await page.evaluate(async () => {
      const {DRUMS,DRUM_KIT_TONES} = await import('/mobile-studio/drum-kits.js');
      const {SoundEngine:Pocket} = await import('/mobile-studio/audio.js');
      const {SoundEngine:Gamepad} = await import('/gamepad-studio/audio.js');

      // Pace strikes with OfflineAudioContext so an individual short transient
      // can be measured without the tail of the previous instrument.
      async function render(Engine, items, spacing, strike) {
        const rate = 24000;
        const ctx = new OfflineAudioContext(2,rate*spacing*items.length,rate);
        Object.defineProperty(ctx,'state',{get:()=>'running'});
        const engine = new Engine({AudioContext:class {constructor(){return ctx;}}});
        for(const i of [0,1]) {
          engine.setControl(i,'pan',i);
          engine.setControl(i,'reverb',0);
        }
        if(!await engine.start()) throw Error(engine.lastError);
        if(engine.playDrum('unknown') || engine.playDrum('kick',0) || engine.playDrum('kick',Infinity))
          throw Error('An invalid hit consumed a voice');
        const times = items.map((_,i)=>i===0 ? null : ctx.suspend(i*spacing));
        strike(engine,items[0]);
        const rendering = ctx.startRendering();
        for (let i=1; i<items.length; i++) {
          await times[i];
          strike(engine,items[i]);
          await ctx.resume();
        }
        const rendered = await rendering;
        const samples = [rendered.getChannelData(0),rendered.getChannelData(1)];
        const rows = items.map(({id},i)=>{
          const start = Math.floor(i*spacing*rate);
          const levels = samples.map(channel=>{
            let peak=0, energy=0;
            for(let t=start;t<start+rate*.33;t++) {
              const value=channel[t];
              if(!Number.isFinite(value))throw Error('Bad audio sample for '+id);
              energy+=value*value;
              peak=Math.max(peak,Math.abs(value));
            }
            return {peak,rms:Math.sqrt(energy/(rate*.33))};
          });
          // Retain a short waveform signature to detect catalog entries
          // accidentally using an identical fallback renderer.
          const signature = [];
          for(let t=start+256;t<start+rate*.11;t+=37)
            signature.push(Math.round(samples[0][t]*1e5));
          return {id,levels,signature:signature.join(',')};
        });
        if(engine.activeVoiceCount)throw Error('Drums did not retire after rendering');
        return rows;
      }
      // 3.2 s and 1.6 s are exact multiples of a 128-frame render quantum at
      // 24 kHz. The longer interval allows the gong to ring out completely.
      const voices = await render(Pocket,DRUMS,3.2,(engine,drum)=>{
        if (drum.id==='kick') {
          engine.playDrum('openhat',80,2,'first','studio');
          engine.playDrum('openhat',80,2,'second','studio',1);
          engine.playDrum('pedalhat',80,2,'pedal','studio',1);
          const hats = [...engine._players[2].hats].map(hat=>hat.key);
          if (hats.join(',')!=='first,pedal') throw Error('Hi-hat choke crossed seats');
          engine.stopPlayer(2);
        }
        if (!engine.playDrum(drum.id,103,0) || !engine.playDrum(drum.id,43,1))
          throw Error('Unplayable voice: '+drum.id);
      });
      const tones = await render(Gamepad,DRUM_KIT_TONES,1.6,(engine,kit)=>{
        engine.setKit(1,kit.id);
        if (engine._players[1].kit!==kit.id) throw Error('Missing kit '+kit.id);
        if (!engine.playDrum('kick',99,0,'loop',kit.id) || !engine.playDrum('kick',99,1))
          throw Error('Cannot play kit '+kit.id);
        if (engine._players[0].kit!=='studio') throw Error('Hit changed the shared bus');
      });
      return {voices,tones};
    });
    for(const row of result.voices){
      const [loud,quiet] = row.levels;
      assert.ok(quiet.peak>.001 && loud.peak<1 && loud.rms>quiet.rms*1.25,JSON.stringify(row));
    }
    for(const row of result.tones){
      const [hit,bus] = row.levels;
      assert.ok(hit.rms>.001 && Math.abs(hit.rms-bus.rms)<.002,JSON.stringify(row));
    }
    for(const rows of [result.voices,result.tones])
      assert.equal(new Set(rows.map(row=>row.signature)).size,rows.length);
    console.log('PASS',result.voices.length,'drum sounds at two velocities and',result.tones.length,'kit tones in Pocket and Gamepad');
  } finally {await browser.close();}
}

run().catch(error=>{console.error(error);process.exitCode=1;});
