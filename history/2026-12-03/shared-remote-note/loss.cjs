// node loss.cjs /path/to/checkout
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const scripts = path.resolve(process.argv[2], "studio/scripts");
const fixture = fs.readFileSync(path.join(scripts, "test-remote-browser.cjs"), "utf8").split('\ntest("permission denial')[0];
function replay() {
  let passed = 0;
  for (const mode of ["chord","arp","seq"]) {
    for (const acknowledged of [false,true]) {
      for (const drop of ["network","explicit","hidden"]) {
        const a = setup("granted",fullManifest,false);
        const b = setup("granted",fullManifest,false);
        for (const [client,id] of [[a,mode],[b,"piano"]]) {
          client.elements.playMode.value=id;client.elements.playMode.emit("change");
          client.elements.pianoEnable.emit("click");
        }
        const touch={button:0,pointerId:6,preventDefault(){}};
        b.elements.piano0.emit("pointerdown",touch);b.step(25);b.ack();
        a.elements.phraseTempo.value="120";
        if (mode==="seq") a.elements.phraseStep0.value="0";
        if (mode==="arp") {
          a.elements.piano0.emit("pointerdown",touch);a.elements.piano0.emit("pointerup",touch);
        }
        if (mode==="chord") a.elements.chord0.emit("pointerdown",touch);
        else a.elements.phraseStart.emit("click");
        a.step(25);assert.equal(a.socket.frames.at(-1).mask,mode==="chord"?145:1);
        if(acknowledged)a.ack();
        const count=a.socket.frames.length;
        if(drop==="network")a.socket.onclose();
        if(drop==="explicit")a.elements.disconnect.emit("click");
        if(drop==="hidden"){a.document.hidden=true;a.document.emit("visibilitychange");}
        assert.ok(a.socket.closed);assert.equal(a.elements.phraseStart.disabled,true);
        a.elements.chord0.emit("pointerup",touch);a.elements.phraseStart.emit("click");
        for(let i=0;i<8;i++){a.step(65);b.step(65);b.ack();}
        assert.equal(a.socket.frames.length,count);
        assert.ok(b.socket.frames.every(f=>f.kind==="pianoKeys"&&f.mask===1));
        b.elements.piano0.emit("pointerup",touch);b.step(25);b.ack();
        assert.equal(b.socket.frames.at(-1).mask,0);passed++;
      }
    }
  }
  console.log(passed+"/18 source-loss cases kept the surviving hold and sent no stale frames");
}
vm.runInNewContext(fixture+"\n("+replay.toString()+")()",{require,__dirname:scripts,console});
