# Replay CLI arguments: checkout, served Swift source, Chromium executable, pass|fail (held-note expectation).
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
        for entry in ['picker','shortcut','arp','seq']:
            mask=17
            ctx=browser.new_context(viewport={'width':width,'height':height})
            m=dict(kind='capabilities',version=7,touch=False,tilt=False,acceleration=False,rotation=False,airDrums=False,drums=0,piano=mask,pedals=0)
            html=page.replace('</body>','<script>('+fixture+')('+json.dumps(m)+')</script><script>'+app+'</script></body>')
            ctx.route('https://fixture.test/',lambda r:r.fulfill(content_type='text/html',body=html))
            tab=ctx.new_page();tab.goto('https://fixture.test/');tab.fill('#secret','00'*32);tab.click('#connect')
            tab.wait_for_function("""!document.getElementById('playMode').disabled""")
            if entry in ['picker','shortcut']:
                tab.select_option('#playMode','piano')
                tab.click('#pianoEnable')
                key=tab.locator('#piano0');key.focus();tab.keyboard.down('Space')
                tab.wait_for_function('window.keys.includes(1)')
                if entry=='picker':
                    tab.locator('#playMode').evaluate("e => {e.value='chord';e.dispatchEvent(new Event('change'))}")
                else:
                    tab.locator('#pianoChord').evaluate('button => button.click()')
                # Observe four normal 25 ms scheduler ticks before the real key lift.
                tab.evaluate('() => new Promise(resolve => setTimeout(resolve,100))')
                held=tab.evaluate('window.keys.slice()')
                mode=tab.locator('#playMode').input_value()
                tab.keyboard.up('Space');tab.wait_for_function('window.keys.at(-1)===0')
                ok=set(held)=={1} and mode=='piano'
                print(width,height,entry,mode,held,'PASS' if ok else 'FAIL',flush=True)
                assert ok==(sys.argv[4]=='pass')
            else:
                tab.select_option('#playMode',entry)
                tab.click('#pianoEnable')
                if entry=='arp':
                    for key in ['#piano0','#piano4']:
                        tab.locator(key).focus();tab.keyboard.press('Space')
                else:
                    tab.select_option('#phraseStep0','0');tab.select_option('#phraseStep1','4')
                assert tab.evaluate('window.keys')==[]
                tab.click('#phraseStart')
                tab.wait_for_function('window.keys.includes(16)',timeout=3000)
                tab.click('#phraseStop');tab.wait_for_function('window.keys.at(-1)===0')
                events=tab.evaluate('window.keys')
                transitions=[m for i,m in enumerate(events) if not i or m!=events[i-1]]
                assert transitions[:4]==[1,0,16,0] and transitions[-1]==0,transitions
                print(width,height,entry,transitions,flush=True)
            ctx.close()
    browser.close()
