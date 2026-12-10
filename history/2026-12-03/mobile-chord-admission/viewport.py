from pathlib import Path
import json, sys
from playwright.sync_api import sync_playwright
repo=Path(sys.argv[1])
source=(repo/'studio/Sources/NoSpeakerMac/RemoteLoopbackPageServer.swift').read_text()
def extract(part):
    return source.split('private static let '+part+' = #"""')[1].split('"""#')[0]
page=extract('page').replace('<script src="/control.js" defer></script>','')
app=extract('script').replace('__REMOTE_ORIGIN__','https://fixture.test').replace('__REMOTE_SOCKET__','wss://fixture.test').replace('__GROUP_NEUTRAL__','disabled')
fixture=(repo/'studio/scripts/test-remote-layout.cjs').read_text().split('function pairedViewportHost',1)[1].split('function rehearseFirstPlay')[0]
fixture='function pairedViewportHost'+fixture
fixture=fixture.replace('window.fixtureOnsets = 0;', 'window.fixtureOnsets = 0; window.keys = [];').replace("if (frame.mask > 0)","if (frame.kind === 'pianoKeys') window.keys.push(frame.mask); if (frame.mask > 0)")
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=sys.argv[2])
    for width,height in [(390,844),(768,1024),(1024,768)]:
        for mask in [17,145]:
            ctx=browser.new_context(viewport={'width':width,'height':height})
            m=dict(kind='capabilities',version=7,touch=False,tilt=False,acceleration=False,rotation=False,airDrums=False,drums=0,piano=mask,pedals=0)
            html=page.replace('</body>','<script>('+fixture+')('+json.dumps(m)+')</script><script>'+app+'</script></body>')
            ctx.route('https://fixture.test/',lambda r:r.fulfill(content_type='text/html',body=html))
            tab=ctx.new_page();tab.goto('https://fixture.test/');tab.fill('#secret','00'*32);tab.click('#connect')
            tab.wait_for_function("""!document.getElementById('playMode').disabled""")
            tab.select_option('#playMode','piano')
            assert tab.locator('#pianoChord').is_disabled()==(mask==17)
            assert tab.locator('#playMode option[value=chord]').is_disabled()==(mask==17)
            if mask==145:tab.click('#pianoChord')
            tab.click('#pianoEnable')
            key=tab.locator('#piano0' if mask==17 else '#chord0')
            key.focus();tab.keyboard.down('Space');tab.wait_for_function('window.keys.some(m=>m>0)')
            tab.keyboard.up('Space');tab.wait_for_function('window.keys.at(-1)===0')
            events=tab.evaluate('window.keys');expected=1 if mask==17 else 145
            assert set(events)=={0,expected} and events[0]==expected and events[-1]==0
            print(width,height,mask,events,flush=True)
            ctx.close()
    browser.close()
