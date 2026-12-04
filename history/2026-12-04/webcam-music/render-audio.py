"""Offline and live Chromium audio checks, reading the exact shipped player from a checkout."""
from pathlib import Path
import json
import os
import tempfile
from playwright.sync_api import sync_playwright
source = Path("studio/Sources/NoSpeakerMac/RemoteLoopbackPageServer.swift").read_text()
page = source.split('private static let page = #"""')[1].split('"""#')[0]
script = source.split('private static let script = #"""')[1].split('"""#')[0]
def local_page():
    return page.replace('<body><h1>Tihulu Instrument Remote</h1>', '<body class="localWebcam"><h1>Tihulu Instrument</h1>').replace('<script src="/control.js" defer></script>','<script>'+script.replace('__WEBCAM_STANDALONE__','yes')+'</script>')
def play():
    with tempfile.TemporaryDirectory() as work, sync_playwright() as pw:
        file = Path(work)/"player.html"
        file.write_text(local_page())
        browser=pw.chromium.launch(executable_path=os.environ.get("CHROME_BIN"),args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
        tab=browser.new_page(viewport={"width":768,"height":1024})
        tab.add_init_script('''(() => {
          window.requests = 0; window.rects = [];
          const canvas = document.createElement('canvas');
          canvas.width = 320; canvas.height = 240; const ctx=canvas.getContext('2d');
          const draw=()=>{ctx.fillStyle='rgb(18,18,18)';ctx.fillRect(0,0,320,240);ctx.fillStyle='rgb(220,162,100)';for (const rect of window.rects) ctx.fillRect(...rect);};
          window.drawSource=draw;
          Object.defineProperty(navigator,'mediaDevices',{value:{
            getUserMedia:async()=>{window.requests++;draw();const stream=canvas.captureStream(25);window.sourceStream=stream;window.drawTimer=setInterval(draw,35);return stream;},
            enumerateDevices:async()=>[]
          }});
          const connect=AudioNode.prototype.connect;
          AudioNode.prototype.connect=function(node,...rest){
            if (node instanceof AudioDestinationNode) {
              window.analysis=this.context.createAnalyser();window.analysis.fftSize=2048;
              connect.call(this,window.analysis);
            }
            return connect.call(this,node,...rest);
          };
          window.power=()=>{const v=new Float32Array(window.analysis.fftSize);window.analysis.getFloatTimeDomainData(v);return Math.sqrt(v.reduce((sum,n)=>sum+n*n,0)/v.length);};
        })()''')
        tab.on("pageerror",lambda e: print("Page error",e))
        tab.goto(file.as_uri())
        assert tab.locator("#wmRole").input_value()=="synth" and tab.evaluate("window.requests")==0
        tab.locator("#wmHands").select_option("2")
        tab.locator("#webCameraStart").click()
        def status(text):
            try: tab.wait_for_function("s=>document.querySelector('#wmStatus').textContent.includes(s)",arg=text,timeout=6000)
            except Exception:
                print(tab.locator("#wmStatus").inner_text(),tab.locator("#webCameraStatus").inner_text(),tab.evaluate("window.requests"))
                raise
        def put(rects):
            tab.evaluate("a=>{window.rects=a;window.drawSource()}",rects)
        status("Ready ·")
        put([[40,150,30,30],[235,45,30,30]]);status("2/2");tab.wait_for_function("window.power()>.003")
        live_duo=tab.evaluate("power()")
        put([[235,45,30,30]]);status("1/2");tab.wait_for_function("window.power()>.003")
        remaining=tab.evaluate("power()")
        put([]);status("Ready ·");tab.wait_for_function("window.power()<.00001")
        quiet=tab.evaluate("power()")
        tab.locator("#webCameraStop").click()
        assert tab.evaluate("window.sourceStream.getTracks().every(t=>t.readyState==='ended')")
        print("Real Web Audio and HTMLVideoElement, generated foregrounds", json.dumps(dict(two=live_duo,one=remaining,released=quiet,requests=tab.evaluate("window.requests"))))
        result=tab.evaluate('''async () => {
          const code = [...document.scripts].map(x=>x.textContent).find(x=>x.includes('function webcamSynth(tone)'));
          const start=code.indexOf('function webcamSynth(tone)'),end=code.indexOf('  const wm =',start);
          const synthFactory=new Function(code.substring(start,end)+';return webcamSynth;')();
          const reports=[];
          for (const [tone,wheel,expected] of [['flute',false,440],['bass',false,220],['lead',false,440],['flute',true,493.88]]) {
            const rate=48000, ac=new OfflineAudioContext(1,rate*0.55,rate);
            const saved=window.AudioContext; window.AudioContext=function(){return ac;};
            let synth;try {synth=synthFactory(tone);}finally{window.AudioContext=saved;}
            if(wheel){synth.midi([0x92,69,100]);synth.midi([0xe2,127,127]);}
            else synth.on('hand0',69,0.8);
            const interrupted=ac.suspend(0.275);
            const render=ac.startRendering();await interrupted;
            if(wheel) synth.midi([0x82,69,0]);else synth.off('hand0');
            await ac.resume();const buffer=(await render).getChannelData(0);
            const segment=buffer.slice(rate*.08,rate*.23);
            const crossings=[];for(let i=1;i<segment.length;i++) if(segment[i-1]<=0&&segment[i]>0) crossings.push(i);
            const hz=(crossings.length-1)*rate/(crossings.at(-1)-crossings[0]);
            const rms=a=>Math.sqrt(a.reduce((sum,n)=>sum+n*n,0)/a.length);
            const active=rms(segment),quiet=rms(buffer.slice(rate*.45));
            if(Math.abs(hz-expected)>2||active<.003||quiet>.00001) throw Error(JSON.stringify({tone,hz,active,quiet}));
            reports.push({tone,wheel,hz,active,quiet});
          }
          return reports;
        }''')
        print("Offline 48 kHz RMS and frequency",json.dumps(result))
        browser.close()
if __name__ == "__main__":
    play()
