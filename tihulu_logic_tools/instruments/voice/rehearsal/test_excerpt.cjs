const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, 'Vocal-Excerpt.html'), 'utf8');
const excerpt = new Function(source.match(/<script>([\s\S]*?)<\/script>/)[1] + ';return excerpt')();
function wav(bits, channels, rate, frames) {
  const align = channels * bits / 8, bytes = frames * align;
  const w = Buffer.alloc(44 + bytes + bytes % 2);
  w.write('RIFF'); w.writeUInt32LE(w.length-8,4); w.write('WAVEfmt ',8);
  w.writeUInt32LE(16,16); w.writeUInt16LE(1,20); w.writeUInt16LE(channels,22);
  w.writeUInt32LE(rate,24); w.writeUInt32LE(rate*align,28); w.writeUInt16LE(align,32);
  w.writeUInt16LE(bits,34); w.write('data',36); w.writeUInt32LE(bytes,40);
  for (let i=0;i<bytes;i++) w[44+i]=i%251;
  return w;
}
for (const [bits,channels,rate] of [[16,1,48000],[24,2,44100],[24,1,8000],[32,2,96000]]) {
  test('sample identity '+[bits,channels,rate],async()=>{
    const w=wav(bits,channels,rate,rate+3), align=bits*channels/8;
    const take=await excerpt(new Blob([w]),1,30);
    const out=Buffer.from(await take.blob.arrayBuffer());
    assert.equal(take.frames,3); assert.equal(out.readUInt32LE(40),3*align);
    assert.deepEqual(out.subarray(44,44+3*align),w.subarray(44+rate*align,44+(rate+3)*align));
    assert.deepEqual(out.subarray(20,36),w.subarray(20,36));
    assert.equal(out.readUInt32LE(4),out.length-8);
  });
}
test('30-second limit and past-end start',async()=>{
  const w=new Blob([wav(16,1,8000,31*8000)]);
  assert.equal((await excerpt(w,0,30)).frames,240000);
  await assert.rejects(excerpt(w,0,30.001)); await assert.rejects(excerpt(w,31,1));
});
test('reject truncated input and floating-point format',async()=>{
  const w=wav(32,2,44100,50);
  await assert.rejects(excerpt(new Blob([w.subarray(0,-1)]),0,1));
  w.writeUInt16LE(3,20); await assert.rejects(excerpt(new Blob([w]),0,1));
});
