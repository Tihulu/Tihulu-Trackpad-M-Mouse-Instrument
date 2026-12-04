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
test('reject truncated input and unknown format',async()=>{
  const w=wav(32,2,44100,50);
  await assert.rejects(excerpt(new Blob([w.subarray(0,-1)]),0,1));
  w.writeUInt16LE(7,20); await assert.rejects(excerpt(new Blob([w]),0,1));
});
test('a complete final unpadded mono PCM24 payload exports every sample and a RIFF pad', async () => {
  const padded = wav(24, 1, 44100, 44101);
  const input = padded.subarray(0, -1);
  input.writeUInt32LE(input.length - 8, 4);
  const take = await excerpt(new Blob([input]), 0, 30);
  const output = Buffer.from(await take.blob.arrayBuffer());
  assert.equal(take.frames, 44101);
  assert.equal(output.readUInt32LE(40), 44101 * 3);
  assert.deepEqual(output.subarray(44, -1), input.subarray(44));
  assert.equal(output.at(-1), 0);
  assert.equal(output.length, input.length + 1);
  assert.equal(output.readUInt32LE(4), output.length - 8);
});

test('missing interior padding and incomplete terminal audio remain invalid', async () => {
  const padded = wav(24, 1, 8000, 3);
  const missingPad = padded.subarray(0, -1);
  const interior = Buffer.concat([missingPad, Buffer.from('JUNK\0\0\0\0')]);
  interior.writeUInt32LE(interior.length - 8, 4);
  await assert.rejects(excerpt(new Blob([interior]), 0, 1));

  const partial = missingPad.subarray(0, -1);
  partial.writeUInt32LE(partial.length - 8, 4);
  await assert.rejects(excerpt(new Blob([partial]), 0, 1));
  partial.writeUInt32LE(partial.length - 44, 40);
  await assert.rejects(excerpt(new Blob([partial]), 0, 1));
});

function floatWav(values, channels=1) {
  const w = wav(32,channels,8000,values.length/channels);
  w.writeUInt16LE(3,20);
  values.forEach((value,i)=>w.writeFloatLE(value,44+4*i));
  return new Blob([w]);
}
test('float stereo preserves scale, order and both full-scale endpoints', async()=>{
  const take = await excerpt(floatWav([-1,1,-0.5,0.5,0,1/8388608],2),0,1);
  const out = Buffer.from(await take.blob.arrayBuffer());
  assert.deepEqual([20,22,32,34].map(i=>out.readUInt16LE(i)),[1,2,6,24]);
  assert.equal(out.readUInt32LE(28),48000);
  assert.deepEqual(Array.from({length:6},(_,i)=>out.readIntLE(44+3*i,3)),[-8388608,8388607,-4194304,4194304,0,1]);
});
test('float selection ignores overload outside cut and pads odd data',async()=>{
  const take = await excerpt(floatWav([2,0.25,NaN]),1/8000,1/8000);
  const out = Buffer.from(await take.blob.arrayBuffer());
  assert.equal(out.length,48); assert.equal(out.readUInt32LE(40),3);
  assert.equal(out.readIntLE(44,3),2097152); assert.equal(out[47],0);
});
test('float validation reports overload and invalid samples',async()=>{
  for (const value of [-1.25,1.25]) await assert.rejects(excerpt(floatWav([value]),0,1),/full scale/);
  for (const value of [Infinity,-Infinity,NaN]) await assert.rejects(excerpt(floatWav([value]),0,1),/Non-finite/);
});
test('float conversion crosses read boundaries and can cancel',async()=>{
  const values = Array(65539).fill(0.25);
  values[65536] = -0.5;
  const input = floatWav(values);
  const out = Buffer.from(await (await excerpt(input,0,10)).blob.arrayBuffer());
  assert.equal(out.readIntLE(44+65536*3,3),-4194304);
  let current=0; await assert.rejects(excerpt(input,0,10,()=>++current<2),/Selection changed/);
});
const cueValue = new Function(source.match(/<script>([\s\S]*?)<\/script>/)[1] + ';return cueValue')();
test('cue points match manual millisecond precision', ()=>{
  assert.equal(cueValue(1.2346,40,0,false),1.235);
  assert.equal(cueValue(1.7376,40,1.235,true),0.503);
});
test('end cue accepts 30 seconds and rejects empty, reversed and overlong cuts', ()=>{
  assert.equal(cueValue(32,40,2,true),30);
  for (const pos of [32.001,2,1.999]) assert.throws(()=>cueValue(pos,40,2,true));
});
test('start cue rejects missing metadata and end-of-file', ()=>{
  for (const pos of [NaN,-1,4,4.01]) assert.throws(()=>cueValue(pos,4,0,false));
  assert.throws(()=>cueValue(1,Infinity,0,false));
  assert.throws(()=>cueValue(1.0004,1.0004,0,false));
});

const recuedStart = new Function(source.match(/<script>([\s\S]*?)<\/script>/)[1] + ';return recuedStart')();
test('refining the start keeps an explicitly marked end', ()=>{
  assert.deepEqual(recuedStart(0.75,3.7,1.5),{start:0.75,length:0.75});
  assert.deepEqual(recuedStart(0.25,3.7,1.5),{start:0.25,length:1.25});
});
test('refining a marked range rejects crossing, zero duration or exceeding 30 seconds', ()=>{
  for (const point of [32.001,32,1.999]) assert.throws(()=>recuedStart(point,40,32));
  assert.deepEqual(recuedStart(2,40,32),{start:2,length:30});
});
test('a start cue with no explicit end leaves the manual length alone', ()=>{
  assert.deepEqual(recuedStart(0.75,3.7,null),{start:0.75,length:null});
});

test('adjacent 44.1 kHz cues join sample-for-sample, including half-frame ties', async()=>{
  const rate = 44100, input = wav(24,2,rate,rate);
  const audio = new Blob([input]);
  async function cut(startMs, endMs) {
    const start = cueValue(startMs / 1000,1,0,false);
    const length = cueValue(endMs / 1000,1,start,true);
    const take = await excerpt(audio,start,length);
    return Buffer.from(await take.blob.arrayBuffer()).subarray(44);
  }
  for (const [a,b,c] of [[5,10,15],[5,35,40],[3,15,27],[39,145,151]]) {
    const joined = Buffer.concat([await cut(a,b),await cut(b,c)]);
    const expected = input.subarray(44+Math.round(a*rate/1000)*6,44+Math.round(c*rate/1000)*6);
    assert.deepEqual(joined,expected);
    assert.deepEqual(await cut(a,c),expected);
  }
});

function extensibleWav(classic, mask) {
  const format = Buffer.alloc(40);
  classic.copy(format, 0, 20, 36);
  format.writeUInt16LE(0xfffe);
  format.writeUInt16LE(22, 16);
  format.writeUInt16LE(classic.readUInt16LE(34), 18);
  format.writeUInt32LE(mask, 20);
  Buffer.from('0000000000001000800000aa00389b71', 'hex').copy(format, 24);
  format.writeUInt32LE(classic.readUInt16LE(20), 24);
  const bytes = Buffer.concat([classic.subarray(0, 20), format, classic.subarray(36)]);
  bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.writeUInt32LE(format.length, 16);
  return bytes;
}

test('extensible PCM cuts match classic WAVs across supported depths and layouts', async () => {
  for (const [bits, channels, mask] of [[16,1,0],[24,1,4],[32,2,3],[24,2,0]]) {
    const input = wav(bits, channels, 44100, 256);
    const expected = await excerpt(new Blob([input]), 0.001, 0.004);
    const actual = await excerpt(new Blob([extensibleWav(input, mask)]), 0.001, 0.004);
    assert.deepEqual(Buffer.from(await actual.blob.arrayBuffer()), Buffer.from(await expected.blob.arrayBuffer()));
  }
});

test('extensible float uses the shared PCM24 conversion and overload checks', async () => {
  const legacy = await floatWav([-1,1,-0.5,0.5,0,1.25],2).arrayBuffer();
  const extended = new Blob([extensibleWav(Buffer.from(legacy), 3)]);
  const expected = await excerpt(new Blob([legacy]), 0, 2/8000);
  const actual = await excerpt(extended, 0, 2/8000);
  assert.deepEqual(Buffer.from(await actual.blob.arrayBuffer()), Buffer.from(await expected.blob.arrayBuffer()));
  await assert.rejects(excerpt(extended, 0, 1), /full scale/);
});

test('extensible WAV rejects inconsistent extension, layout and subtype metadata', async () => {
  for (const [offset, value] of [[36,21],[38,20],[40,4],[44,6],[59,0]]) {
    const bytes = extensibleWav(wav(24,2,48000,20), 3);
    bytes[offset] = value;
    await assert.rejects(excerpt(new Blob([bytes]), 0, 1));
  }
});

test('a 30-second EOF cue uses source frames even when the browser rounds its duration', async () => {
  const rate = 44100, start = 0.005, first = 221;
  const frames = first + 30 * rate;
  const reportedDuration = 30.005;
  const info = {frames, rate};
  const length = cueValue(reportedDuration, reportedDuration, start, true, info);
  assert.equal(length, 30);
  assert.deepEqual(recuedStart(start, reportedDuration, reportedDuration, info), {start, length});
  const take = await excerpt(new Blob([wav(16, 1, rate, frames)]), start, length);
  assert.equal(take.firstFrame, first);
  assert.equal(take.frames, 30 * rate);
  assert.equal(take.nextTime, null);
});

test('one frame past the 30-second EOF cue is rejected, including when refining the start', () => {
  const reportedDuration = 30.005;
  const info = {frames:1323222, rate:44100};
  assert.throws(() => cueValue(reportedDuration, reportedDuration, 0.005, true, info), /30/);
  assert.throws(() => recuedStart(0.005, reportedDuration, reportedDuration, info), /30/);
});

test('marking the end of the source includes the last vocal frames', async () => {
  const rate = 48000;
  const frames = rate + 12;
  const duration = frames / rate;
  const length = cueValue(duration, duration, 0, true);
  const input = wav(24, 1, rate, frames);
  const take = await excerpt(new Blob([input]), 0, length);
  assert.equal(take.endFrame, frames);
  assert.equal(take.nextTime, null);
  const result = Buffer.from(await take.blob.arrayBuffer());
  assert.deepEqual(result.subarray(44), input.subarray(44));
});

function pcm24In32(values, channels) {
  const classic = wav(32, channels, 48000, values.length / channels);
  values.forEach((value, i) => classic.writeInt32LE(value * 256, 44 + 4 * i));
  const input = extensibleWav(classic, channels === 1 ? 4 : 3);
  input.writeUInt16LE(24, 38);
  return input;
}

test('24 valid bits in a 32-bit PCM container export exact packed samples in channel order', async () => {
  const values = [-8388608, 8388607, -1, 0, 1, -32769];
  for (const channels of [1, 2]) {
    const input = pcm24In32(values, channels);
    const take = await excerpt(new Blob([input]), 0, 1);
    const output = Buffer.from(await take.blob.arrayBuffer());
    const expected = wav(24, channels, 48000, values.length / channels);
    values.forEach((value, i) => expected.writeIntLE(value, 44 + 3 * i, 3));
    assert.deepEqual(output, expected);
    assert.equal(take.bits, 24);
  }
});

test('24-in-32 packing checks only selected samples and rejects mislabeled float data', async () => {
  const input = pcm24In32([1, 2, 3], 1);
  input[68] = 0xff; // Nonzero low-order padding in the first sample.
  await assert.rejects(excerpt(new Blob([input]), 0, 1), /padding/);
  const take = await excerpt(new Blob([input]), 1 / 48000, 1 / 48000);
  const output = Buffer.from(await take.blob.arrayBuffer());
  assert.equal(output.readUInt32LE(40), 3);
  assert.deepEqual([...output.subarray(44)], [2, 0, 0, 0]);
  input.writeUInt32LE(3, 44); // IEEE float subtype never has integer padding.
  await assert.rejects(excerpt(new Blob([input]), 1 / 48000, 1 / 48000));
});
