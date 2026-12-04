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
    constructor(){ window.activeSocket=this; setTimeout(()=>this.onopen?.(),1); }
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

def connect(browser, width, height):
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
    return page, context.new_cdp_session(page)

def hold(client, note):
    page, cdp = client
    points = []
    for index in [note, 25]:
        key = page.locator("#pianoSustain" if index == 25 else f"#piano{index}")
        key.scroll_into_view_if_needed()
        box = key.bounding_box()
        x,y = box["x"]+box["width"]/2, box["y"]+box["height"]*.78
        assert key.evaluate("(e,xy)=>e.contains(document.elementFromPoint(...xy))",[x,y])
        points.append({"x":x,"y":y,"id":index+1})
        cdp.send("Input.dispatchTouchEvent",{"type":"touchStart","touchPoints":points})
        expect(page, sum(1 << (p["id"]-1) for p in points))
    return points

def expect(page, mask):
    page.wait_for_function(f"window.observed.at(-1)==={mask}", timeout=3500)

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROME_BIN"), args=["--no-sandbox","--disable-gpu"])
    for width,height in [(390,844),(768,1024),(1024,768)]:
        a = connect(browser,width,height)
        b = connect(browser,width,height)
        points = hold(b,1)
        first = hold(a,0)
        a[0].evaluate("""() => { window.failedFrames = [];
            const original = window.activeSocket.send.bind(window.activeSocket);
            window.activeSocket.send = data => {
                const f = typeof data === 'string' && JSON.parse(data);
                if (f.kind === 'pianoKeys' && f.mask === (1<<25)) {
                    window.failedFrames.push(f.mask);
                    throw new Error('injected send failure');
                }
                original(data);
            }; }""")
        a[1].send("Input.dispatchTouchEvent",{"type":"touchEnd","touchPoints":[first[0]]})
        a[0].wait_for_timeout(90)
        print(width, "fault", a[0].evaluate("[window.failedFrames,window.observed.slice(-6),document.querySelector('#status').textContent]"), flush=True)
        a[0].get_by_text("MIDI release unconfirmed",exact=False).first.wait_for(timeout=3000)
        assert a[0].evaluate("window.failedFrames") == [1 << 25]
        assert a[0].locator("#connect").is_enabled()
        page, cdp = a
        page.evaluate("window.observed.length = 0")
        page.locator("#secret").fill("11"*32)
        page.locator("#connect").click()
        page.locator("#navPlay").click()
        page.locator("#playMode").select_option("piano")
        page.locator("#pianoEnable").click()
        assert page.evaluate("window.observed.every(x=>x===0)")
        key = page.locator("#piano0")
        key.scroll_into_view_if_needed()
        box = key.bounding_box()
        fresh = {"x":box["x"]+box["width"]/2,"y":box["y"]+box["height"]*.78,"id":18}
        cdp.send("Input.dispatchTouchEvent",{"type":"touchStart","touchPoints":[first[1],fresh]})
        expect(page,1)
        cdp.send("Input.dispatchTouchEvent",{"type":"touchEnd","touchPoints":[first[1]]})
        page.wait_for_timeout(100)
        expect(page,1)
        cdp.send("Input.dispatchTouchEvent",{"type":"touchEnd","touchPoints":[fresh]})
        expect(page,0)
        reopened = page.evaluate("window.observed.filter((x,i,a)=>!i||x!==a[i-1])")
        assert reopened == [1,0], reopened
        print(width,height,"readmitted masks",reopened,flush=True)
        expect(b[0],(1<<25)|2)
        assert b[0].locator("#pianoSustain").is_visible()
        b[1].send("Input.dispatchTouchEvent",{"type":"touchEnd","touchPoints":[points[1]]})
        expect(b[0],2)
        b[1].send("Input.dispatchTouchEvent",{"type":"touchEnd","touchPoints":[points[0]]})
        expect(b[0],0)
        masks=b[0].evaluate("window.observed.filter((x,i,a)=>!i||x!==a[i-1])")
        assert masks==[2,33554434,2,0], masks
        print(width,height,"peer masks",masks,"lost player warned",flush=True)
        for page,_ in (a,b):
            page.context.close()
    browser.close()
