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
            mask=17
            ctx=browser.new_context(viewport={'width':width,'height':height})
            m=dict(kind='capabilities',version=7,touch=False,tilt=False,acceleration=False,rotation=False,airDrums=False,drums=0,piano=mask,pedals=0)
            html=page.replace('</body>','<script>('+fixture+')('+json.dumps(m)+')</script><script>'+app+'</script></body>')
            ctx.route('https://fixture.test/',lambda r:r.fulfill(content_type='text/html',body=html))
            tab=ctx.new_page();tab.goto('https://fixture.test/');tab.fill('#secret','00'*32);tab.click('#connect')
            tab.wait_for_function("""!document.getElementById('playMode').disabled""")
            tab.select_option('#playMode',entry);tab.click('#pianoEnable')
            start=tab.locator('#phraseStart')
            expected=sys.argv[4]=='pass'
            assert start.is_disabled()==expected
            if expected:
                assert ('Tap' if entry=='arp' else 'step') in tab.inner_text('#phraseStatus')
            def choose(active):
                if entry=='arp':
                    tab.locator('#piano4').focus();tab.keyboard.press('Space')
                else:
                    tab.select_option('#phraseStep0','4' if active else '-1')
            choose(True);assert start.is_enabled()
            choose(False);assert start.is_disabled()==expected
            choose(True);assert tab.evaluate('window.keys')==[]
            start.click();tab.wait_for_function('window.keys.includes(16)')
            tab.click('#phraseStop');tab.wait_for_function('window.keys.at(-1)===0')
            events=tab.evaluate('window.keys')
            assert set(events)=={0,16} and events[0]==16 and events[-1]==0
            print(width,height,entry,'empty Start blocked:',expected,'sent',events,flush=True)
            ctx.close()
    browser.close()
