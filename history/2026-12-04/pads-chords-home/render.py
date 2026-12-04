"""Run from the product root with Playwright for Python. Set CHROME_BIN as needed."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path("studio/Sources/NoSpeakerMac/RemoteLoopbackPageServer.swift").read_text()
def literal(name):
    return root.split('private static let ' + name + ' = #"""', 1)[1].split('"""#', 1)[0]

origin = "http://localhost:8412"
app = literal("script").replace("__REMOTE_ORIGIN__", origin).replace("__REMOTE_SOCKET__", "ws://localhost:8412/fixture").replace("__GROUP_NEUTRAL__", "disabled")
mock = """window.observed = []; window.WebSocket = class {
    static OPEN=1; readyState=1; bufferedAmount=0; protocol='tihulu-touch-v1';
    constructor(){ setTimeout(()=>this.onopen?.(),1); }
    close(){this.readyState=3}
    send(data){
        let response='admitted';
        if(typeof data==='string'){
            const f=JSON.parse(data);
            if(f.kind==='capabilities') response=JSON.stringify({kind:'capabilities',version:7,touch:false,tilt:false,acceleration:false,rotation:false,airDrums:false,drums:0,piano:67108863,pedals:0});
            else if(f.kind==='mapping') response=JSON.stringify({kind:'mapping',version:8,sequence:f.sequence,page:0,pages:1,total:0,detail:false,rows:[]});
            else { if(f.kind==='pianoKeys') window.observed.push(f.mask); response='accepted'; }
        }
        setTimeout(()=>this.onmessage?.({data:response}),13);
    }
}"""
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROME_BIN"), args=["--no-sandbox","--disable-gpu"])
    for width,height in [(390,844),(768,1024),(1024,768)]:
        for lift in ["touchCancel", "keyUp"]:
            context = browser.new_context(viewport={"width":width,"height":height}, has_touch=True)
            page = context.new_page()
            page.route(origin+"/**",lambda route: route.fulfill(status=200,content_type="text/javascript" if route.request.url.endswith("/control.js") else "text/html",body=app if route.request.url.endswith("/control.js") else literal("page")))
            page.add_init_script(mock)
            page.goto(origin)
            page.locator("#secret").fill("00"*32)
            page.locator("#connect").click()
            page.locator("#navPlay").click()
            page.locator("#playMode").select_option("piano")
            page.locator("#pianoEnable").click()
            key = page.locator("#piano0")
            key.scroll_into_view_if_needed()
            key.focus()
            box = key.bounding_box()
            x,y = box["x"]+box["width"]/2, box["y"]+box["height"]*.78
            assert key.evaluate("(e,xy)=>e.contains(document.elementFromPoint(...xy))",[x,y])
            cdp = context.new_cdp_session(page)
            cdp.send("Input.dispatchTouchEvent",{"type":"touchStart","touchPoints":[{"x":x,"y":y,"id":2}]})
            page.wait_for_function("window.observed.at(-1)===1",timeout=3000)
            assert key.evaluate("e=>document.activeElement===e")
            page.keyboard.down("Space")
            page.wait_for_timeout(90)
            if lift == "touchCancel":
                cdp.send("Input.dispatchTouchEvent",{"type":"touchCancel","touchPoints":[]})
            else:
                page.keyboard.up("Space")
            page.wait_for_timeout(150)
            assert page.evaluate("window.observed.every(x=>x===1)"), page.evaluate("window.observed")
            if lift == "touchCancel":
                page.keyboard.up("Space")
            else:
                cdp.send("Input.dispatchTouchEvent",{"type":"touchEnd","touchPoints":[]})
            page.wait_for_function("window.observed.at(-1)===0",timeout=3000)
            sequence = page.evaluate("window.observed.filter((x,i,a)=>!i||x!==a[i-1])")
            assert sequence == [1,0], sequence
            print(width,height,lift,sequence,flush=True)
            context.close()
    browser.close()
