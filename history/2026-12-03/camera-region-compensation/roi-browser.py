"""CHROME_BIN=<binary> python3 roi-browser.py <checkout> <revision> parent|fixed"""
import json, os, subprocess, sys, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
repo,rev,expected=sys.argv[1:]
def source(path):
    return subprocess.check_output(['git','-C',repo,'show',rev+':'+path],text=True)
src=source('studio/Sources/NoSpeakerMac/RemoteLoopbackPageServer.swift')
def section(key):return src.split('private static let '+key+' = #"""')[1].split('"""#')[0]
app=section('script').replace('"__REMOTE_ORIGIN__"','location.origin').replace('__REMOTE_SOCKET__','wss://fixture.invalid').replace('__GROUP_NEUTRAL__','disabled')
test=source('studio/scripts/test-remote-layout.cjs')
mock='function pairedViewportHost'+test.split('function pairedViewportHost')[1].split('function rehearseFirstPlay')[0]
caps=dict(kind='capabilities',version=7,touch=False,tilt=False,acceleration=False,rotation=False,airDrums=False,drums=0,piano=0,pedals=1)
bridge="""
window.pattern='quiet';window.band='left';window.painted=0;
navigator.mediaDevices.getUserMedia=async ()=>{
 const canvas=document.createElement('canvas');canvas.width=160;canvas.height=120;
 const ctx=canvas.getContext('2d');
 function draw(){
  ctx.fillStyle='black';ctx.fillRect(0,0,160,120);
  if(pattern==='outside'){ctx.fillStyle='white';ctx.fillRect(band==='left'?100:band==='center'?130:0,0,band==='center'?30:60,120);}
  if(pattern==='inside'){ctx.fillStyle='white';ctx.fillRect(band==='left'?20:band==='center'?55:100,35,30,50);}
  window.painted++;
 }
 draw();window.painter=setInterval(draw,24);return canvas.captureStream(40);
};
"""
page=section('page').replace('<script src="/control.js" defer></script>','').replace('</body>','<script>'+mock+'pairedViewportHost('+json.dumps(caps)+');'+bridge+'</script><script>'+app+'</script></body>')
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 path=Path(tmp,'index.html');path.write_text(page)
 browser=pw.chromium.launch(executable_path=os.environ['CHROME_BIN'],args=['--no-sandbox','--autoplay-policy=no-user-gesture-required','--disable-dev-shm-usage'])
 for width,height,band in [(390,844,'left'),(768,1024,'right'),(1024,768,'center')]:
  tab=browser.new_page(viewport={'width':width,'height':height})
  tab.goto(path.as_uri());tab.locator('#secret').fill('00'*32);tab.locator('#connect').click()
  tab.locator('#navPlay').click();tab.locator('#playMode').select_option('camera')
  tab.locator('#webCameraPanel > summary').click()
  tab.locator('#webCameraRegion').select_option(band);tab.locator('#webCameraCalibration').select_option('direct')
  tab.locator('#webCameraLight').check();tab.evaluate('value=>window.band=value',band)
  tab.locator('#webCameraStart').click()
  tab.wait_for_function("document.querySelector('#webCameraMotionStatus').textContent.includes('neutral')")
  start=tab.evaluate("()=>{window.pattern='outside';return window.painted}")
  tab.wait_for_function("n=>window.painted>=n+10",arg=start)
  observed=tab.evaluate('window.fixtureOnsets')
  assert (observed>0)==(expected=='parent'),(band,observed)
  before=tab.evaluate("()=>{window.pattern='inside';return fixtureOnsets}")
  tab.wait_for_function('n=>window.fixtureOnsets>n',arg=before)
  tab.locator('#webCameraStop').click()
  assert tab.evaluate("document.querySelector('#webCameraVideo').srcObject===null")
  print(width,height,band,'outside activations:',observed,'inside activation and stop passed',flush=True)
  tab.close()
 browser.close()
