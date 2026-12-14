// SPDX-License-Identifier: AGPL-3.0-or-later
// Run with a local HTTP server serving docs/ and PLAYWRIGHT_MODULE set.
const assert=require('node:assert/strict');
const playwright=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const browserName=process.env.UI_BROWSER||'chromium';
const dpad=[12,13,14,15];
const drumButtons=[0,1,2,3,4,5,6,7];
async function main(url){
  assert.ok(url,'Supply a Gamepad Studio URL');
  const browser=await playwright[browserName].launch({executablePath:browserName==='chromium'?process.env.CHROME_BIN:undefined});
  try {
    const page=await browser.newPage({viewport:{width:420,height:880}}),errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(url);
    await page.selectOption('#role-select','custom');
    const config=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('tihulu-gamepad-studio-v1')));
    let p=(await config()).players[0];
    assert.equal(p.role,'pads');
    assert.equal(p.customMode,true);
    assert.deepEqual(drumButtons.map(i=>p.buttons[i].type),Array(8).fill('drum'));
    assert.deepEqual(dpad.map(i=>p.buttons[i].type),Array(4).fill('chord'));
    assert.deepEqual([p.axes.lx.action,p.axes.ly.action,p.axes.rx.action,p.axes.ry.action],
      ['pitch','modulation','brightness','expression']);
    assert.equal(await page.locator('[data-pad="12"]').count(),1,'D-pad pads visible even without a loaded song');
    assert.equal(await page.locator('#pad-preset').count(),0,'ordinary pad layouts cannot replace hybrid drum buttons');
    const baseline=JSON.parse(JSON.stringify(p));
    const selectedSong=async id=>{
      await page.click('#song-presets');
      await page.selectOption('#song-collection','all');
      await page.selectOption('#song-choice',id);
      await page.click('#song-load');
    };
    await selectedSong('baris-manco-donence');
    p=(await config()).players[0];
    assert.equal(p.songId,'baris-manco-donence');
    assert.equal(p.customMode,true);
    assert.deepEqual(drumButtons.map(i=>p.buttons[i]),drumButtons.map(i=>baseline.buttons[i]));
    assert.deepEqual(p.axes,baseline.axes);
    assert.equal((await config()).bpm,110,'factory song does not replace Custom session tempo');
    assert.deepEqual(p.kit,baseline.kit);
    assert.deepEqual(p.channel,baseline.channel);
    assert.notDeepEqual(dpad.map(i=>p.buttons[i]),dpad.map(i=>baseline.buttons[i]));
    const first=dpad.map(i=>p.buttons[i]);
    await selectedSong('radiohead-creep');
    p=(await config()).players[0];
    assert.equal(p.songId,'radiohead-creep');
    assert.deepEqual(drumButtons.map(i=>p.buttons[i]),drumButtons.map(i=>baseline.buttons[i]));
    assert.deepEqual(p.axes,baseline.axes);
    assert.notDeepEqual(dpad.map(i=>p.buttons[i]),first);
    await page.reload();await page.waitForSelector('#role-select');
    assert.equal(await page.locator('#role-select').inputValue(),'custom');
    p=(await config()).players[0];
    assert.equal(p.customMode,true);
    assert.equal(p.songId,'radiohead-creep');
    assert.deepEqual(drumButtons.map(i=>p.buttons[i]),drumButtons.map(i=>baseline.buttons[i]));
    assert.equal(await page.locator('[data-pad="15"]').count(),1);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({ok:true,checks:['role picker','8 drums and 4 chords','helper axes','custom pad visibility','Dönence/ Creep D-pad-only imports','preserved BPM','session reload']}));
  } finally {await browser.close();}
}
main(process.argv[2]).catch(error=>{console.error(error);process.exitCode=1;});
