// SPDX-License-Identifier: AGPL-3.0-or-later
// node tests/scale-piano/sound-browser.cjs http://localhost:8000/scale-piano/
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
async function check(url){
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  try{
    const page=await browser.newPage();
    await page.goto(url);
    const result=await page.evaluate(async()=>{
      // The legacy spectral contracts below exercise the original model engine.
      (await import('../shared/studio-bank.mjs')).setStudioMode(false,false);
      const {PianoEngine,PIANO_PRESETS}=await import('./engine.js');
      const {loadKanun}=await import('./samples.js');
      const sr=32000;
      const offline=seconds=>{
        const ctx=new OfflineAudioContext(1,sr*seconds,sr);
        // Offline rendering starts explicitly; there is no OS output device to unlock.
        Object.defineProperty(ctx,'state',{get:()=>'running'});return ctx;
      };
      const rms=(data,start,end)=>{
        const a=Math.floor(start*sr),b=Math.floor(end*sr);
        let sum=0;for(let i=a;i<b;i++)sum+=data[i]*data[i];return Math.sqrt(sum/(b-a));
      };
      function pitch(data,start,end,expected){
        const first=Math.floor(start*sr),last=Math.floor(end*sr),lo=Math.round(sr/expected*.96),hi=Math.round(sr/expected*1.04);
        const scores=[];
        for(let lag=lo-1;lag<=hi+1;lag++){
          let xy=0,xx=0,yy=0;
          for(let i=first;i<last;i++){const x=data[i],y=data[i+lag];xy+=x*y;xx+=x*x;yy+=y*y;}
          scores[lag]=xy/Math.sqrt(xx*yy);
        }
        let best=lo;for(let lag=lo+1;lag<=hi;lag++)if(scores[lag]>scores[best])best=lag;
        const [a,b,c]=scores.slice(best-1,best+2);
        return sr/(best+.5*(a-c)/(a-2*b+c));
      }
      function fundamental(data,start,end,expected){
        // A real multi-string pluck has strong, independently moving partials.
        // Whole-wave autocorrelation biases its fundamental estimate. Measure
        // the actual F0 peak through a Hann window; retain the same cents gate.
        const first=Math.floor(start*sr),length=Math.floor((end-start)*sr),scores=[];
        for(let cents=-65;cents<=65;cents++){
          const coefficient=2*Math.cos(2*Math.PI*expected*2**(cents/1200)/sr);
          let previous=0,before=0;
          for(let i=0;i<length;i++){
            const value=data[first+i]*(.5-.5*Math.cos(2*Math.PI*i/(length-1)))+coefficient*previous-before;
            before=previous;previous=value;
          }
          scores.push(Math.log(Math.max(1e-30,previous**2+before**2-coefficient*previous*before)));
        }
        let best=0;for(let i=1;i<scores.length;i++)if(scores[i]>scores[best])best=i;
        const [a,b,c]=scores.slice(Math.max(0,best-1),best+2);
        const offset=best>0&&best<scores.length-1?.5*(a-c)/(a-2*b+c):0;
        return expected*2**((-65+best+offset)/1200);
      }
      const measured=[];
      for (const id of ['grand-piano','kanun-sampled']){
        const ctx=offline(1.5), error=[];
        const engine=new PianoEngine({createContext:()=>ctx,onStatus:text=>error.push(text)});
        engine.configure({preset:id});await engine.startAudio();
        if(id==='kanun-sampled')await engine.preloadSamples();
        engine.noteOn('test',69.25,105);
        const atBend=ctx.suspend(.21),atPedal=ctx.suspend(.38),atMute=ctx.suspend(.46);
        const rendering=ctx.startRendering();
        await atBend;engine.handleMIDI([0xe4,127,127]);await ctx.resume();
        await atPedal;engine.handleMIDI([0xb4,64,127]);engine.noteOff('test');await ctx.resume();
        await atMute;engine.handleMIDI([0xb4,11,0]);engine.handleMIDI([0xb4,64,0]);await ctx.resume();
        const data=(await rendering).getChannelData(0), f=440*2**(.25/12), target=f*2**(2/12);
        const estimate=id==='kanun-sampled'?fundamental:pitch;
        measured.push({id,notes:[estimate(data,.09,.18,f),estimate(data,.305,.37,target)],expected:[f,target],
          held:rms(data,.402,.45),quiet:rms(data,1.32,1.45),error});
      }
      const ctx=offline(.7);
      const bank=await loadKanun(ctx);
      let unblock;const pending=new Promise(resolve=>{unblock=resolve;});
      const delayed=new PianoEngine({createContext:()=>ctx,loadSamples:()=>pending});
      delayed.configure({preset:'kanun-sampled'});delayed.noteOn('early',59,100);delayed.noteOff('early');
      unblock(bank);await delayed.preloadSamples();await Promise.resolve();
      const coldCancelled=delayed.synth.live.size===0;
      delayed.noteOn('held',66.2,95);
      const localPattern=delayed.synth.live.size;
      delayed.panic();
      const timbres=[];
      // Measure every bell/bar mode as well as ordinary harmonics. Integer-only
      // bins cannot distinguish instruments whose overtones are noninteger.
      const ratios=[...new Set([1,2,3,4,5,6,7,...PIANO_PRESETS.filter(p=>p.kind==='inharmonic').flatMap(p=>p.ratios)])].sort((a,b)=>a-b);
      for(const item of PIANO_PRESETS.filter(p=>p.kind!=='sample')){
        const c=offline(.50),e=new PianoEngine({createContext:()=>c});e.configure({preset:item.id});e.noteOn('test',69,110);
        const data=(await c.startRendering()).getChannelData(0);
        const spectrum=[];
        for(const h of ratios){
          let re=0,im=0;
          for(let i=.15*sr;i<.35*sr;i++){const phase=2*Math.PI*440*h*i/sr;re+=data[i]*Math.cos(phase);im+=data[i]*Math.sin(phase);}
          spectrum.push(Math.hypot(re,im));
        }
        timbres.push({id:item.id,amplitude:rms(data,.13,.34),partials:spectrum.map(n=>Math.round(100*n/spectrum[0]))});
      }
      const controlsContext=offline(1),controlsEngine=new PianoEngine({createContext:()=>controlsContext});
      controlsEngine.configure({preset:'sub-bass'});controlsEngine.noteOn('held',69,110);
      controlsEngine.handleMIDI([0xb3,1,127]);
      const mute=controlsContext.suspend(.45),render=controlsContext.startRendering();
      await mute;controlsEngine.handleMIDI([0xb3,11,0]);await controlsContext.resume();
      const performed=(await render).getChannelData(0);
      const controls={crest:pitch(performed,.217,.235,440),trough:pitch(performed,.309,.335,440),
        loud:rms(performed,.33,.40),muted:rms(performed,.81,.91)};
      return {measured,anchors:bank.length,coldCancelled,localPattern,timbres,controls};
    });
    assert.equal(result.anchors,18);assert.ok(result.coldCancelled);assert.equal(result.localPattern,1);
    for(const record of result.measured){
      assert.deepEqual(record.error,[]);assert.ok(record.held>.0001,JSON.stringify(record));
      assert.ok(record.quiet<record.held*.008,JSON.stringify(record));
      for(const [i,f] of record.notes.entries())assert.ok(Math.abs(1200*Math.log2(f/record.expected[i]))<12,JSON.stringify(record));
    }
    assert.equal(result.timbres.length,139);
    const signatures=new Map();
    for(const patch of result.timbres){
      assert.ok(patch.amplitude>.001,patch.id+' RMS '+patch.amplitude);
      assert.ok(patch.partials.every(Number.isFinite),patch.id+' invalid spectrum');
      const signature=patch.partials.join();
      assert.ok(!signatures.has(signature),patch.id+' duplicates '+signatures.get(signature));
      signatures.set(signature,patch.id);
    }
    assert.ok(1200*Math.log2(result.controls.crest/result.controls.trough)>70,JSON.stringify(result.controls));
    assert.ok(result.controls.muted<result.controls.loud*.001);
    console.log(JSON.stringify(result));
  }finally{await browser.close();}
}
check(process.argv[2]).catch(error=>{console.error(error);process.exitCode=1;});
