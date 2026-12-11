// SPDX-License-Identifier: AGPL-3.0-or-later
// node tests/gamepad-studio/score-clock-browser.cjs http://localhost:8000/gamepad-studio/
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function check(url){
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  try{
    const page=await browser.newPage({viewport:{width:390,height:844}});
    page.setDefaultTimeout(12000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
      const port={id:'virtual',name:'Logic Pro Virtual In',state:'connected',type:'output',
        send:bytes=>window.packets.push({at:performance.now(),bytes:[...bytes]})};
      window.packets=[];window.tempos=[];
      Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>({inputs:new Map(),outputs:new Map([[port.id,port]])})});
      window.addEventListener('tihulu-song-tempo',event=>tempos.push(event.detail));
      const players=[0,1,2,3].map(id=>({id,role:'pads',output:'midi',channel:id+1,midiOutput:'virtual',
        transition:{smooth:true,toleranceMs:120},
        accompaniment:{source:3,arp:id===1?'synthwave':'off',bass:id===2?'groove':'off',
          drums:id===3?{enabled:true,trigger:'notes',rows:{kick:[false,true]},style:'custom'}:{style:'funk'}}}));
      localStorage.setItem('tihulu-gamepad-studio-v1',JSON.stringify({version:1,players,selected:3,bpm:123}));
    });
    const config=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('tihulu-gamepad-studio-v1')));
    const load=async(query,id,preview)=>{
      await page.click('#song-presets');
      await page.fill('#song-search',query);
      await page.selectOption('#song-choice',id);
      assert.match(await page.textContent('#song-preview'),preview);
      await page.click('#song-load');
    };
    const style='#player-accompaniment .groove-picker select';
    await page.goto(url);
    await page.click('#midi-button');
    await load('Bir Sevda','bir-sevda-geldi-basima',/9\/8/);
    assert.equal(await page.inputValue('#bpm'),'152');
    assert.equal(await page.inputValue('#meter-preset'),'9/8');
    assert.equal(await page.inputValue(style),'aksak');
    assert.equal(await page.locator('.drum-pattern-row').first().locator('button').count(),18);
    await load('Take Five','jazz-take-five',/5\/4/);
    assert.equal(await page.inputValue('#bpm'),'90');
    assert.equal(await page.inputValue('#meter-preset'),'5/4');
    assert.equal(await page.inputValue(style),'oddJazz');
    await load('Veridis','daft-punk-veridis-quo',/House/);
    assert.equal(await page.inputValue('#bpm'),'107');
    assert.equal(await page.inputValue('#meter-preset'),'4/4');
    assert.equal(await page.inputValue(style),'house');
    const {players}=await config();
    assert.equal(players[3].accompaniment.drums.enabled,true);
    assert.equal(players[3].accompaniment.drums.trigger,'notes');
    assert.equal(players[3].accompaniment.drums.custom.rows.kick[1],true);
    assert.ok(players.slice(0,3).every(p=>p.accompaniment.drums.style==='funk' && !p.accompaniment.drums.enabled));
    assert.deepEqual(await page.evaluate(()=>tempos.map(v=>[v.bpm,v.meter.numerator,v.meter.denominator,v.style])),
      [[152,9,8,'aksak'],[90,5,4,'oddJazz'],[107,4,4,'house']]);
    await page.evaluate(()=>packets.length=0);
    await page.click('.ss-play');
    await page.waitForFunction(()=>packets.some(({bytes:[s,n,v]})=>s===0x93&&n===50&&v));
    // A tab switch should leave the score running on its local transport.
    await page.evaluate(()=>{
      Object.defineProperty(document,'hidden',{value:true,configurable:true});
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.waitForFunction(()=>packets.some(({bytes:[s,n,v]})=>s===0x93&&n===43&&v));
    await page.evaluate(()=>{
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.click('.ss-stop');
    await page.waitForTimeout(200);
    const log=await page.evaluate(()=>packets);
    const attacks=(status,n)=>log.filter(({bytes:[s,note,v]})=>s===status && n===note && v);
    for(const [root,bass] of [[50,38],[43,43]]){
      const onset=attacks(0x93,root)[0].at;
      for(const [s,n] of [[0x91,root],[0x92,bass],[0x99,36]])
        assert.equal(attacks(s,n).filter(e=>Math.abs(e.at-onset)<60).length,1);
    }
    const held=new Set();
    for(const {bytes:[s,n,v]} of log){
      const id=(s&15)*128+n;
      if((s&240)===144&&v)held.add(id);
      if((s&240)===128||((s&240)===144&&!v))held.delete(id);
    }
    assert.equal(held.size,0);
    await page.evaluate(()=>window.dispatchEvent(new CustomEvent('tihulu-session-meter',{
      detail:{meter:{numerator:9,denominator:8,groups:[2,2,2,3]}}
    })));
    assert.equal(await page.inputValue('#meter-preset'),'9/8');
    assert.equal(await page.inputValue(style),'aksak');
    assert.deepEqual(errors,[]);
    console.log('PASS Gamepad local Computer Sequencer, preset tempo, meter and groove, preserved custom kit, three-player MIDI downbeats, tab switch, stop and session meter.');
  }finally{await browser.close();}
}
check(process.argv[2]).catch(error=>{console.error(error);process.exitCode=1;});
