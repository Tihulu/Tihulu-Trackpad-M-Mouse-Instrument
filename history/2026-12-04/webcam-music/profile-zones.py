"""Profile the RGB classifier alone, averaging over blocks to exceed browser clock resolution."""
import json, os
from pathlib import Path
from playwright.sync_api import sync_playwright
source=Path('studio/Sources/NoSpeakerMac/RemoteLoopbackPageServer.swift').read_text()
start=source.index('function webcamZones(handCount)')
end=source.index('function webcamSynth(tone)', start)
code=source[start:end]
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN'),args=['--no-sandbox'])
    tab=browser.new_page()
    rows=tab.evaluate('''code=>{
      const factory=new Function(code+";return webcamZones;")();
      const quiet=new Uint8Array(32*24*4);
      const scenes=[quiet];
      for(let k=0;k<8;k++){
        const frame=new Uint8Array(quiet);
        for(const [x,y] of [[3,2+k*2],[21,18-k*2]]) for(let j=0;j<3;j++)for(let i=0;i<4;i++){
          const index=4*((y+j)*32+x+i);frame[index]=195;frame[index+1]=160;frame[index+2]=83;
        }
        scenes.push(frame);
      }
      const result=[];
      for(const count of [1,2]){
        const track=factory(count);for(let i=0;i<8;i++)track(quiet,8);
        const frames=count===1?scenes.map(frame=>{const f=frame.slice();for(let i=0;i<32*24;i++)if(i%32>16)f.fill(0,i*4,i*4+4);return f;}):scenes;
        function visit(i){return track(frames[Math.floor(i/5)%frames.length],8).hands.filter(Boolean).length;}
        for(let i=0;i<1024;i++)visit(i);
        const values=[];let active=0;
        for(let k=0;k<128;k++){
          const start=performance.now();
          for(let n=0;n<128;n++)active+=visit(128*k+n);
          values.push((performance.now()-start)/128);
        }
        values.sort((a,b)=>a-b);
        if(active===0)throw Error('No tracked foreground');
        result.push({hands:count,frames:128*128,observed:active,median_ms:values[64],p95_block_mean_ms:values[121],max_block_mean_ms:values.at(-1)});
      }return result;
    }''',code)
    print(json.dumps(rows));browser.close()
