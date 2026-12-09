// SPDX-License-Identifier: AGPL-3.0-or-later
// Serve docs, then pass the Pocket URL and Performance Studio URL.
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');

function installDevices() {
  const events=window.dawEvents=[];
  const outputs=new Map();
  const port={name:'Logic IAC',id:'iac',state:'connected',send:bytes=>events.push(['system',...bytes])};
  Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>{
    events.push(['web-midi']); return {inputs:new Map(),outputs};
  }});
  window.TihuluPocketDaw={
    async openBluetoothSetup(){events.push(['native-pair']);},
    async refreshSystemDevices(){events.push(['native-refresh']);outputs.set(port.id,port);}
  };
  const io=Object.assign(new EventTarget(),{properties:{writeWithoutResponse:true},
    async writeValueWithoutResponse(packet){events.push(['gatt',...packet.slice(2)]);}
  });
  const device=Object.assign(new EventTarget(),{name:'Advertising Mac'});
  device.gatt={connected:true,async connect(){return {getPrimaryService:async()=>({getCharacteristic:async()=>io})};},disconnect(){events.push(['disconnect']);this.connected=false;}};
  Object.defineProperty(navigator,'bluetooth',{value:{requestDevice:async options=>{
    events.push(['scan',options.filters[0].services[0]]);return device;
  }}});
}
async function run(base) {
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  try {
    const context=await browser.newContext({viewport:{width:375,height:812}});
    await context.addInitScript(installDevices);
    const p=await context.newPage(),errors=[];
    p.on('pageerror',err=>errors.push(String(err)));
    await p.goto(new URL('mobile-studio/#daw-pairing',base).href);
    await p.waitForSelector('body[data-pocket-ready="true"]');
    assert.equal(await p.locator('#daw-pairing').evaluate(e=>e.open&&e.closest('dialog').open),true);
    assert.equal(await p.locator('#daw-test').isDisabled(),true);
    assert.equal(await p.locator('#daw-apply').isDisabled(),true);
    await p.click('#daw-system-pair');await p.click('#daw-system-midi');
    await p.selectOption('#daw-output','iac');await p.selectOption('#daw-channel','5');
    await p.click('#daw-test');
    await p.waitForFunction(()=>window.dawEvents.some(e=>e[0]==='system'&&e[1]===132));
    assert.deepEqual(await p.evaluate(()=>window.dawEvents.filter(e=>e[0]==='system')),[['system',148,60,96],['system',132,60,0]]);
    assert.deepEqual(await p.evaluate(()=>window.dawEvents.slice(0,3)),[['native-pair'],['native-refresh'],['web-midi']]);
    await p.check('[data-daw-part="bass"]');await p.check('[data-daw-part="drums"]');await p.click('#daw-apply');
    const routes=await p.evaluate(()=>JSON.parse(localStorage.getItem('tihulu-pocket-mixer-v1')).routes);
    assert.equal(routes.bass.mode,'both');assert.equal(routes.bass.channel,3);assert.equal(routes.bass.output,'iac');assert.equal(routes.drums.channel,10);assert.equal(routes.chords.mode,'internal');
    for(const [lang,title] of [['de','Logic / DAW über Bluetooth-MIDI koppeln'],['tr','Bluetooth MIDI ile Logic / DAW’a bağlan'],['en','Pair with Logic / DAW over Bluetooth MIDI']]){
      await p.selectOption('#daw-language',lang);assert.equal(await p.locator('#daw-pairing > summary').textContent(),title);
    }
    await p.click('#ble-connect');assert.equal(await p.inputValue('#daw-output'),'bluetooth-midi');
    await p.click('#daw-test');await p.waitForFunction(()=>window.dawEvents.some(e=>e[0]==='gatt'&&e[1]===132));
    assert.deepEqual(await p.evaluate(()=>window.dawEvents.filter(e=>e[0]==='gatt')),[['gatt',148,60,96],['gatt',132,60,0]]);
    assert.equal(await p.evaluate(()=>window.dawEvents.some(e=>e[0]==='scan'&&e[1]==='03b80e5a-ede8-4b33-a751-6ce34ec4c700')),true);
    await p.click('#daw-test');
    await p.selectOption('#daw-output','iac');
    assert.equal(await p.inputValue('#daw-output'),'iac');
    const changed=await p.evaluate(()=>window.dawEvents.filter(e=>e[0]==='gatt').slice(-2));
    assert.deepEqual(changed,[['gatt',148,60,96],['gatt',132,60,0]]);
    await p.selectOption('#daw-output','bluetooth-midi');
    await p.click('#ble-close');assert.equal(await p.locator('#daw-test').isDisabled(),true);
    assert.equal(await p.locator('#daw-pairing').evaluate(e=>e.scrollWidth<=e.clientWidth+1),true);
    await p.goto(new URL('?view=stage',base).href);
    await p.waitForFunction(()=>document.querySelector('#studio-count')?.textContent==='4 / 4 loaded');
    const pocket=p.frameLocator('iframe[data-studio="pocket"]');
    await pocket.locator('#mixer-open').click();await pocket.locator('#daw-pairing > summary').click();
    await pocket.locator('#daw-system-midi').click();await pocket.locator('#daw-output').selectOption('iac');await pocket.locator('#daw-test').click();
    const frame=p.frames().find(f=>f.url().includes('/mobile-studio/'));
    await frame.waitForFunction(()=>window.dawEvents.some(e=>e[0]==='system'&&e[1]===128));
    const fallback=await browser.newContext();
    await fallback.addInitScript(()=>{
      Object.defineProperty(navigator,'bluetooth',{value:undefined});
      Object.defineProperty(navigator,'requestMIDIAccess',{value:undefined});
    });
    const unsupported=await fallback.newPage();
    await unsupported.goto(new URL('mobile-studio/#daw-pairing',base).href);
    assert.equal(await unsupported.locator('#ble-connect').isDisabled(),true);
    assert.equal(await unsupported.locator('#daw-system-pair').isHidden(),true);
    await unsupported.click('#daw-system-midi');
    assert.equal(await unsupported.locator('#daw-test').isDisabled(),true);
    await unsupported.locator('.daw-guide > summary').click();
    assert.match(await unsupported.locator('.daw-guide').innerText(),/Web MIDI Browser/);
    await fallback.close();
    assert.deepEqual(errors,[]);
    console.log('DAW pairing passed on phone and in Stage: GATT service scan, native setup, IAC enumeration, test note/off, EN/TR/DE, explicit routes and disconnect.');
  }finally{await browser.close();}
}
run(process.argv[2]).catch(e=>{console.error(e);process.exitCode=1;});
