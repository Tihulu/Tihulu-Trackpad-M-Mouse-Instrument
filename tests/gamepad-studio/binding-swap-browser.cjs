// SPDX-License-Identifier: AGPL-3.0-or-later
// node tests/gamepad-studio/binding-swap-browser.cjs http://localhost:8000/gamepad-studio/
const assert = require('node:assert/strict');
const {chromium} = require('playwright');

async function rehearse(url) {
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  try {
    const page=await browser.newPage({viewport:{width:1440,height:1000},hasTouch:true});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(url);
    const pitches=[55,57.9433962264151,62.0188679245283];
    await page.evaluate(async pitches=>{
      const {createPlayer}=await import('./core.js');
      const players=[0,1,2,3].map(createPlayer),p=players[1];
      p.buttons[0]={type:'chord',notes:pitches,mode:'oneshot',label:'Nihâvend'};
      p.buttons[1]={type:'control',action:'sustain',mode:'toggle',value:1,label:'Pedal'};
      p.buttons[2]={type:'chord',notes:[62,65,69],mode:'toggle',label:'Dm'};
      p.velocity=73;
      localStorage.setItem('tihulu-gamepad-studio-v1',JSON.stringify({version:1,players,selected:1,lang:'en'}));
    },pitches);
    await page.reload();
    const pad=i=>page.locator('[data-pad="'+i+'"]');
    const grip=i=>page.locator('[data-move-pad="'+i+'"]');
    const stored=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('tihulu-gamepad-studio-v1')).players[1]);
    const old=await stored();
    await grip(0).dragTo(pad(1));
    assert.equal(await page.locator('#modal').evaluate(el=>el.open),false);
    const swapped=await stored();
    assert.deepEqual(swapped.buttons[0],old.buttons[1]);
    assert.deepEqual(swapped.buttons[1],old.buttons[0]);
    assert.equal(swapped.velocity,73);
    assert.equal(await page.locator('#start-button').textContent().then(v=>v.includes('Stop')),false);
    await page.reload();assert.deepEqual((await stored()).buttons[1].notes,pitches);
    const touch=await page.context().newCDPSession(page);
    const center=async loc=>{
      const b=await loc.boundingBox();
      return {x:b.x+b.width/2,y:b.y+b.height/2,id:1};
    };
    await grip(0).scrollIntoViewIfNeeded();
    const source=await center(grip(0)),destination=await center(pad(2));
    const touchSwap=async(from,to)=>{
      await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[from]});
      await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[to]});
      await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    };
    await touchSwap(source,destination);
    assert.deepEqual((await stored()).buttons[2],old.buttons[1]);
    await touchSwap(await center(grip(2)),await center(pad(0)));
    assert.deepEqual((await stored()).buttons[2],old.buttons[2]);
    assert.equal(await page.locator('#modal').evaluate(el=>el.open),false);
    await page.locator('[data-edit-button="1"]').last().click();
    await page.fill('#pad-label','Tuned chord');
    await page.selectOption('#mapping-mode','toggle');
    await page.selectOption('#binding-target','3');
    await page.click('#save-mapping');
    const edited=await stored();
    assert.deepEqual(edited.buttons[1],old.buttons[3]);
    assert.deepEqual(edited.buttons[3],{...old.buttons[0],mode:'toggle',label:'Tuned chord'});
    await grip(0).focus();await page.keyboard.press('Enter');
    assert.equal(await page.locator('#binding-target').evaluate(el=>el===document.activeElement),true);
    await page.selectOption('#binding-target','9');await page.keyboard.press('Escape');
    assert.deepEqual((await stored()).buttons,edited.buttons);
    await page.click('#start-button');
    await pad(3).click();assert.equal(await pad(3).getAttribute('aria-pressed'),'true');
    await page.keyboard.press('d');
    assert.equal(await pad(2).getAttribute('aria-pressed'),'true');
    assert.equal(await pad(3).getAttribute('aria-pressed'),'false');
    await pad(2).click();assert.equal(await pad(2).getAttribute('aria-pressed'),'false');
    await pad(3).click();
    await page.evaluate(()=>window.dispatchEvent(new Event('tihulu-studio-pause')));
    assert.equal(await pad(3).getAttribute('aria-pressed'),'false');
    assert.equal(await page.locator('#start-button').textContent().then(v=>v.includes('Stop')),false);
    assert.deepEqual(errors,[]);
    console.log('Xbox swap, edited destination, cancellation, full-pitch precision, player velocity and exclusive cross-input chord latch passed.');
  } finally {await browser.close();}
}
rehearse(process.argv[2]).catch(err=>{console.error(err);process.exitCode=1;});
