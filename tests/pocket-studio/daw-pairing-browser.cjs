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
    const fallback=await browser.newContext({viewport:{width:375,height:812}});
    await fallback.addInitScript(()=>{
      Object.defineProperty(navigator,'bluetooth',{value:undefined});
      Object.defineProperty(navigator,'requestMIDIAccess',{value:undefined});
      Object.defineProperty(navigator,'clipboard',{value:{async writeText(value){window.copiedBluetoothAddress=value;}}});
    });
    const unsupported=await fallback.newPage();
    await unsupported.goto(new URL('mobile-studio/#daw-pairing',base).href);
    assert.equal(await unsupported.locator('#ble-connect').isDisabled(),true);
    assert.equal(await unsupported.locator('#daw-system-pair').isHidden(),true);
    assert.match(await unsupported.locator('#ble-status').innerText(),/Direct Bluetooth access is disabled or unsupported/);
    await unsupported.click('#daw-wifi-pair');
    assert.equal(await unsupported.locator('#pairing').evaluate(e=>e.open&&e.closest('dialog').open),true);
    assert.ok(['peer-scan','peer-offer'].includes(await unsupported.evaluate(()=>document.activeElement.id)));
    await unsupported.locator('#daw-brave-help > summary').click();
    for(const [lang,title] of [['de','Bluetooth-Hilfe für Brave'],['tr','Brave’de Bluetooth’u açma'],['en','Brave Bluetooth help']]){
      await unsupported.selectOption('#daw-language',lang);
      assert.equal(await unsupported.locator('#daw-brave-help > summary').innerText(),title);
      assert.match(await unsupported.locator('#daw-brave-help').innerText(),/Linux/);
      assert.match(await unsupported.locator('#daw-wifi-pair').innerText(),/QR/);
      assert.equal(await unsupported.locator('#daw-pairing').evaluate(e=>e.scrollWidth<=e.clientWidth+1),true);
    }
    await unsupported.click('#daw-brave-copy');
    assert.equal(await unsupported.evaluate(()=>window.copiedBluetoothAddress),'brave://flags/#brave-web-bluetooth-api');
    assert.match(await unsupported.locator('#daw-brave-status').innerText(),/Address copied/);
    await unsupported.evaluate(()=>{navigator.clipboard.writeText=async()=>{throw Error('Permission denied');};});
    await unsupported.click('#daw-brave-copy');
    assert.equal(await unsupported.locator('#daw-brave-address').evaluate(e=>e.selectionEnd-e.selectionStart===e.value.length),true);
    assert.match(await unsupported.locator('#daw-brave-status').innerText(),/Address selected/);
    await unsupported.click('#daw-system-midi');
    assert.equal(await unsupported.locator('#daw-test').isDisabled(),true);
    await unsupported.locator('.daw-guide > summary').click();
    assert.match(await unsupported.locator('.daw-guide').innerText(),/Web MIDI Browser/);
    await fallback.close();
    const nativeFallback=await browser.newContext();
    await nativeFallback.addInitScript(()=>{
      window.nativeBluetoothEvents=[];
      Object.defineProperty(navigator,'bluetooth',{value:undefined});
      Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>({inputs:new Map(),outputs:new Map([['native-midi',{id:'native-midi',name:'Native Logic',state:'connected',send:bytes=>window.nativeBluetoothEvents.push([...bytes])}]])})});
      window.TihuluPocketDaw={async openBluetoothSetup(){window.nativeSetupOpened=true;},async refreshSystemDevices(){}};
    });
    const nativePage=await nativeFallback.newPage();
    await nativePage.goto(new URL('mobile-studio/#daw-pairing',base).href);
    await nativePage.waitForSelector('body[data-pocket-ready="true"]');
    assert.equal(await nativePage.locator('#ble-connect').isDisabled(),true);
    assert.equal(await nativePage.locator('#daw-system-pair').isVisible(),true);
    assert.equal(await nativePage.locator('#daw-brave-help').isHidden(),true);
    assert.match(await nativePage.locator('#ble-status').innerText(),/Use the system Bluetooth MIDI setup/);
    await nativePage.click('#daw-system-pair');
    assert.equal(await nativePage.evaluate(()=>window.nativeSetupOpened),true);
    await nativePage.click('#daw-system-midi');
    await nativePage.selectOption('#daw-output','native-midi');
    await nativePage.click('#daw-test');
    await nativePage.waitForFunction(()=>window.nativeBluetoothEvents.some(bytes=>bytes[0]===128));
    assert.deepEqual(await nativePage.evaluate(()=>window.nativeBluetoothEvents),[[144,60,96],[128,60,0]]);
    await nativeFallback.close();
    assert.deepEqual(errors,[]);
    console.log('DAW pairing passed on phone and in Stage: GATT scan, native setup with/without Web Bluetooth, test note/off, routes, disconnect, EN/TR/DE Bluetooth help, narrow layout, QR focus, copy and manual-copy fallback.');
  }finally{await browser.close();}
}
run(process.argv[2]).catch(e=>{console.error(e);process.exitCode=1;});
