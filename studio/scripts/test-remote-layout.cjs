const { test } = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

function chromiumExecutable() {
  const executable = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find(p => p && fs.existsSync(p));
  assert.ok(executable, "A Chrome or Chromium executable is required (or set CHROME_BIN).");
  return executable;
}

// Run in a real layout engine. The socket and MIDI lifecycle have a separate
// suite. This fixture uses the exact markup and styles served by the Mac.
function measure(page, sizes) {
  const frame = document.createElement("iframe");
  frame.style.border = "0";
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  doc.open();
  doc.write(page);
  doc.close();
  const get = id => doc.getElementById(id);
  get("connectionView").hidden = true;
  get("playView").hidden = false;
  for (const id of ["touchSection", "drumSection", "pianoSection"]) get(id).hidden = false;
  for (const id of ["touchSection", "drumSection"]) get(id).dataset.wide = "false";
  get("pianoSection").dataset.wide = "true";
  get("status").textContent = "Connected. Only mapped controls are available.";
  get("playWorkloadStatus").textContent = "Conservative combinations. Enabled streams: 2.";
  get("navStatus").textContent = "Release and disable controls before changing views.";
  get("releaseAll").disabled = false;
  const measurements = sizes.map(([width, height]) => {
    frame.style.width = width + "px";
    frame.style.height = height + "px";
    frame.getBoundingClientRect();
    frame.contentWindow.scrollTo(0, 900);
    const rect = id => get(id).getBoundingClientRect();
    const bar = rect("remoteBar"), release = rect("releaseAll");
    const buttons = ["navPlay", "navSetup", "navConnection", "releaseAll", "disconnect"].map(rect);
    return {
      width, height, stickyHeight: Math.ceil(bar.height),
      overflow: doc.documentElement.scrollWidth > doc.documentElement.clientWidth,
      reachable: buttons.every(b => b.height >= 44 && b.width >= 44 && b.top >= 0 &&
        b.bottom <= height && b.left >= 0 && b.right <= doc.documentElement.clientWidth + 1),
      hit: doc.elementFromPoint(release.x + release.width / 2, release.y + release.height / 2)?.id,
      sideBySide: Math.abs(rect("touchSection").y - rect("drumSection").y) < 1,
      wide: Math.abs(rect("pianoSection").width - rect("playView").width) < 1
    };
  });
  document.body.replaceChildren();
  document.body.textContent = JSON.stringify(measurements);
}

test("phone and tablet retain playable space, reachable release and saved panel widths after resize", () => {
  const source = fs.readFileSync(path.join(__dirname, "../Sources/NoSpeakerMac/RemoteLoopbackPageServer.swift"), "utf8");
  const page = source.split('private static let page = #"""')[1].split('"""#')[0]
    .replace('<script src="/control.js" defer></script>', "");
  const sizes = [[320, 568], [390, 844], [667, 375], [768, 1024], [1024, 768], [390, 844]];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tihulu-remote-layout-"));
  try {
    const executable = chromiumExecutable();
    const file = path.join(dir, "geometry.html");
    const input = JSON.stringify(page).replaceAll("<", "\\u003c");
    fs.writeFileSync(file, '<!doctype html><body><script>(' + measure + ')(' + input + ',' + JSON.stringify(sizes) + ')</script></body>');
    const args = ["--headless", "--disable-gpu", "--disable-dev-shm-usage", "--disable-background-networking",
      "--no-first-run", "--user-data-dir=" + path.join(dir, "profile"), "--dump-dom", pathToFileURL(file).href];
    if (process.getuid?.() === 0 || process.env.CHROME_NO_SANDBOX === "1") args.unshift("--no-sandbox");
    const output = execFileSync(executable, args, { encoding: "utf8", timeout: 30000, stdio: ["ignore", "pipe", "pipe"] });
    const rows = JSON.parse(output.match(/<body>(\[.*\])<\/body>/s)?.[1] ?? "null");
    assert.equal(rows?.length, sizes.length);
    for (const row of rows) {
      const detail = JSON.stringify(row);
      console.log(detail);
      assert.equal(row.overflow, false, detail);
      assert.equal(row.reachable, true, detail);
      assert.equal(row.hit, "releaseAll", detail);
      assert.ok(row.stickyHeight <= 108 && row.stickyHeight < row.height / 3, detail);
      assert.equal(row.sideBySide, row.width >= 720, detail);
      assert.equal(row.wide, true, detail);
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// Run mode selection and explicit Enable against the real DOM and production
// event handlers. Only the paired Mac transport is simulated in this fixture.
function pairedViewportHost(manifest) {
  window.fixtureOnsets = 0;
  window.WebSocket = class {
    static OPEN = 1;
    readyState = 1;
    bufferedAmount = 0;
    protocol = 'tihulu-touch-v1';
    constructor() { setTimeout(() => this.onopen?.(), 1); }
    close() { this.readyState = 3; }
    send(data) {
      let reply = 'admitted';
      if (typeof data === 'string') {
        const frame = JSON.parse(data);
        if (frame.kind === 'capabilities') reply = JSON.stringify(manifest);
        else if (frame.kind === 'mapping') reply = JSON.stringify({kind:'mapping', version:8,
          sequence:frame.sequence, page:0, pages:1, total:0, detail:false, rows:[]});
        else {
          if (frame.mask > 0) window.fixtureOnsets++;
          reply = 'accepted';
        }
      }
      setTimeout(() => this.onmessage?.({data:reply}), 13);
    }
  };
}

function rehearseFirstPlay(mode, targetID) {
  const get = id => document.getElementById(id);
  function visible(element) {
    const r = element.getBoundingClientRect();
    const bar = get('remoteBar').getBoundingClientRect();
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height * 0.8);
    return !element.disabled && r.width >= 24 && r.height >= 44 && r.top >= bar.bottom &&
      r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth && element.contains(hit);
  }
  get('secret').value = '00'.repeat(32);
  get('connect').click();
  setTimeout(() => {
    get('navPlay').click();
    const picker = get('playMode');
    picker.value = mode;
    picker.dispatchEvent(new Event('change'));
    const enable = get(mode === 'drums' ? 'drumEnable' : 'pianoEnable');
    const result = {mode: picker.value, enable: visible(enable)};
    enable.click();
    const target = get(targetID);
    result.instrument = visible(target);
    result.top = Math.round(target.getBoundingClientRect().top);
    result.onsets = window.fixtureOnsets;
    // Publication and heartbeat updates must not pull a player back to the keys.
    scrollTo(0, 0);
    setTimeout(() => {
      result.stayed = scrollY === 0;
      const output = document.createElement('pre');
      output.id = 'first-play-result';
      output.textContent = JSON.stringify(result);
      document.body.appendChild(output);
    }, 100);
  }, 400);
}

test('choosing and enabling a paired drum or piano surface reveals a playable control', () => {
  const executable = chromiumExecutable();
  const source = fs.readFileSync(path.join(__dirname, '../Sources/NoSpeakerMac/RemoteLoopbackPageServer.swift'), 'utf8');
  const page = source.split('private static let page = #"""')[1].split('"""#')[0]
    .replace('<script src="/control.js" defer></script>', '');
  const app = source.split('private static let script = #"""')[1].split('"""#')[0]
    .replace('"__REMOTE_ORIGIN__"', 'location.origin').replace('__REMOTE_SOCKET__', 'wss://remote-fixture.invalid')
    .replace('__GROUP_NEUTRAL__', 'disabled');
  const cases = [[320,568,'drums',255,'drum0'], [390,844,'drums',255,'drum0'], [667,375,'drums',32,'drum5'],
    [390,844,'piano',67108863,'piano0'], [768,1024,'piano',67108863,'piano0'],
    [1024,768,'piano',67108863,'piano0'], [1024,768,'piano',32,'piano5'], [390,844,'piano',1<<25,'pianoSustain']];
  const failures = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tihulu-first-play-'));
  try {
    for (const [width, height, mode, mask, target] of cases) {
      const manifest = {kind:'capabilities', version:7, touch:false, tilt:false, acceleration:false, rotation:false,
        airDrums:false, drums: mode === 'drums' ? mask : 0, piano: mode === 'piano' ? mask : 0, pedals:0};
      const fixture = `<script>(${pairedViewportHost})(${JSON.stringify(manifest)});</script><script>${app}</script>` +
        `<script>(${rehearseFirstPlay})(${JSON.stringify(mode)},${JSON.stringify(target)});</script>`;
      const file = path.join(dir, 'first-play.html');
      fs.writeFileSync(file, page.replace('</body>', fixture + '</body>'));
      const args = ['--headless','--disable-gpu','--disable-dev-shm-usage','--disable-background-networking',
        '--no-first-run','--hide-scrollbars','--user-data-dir='+path.join(dir, 'profile'), '--virtual-time-budget=900',
        '--window-size='+width+','+height,'--force-device-scale-factor=1','--dump-dom',pathToFileURL(file).href];
      if (process.getuid?.() === 0 || process.env.CHROME_NO_SANDBOX === '1') args.unshift('--no-sandbox');
      const output = execFileSync(executable, args, {encoding:'utf8',timeout:30000, stdio:['ignore','pipe','pipe']});
      const match = output.match(/<pre id="first-play-result">([^<]+)<\/pre>/);
      assert.ok(match, `${width}x${height} ${target} produced no receipt`);
      const result = JSON.parse(match[1]);
      const detail = JSON.stringify({width,height,target,...result});
      console.log(detail);
      if (result.mode !== mode || !result.enable || !result.instrument || result.onsets !== 0 || !result.stayed) failures.push(detail);
    }
    assert.deepEqual(failures, []);
  } finally { fs.rmSync(dir, {recursive:true,force:true}); }
});

function measureMacKit(page,sizes){
  const frame=document.createElement("iframe");frame.style.border="0";document.body.appendChild(frame);
  const doc=frame.contentDocument;doc.open();doc.write(page);doc.close();
  const get=id=>doc.getElementById(id);
  get("connectionView").hidden=true;get("playView").hidden=false;
  get("drumSection").hidden=false;get("airStickSection").hidden=false;get("drumGrid").hidden=true;
  const board=get("kitBoard");board.dataset.macLayout="true";
  const parts=[[50,79,14],[26.5,64,11],[13,40,9],[78,66,12],[44,40,10],[22,16,10]];
  for(const [x,y,r] of parts){
    const b=doc.createElement("button");b.textContent="Drum";b.style.left=x+"%";b.style.top=y+"%";b.style.width=(2*r)+"%";board.appendChild(b);
  }
  const rows=sizes.map(([width,height])=>{
    frame.style.width=width+"px";frame.style.height=height+"px";frame.getBoundingClientRect();
    const box=board.getBoundingClientRect(),w=board.clientWidth,h=board.clientHeight;
    return {width,height,square:Math.abs(box.width-box.height)<=1,overflow:doc.documentElement.scrollWidth>doc.documentElement.clientWidth,
      exact:[...board.children].every((b,i)=>{
        const rect=b.getBoundingClientRect(),[x,y,r]=parts[i],left=box.left+board.clientLeft,top=box.top+board.clientTop;
        return Math.abs(rect.width-w*r*2/100)<1.5&&Math.abs(rect.height-rect.width)<1.5&&
          Math.abs(rect.left+rect.width/2-left-w*x/100)<1.5&&Math.abs(rect.top+rect.height/2-top-h*y/100)<1.5&&
          rect.left>=left-1&&rect.right<=left+w+1&&rect.top>=top-1&&rect.bottom<=top+h+1;
      })};
  });
  document.body.replaceChildren();document.body.textContent=JSON.stringify(rows);
}
test("imported Mac kit renders square bounded geometry across phone and tablet sizes",()=>{
  const source=fs.readFileSync(path.join(__dirname,"../Sources/NoSpeakerMac/RemoteLoopbackPageServer.swift"),"utf8");
  const page=source.split('private static let page = #"""')[1].split('"""#')[0].replace('<script src="/control.js" defer></script>',"");
  const sizes=[[320,568],[390,844],[667,375],[768,1024],[1024,768]];
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"tihulu-mac-kit-layout-"));
  try{
    const file=path.join(dir,"kit.html"),input=JSON.stringify(page).replaceAll("<","\\u003c");
    fs.writeFileSync(file,'<!doctype html><body><script>('+measureMacKit+')('+input+','+JSON.stringify(sizes)+')</script></body>');
    const args=["--headless","--disable-gpu","--disable-dev-shm-usage","--disable-background-networking","--no-first-run",
      "--user-data-dir="+path.join(dir,"profile"),"--dump-dom",pathToFileURL(file).href];
    if(process.getuid?.()===0||process.env.CHROME_NO_SANDBOX==="1")args.unshift("--no-sandbox");
    const output=execFileSync(chromiumExecutable(),args,{encoding:"utf8",timeout:30000,stdio:["ignore","pipe","pipe"]});
    const rows=JSON.parse(output.match(/<body>(\[.*\])<\/body>/s)?.[1]??"null");
    assert.equal(rows?.length,sizes.length);
    for(const row of rows){console.log(JSON.stringify(row));assert.equal(row.square,true);assert.equal(row.overflow,false);assert.equal(row.exact,true);}
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test("standalone Webcam Music exposes the player at desktop, phone and tablet sizes", () => {
  const source = fs.readFileSync(path.join(__dirname, "../Sources/NoSpeakerMac/RemoteLoopbackPageServer.swift"), "utf8");
  const script = source.split('private static let script = #"""')[1].split('"""#')[0].replaceAll("__WEBCAM_STANDALONE__", "yes");
  const page = source.split('private static let page = #"""')[1].split('"""#')[0]
    .replace("<body>",'<body class="localWebcam">')
    .replace('<script src="/control.js" defer></script>', () => "<script>"+script+"<"+"/script>");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),"tihulu-webcam-entry-"));
  function inspect(viewports) {
    const frame=document.querySelector("iframe"), d=frame.contentDocument;
    const rows=viewports.map(([w,h])=>{
      frame.style.width=w+"px";frame.style.height=h+"px";
      const rect=id=>d.getElementById(id).getBoundingClientRect();
      const video=d.getElementById("webCameraVideo"), caption=d.getElementById("wmHandNotes");
      const idle=rect("wmHandNotes").height===0 && video.hidden && video.srcObject===null;
      // Use the live DOM's video rectangle without requesting a camera in the layout test.
      video.hidden=false;caption.textContent="Left · D3   Right · D4";
      const picture=rect("webCameraVideo"), badge=rect("wmHandNotes");
      const fits=badge.height>=18 && badge.y>=picture.y && badge.bottom<=picture.bottom+1 &&
        badge.x>=picture.x-1 && badge.right<=picture.right+1 && d.defaultView.getComputedStyle(caption).pointerEvents==="none";
      caption.textContent="";video.hidden=true;
      return {w,h,idle,fits,ready:rect("wmRole").height>=44 && rect("wmHands").height>=44 && rect("webCameraStart").height>=44,
        width:d.documentElement.scrollWidth, viewport:d.documentElement.clientWidth, invite:rect("secret").width,
        role:d.getElementById("wmRole").value, source:d.getElementById("webCameraVideo").srcObject===null};
    });
    document.body.textContent=JSON.stringify(rows);
  }
  try {
    fs.writeFileSync(path.join(dir,"player.html"),page);
    const file=path.join(dir,"fixture.html"), sizes=[[320,568],[768,1024],[1180,800]];
    fs.writeFileSync(file,'<!doctype html><body><iframe src="player.html"></iframe><script>window.onload=()=>('+inspect+')('+JSON.stringify(sizes)+')</script></body>');
    const args=["--headless","--disable-gpu","--disable-dev-shm-usage","--disable-background-networking","--allow-file-access-from-files",
      "--no-first-run","--user-data-dir="+path.join(dir,"profile"),"--dump-dom",pathToFileURL(file).href];
    if(process.getuid?.()===0||process.env.CHROME_NO_SANDBOX==="1")args.unshift("--no-sandbox");
    const html=execFileSync(chromiumExecutable(),args,{encoding:"utf8",timeout:30000});
    const rows=JSON.parse(html.match(/<body>(\[.*\])<\/body>/s)?.[1]??"null");
    assert.equal(rows?.length,3);
    for(const row of rows){console.log(JSON.stringify(row));assert.ok(row.idle && row.fits && row.ready && row.source && row.width<=row.viewport && row.invite===0 && row.role==="synth",JSON.stringify(row));}
  } finally { fs.rmSync(dir,{recursive:true,force:true}); }
});

function installLayoutCamera(portrait) {
  const canvas = document.createElement("canvas");
  canvas.width = portrait ? 360 : 640;
  canvas.height = portrait ? 640 : 480;
  const ctx = canvas.getContext("2d");
  let requests = 0;
  Object.defineProperty(navigator,"mediaDevices",{value:{
    async getUserMedia(constraints) {
      requests++;
      if (constraints.audio !== false) throw Error("unexpected audio request");
      const stream = canvas.captureStream(0);
      ctx.fillStyle = "#607070";
      ctx.fillRect(0,0,canvas.width,canvas.height);
      stream.getVideoTracks()[0].requestFrame();
      return stream;
    }
  }});
  window.cameraRequests = () => requests;
}

async function measureLiveWebcam(role, paired, mobileSolo) {
  const get = id => document.getElementById(id);
  const wait = ms => new Promise(resolve => setTimeout(resolve,ms));
  const choose = (id,value) => {
    const select = get(id);
    select.value = value;
    select.dispatchEvent(new Event("change"));
  };
  const rect = id => get(id).getBoundingClientRect();
  const inFrame = id => {
    const r=rect(id);
    return r.width > 0 && r.height > 0 && r.top >= 0 && r.left >= 0 &&
      r.bottom <= innerHeight+1 && r.right <= innerWidth+1;
  };
  const result = {role,paired,mobileSolo, viewport:[innerWidth,innerHeight]};
  try {
    if (mobileSolo) {
      const tools = get("localKeyboardTools");
      if (tools) {
        const launch = get("unpairedHandStudio").querySelector("a");
        const bounds = launch.getBoundingClientRect();
        result.entry = !tools.open && tools.contains(get("wmSolo")) && inFrame("connect") &&
          launch.getAttribute("href") === "/gesture/index.html" && bounds.height >= 44 &&
          bounds.top >= 0 && bounds.bottom <= innerHeight &&
          document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2) === launch;
        tools.querySelector("summary").click();
      } else {
        result.entry = inFrame("wmSolo") && inFrame("connect");
      }
      get("wmSolo").click();
      result.soloOnly = rect("secret").height===0 && rect("connect").height===0 &&
        rect("kitImport").height===0 && rect("remoteBar").height===0 &&
        inFrame("wmSolo") && get("wmSolo").getAttribute("aria-expanded")==="true";
    }
    if (paired) {
      get("secret").value="00".repeat(32);
      get("connect").click();
      await wait(350);
      get("navPlay").click();
      choose("playMode","webcam");
    }
    choose("wmRole",role);
    choose("wmHands","2");
    result.ready = !get("webCameraStart").disabled && get("wmRole").value===role && rect("wmHands").height>=44;
    // Rehearse tapping Start at its actual position below the setup controls.
    get("webCameraStart").scrollIntoView({block:"center"});
    get("webCameraStart").click();
    await wait(22);
    result.captures = window.cameraRequests();
    result.stream = get("webCameraVideo").srcObject instanceof MediaStream;
    result.settingsHidden = rect("wmRole").height===0;
    const video=get("webCameraVideo"), stage=rect("wmVideoStage"), picture=rect("webCameraVideo");
    const dimensions=video.srcObject?.getVideoTracks()[0].getSettings();
    result.videoSize=[video.videoWidth,video.videoHeight];
    result.zoneAlignment = dimensions && Math.abs(picture.width/picture.height - dimensions.width/dimensions.height)<0.02 &&
      Math.abs(stage.width-picture.width)<2 && Math.abs(stage.height-picture.height)<2;
    result.video = inFrame("webCameraVideo");
    result.feedback = inFrame("wmStatus");
    const stop = rect("webCameraStop");
    result.stop = inFrame("webCameraStop") && stop.height>=44 && !get("webCameraStop").disabled &&
      document.elementFromPoint(stop.x+stop.width/2,stop.y+stop.height/2)===get("webCameraStop");
    result.bounds = ["webCameraStop","webCameraVideo","wmStatus"].map(id=>[Math.round(rect(id).top),Math.round(rect(id).bottom)]);
    result.contentWidth = document.documentElement.scrollWidth;
    const track=get("webCameraVideo").srcObject?.getVideoTracks()[0];
    get("webCameraStop").click();
    await wait(80);
    result.restored = track?.readyState==="ended" && get("webCameraVideo").hidden &&
      get("webCameraVideo").srcObject===null && !get("wmRole").disabled && rect("wmRole").height>=44;
    if (mobileSolo) {
      get("wmSolo").click();
      result.back = rect("secret").height>0 && rect("connect").height>0 &&
        rect("wmRole").height===0 && !get("webCameraPanel").open &&
        get("wmSolo").getAttribute("aria-expanded")==="false";
      get("secret").value="00".repeat(32);
      get("connect").click();
      await wait(350);
      get("navPlay").click();
      choose("playMode","webcam");
      choose("wmRole","notes");
      result.pairedAfterSolo = get("wmRole").value==="notes" && !get("webCameraStart").disabled &&
        get("wmPlayHost").contains(get("webcamMusicHost"));
    }
  } catch(error) { result.error=String(error); }
  parent.document.getElementById("live-webcam-result").textContent=JSON.stringify(result);
}

test("active Webcam Music shows Stop, video and feedback together and restores setup after Stop",()=>{
  const source=fs.readFileSync(path.join(__dirname,"../Sources/NoSpeakerMac/RemoteLoopbackPageServer.swift"),"utf8");
  const page=source.split('private static let page = #"""')[1].split('"""#')[0].replace('<script src="/control.js" defer></script>',"");
  const mobileEntry=source.split('private static let mobileHandStudio = #"""')[1].split('"""#')[0];
  const script=source.split('private static let script = #"""')[1].split('"""#')[0]
    .replace('"__REMOTE_ORIGIN__"',"location.origin").replace("__REMOTE_SOCKET__","wss://fixture.invalid").replace("__GROUP_NEUTRAL__","disabled");
  const manifest={kind:"capabilities",version:7,touch:false,tilt:false,acceleration:false,rotation:false,
    airDrums:false,drums:0,piano:255,pedals:7};
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"tihulu-webcam-performance-"));
  const failures=[];
  try {
    const cases=[[320,568,"synth",false,false],[390,844,"synth",true,false],[390,844,"notes",true,true],
      [390,844,"helper",true,false],[768,1024,"helper",true,true],[768,1024,"notes",true,false],[320,568,"synth",false,true],
      [320,568,"synth",false,true,true],[768,1024,"synth",false,false,true],
      [320,568,"synth",false,true,true,true],[768,1024,"synth",false,false,true,true]];
    for (const [width,height,role,paired,portrait,mobileSolo=false,bundled=false] of cases) {
      let view=paired || mobileSolo ? page : page.replace("<body>",'<body class="localWebcam">');
      if (bundled) {
        view=view.replace("<body>",'<body data-hand-studio="true">')
          .replace("<!-- local-hand-studio -->",mobileEntry)
          .replace("<!-- end-keyboard-tools -->","</details>");
      }
      const fixture='<script>('+pairedViewportHost+')('+JSON.stringify(manifest)+');('+installLayoutCamera+')('+portrait+');</script><script>'+
        script.replace("__WEBCAM_STANDALONE__",(paired||mobileSolo)?"no":"yes")+'</script><script>('+measureLiveWebcam+')('+JSON.stringify(role)+','+paired+','+mobileSolo+');</script>';
      fs.writeFileSync(path.join(dir,"player.html"),view.replace("</body>",()=>fixture+"</body>"));
      // Full Chrome may clamp its outer window. Set the actual player viewport in a child frame.
      const file=path.join(dir,"viewport.html");
      fs.writeFileSync(file,`<!doctype html><body style="margin:0"><iframe src="player.html" width="${width}" height="${height}" style="display:block;border:0"></iframe><pre id="live-webcam-result"></pre></body>`);
      const args=["--headless","--disable-gpu","--disable-dev-shm-usage","--disable-background-networking","--no-first-run",
        "--autoplay-policy=no-user-gesture-required","--hide-scrollbars","--user-data-dir="+path.join(dir,"profile"),
        "--allow-file-access-from-files","--virtual-time-budget=1100","--window-size=1200,1300","--force-device-scale-factor=1","--dump-dom",pathToFileURL(file).href];
      if (process.getuid?.()===0||process.env.CHROME_NO_SANDBOX==="1") args.unshift("--no-sandbox");
      const output=execFileSync(chromiumExecutable(),args,{encoding:"utf8",timeout:30000,stdio:["ignore","pipe","pipe"]});
      const row=JSON.parse(output.match(/<pre id="live-webcam-result">([^<]+)<\/pre>/)?.[1]??"null");
      assert.ok(row,"Missing live camera receipt at "+width+"×"+height);
      assert.deepEqual(row.viewport,[width,height],"Measured viewport must match the requested phone or tablet size");
      const detail=JSON.stringify({width,height,portrait,bundled,...row});
      console.log(detail);
      if (!row.zoneAlignment||!row.ready||!row.stream||!row.settingsHidden||!row.video||!row.feedback||!row.stop||
          !row.restored||row.captures!==1||row.contentWidth>width||
          mobileSolo&&(!row.entry||!row.soloOnly||!row.back||!row.pairedAfterSolo)) failures.push(detail);
    }
    assert.deepEqual(failures,[]);
  } finally { fs.rmSync(dir,{recursive:true,force:true}); }
});
