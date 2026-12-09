// SPDX-License-Identifier: AGPL-3.0-or-later
// Serve docs/, then run node family-audio-browser.cjs http://localhost:8000/mobile-studio/
const assert = require('node:assert/strict');
const {chromium} = require('playwright');

async function run(url) {
  const browser = await chromium.launch({executablePath:process.env.CHROME_BIN});
  try {
    const page = await browser.newPage();
    await page.goto(url);
    const results = await page.evaluate(async () => {
      const {SoundEngine} = await import('./audio.js');
      const {panelControls,assignableCCs,customAction,canonicalPanelAction} = await import('./panel-controls.js');
      const specs = panelControls.filter(c=>c.pitchedOnly);
      const onset = new Set(['tongue','hammerNoise','pickNoise','lipAttack']);
      const sr = 24000;
      // Send two copies of the same patch to opposite channels. Only the right
      // channel receives each edit, so the stereo render measures the actual
      // difference and catches resets that accidentally change other settings.
      const duration = 1.4;
      const ctx = new OfflineAudioContext(2,Math.ceil(sr*duration*specs.length),sr);
      Object.defineProperty(ctx,'state',{get:()=>'running'});
      const audio = new SoundEngine({AudioContext:class {constructor() {return ctx;}}});
      for (const bus of [0,1]) {
        audio.setControl(bus,'pan',bus);
        audio.setControl(bus,'reverb',0);
      }
      await audio.start();
      const scheduled = [];
      function startNotes(spec) {
        const timbre = spec.group==='winds'?'air':'synth';
        for (const bus of [0,1]) audio.noteOn(60,102,bus,'held',timbre);
      }
      specs.forEach((spec,index)=>{
        const start = index*duration;
        function at(offset,change) {
          scheduled.push([ctx.suspend(start+offset),change]);
        }
        const begin = ()=>{
          if (spec.action==='filterLfoRate') for (const bus of [0,1]) audio.setControl(bus,'filterLfo',.8);
          startNotes(spec);
        };
        if (index===0) begin();
        else at(0,begin);
        at(.18,()=>{
          audio.setControl(1,spec.action,spec.initial===0?.95:0);
          if (onset.has(spec.action)) startNotes(spec);
        });
        at(.59,()=>{
          audio.setControl(1,spec.action,spec.initial/127);
          if (onset.has(spec.action)) startNotes(spec);
          if (spec.action==='filterLfoRate') for (const bus of [0,1]) audio.setControl(bus,'filterLfo',0);
        });
        at(1.03,()=>{
          for (const bus of [0,1]) audio.noteOff(60,bus,'held');
        });
      });
      const rendering = ctx.startRendering();
      for (const [suspension,change] of scheduled) {
        await suspension;
        change();
        await ctx.resume();
      }
      const result = await rendering;
      const original = result.getChannelData(0), edited = result.getChannelData(1);
      function difference(a,b,start,end) {
        const first = Math.round(start*sr), last = Math.round(end*sr);
        let sum = 0;
        for (let i=first;i<last;i++) sum += (a[i]-b[i])**2;
        return Math.sqrt(sum/(last-first));
      }
      const rows = [];
      for (const [index,spec] of specs.entries()) {
        const start=index*duration;
        const {action,cc,learn} = spec;
        rows.push({action,cc,learn,legacy:customAction('cc:'+cc),canonical:canonicalPanelAction('cc:'+cc),
          assignable:assignableCCs.includes(cc),voices:audio.activeVoiceCount,
          before:difference(original,edited,start+.08,start+.15),
          changed:difference(original,edited,start+.192,start+(onset.has(spec.action)?.225:.58)),
          reset:difference(original,edited,start+.87,start+1)});
      }
      return rows;
    });
    assert.equal(results.length,35);
    assert.equal(new Set(results.map(r=>r.cc)).size,results.length);
    for (const row of results) {
      const detail=JSON.stringify(row);
      assert.equal(row.canonical,row.action,detail);
      assert.equal(row.assignable,false,detail);
      assert.equal(row.learn,row.cc!==2,detail);
      assert.equal(row.legacy,row.learn,detail);
      assert.equal(row.voices,0,detail);
      assert.ok(row.before < .00002,detail);
      assert.ok(row.changed > .0001,detail);
      assert.ok(row.reset < .00003,detail);
    }
    console.log('PASS 35 family controls alter rendered audio; independent resets recover the original held or rearticulated sound.');
  } finally { await browser.close(); }
}
run(process.argv[2] || 'http://localhost:8000/mobile-studio/').catch(error=>{console.error(error);process.exitCode=1;});
