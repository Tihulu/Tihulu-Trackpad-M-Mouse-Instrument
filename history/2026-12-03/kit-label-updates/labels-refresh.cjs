// node labels-refresh.cjs /path/to/checkout
const fs=require('node:fs'),path=require('node:path');
const dir=path.resolve(process.argv[2],'studio/scripts');
const harness=fs.readFileSync(path.join(dir,'test-remote-browser.cjs'),'utf8').split('test("permission denial')[0];
const setup=new Function('require','__dirname',harness+';return setup;')(require,dir);
const assert=require('node:assert/strict');
let cases=0;
for(let slot=0;slot<8;slot++){
  for(const custom of [false,true]){
    const a=setup("granted",{kind:"capabilities",version:7,touch:false,tilt:false,acceleration:false,rotation:false,airDrums:false,drums:1<<slot,piano:0,pedals:0},false,false,true);
    const button=a.elements.kitBoard.children[slot],original=button.textContent;
    const label=custom?"Kit "+slot:original;
    a.withheld();a.step(50);
    const q=a.socket.frames.at(-1);assert.equal(q.kind,"mappingLabels");
    a.socket.onmessage({data:JSON.stringify({kind:"mappingLabels",version:8,sequence:q.sequence,page:0,pages:1,total:1,rows:[[9+slot,Buffer.from(label).toString("base64url")]]})});
    a.ack();
    assert.equal(button.textContent,label);
    assert.ok(button.attributes["aria-label"].startsWith(label+" · "+label+" ("));
    a.elements.disconnect.emit("click");
    assert.equal(button.textContent,original);
    assert.ok(!button.attributes["aria-label"].includes(" · "+label+" ("));
    cases++;
  }
}
console.log({cases});
