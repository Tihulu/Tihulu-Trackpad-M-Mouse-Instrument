const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");
const root = process.argv[2] || ".";
const source = fs.readFileSync(path.join(root, "studio/Sources/NoSpeakerMac/RemoteLoopbackPageServer.swift"), "utf8");
const literal = name => source.split('private static let ' + name + ' = #"""')[1].split('"""#')[0];
(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME_BIN || undefined, args:["--no-sandbox"]});
  try {
    for (const font of [1,2]) for (const [width, height] of [[320,568], [390,844], [768,1024], [1024,768]]) {
      const page = await browser.newPage({viewport:{width,height}});
      await page.route("https://remote.test/**", route => {
        const script = route.request().url().endsWith("/control.js");
        return route.fulfill({contentType:script?"application/javascript":"text/html",
          body:script ? literal("script").replaceAll("__REMOTE_ORIGIN__","https://remote.test").replaceAll("__REMOTE_SOCKET__","wss://remote.test").replaceAll("__GROUP_NEUTRAL__","enabled") : literal("page")});
      });
      await page.addInitScript(() => {
        window.WebSocket = class {
          static OPEN = 1;
          readyState = 1; bufferedAmount = 0; protocol = "tihulu-touch-v1";
          constructor() { window.peer=this; queueMicrotask(() => this.onopen()); }
          close() {}
          send(msg) {
            let response = "admitted";
            if (typeof msg === "string") {
              const {kind,sequence} = JSON.parse(msg);
              const payload = kind==="capabilities"?{kind,version:7,touch:false,tilt:false,acceleration:false,rotation:false,airDrums:false,drums:1,piano:0,pedals:0}:
                kind==="mapping"?{kind,sequence,version:8,page:0,pages:1,total:0,detail:false,rows:[]}:
                kind==="mappingLabels"?{kind,sequence,version:8,page:0,pages:1,total:0,rows:[]}:null;
              response = payload ? JSON.stringify(payload) : "accepted";
            }
            queueMicrotask(() => this.onmessage?.({data:response}));
          }
        };
      });
      await page.goto("https://remote.test/");
      await page.locator("#secret").fill("aa".repeat(32)); // synthetic invitation
      await page.locator("#connect").click();
      await page.locator("#playView").waitFor({state:"visible",timeout:3500});
      await page.evaluate(scale => {
        const status = document.getElementById("status");
        status.style.fontSize = parseFloat(getComputedStyle(status).fontSize)*scale+"px";
        window.peer.onclose();
      }, font);
      await page.locator("#connectionView").waitFor({state:"visible"});
      assert.match(await page.locator("#status").innerText(),/release unconfirmed.*check the Mac.*new invitation/i);
      const fits = await page.locator("#status").evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight + 1);
      assert.equal(fits,true);
      await page.locator("#secret").focus();
      assert.equal(await page.locator("#secret").evaluate(el=>document.activeElement===el),true);
      assert.equal(await page.locator("#status").getAttribute("role"), "status");
      assert.equal(await page.locator("#secret").inputValue(), "");
      assert.equal(await page.locator("#connect").isEnabled(), true);
      await page.locator("#connect").scrollIntoViewIfNeeded();
      const hit = await page.locator("#connect").evaluate(el => {
        const r = el.getBoundingClientRect();
        return document.elementFromPoint(r.left+r.width/2,r.top+r.height/2) === el;
      });
      assert.equal(hit,true);
      console.log(font+"x status text "+width+"x"+height+" returned to Connection, invitation cleared, live status and reachable Connect");
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
