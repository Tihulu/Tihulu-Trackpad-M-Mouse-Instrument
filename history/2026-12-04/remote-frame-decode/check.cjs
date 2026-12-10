// Run from the product root using Node.
const fs=require('node:fs');
const read=n=>fs.readFileSync('studio/Sources/NoSpeakerCore/'+n+'.swift','utf8');
const results=((r,b)=>[r.includes('guard let frame = decode(), peer.accept'),b.includes('lazy var frame = try? RemoteTouchFrame.read(bytes)')&&b.includes('decode: { frame }'),!b.includes('let frame = try? RemoteTouchFrame.read(bytes)')])(read('PhysicalPatchRuntime'),read('RemoteHostBridge'));
console.log(results);
if(results.includes(false)) process.exitCode=1;
