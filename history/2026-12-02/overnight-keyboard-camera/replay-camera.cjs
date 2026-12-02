const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { execFileSync } = require("node:child_process");
const root = path.resolve(process.argv[2] || ".");
const parent = "460b5a499d35c4ff6d6ef05be88c17d53d6996da";
const candidate = "1a46196112aa71b3b734e36dcd2f3035fc5640d1";
assert.equal(execFileSync("git", ["rev-parse", "HEAD"], {cwd:root, encoding:"utf8"}).trim(), candidate);
const rel = "studio/Sources/NoSpeakerMac/RemoteLoopbackPageServer.swift";
const harness = fs.readFileSync(path.join(root, "studio/scripts/test-remote-browser.cjs"), "utf8");
const setup = harness.slice(harness.indexOf("const fullManifest"), harness.indexOf('test("permission denial'));
const camera = harness.slice(harness.indexOf("function mockCamera()"), harness.indexOf('test("unpaired browser'));

function makeHost(source, counts) {
    const app = source.split('private static let script = #"""')[1].split('"""#')[0]
        .replaceAll("__REMOTE_ORIGIN__", "https://local.test").replaceAll("__REMOTE_SOCKET__", "wss://local.test");
    const prelude = `
      const nativeFrom = Array.from, nativeMap = Array.prototype.map, originalFloat = Float64Array;
      Array.from = function(input, ...rest) {
        if(input.length === 192) counts.luminance++;
        return nativeFrom.call(this, input, ...rest);
      };
      Array.prototype.map = function(...args) {
        if(this.length === 192) counts.differences++;
        return nativeMap.apply(this, args);
      };
      globalThis.Float64Array = new Proxy(originalFloat, {
        construct(target, args) {
          if(args[0] === 192) counts.buffers++;
          return Reflect.construct(target, args);
        }
      });
    `;
    const instrumentedVM = { runInNewContext(code, globals) {
        return vm.runInNewContext(prelude + code, { ...globals, counts });
    }};
    const host = { script: app, vm: instrumentedVM, Uint8Array, JSON };
    vm.runInNewContext(setup + camera + "\n globalThis.create = () => { const c=mockCamera(); return setup('granted',fullManifest,true,true,false,new Map(),false,{getUserMedia:async()=>c.stream}); }", host);
    return host.create();
}

async function replay(source) {
    const counts = { luminance: 0, differences: 0, buffers: 0 };
    const frames = [];
    for (const light of [false, true]) {
        const a = makeHost(source, counts), e = a.elements;
        e.playMode.value="camera"; e.playMode.emit("change");
        e.webCameraLight.checked=light;
        e.webCameraExtra1.value="1"; e.webCameraExtraMetric1.value="x";
        e.webCameraExtra2.value="2"; e.webCameraExtraMetric2.value="y";
        await e.webCameraStart.emit("click");
        for (let frame=0; frame<256; frame++) {
            const bytes=new Uint8Array(768);
            for(let i=0;i<192;i++){
                const bright = frame%13<8 && ((i%16+frame)%11)<4 && ((Math.floor(i/16)+frame)%9)<4;
                bytes[i*4]=bright?255:24; bytes[i*4+1]=bright?123:16; bytes[i*4+2]=bright?228:31; bytes[i*4+3]=255;
            }
            const before=a.socket.frames.length;
            a.step(20); a.video(bytes,frame+1,{width:640,height:480});
            if(a.socket.frames.length>before) a.ack(4);
        }
        e.webCameraStop.emit("click");
        assert.equal(a.socket.closed,undefined);
        const control=a.socket.frames.filter(f=>f.kind==="pedalboard");
        assert(control.some(f=>f.mask===7) && control.some(f=>f.mask===0));
        frames.push(control);
    }
    return { counts, frames };
}
(async()=>{
    const before = await replay(execFileSync("git",["show",parent+":"+rel],{cwd:root,encoding:"utf8"}));
    const after = await replay(fs.readFileSync(path.join(root,rel),"utf8"));
    assert.deepEqual(JSON.parse(JSON.stringify(after.frames)),JSON.parse(JSON.stringify(before.frames)));
    const sha=crypto.createHash("sha256").update(JSON.stringify(after.frames)).digest("hex");
    console.log(JSON.stringify({scenes:2,inputFrames:512,before:before.counts,after:after.counts,wireFrames:after.frames.flat().length,sha}));
})().catch(err=>{console.error(err);process.exitCode=1;});
