from pathlib import Path
import json, sys
from playwright.sync_api import sync_playwright
repo=Path(sys.argv[1])
source=Path(sys.argv[2]).read_text()
def extract(part):
    return source.split('private static let '+part+' = #"""')[1].split('"""#')[0]
page=extract('page').replace('<script src="/control.js" defer></script>','')
app=extract('script').replace('__REMOTE_ORIGIN__','https://fixture.test').replace('__REMOTE_SOCKET__','wss://fixture.test').replace('__GROUP_NEUTRAL__','disabled')
fixture=(repo/'studio/scripts/test-remote-layout.cjs').read_text().split('function pairedViewportHost',1)[1].split('function rehearseFirstPlay')[0]
fixture='function pairedViewportHost'+fixture
fixture=fixture.replace('window.fixtureOnsets = 0;', 'window.fixtureOnsets = 0; window.keys = [];').replace("if (frame.mask > 0)","if (frame.kind === 'pianoKeys') window.keys.push(frame.mask); if (frame.mask > 0)")
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=sys.argv[3])
    for width,height in [(390,844),(768,1024),(1024,768)]:
        for entry in ['arp','seq']:
            mask=145
            ctx=browser.new_context(viewport={'width':width,'height':height})
            m=dict(kind='capabilities',version=7,touch=False,tilt=False,acceleration=False,rotation=False,airDrums=False,drums=0,piano=mask,pedals=0)
            html=page.replace('</body>','<script>('+fixture+')('+json.dumps(m)+')</script><script>'+app+'</script></body>')
            ctx.route('https://fixture.test/',lambda r:r.fulfill(content_type='text/html',body=html))
            tab=ctx.new_page();tab.goto('https://fixture.test/');tab.fill('#secret','00'*32);tab.click('#connect')
            tab.wait_for_function("""!document.getElementById('playMode').disabled""")
            tab.select_option('#playMode',entry);tab.click('#pianoEnable')
            start=tab.locator('#phraseStart')
            if entry=='arp':
                assert start.is_enabled()
                tab.locator('#piano4').focus();tab.keyboard.press('Space');tab.keyboard.press('Space')
                assert start.is_enabled()
            else:
                tab.select_option('#phraseStep1','4');assert start.is_enabled()
            assert tab.evaluate('window.keys')==[]
            start.click()
            if entry=='arp':tab.wait_for_function('window.keys.includes(128)',timeout=3000)
            else:tab.wait_for_function('window.keys.includes(16)',timeout=3000)
            tab.click('#phraseStop');tab.wait_for_function('window.keys.at(-1)===0')
            events=tab.evaluate('window.keys')
            transitions=[m for i,m in enumerate(events) if not i or m!=events[i-1]]
            assert transitions==([1,0,16,0,128,0] if entry=='arp' else [16,0]),transitions
            print(width,height,entry,transitions,flush=True)
            ctx.close()
    browser.close()
