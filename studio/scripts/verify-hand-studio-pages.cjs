const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), http = require("node:http");
const {createHash} = require("node:crypto");
const {chromium} = require("playwright-core");

async function verifyPitchCheck(browser, url) {
  const context = await browser.newContext();
  const page = await context.newPage();
  try {
    await page.addInitScript(()=>{
      const sent = [];
      window.pitchPackets = sent;
      const port = {id:"logic", name:"Logic Pro Virtual In", state:"connected", send:bytes=>sent.push([...bytes])};
      const access = Object.assign(new EventTarget(), {outputs:new Map([[port.id,port]]), inputs:new Map()});
      Object.defineProperty(navigator,"requestMIDIAccess",{value:async()=>access});
    });
    await page.goto(url);
    await page.locator("#proView").click();
    await page.selectOption("#output","midi");
    await page.locator("#logic").click();
    await page.waitForFunction(()=>document.querySelector("#port").value==="logic");
    await page.selectOption("#scaleFamily","World");
    await page.selectOption("#scaleGroup","Turkish / Anatolian");
    await page.selectOption("#scale","tr.rast");
    const test = page.locator("#midiPitchCheck button");
    assert.deepEqual(await page.evaluate(()=>window.pitchPackets),[]);
    async function audition(channel) {
      await page.evaluate(()=>{window.pitchPackets.length=0;});
      await test.click();
      await page.waitForFunction(()=>window.pitchPackets.filter(([s])=>(s & 0xf0)===0x80).length===2);
      const packets=await page.evaluate(()=>window.pitchPackets);
      assert.ok(packets.every(([s])=>(s & 15)===channel-1), "The audition must stay on the playing channel.");
      assert.deepEqual(packets.slice(0,6).map(([,cc,value])=>[cc,value]),
        [[101,0],[100,0],[6,2],[38,0],[101,127],[100,127]], "Set the receiver to ±2 before the first note.");
      const noteOn=0x90+channel-1, noteOff=0x80+channel-1, bend=0xe0+channel-1;
      assert.deepEqual(packets.filter(([s])=>(s & 0xf0)!==0xb0),[
        [bend,0,64],[noteOn,69,92],[noteOff,69,0],
        [bend,102,76],[noteOn,69,92],[noteOff,69,0],[bend,0,64],
      ]);
    }
    const mode=page.locator("#midiTuning");
    assert.equal(await mode.inputValue(),"poly");
    await audition(2);
    await mode.selectOption("melody");
    await page.locator("#channel").fill("4");
    await page.locator("#channel").dispatchEvent("change");
    await audition(4);
    await page.locator("#cameraLanguage").click();
    assert.equal(await test.innerText(),"Logic’te akordu test et");
    await page.reload();
    assert.equal(await mode.inputValue(),"melody","An ordinary instrument stays on its selected tuning route after reload.");
  } finally { await context.close(); }
}

async function main() {
  const root = path.resolve(process.argv[2] || "");
  assert.ok(process.argv[2] && fs.existsSync(path.join(root,"camera/source.json")), "Pass the staged Pages document root.");
  const prefix = "/Tihulu-Trackpad-M-Mouse-Instrument";
  const manifest = JSON.parse(fs.readFileSync(path.join(root,"camera/source.json"),"utf8"));
  assert.match(manifest.sourceRevision,/^[0-9a-f]{40}$/);
  for (const [file,digest] of Object.entries(manifest.files)) {
    assert.equal(createHash("sha256").update(fs.readFileSync(path.join(root,"camera",file))).digest("hex"),digest,file);
  }
  const versions = manifest.versionedAssets;
  assert.ok(versions && Object.keys(versions).length>0,"Missing revisioned player assets.");
  const immutable = name=>/\.[0-9a-f]{40}\.(?:mjs|js|css)$/.test(name);
  const cohort = new Set();
  function verifyEntry(entry,revision) {
    assert.match(revision,/^[0-9a-f]{40}$/);
    const pending=[entry],seen=new Set();
    while(pending.length) {
      const name=pending.pop();
      if(seen.has(name))continue;
      seen.add(name);
      assert.ok(manifest.files[name],"Unmanifested entry dependency: "+name);
      const body=fs.readFileSync(path.join(root,"camera",name),"utf8");
      for(const match of body.matchAll(/(["'])(\.\/[^"'\r\n]+)\1/g)) {
        const target=match[2].slice(2);
        if(target.startsWith("vendor/") || !/\.(?:mjs|js|css)$/.test(target))continue;
        assert.ok(target.endsWith("."+revision+path.extname(target)),entry+" crosses source generations: "+target);
        cohort.add(target);pending.push(target);
      }
    }
  }
  verifyEntry("index.html",manifest.sourceRevision);
  verifyEntry("drums.html",manifest.airDrumsSourceRevision ?? manifest.upstreamSourceRevision ?? manifest.sourceRevision);
  for (const [alias,versioned] of Object.entries(versions)) {
    const extension=path.extname(alias);
    assert.ok(immutable(versioned),alias+" needs an immutable source revision");
    assert.equal(versioned.replace(/\.[0-9a-f]{40}(?=\.(?:mjs|js|css)$)/,""),alias);
    assert.ok(!versioned.startsWith("vendor/") && manifest.files[alias] && manifest.files[versioned],versioned);
    const body=fs.readFileSync(path.join(root,"camera",versioned),"utf8");
    assert.equal(body,fs.readFileSync(path.join(root,"camera",alias),"utf8"),alias);
    for (const match of body.matchAll(/(["'])(\.\/[^"'\r\n]+)\1/g)) {
      const target=match[2].slice(2);
      if (!target.startsWith("vendor/") && /\.(?:mjs|js|css)$/.test(target))
        assert.ok(immutable(target) && manifest.files[target],versioned+" imports an unversioned or missing dependency: "+target);
    }
  }
  const types = {".html":"text/html", ".css":"text/css", ".mjs":"text/javascript", ".js":"text/javascript",
    ".wasm":"application/wasm", ".task":"application/octet-stream", ".json":"application/json"};
  const executable = [process.env.CHROME_BIN,"/usr/bin/google-chrome","/usr/bin/chromium"].find(value=>value && fs.existsSync(value));
  assert.ok(executable,"A Chrome or Chromium executable is required.");
  const server = http.createServer((request,response) => {
    const url = new URL(request.url,"http://localhost");
    if (!url.pathname.startsWith(prefix+"/")) { response.writeHead(404).end(); return; }
    const relative = decodeURIComponent(url.pathname.slice(prefix.length+1));
    const file = path.resolve(root,relative.endsWith("/") || !relative ? relative+"index.html" : relative);
    if (!file.startsWith(root+path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      response.writeHead(404).end(); return;
    }
    response.writeHead(200,{"Content-Type":types[path.extname(file)] || "text/plain",
      "Content-Length":fs.statSync(file).size,"Cache-Control":"no-store"});
    fs.createReadStream(file).pipe(response);
  });
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  const origin = "http://127.0.0.1:"+server.address().port;
  const args = ["--use-fake-ui-for-media-stream","--use-fake-device-for-media-stream","--enable-unsafe-swiftshader"];
  if (process.getuid?.()===0 || process.env.CHROME_NO_SANDBOX==="1") args.push("--no-sandbox");
  let browser;
  try {
    browser = await chromium.launch({executablePath:executable,headless:true,args,timeout:15000});
    // Other instruments on the home page can consume the stable scale-catalog
    // alias. Follow the public navigation, then audit the camera's own requests
    // in a fresh context so its imports must all use this release's revision.
    const homePage = await browser.newPage();
    await homePage.goto(origin+prefix+"/");
    const cameraLink = homePage.locator("#cameraPlayerLink");
    let cameraURL;
    if (await cameraLink.count()) {
      await cameraLink.click();
      cameraURL = homePage.url();
    } else if (await homePage.locator('iframe[data-studio="hand"]').count()) {
      const frame = homePage.frameLocator('iframe[data-studio="hand"]');
      await frame.locator('#scale').waitFor({state:"attached"});
      const embedded = await homePage.locator('iframe[data-studio="hand"]').getAttribute('src');
      cameraURL = new URL('.',embedded).href;
    } else {
      await homePage.locator('a[href="./studios/"]:not([target])').first().click();
      await homePage.locator('a[href="../camera/"]').first().click();
      cameraURL = homePage.url();
    }
    assert.equal(cameraURL,origin+prefix+"/camera/");
    await homePage.close();
    const context = await browser.newContext({viewport:{width:1280,height:900}});
    const errors = [], policyErrors = [], external = [], vendor = [], firstParty = new Set();
    context.on("request",request=>{
      const url=new URL(request.url()),base=prefix+"/camera/";
      if (url.origin===origin && url.pathname.startsWith(base)) {
        const name=url.pathname.slice(base.length);
        if (!name.startsWith("vendor/") && /\.(?:mjs|js|css)$/.test(name)) firstParty.add(name);
      }
    });
    await context.route("**/*",route=>{
      if (new URL(route.request().url()).origin===origin) return route.continue();
      external.push(route.request().url()); return route.abort();
    });
    const page = await context.newPage();
    page.on("pageerror",error=>errors.push(error.message));
    page.on("console",message=>{
      if (message.type()==="error" && /content.security.policy/i.test(message.text())) policyErrors.push(message.text());
    });
    page.on("response",response=>{
      if (response.url().includes("/vendor/")) vendor.push({url:response.url(),status:response.status(),type:response.headers()["content-type"]});
    });
    await page.goto(cameraURL);
    assert.equal(new URL(page.url()).pathname,prefix+"/camera/");
    assert.equal(await page.getByRole("link",{name:"Tihulu Studios",exact:true}).getAttribute("href"),"https://tihulu.github.io/Tihulu-Web-Studio/");
    await verifyPitchCheck(browser,page.url());
    await page.locator('#scale option[value="classical.Major"]').waitFor({state:"attached"});
    const scales = await page.evaluate(async name=>Object.keys((await import(new URL(name,location.href).href)).studioScales).length,
      "./"+versions["scale-catalog.mjs"]);
    assert.equal(scales,114);
    for (const name of ["camera-language.mjs","camera-presets.mjs","song-repertoire.mjs","chord-note-editor.mjs","free-assign.mjs","free-pitches.mjs","song-workspace.mjs","song-player.mjs","song-library.mjs",
      "kimseye-score.mjs","kimseye-arrangement.mjs","SONG_DATA_LICENSE.md","pen-tracker.mjs","pen-shaft-vision.mjs","pen-color-shafts.mjs","pen-kit.mjs","pen-camera.mjs","drum-midi.mjs", "performance-timers.mjs", "drum-pattern.mjs", "accompaniment-clock.mjs", "camera-accompaniment.mjs"]) {
      assert.ok(manifest.files[name],"Missing published song asset: "+name);
      const response = await context.request.get(new URL(name,page.url()).href);
      assert.equal(response.status(),200,name);
      assert.match(response.headers()["content-type"],name.endsWith(".md") ? /^text\/plain/ : /^text\/javascript/,name);
    }
    const credits = await page.locator('a[href="./SONG_DATA_LICENSE.md"]').first().getAttribute("href");
    assert.equal(new URL(credits,page.url()).pathname,prefix+"/camera/SONG_DATA_LICENSE.md");
    for (const width of [320,390,768,1280]) {
      await page.setViewportSize({width,height:900});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,"Camera overflow at "+width);
      for (const id of ["start","testSound"]) {
        const box = await page.locator("#"+id).boundingBox();
        assert.ok(box && box.height>=44 && box.y+box.height<=900,id+" unreachable at "+width);
      }
    }
    // Exercise saved bindings through the revisioned public entry on a phone-sized viewport.
    assert.equal(await page.locator("#basicView").getAttribute("aria-pressed"), "true");
    const layout = page.locator("#layout");
    const originalLayout = await layout.inputValue();
    await page.setViewportSize({width:320,height:900});
    await page.locator("#proView").click();
    await layout.selectOption("expressiveChords");
    const expressionGesture = page.locator("#helper-0-gesture-expression");
    await expressionGesture.selectOption("wrist");
    assert.equal(await expressionGesture.isEnabled(),true);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,
      "Configured Helper gestures overflow on a phone.");
    await page.reload();
    await layout.selectOption("expressiveChords");
    assert.equal(await expressionGesture.inputValue(),"wrist","Public Helper mapping did not survive reload.");
    await expressionGesture.selectOption("auto");
    await layout.selectOption(originalLayout);
    await page.setViewportSize({width:1280,height:900});
    await page.locator("#start").click();
    await page.waitForFunction(()=>/Hand checks: [1-9]/.test(document.querySelector("#cameraStats").textContent),null,{timeout:45000});
    const running = await page.evaluate(()=>({status:document.querySelector("#status").textContent,
      statistics:document.querySelector("#cameraStats").textContent,audio:document.querySelector("#audioStatus").textContent}));
    assert.match(running.audio,/ready/i);
    await page.locator("#stop").click();
    await page.waitForFunction(()=>!document.querySelector("#start").disabled);
    await page.locator("#openPresets").click();
    await page.locator("#presetGroup").selectOption("world");
    await page.locator("#presetTradition").selectOption("Turkish / Anatolian");
    await page.locator("#presetChoice").selectOption("kimseye-etmem-sikayet");
    await page.locator("#songWorkspace").click();
    await page.locator("#songPlay").click();
    await page.waitForFunction(()=>document.querySelector("#songStatus").textContent.startsWith("Playing"));
    assert.match(await page.locator("#audioStatus").textContent(),/ready/i);
    await page.locator("#songStop").click();
    await page.waitForFunction(()=>document.querySelector("#songStatus").textContent==="Song stopped." &&
      !document.querySelector("#songPlay").disabled && document.querySelector("#songPause").disabled &&
      document.querySelector("#songPitches").textContent==="Ready");
    const stoppedPosition=await page.locator("#songSeek").inputValue();
    await page.waitForTimeout(150);
    assert.equal(await page.locator("#songSeek").inputValue(),stoppedPosition,"Stopped song position advanced.");
    await page.locator("#freeWorkspace").click();
    await page.getByRole("link",{name:"Drum pads & two-pen camera kit",exact:true}).click();
    assert.equal(new URL(page.url()).pathname,prefix+"/camera/drums.html");
    await page.locator("#pads .pad").first().waitFor({state:"attached"});
    assert.equal(await page.locator("#pads .pad").count(),8);
    assert.equal(await page.locator("#penSurface").inputValue(),"lanes");
    assert.equal(await page.locator("#penZones [data-zone]").count(),4);
    assert.equal(await page.getByRole("link",{name:"Tihulu Studios",exact:true}).getAttribute("href"),"https://tihulu.github.io/Tihulu-Web-Studio/");
    await page.locator("#enableSound").click();
    await page.waitForFunction(()=>document.querySelector("#soundStatus").textContent.includes("Sound ready"));
    await page.locator("#stop").click();
    for (const width of [320,390,768,1280]) {
      await page.setViewportSize({width,height:900});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,"Drum overflow at "+width);
    }
    await page.getByRole("link",{name:"Hand Studio",exact:true}).click();
    assert.equal(new URL(page.url()).pathname,prefix+"/camera/");
    assert.ok(vendor.some(item=>item.url.endsWith(".wasm") && item.type==="application/wasm"),"WASM did not load correctly");
    assert.ok(vendor.some(item=>item.url.endsWith("hand_landmarker.task")),"Camera model was not loaded");
    assert.ok(vendor.every(item=>item.status===200),JSON.stringify(vendor));
    for (const name of firstParty) assert.ok(cohort.has(name),"The entry loaded an asset from another revision: "+name);
    for (const alias of ["player.mjs","song-workspace.mjs","song-player.mjs","music.mjs","drum-player.mjs","pen-tracker.mjs","pen-shaft-vision.mjs","pen-color-shafts.mjs","pen-kit.mjs","pen-camera.mjs","drum-midi.mjs", "performance-timers.mjs", "drum-pattern.mjs", "accompaniment-clock.mjs", "camera-accompaniment.mjs","style.css","drums.css","pages.css"])
      assert.ok(firstParty.has(versions[alias]),"The entry did not exercise "+alias);
    assert.deepEqual(external,[]);
    assert.deepEqual(errors,[]);
    assert.deepEqual(policyErrors,[]);
    console.log(JSON.stringify({result:"PASS",sourceRevision:manifest.sourceRevision,airDrumsSourceRevision:manifest.airDrumsSourceRevision,scales,running,vendor,
      versionedAssets:[...firstParty].sort(),songStop:"Song stopped. · Ready · position retained",
      widths:[320,390,768,1280],navigation:"Home → camera → song → drums → camera"},null,2));
  } finally {
    await browser?.close();
    await new Promise(resolve=>server.close(resolve));
  }
}

main().catch(error=>{console.error(error);process.exitCode=1;});
