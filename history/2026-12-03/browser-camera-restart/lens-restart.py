"""CHROME_BIN=<binary> python3 lens531.py <checkout> <revision> parent|fixed"""
import os,subprocess,sys,tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
repo,rev,expected=sys.argv[1:]
src=subprocess.check_output(['git','-C',repo,'show',rev+':studio/Sources/NoSpeakerMac/RemoteLoopbackPageServer.swift'],text=True)
def section(key):
    return src.split('private static let '+key+' = #"""')[1].split('"""#')[0]
app=section('script').replace('"__REMOTE_ORIGIN__"','location.origin').replace('__REMOTE_SOCKET__','wss://fixture.invalid').replace('__GROUP_NEUTRAL__','disabled')
# Chromium virtual cameras do not advertise phone facingMode. Only the initial/direction
# default request is translated; an exact deviceId always reaches native getUserMedia.
bridge="""const media=navigator.mediaDevices, capture=media.getUserMedia.bind(media);
window.calls=[];window.streams=[];
media.getUserMedia=async opts=>{
  const id=opts.video.deviceId?.exact;
  window.calls.push({exact:Boolean(id),audio:opts.audio});
  const video={...opts.video};delete video.facingMode;
  const stream=await capture({...opts,video});window.streams.push(stream);return stream;
};"""
page=section('page').replace('<script src="/control.js" defer></script>','').replace('</body>','<script>'+bridge+'</script><script>'+app+'</script></body>')
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
    path=Path(tmp,'index.html');path.write_text(page)
    browser=pw.chromium.launch(executable_path=os.environ['CHROME_BIN'],args=['--no-sandbox','--disable-dev-shm-usage','--use-fake-device-for-media-stream=device-count=2','--use-fake-ui-for-media-stream'])
    for width,height in [(390,844),(768,1024),(1024,768)]:
        tab=browser.new_page(viewport={'width':width,'height':height})
        tab.goto(path.as_uri())
        tab.locator('#webCameraPanel > summary').click()
        def start():
            tab.locator('#webCameraStart').click()
            tab.wait_for_function("document.querySelector('#webCameraVideo').videoWidth>0 && document.querySelector('#webCameraStart').disabled")
            tab.wait_for_function("document.querySelector('#webCameraDevice').options.length>=3")
        def stop():
            tab.locator('#webCameraStop').click()
            assert tab.evaluate("streams.at(-1).getTracks().every(t=>t.readyState==='ended')")
        start();stop()
        select=tab.locator('#webCameraDevice')
        select.select_option(index=2)
        chosen=select.input_value()
        start();assert tab.evaluate("streams.at(-1).getVideoTracks()[0].getSettings().deviceId") == chosen
        stop();start()
        same=tab.evaluate("streams.at(-1).getVideoTracks()[0].getSettings().deviceId")==chosen
        exact=tab.evaluate("calls.at(-1).exact")
        assert same==exact==(expected=='fixed')
        stop()
        assert tab.evaluate("calls.length===3 && calls.every(c=>c.audio===false) && streams.every(s=>s.getAudioTracks().length===0)")
        print(width,height,'same lens on restart:',same,'three stopped tracks, zero audio tracks',flush=True)
        tab.close()
    browser.close()
