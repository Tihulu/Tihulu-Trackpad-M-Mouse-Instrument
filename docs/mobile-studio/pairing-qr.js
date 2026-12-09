// SPDX-License-Identifier: AGPL-3.0-or-later
// Local QR transport for the existing one-to-one MIDI handshake. A URL hash
// carries the signal; neither the QR libraries nor a signaling service receives it.
export const PUBLIC_POCKET_URL = 'https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/mobile-studio/';
const MAX_SDP = 16384;
const MAX_CODE = Math.ceil(MAX_SDP * 1.4 + 128);
const MAX_TEXT = MAX_CODE + 2048;
const QR_MAX_BYTES = 2331; // Version 40, byte mode, medium error correction.
const invalid = () => new Error('invalid-code');

let compression, qrEncoder, qrDecoder;
const loadCompression = () => compression ??= import('./vendor/fflate-0.8.2.mjs');
const loadEncoder = () => qrEncoder ??= import('./vendor/qrcode-2.0.4.mjs').then(module => module.default);
const loadDecoder = () => qrDecoder ??= import('./vendor/jsqr-1.4.0.mjs').then(module => module.default);

function fromBase64(value) {
  if (!value || !/^[A-Za-z0-9_-]+$/.test(value) || value.length % 4 === 1) throw invalid();
  try { return Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')), ch => ch.charCodeAt(0)); }
  catch { throw invalid(); }
}
function toBase64(bytes) {
  let value = '';
  for (const byte of bytes) value += String.fromCharCode(byte);
  return btoa(value).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}

// The peer performs full SDP/media/candidate and current-session validation.
// Reject malformed and oversized signals here before displaying or expanding them.
function manualCode(value) {
  if (typeof value !== 'string' || value.length > MAX_CODE) throw invalid();
  const match = /^(TM1\.[OA]\.[a-f0-9]{24})\.([A-Za-z0-9_-]+)$/.exec(value);
  if (!match) throw invalid();
  const sdp = fromBase64(match[2]);
  if (sdp.length > MAX_SDP || sdp.length < 5 || sdp[0] !== 118 || sdp[1] !== 61 || sdp[2] !== 48 ||
      (sdp[3] !== 10 && !(sdp[3] === 13 && sdp[4] === 10)) ||
      sdp.some(byte => byte !== 9 && byte !== 10 && byte !== 13 && (byte < 32 || byte > 126))) throw invalid();
  return value;
}

function pocketURL(baseUrl) {
  try {
    const url = new URL(baseUrl ?? globalThis.location?.href ?? PUBLIC_POCKET_URL);
    const local = /^(localhost|.*\.localhost|127(?:\.\d+){3}|\[::1\]|0\.0\.0\.0)$/i.test(url.hostname);
    if (url.protocol !== 'https:' || local || !/\/mobile-studio\/(?:index\.html)?$/.test(url.pathname)) return PUBLIC_POCKET_URL;
    url.hash = ''; url.search = ''; url.username = ''; url.password = '';
    return url.href;
  } catch { return PUBLIC_POCKET_URL; }
}

/** Create a camera-app-readable Pocket link for an existing invite or reply. */
export async function pairingLink(code, baseUrl) {
  code = manualCode(typeof code === 'string' ? code.trim() : code);
  const {deflateSync} = await loadCompression();
  // Compress the SDP itself. Compressing its manual-code base64 representation
  // wastes QR capacity and made ordinary phone-sized replies needlessly dense.
  const parts = code.split('.');
  const header = parts.slice(0,3).join('.') + '.';
  const sdp = fromBase64(parts[3]);
  const bytes = new Uint8Array(header.length + sdp.length);
  bytes.set(Uint8Array.from(header,ch=>ch.charCodeAt(0)));
  bytes.set(sdp,header.length);
  const compact = 'TQ1.' + bytes.length + '.' + toBase64(deflateSync(bytes,{level:9}));
  return pocketURL(baseUrl) + '#pair=' + compact;
}

/** Read a manual code, compact signal, QR URL, or the current #pair= fragment. */
export async function readPairingCode(text) {
  if (typeof text !== 'string' || text.length > MAX_TEXT) throw invalid();
  let value = text.trim();
  if (/^https?:\/\//i.test(value) || value.startsWith('#')) {
    let hash;
    try { hash = value.startsWith('#') ? value.slice(1) : new URL(value).hash.slice(1); }
    catch { throw invalid(); }
    const params = new URLSearchParams(hash);
    if (params.getAll('pair').length !== 1) throw invalid();
    value = params.get('pair');
  }
  if (value.startsWith('TM1.')) return manualCode(value);
  const match = /^TQ1\.([1-9][0-9]{0,4})\.([A-Za-z0-9_-]+)$/.exec(value);
  if (!match) throw invalid();
  const length = Number(match[1]);
  if (length > MAX_CODE || match[2].length > MAX_CODE) throw invalid();
  const compressed = fromBase64(match[2]);
  const {inflateSync} = await loadCompression();
  let decoded;
  try {
    // fflate's supplied output buffer does not grow. The extra byte distinguishes
    // a falsely small length from an exact fit without allocating attacker-sized output.
    decoded = inflateSync(compressed,{out:new Uint8Array(length + 1)});
  } catch { throw invalid(); }
  if (decoded.length !== length) throw invalid();
  let code = '';
  for (const byte of decoded) {
    if (byte > 127) throw invalid();
    code += String.fromCharCode(byte);
  }
  const raw = /^(TM1\.[OA]\.[a-f0-9]{24}\.)(v=0\r?\n[\s\S]*)$/.exec(code);
  // Keep the first development envelope readable as well as manual TM1 codes.
  return manualCode(raw ? raw[1] + toBase64(Uint8Array.from(raw[2],ch=>ch.charCodeAt(0))) : code);
}

/** Draw a genuine QR with a four-module quiet zone and medium error correction. */
export async function drawPairingQR(canvas, text) {
  if (typeof text !== 'string' || text.length > QR_MAX_BYTES || /[^\x20-\x7e]/.test(text)) throw new Error('qr-too-large');
  const qrcode = await loadEncoder();
  let qr;
  try { qr = qrcode(0,'M'); qr.addData(text,'Byte'); qr.make(); }
  catch { throw new Error('qr-too-large'); }
  const modules = qr.getModuleCount(), quiet = 4, cell = Math.max(3,Math.ceil(420 / (modules + quiet * 2)));
  const dimension = (modules + quiet * 2) * cell;
  const context = canvas?.getContext?.('2d');
  if (!context) throw new Error('qr-unavailable');
  canvas.width = canvas.height = dimension;
  context.imageSmoothingEnabled = false;
  context.fillStyle = '#ffffff'; context.fillRect(0,0,dimension,dimension);
  context.fillStyle = '#000000';
  for (let row=0; row<modules; row++) for (let column=0; column<modules; column++) {
    if (qr.isDark(row,column)) context.fillRect((column+quiet)*cell,(row+quiet)*cell,cell,cell);
  }
  return {modules,dimension,version:(modules-17)/4,errorCorrection:'M'};
}

function imagePixels(source) {
  if (source?.data && Number.isInteger(source.width) && Number.isInteger(source.height)) {
    if (source.width < 1 || source.height < 1 || source.width * source.height > 4_000_000 ||
        source.data.length !== source.width * source.height * 4) throw new Error('qr-image-invalid');
    return source;
  }
  const width = source?.videoWidth || source?.naturalWidth || source?.width;
  const height = source?.videoHeight || source?.naturalHeight || source?.height;
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) throw new Error('qr-image-invalid');
  const scale = Math.min(1,1200 / Math.max(width,height));
  const w = Math.max(1,Math.round(width*scale)), h = Math.max(1,Math.round(height*scale));
  const canvas = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(w,h) : globalThis.document?.createElement('canvas');
  const context = canvas?.getContext?.('2d',{willReadFrequently:true});
  if (!context) throw new Error('qr-unavailable');
  canvas.width = w; canvas.height = h;
  context.drawImage(source,0,0,w,h);
  return context.getImageData(0,0,w,h);
}

/** Decode a frame/photo locally, including browsers with no BarcodeDetector. */
export async function decodeQRImage(source) {
  const jsQR = await loadDecoder();
  const pixels = imagePixels(source);
  const found = jsQR(pixels.data,pixels.width,pixels.height,{inversionAttempts:'attemptBoth'});
  return found?.data ?? null;
}
