// SPDX-License-Identifier: AGPL-3.0-or-later
// Run with the URL of Pocket Studio. Exercise the real renderer, not just the catalog.
const assert = require('node:assert/strict');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
(async()=>{
  const browser = await chromium.launch({executablePath:process.env.CHROME_BIN});
  try {
    const page = await browser.newPage();
    await page.goto(process.argv[2]);
    const rows = await page.evaluate(async()=>{
      const {PAD_SOUNDS,PAD_SOUND_GROUPS,isPadSound} = await import('./pad-sounds.js');
      const {SoundEngine} = await import('./audio.js');
      if (isPadSound('constructor') || isPadSound('kanun-sampled') || isPadSound(null)) throw Error('Invalid sound accepted');
      const result = [];
      for (const preset of PAD_SOUNDS) {
        const group = PAD_SOUND_GROUPS.find(g=>g.id===preset.group);
        if (!group || !['en','tr','de'].every(l=>group.name[l]&&preset.name[l])) throw Error(preset.id+' missing label');
        const sr=24000, ctx=new OfflineAudioContext(1,sr*1.5,sr);
        Object.defineProperty(ctx,'state',{get:()=>'running'});
        const audio=new SoundEngine({AudioContext:class {constructor(){return ctx;}}});
        audio.setControl(0,'reverb',0);
        if (!await audio.start()) throw Error(audio.lastError);
        const notes=[55,58.135,62.04,65.315];
        notes.forEach((n,i)=>audio.noteOn(n,101,0,'chord:'+i,preset.id));
        const held=audio._players[0].keys;
        if(held.size!==notes.length) throw Error(preset.id+' lost a chord tone');
        notes.forEach((note,i)=>{
          const v=held.get('chord:'+i);
          if (Math.abs(v.hz-440*2**((note-69)/12))>1e-6) throw Error(preset.id+' rounded a microtone');
          if (!['keys','bass','air','synth'].includes(preset.id) && v.sound.id!==preset.id) throw Error('Silent fallback for '+preset.id);
        });
        const down=ctx.suspend(.37),up=ctx.suspend(.53),panic=ctx.suspend(1.04);
        const render=ctx.startRendering();
        await down;audio.setControl(0,'sustain',true);
        notes.forEach((n,i)=>audio.noteOff(n,0,'chord:'+i));
        if(audio._players[0].sustained.size!==4)throw Error(preset.id+' lost sustain');
        await ctx.resume();await up;
        audio.setControl(0,'sustain',false);
        if(held.size || audio._players[0].sustained.size) throw Error('Stuck chord '+preset.id);
        await ctx.resume();await panic;audio.panic();
        if(audio.activeVoiceCount) throw Error('Panic did not clear '+preset.id);
        await ctx.resume();
        const samples=(await render).getChannelData(0);
        const rms=(a,b)=>Math.sqrt(samples.slice(a*sr,b*sr).reduce((sum,x)=>sum+x*x,0)/((b-a)*sr));
        result.push({id:preset.id,rms:rms(.01,.35),peak:samples.reduce((m,x)=>Math.max(m,Math.abs(x)),0),end:rms(1.25,1.45)});
      }
      return result;
    });
    assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
    assert.equal(rows.length,110);
    for(const r of rows) {
      assert.ok(Number.isFinite(r.rms)&&r.rms>.001,JSON.stringify(r));
      assert.ok(r.peak>0&&r.peak<=1,JSON.stringify(r));
      assert.ok(r.end<.00005,JSON.stringify(r));
    }
    console.log(rows.length+' pad timbres rendered as microtonal seventh chords; sustain, release and panic passed.',
      'RMS range',Math.min(...rows.map(r=>r.rms)),Math.max(...rows.map(r=>r.rms)));
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
