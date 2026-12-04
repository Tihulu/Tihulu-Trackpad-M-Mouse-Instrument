"""CHROME_BIN=<binary> python3 chromium-stick.py <checkout> <revision> <parent|fixed>"""
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

repo, revision, expected = sys.argv[1:]
assert expected in ("parent", "fixed")
def source(path):
    return subprocess.check_output(["git","-C",repo,"show",revision+":"+path], text=True)
swift = source("studio/Sources/NoSpeakerMac/RemoteLoopbackPageServer.swift")
def section(name):
    return swift.split('private static let '+name+' = #"""')[1].split('"""#')[0]
page = section("page").replace('<script src="/control.js" defer></script>', '')
app = section("script").replace('"__REMOTE_ORIGIN__"', "location.origin").replace("__REMOTE_SOCKET__", "wss://fixture.invalid").replace("__GROUP_NEUTRAL__","disabled")
test = source("studio/scripts/test-remote-layout.cjs")
host = "function pairedViewportHost"+test.split("function pairedViewportHost")[1].split("function rehearseFirstPlay")[0]
caps = dict(kind="capabilities",version=7,touch=False,tilt=False,acceleration=False,rotation=False,airDrums=False,drums=3,piano=0,pedals=0)
kit = dict(version=1,parts=[dict(x=50,y=50,radius=12,slot=i,visible=i<2) for i in range(8)])
with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
    path=Path(temp,"index.html")
    path.write_text(page.replace("</body>","<script>"+host+"pairedViewportHost("+json.dumps(caps)+");</script><script>"+app+"</script></body>"))
    browser=pw.chromium.launch(executable_path=os.environ["CHROME_BIN"],args=["--no-sandbox","--disable-dev-shm-usage"])
    for width,height in [(390,844),(768,1024),(1024,768)]:
        tab=browser.new_page(viewport={"width":width,"height":height},has_touch=True)
        tab.goto(path.as_uri())
        tab.evaluate("""window.DeviceMotionEvent = class extends Event {static requestPermission(){return Promise.resolve("granted")} constructor(type, data){super(type);this.acceleration=data.acceleration}}; true""")
        tab.locator("summary",has_text="Import a Mac drum kit").click()
        tab.locator("#kitCode").fill(json.dumps(kit));tab.locator("#kitImport").click()
        tab.locator("#secret").fill("00"*32);tab.locator("#connect").click()
        tab.locator("#navPlay").click();tab.locator("#playMode").select_option("stick")
        pad=tab.locator("#kitBoard button").nth(1)
        pad.scroll_into_view_if_needed()
        box=pad.bounding_box()
        tab.touchscreen.tap(box["x"]+box["width"]/2,box["y"]+box["height"]/2)
        assert tab.locator("#airStickPad").input_value()=="1" and tab.evaluate("window.fixtureOnsets")==0
        tab.locator("#airStickPad").select_option("0")
        result=tab.evaluate("""() => {
          const board=document.getElementById("kitBoard");
          const observer=new MutationObserver(()=>{});
          observer.observe(board,{subtree:true,childList:true,attributes:true,attributeFilter:["aria-label"]});
          const select=document.getElementById("airStickPad");
          for(let i=0;i<64;i++){
            const slot=(i+1)%2;
            board.children[slot].click();
            if(select.value!==String(slot)||board.children[slot].dataset.selected!=="true")throw Error("selection");
          }
          const mutations=observer.takeRecords();
          return [mutations.filter(m=>m.type==="childList").length,
                  mutations.filter(m=>m.type==="attributes").length,window.fixtureOnsets];
        }""")
        print(width,height,result)
        assert result==([512,512,0] if expected=="parent" else [0,0,0])
        tab.close()
    browser.close()
