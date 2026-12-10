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
        for first, second in [(0,25),(25,0)]:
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
            points = []
            for index in [first, second]:
                key = page.locator("#pianoSustain" if index == 25 else f"#piano{index}")
                key.scroll_into_view_if_needed()
                box = key.bounding_box()
                x,y = box["x"]+box["width"]/2, box["y"]+box["height"]*.78
                assert key.evaluate("(e,xy)=>e.contains(document.elementFromPoint(...xy))",[x,y])
                points.append({"x":x,"y":y,"id":index+1})
            cdp = context.new_cdp_session(page)
            def touch(event, active):
                cdp.send("Input.dispatchTouchEvent",{"type":event,"touchPoints":active})
            def expect(mask):
                page.wait_for_function(f"window.observed.at(-1)==={mask}",timeout=2500)
            touch("touchStart",points[:1])
            expect(1<<first)
            touch("touchStart",points)
            expect((1<<25)|1)
            page.locator("#releaseAll").click()
            expect(0)
            page.locator("#pianoEnable").click()
            key = page.locator("#pianoSustain" if second == 25 else f"#piano{second}")
            key.scroll_into_view_if_needed()
            box = key.bounding_box()
            fresh = [{"x":box["x"]+box["width"]/2,"y":box["y"]+box["height"]*.78,"id":18}]
            touch("touchStart",points+fresh)
            expect(1<<second)
            touch("touchEnd",points[:1])
            touch("touchEnd",points[1:])
            page.wait_for_timeout(120)
            assert page.evaluate("window.observed.at(-1)") == 1<<second
            touch("touchEnd",fresh)
            expect(0)
            values = page.evaluate("window.observed.filter((x,i,a)=>!i||x!==a[i-1])")
            assert values == [1<<first,(1<<25)|1,0,1<<second,0], values
            print(width,height,first,second,values,flush=True)
            context.close()
    browser.close()
