// Run with node world-release.cjs /path/to/checkout/studio/logic/Tihulu-World-Live.js
const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const script=fs.readFileSync(process.argv[2],"utf8");
const out=[];
class Event {send(){out.push({...this,type:this.constructor.name})}}
class NoteOn extends Event {} class NoteOff extends Event {}
class PitchBend extends Event {} class ControlChange extends Event {}
const host={NoteOn,NoteOff,PitchBend,ControlChange,Trace(){}};
vm.runInNewContext(script,host);
const send=(T,fields)=>host.HandleMIDI(Object.assign(new T(),fields));
let cases=0,matched=0;
for(let pivot=2;pivot<=16;pivot++){
  for(const direction of [1,-1]){
    for(const mode of ["release","zeroVelocity","reset"]){
      out.length=0;
      const attacks=new Map();
      for(let i=0;i<15;i++){
        const channel=2+(pivot-2+i)%15;
        send(PitchBend,{channel,value:direction*(channel*341)});
        send(NoteOn,{channel,pitch:60,velocity:85});
        assert.equal(out.at(-1).type,"NoteOn");
        attacks.set(channel,out.at(-1).pitch);
      }
      send(ControlChange,{channel:1,number:64,value:93});
      send(PitchBend,{channel:1,value:direction*4095});
      send(ControlChange,{channel:1,number:1,value:71});
      const start=out.length;
      for(let i=0;i<15;i++){
        const channel=2+(pivot-2+14-i)%15;
        if(mode==="reset"&&i%2===0)continue;
        send(mode==="zeroVelocity"?NoteOn:NoteOff,{channel,pitch:60,velocity:mode==="zeroVelocity"?0:33});
      }
      host.Reset();
      const releases=out.slice(start).filter(x=>x.type==="NoteOff"||(x.type==="NoteOn"&&x.velocity===0));
      assert.equal(releases.length,15);
      for(const {channel,pitch} of releases){assert.equal(pitch,attacks.get(channel));assert.ok(attacks.delete(channel));}
      const count=out.length;host.Reset();assert.equal(out.length,count);
      matched+=15;cases++;
    }
  }
}
console.log({cases,matched});
