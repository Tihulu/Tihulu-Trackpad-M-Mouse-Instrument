import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pairingLink,readPairingCode,drawPairingQR,decodeQRImage,PUBLIC_POCKET_URL} from '../../docs/mobile-studio/pairing-qr.js';
import {deflateSync} from '../../docs/mobile-studio/vendor/fflate-0.8.2.mjs';

const sdp = [
  'v=0','o=- 5971466298614095237 2 IN IP4 127.0.0.1','s=-','t=0 0',
  'a=group:BUNDLE 0','a=extmap-allow-mixed','a=msid-semantic: WMS',
  'm=application 49815 UDP/DTLS/SCTP webrtc-datachannel','c=IN IP4 192.168.1.42',
  'a=candidate:2251023251 1 udp 2122260223 192.168.1.42 49815 typ host generation 0 network-id 1',
  'a=candidate:3064297824 1 udp 2122194687 2001:db8:0:1::42 49816 typ host generation 0 network-id 2',
  'a=ice-ufrag:HuRm','a=ice-pwd:R5FuPiSjY6r8ip78oiIU8Hlj',
  'a=ice-options:trickle','a=fingerprint:sha-256 '+Array.from({length:32},(_,i)=>(i*7).toString(16).padStart(2,'0').toUpperCase()).join(':'),
  'a=setup:actpass','a=mid:0','a=sctp-port:5000','a=max-message-size:262144','',
].join('\r\n');
const code = (role='O',payload=sdp) => `TM1.${role}.0123456789abcdef01234567.${Buffer.from(payload).toString('base64url')}`;

// Rasterize the exact canvas drawing commands into real pixels. The decoder is
// the bundled jsQR implementation, so this checks QR geometry and data together.
class RasterCanvas {
  constructor(){this.w=0;this.h=0;this.data=new Uint8ClampedArray();}
  set width(value){this.w=value;this.resize();} get width(){return this.w;}
  set height(value){this.h=value;this.resize();} get height(){return this.h;}
  resize(){this.data=new Uint8ClampedArray(this.w*this.h*4);}
  getContext() {
    const canvas=this;
    return {fillStyle:'#000000',fillRect(x,y,w,h){
      const shade=this.fillStyle==='#ffffff'?255:0;
      for(let row=y;row<y+h;row++)for(let col=x;col<x+w;col++){
        const i=(row*canvas.width+col)*4;
        canvas.data[i]=canvas.data[i+1]=canvas.data[i+2]=shade;canvas.data[i+3]=255;
      }
    }};
  }
}

test('invite and reply survive compact link, actual QR pixels and bundled decoder',async()=>{
  for(const role of ['O','A']) {
    const original=code(role),link=await pairingLink(original),canvas=new RasterCanvas();
    assert.ok(link.startsWith(PUBLIC_POCKET_URL+'#pair=TQ1.'));
    assert.ok(link.length<original.length,'Compression keeps the shared URL smaller than the manual signal.');
    const rendered=await drawPairingQR(canvas,link);
    assert.equal(rendered.errorCorrection,'M');assert.ok(rendered.version<30);
    assert.equal(await decodeQRImage(canvas),link);
    assert.equal(await readPairingCode(await decodeQRImage(canvas)),original);
    const firstPixel=Array.from(canvas.data.slice(0,4));
    assert.deepEqual(firstPixel,[255,255,255,255],'Quiet zone is opaque white.');
  }
});

test('manual signals, compact signals, URL fragments and QR URLs remain compatible',async()=>{
  const original=code(),link=await pairingLink(original);
  const fragment=new URL(link).hash,compact=new URLSearchParams(fragment.slice(1)).get('pair');
  for(const input of [original,'  '+original+'\n',compact,fragment,link]) {
    assert.equal(await readPairingCode(input),original);
  }
});

test('phone links never retain localhost, a native scheme, credentials, query or old fragment',async()=>{
  for(const local of ['http://localhost:8000/mobile-studio/','https://127.0.0.1/mobile-studio/',
    'https://[::1]/mobile-studio/','https://test.localhost/mobile-studio/','tihulu-studio://pocket/mobile-studio/',
    'file:///Applications/Pocket/mobile-studio/index.html']) {
    assert.ok((await pairingLink(code(),local)).startsWith(PUBLIC_POCKET_URL+'#pair='));
  }
  const shared=new URL(await pairingLink(code(),'https://user:pass@studio.example/mobile-studio/index.html?track=2#old'));
  assert.equal(shared.origin,'https://studio.example');assert.equal(shared.username,'');
  assert.equal(shared.password,'');assert.equal(shared.search,'');assert.ok(shared.hash.startsWith('#pair=TQ1.'));
});

test('malformed, ambiguous, non-SDP and oversized input is rejected before use',async()=>{
  const link=await pairingLink(code());
  for(const invalid of [null,{},'','javascript:alert(1)','https://example.test/?pair='+code(),
    code().replace('TM1.O','TM2.O'),code().replace('TM1.O','TM1.X'),code().replace('0123456789abcdef01234567','short'),
    code('O','<html>not an SDP</html>'),code('O','v=0\r\n\0'),code('O','v=0\r\n'+'a'.repeat(16384)),
    'TQ1.9999999999.AA','TQ1.0.AA','TQ1.20.AAAA','TQ1.30.**','x'.repeat(26000),
    link+'&pair='+code(),code()+'.extra']) {
    await assert.rejects(readPairingCode(invalid),/invalid-code/);
  }
});

test('declared expansion length must match and decompression cannot grow the fixed output buffer',async()=>{
  const original=code(),link=await pairingLink(original),compact=new URLSearchParams(new URL(link).hash.slice(1)).get('pair');
  const pieces=compact.split('.');
  for(const length of [Number(pieces[1])-1,Number(pieces[1])+1,23067]) {
    await assert.rejects(readPairingCode(`TQ1.${length}.${pieces[2]}`),/invalid-code/);
  }
  const bomb=deflateSync(Buffer.from(original+'x'.repeat(1_000_000)));
  await assert.rejects(readPairingCode(`TQ1.${original.length}.${Buffer.from(bomb).toString('base64url')}`),/invalid-code/);
  await assert.rejects(readPairingCode(compact.slice(0,-8)),/invalid-code/);
});

test('capacity errors and unrecognizable images provide explicit fallbacks',async()=>{
  await assert.rejects(drawPairingQR(new RasterCanvas(),'x'.repeat(2332)),/qr-too-large/);
  await assert.rejects(drawPairingQR({},'small'),/qr-unavailable/);
  const blank=new Uint8ClampedArray(128*128*4).fill(255);
  assert.equal(await decodeQRImage({data:blank,width:128,height:128}),null);
  await assert.rejects(decodeQRImage({data:blank,width:0,height:128}),/qr-image-invalid/);
});
