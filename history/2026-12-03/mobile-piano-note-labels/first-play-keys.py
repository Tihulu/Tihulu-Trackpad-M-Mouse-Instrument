"""Measure the shipped piano in Chromium with an acknowledged pairing fixture.
Usage: CHROME_BIN=<binary> python3 render-keys.py <repo> <revision>
Requires Playwright for Python. No hardware, MIDI receiver or sound is involved.
"""
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

repo, revision = sys.argv[1:]
file = "studio/Sources/NoSpeakerMac/RemoteLoopbackPageServer.swift"
source = subprocess.check_output(["git", "-C", repo, "show", revision + ":" + file], text=True)
def section(name):
    return source.split('private static let ' + name + ' = #"""')[1].split('"""#')[0]

page = section("page").replace('<script src="/control.js" defer></script>', '')
app = section("script").replace('"__REMOTE_ORIGIN__"', 'location.origin').replace(
    "__REMOTE_SOCKET__", "wss://fixture.invalid").replace("__GROUP_NEUTRAL__", "disabled")
socket = """
window.WebSocket = class {
  static OPEN=1;
  constructor(){this.readyState=1; this.bufferedAmount=0; this.protocol="tihulu-touch-v1"; setTimeout(()=>this.onopen(),1);}
  close(){this.readyState=3;}
  send(payload){
    let reply="admitted";
    if(typeof payload==="string"){
      const f=JSON.parse(payload);
      if(f.kind==="capabilities") reply={kind:f.kind,version:7,touch:false,tilt:false,acceleration:false,rotation:false,airDrums:false,drums:0,piano:1,pedals:0};
      else if(f.kind==="mapping") reply={kind:f.kind,version:8,sequence:f.sequence,page:0,pages:1,total:1,detail:true,rows:[[17,0,2,62,1]]};
      else if(f.kind==="mappingLabels") reply={kind:f.kind,version:8,sequence:f.sequence,page:0,pages:1,total:0,rows:[]};
      else {reply="accepted"; if(f.kind==="pianoKeys") window.keyMasks.push(f.mask);}
    }
    setTimeout(()=>this.onmessage?.({data:typeof reply==="string"?reply:JSON.stringify(reply)}),13);
  }
}; window.keyMasks=[];
"""
with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
    path = Path(temp, "fixture.html")
    path.write_text(page.replace("</body>", f"<script>{socket}</script><script>{app}</script></body>"))
    browser = pw.chromium.launch(executable_path=os.environ["CHROME_BIN"],
                                 args=["--no-sandbox","--disable-dev-shm-usage","--disable-background-networking"])
    for width, height in [(390,844),(768,1024),(1024,768)]:
        tab = browser.new_page(viewport={"width":width,"height":height}, has_touch=True)
        tab.goto(path.as_uri())
        tab.locator("#secret").fill("00"*32)
        tab.locator("#connect").click()
        tab.locator("#navPlay").click()
        tab.locator("#playMode").select_option("piano")
        tab.locator("#pianoEnable").click()
        key = tab.locator("#piano0")
        for layout in ("piano","strips"):
            if layout == "strips":
                tab.locator("#pianoStrips").click()
            if layout == "piano":
                tab.wait_for_function("""() => {
                    const key=document.querySelector('#piano0').getBoundingClientRect();
                    const bar=document.querySelector('#remoteBar').getBoundingClientRect();
                    return key.top >= bar.bottom && key.bottom <= innerHeight;
                }""", timeout=2500)
            else:
                key.scroll_into_view_if_needed()
            # White-key centers can overlap black keys. Use the lower playing area.
            box = key.bounding_box()
            x, y = box["x"]+box["width"]*.5, box["y"]+box["height"]*.8
            hit = tab.evaluate("([x,y])=>document.elementFromPoint(x,y)?.id",[x,y])
            assert hit == "piano0", (layout, hit)
            caption = key.inner_text()
            assert caption == "D4", caption
            assert "Ch 3 · Note 62" in key.get_attribute("aria-label")
            first = tab.evaluate("window.keyMasks.length")
            tab.touchscreen.tap(x,y)
            tab.wait_for_function("n=>window.keyMasks.length >= n+2",arg=first,timeout=3000)
            frames = tab.evaluate("n=>window.keyMasks.slice(n)",first)
            assert frames == [1,0], frames
            print(json.dumps({"viewport":[width,height],"layout":layout,"label":caption,
                              "hit":hit,"width":round(box["width"]),"height":round(box["height"]),"frames":frames}))
        tab.close()
    browser.close()
