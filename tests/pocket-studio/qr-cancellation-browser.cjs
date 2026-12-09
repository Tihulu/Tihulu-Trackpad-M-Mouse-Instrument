// SPDX-License-Identifier: AGPL-3.0-or-later
// An already-detected QR may still be loading its compressed-code decoder when
// the musician stops scanning or starts a different scan. It must not pair later.
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs/promises');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const docs=path.resolve(__dirname,'../../docs');
const fixture='<!doctype html><dialog id="mixer"><details id="pairing" open><div id="qr-root"></div><details id="peer-manual"><summary>Manual</summary></details></details></dialog>';

async function check(browser,url,compact,manual,action) {
  const context=await browser.newContext(),page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(String(error)));
  let unblock,requested;
  const blocking=new Promise(resolve=>{unblock=resolve;});
  const arrived=new Promise(resolve=>{requested=resolve;});
  await page.route('**/vendor/fflate-0.8.2.mjs*',async route=>{
    requested();await blocking;await route.continue();
  });
  try {
    await page.goto(url+'qr-cancel-fixture.html');
    await page.evaluate(async()=>{
      const {mountPairingPanel}=await import('./pairing-panel.js');
      window.reads=[];window.opens=0;window.stops=0;
      Object.defineProperty(navigator.mediaDevices,'getUserMedia',{configurable:true,value:()=>new Promise(resolve=>{window.allowCamera=resolve;})});
      document.querySelector('#mixer').showModal();
      window.panel=mountPairingPanel(document.querySelector('#qr-root'),{
        onRead:(code,options)=>reads.push({code,...options}),onReply:()=>{},onOpen:()=>opens++,
      });
    });
    if(action==='stop')await page.click('#peer-scan');
    await page.evaluate(text=>{window.pendingRead=panel.read(text,{automatic:true});},compact);
    await arrived;
    if(action==='stop')await page.click('#peer-scan-stop');
    else if(action==='new-scan')await page.click('#peer-scan');
    else await page.evaluate(()=>panel.stopCamera());
    unblock();
    assert.equal(await page.evaluate(()=>pendingRead),false,action+' cancels the pending decoded invitation.');
    assert.deepEqual(await page.evaluate(()=>({reads,opens})),{reads:[],opens:0},'Cancelled import must not reopen setup or trigger automatic pairing.');
    if(action!=='disconnect') {
      // The cancelled permission request must also retire its late camera stream.
      await page.evaluate(()=>{
        panel.stopCamera();allowCamera({getTracks:()=>[{stop:()=>stops++}]});
      });
      await page.waitForFunction(()=>stops===1);
    }
    assert.equal(await page.evaluate(text=>panel.read(text,{automatic:true}),manual),true);
    assert.deepEqual(await page.evaluate(()=>reads.map(({code,automatic})=>({code,automatic}))),[{code:manual,automatic:true}]);
    assert.deepEqual(errors,[]);
    console.log('PASS QR import cancellation: '+action+'.');
  }finally{unblock();await context.close();}
}

async function main() {
  const {pairingLink}=await import(pathToFileURL(path.join(docs,'mobile-studio/pairing-qr.js')));
  const sdp=['v=0','o=- 0 0 IN IP4 127.0.0.1','s=-','t=0 0','m=application 9 UDP/DTLS/SCTP webrtc-datachannel',
    'a=ice-ufrag:test','a=ice-pwd:0123456789abcdefghijklmnop','a=fingerprint:sha-256 '+Array(32).fill('A0').join(':'),
    'a=candidate:1 1 UDP 12345 laptop.local 41320 typ host','a=sctp-port:5000',''].join('\r\n');
  const manual='TM1.O.0123456789abcdef01234567.'+Buffer.from(sdp).toString('base64url'),compact=await pairingLink(manual);
  const server=http.createServer(async(req,res)=>{
    try{
      const pathname=new URL(req.url,'http://localhost').pathname;
      if(pathname.endsWith('/qr-cancel-fixture.html')){res.writeHead(200,{'content-type':'text/html'});res.end(fixture);return;}
      const file=path.resolve(docs,'.'+decodeURIComponent(pathname));
      if(!file.startsWith(docs+path.sep))throw new Error('outside docs');
      const data=await fs.readFile(file);
      res.writeHead(200,{'content-type':/\.m?js$/.test(file)?'text/javascript':'application/octet-stream'});res.end(data);
    }catch{res.writeHead(404);res.end('Not found');}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const url=`http://127.0.0.1:${server.address().port}/mobile-studio/`;
  let browser;
  try {
    browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
    for(const action of ['stop','new-scan','disconnect'])await check(browser,url,compact,manual,action);
  }finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
