// SPDX-License-Identifier: AGPL-3.0-or-later
// Sample credits and per-strike sources live next to the FLACs in drum-samples/.
// One pack per percussion family. Entries are [pack, round robins, [frame,length][]]
// ordered from soft to loud at 44.1 kHz. A failed pack never blocks a note.
import {studioEnabled, loadStudioAsset, onStudioMode} from './studio-bank.mjs';

const library = {
  kick:["kit",2,[[0,37044],[37170,37044],[74340,37044],[111510,37044],[148680,37044],[185850,37044]]],
  snare:["kit",2,[[223020,28665],[251811,28665],[280602,28665],[309393,28665],[338184,28665],[366975,28665],[395766,28665],[424557,28665]]],
  closedhat:["kit",2,[[453348,14112],[467586,14112],[481824,14112],[496062,14112],[510300,14112],[524538,14112]]],
  clap:["kit",2,[[538776,13671],[552573,13671]]],
  openhat:["hats",2,[[0,72324],[72450,72324],[144900,72324],[217350,72324]]],
  pedalhat:["hats",2,[[289800,19404],[309330,19404],[328860,19404],[348390,19404]]],
  rim:["hats",2,[[367920,16758],[384804,16758],[401688,16758],[418572,16758]]],
  tomlow:["toms",2,[[0,56889],[57015,56889],[114030,56889],[171045,56889]]],
  tomhigh:["toms",2,[[228060,36603],[264789,36603],[301518,36603],[338247,36603]]],
  crash:["crash",2,[[0,143325],[143451,143325],[286902,143325],[430353,143325]]],
  ride:["ride",2,[[0,114660],[114786,114660],[229572,114660],[344358,114660]]],
  ridebell:["ride",2,[[459144,74970],[534240,74970]]],
  darbukadum:["hand",2,[[0,36162],[36288,36162],[72576,36162],[108864,36162]]],
  darbukatek:["hand",2,[[145152,13671],[158949,13671],[172746,13671],[186543,13671]]],
  darbukaka:["hand",2,[[200340,12348],[212814,12348],[225288,12348],[237762,12348]]],
  darbukaslap:["hand",2,[[250236,16758],[267120,16758],[284004,16758],[300888,16758]]],
  cajonbass:["hand",2,[[317772,17199],[335097,17199],[352422,17199],[369747,17199]]],
  cajonslap:["hand",2,[[387072,14112],[401310,14112],[415548,14112],[429786,14112]]],
  frame:["frames",2,[[0,41895],[42021,41895],[84042,41895],[126063,41895]]],
  framemute:["frames",2,[[168084,21609],[189819,21609],[211554,21609],[233289,21609]]],
  bassdrum:["frames",2,[[255024,49392],[304542,49392],[354060,49392],[403578,49392]]],
  bongohigh:["latin",2,[[0,11907],[12033,11907],[24066,11907],[36099,11907]]],
  bongolow:["latin",2,[[48132,16758],[65016,16758],[81900,16758],[98784,16758]]],
  congaopen:["latin",2,[[115668,22050],[137844,22050],[160020,22050],[182196,22050]]],
  congalow:["latin",2,[[204372,21609],[226107,21609],[247842,21609],[269577,21609]]],
  congamute:["latin",2,[[291312,14994],[306432,14994],[321552,14994],[336672,14994]]],
  timbale:["latin",2,[[351792,30429],[382347,30429],[412902,30429],[443457,30429]]],
  claves:["wood",2,[[0,7497],[7623,7497],[15246,7497],[22869,7497]]],
  woodblock:["wood",2,[[30492,11025],[41643,11025],[52794,11025],[63945,11025]]],
  cowbell:["wood",2,[[75096,12789],[88011,12789],[100926,12789],[113841,12789]]],
  guiro:["wood",2,[[126756,14994],[141876,14994]]],
  agogo:["wood",2,[[156996,19404],[176526,19404],[196056,19404],[215586,19404]]],
  agogolow:["wood",2,[[235116,28665],[263907,28665],[292698,28665],[321489,28665]]],
  shaker:["wood",2,[[350280,17199],[367605,17199]]],
  tambourine:["metal",1,[[0,22491],[22617,22491]]],
  tambshake:["metal",2,[[45234,19404],[64764,19404]]],
  triangle:["metal",1,[[84294,60858],[145278,60858]]],
  fingerzils:["metal",1,[[206262,82026]]],
  gong:["gong",1,[[0,173754],[173880,173754]]],
  bendirdum:["istanbul",1,[[0,12273],[12399,19522],[32047,12233]]],
  bendirtek:["istanbul",1,[[44406,13257],[57789,10873],[68788,9341]]],
  kudumlow:["istanbul",1,[[78255,20001],[98382,13673],[112181,24261]]],
  kudumhigh:["istanbul",1,[[136568,22726],[159420,39273],[198819,23342]]]
};
const gm = {
  35:'kick',36:'kick',37:'rim',38:'snare',39:'clap',40:'snare',41:'tomlow',42:'closedhat',
  43:'tomlow',44:'pedalhat',45:'tommid',46:'openhat',47:'tommid',48:'tomhigh',49:'crash',
  50:'tomhigh',51:'ride',53:'ridebell',54:'tambourine',56:'cowbell',57:'crash',59:'ride',
  60:'bongohigh',61:'bongolow',62:'congamute',63:'congaopen',64:'congalow',65:'timbale',
  67:'agogo',68:'agogolow',70:'shaker',73:'guiro',75:'claves',76:'woodblock',81:'triangle'
};
// Alternate tunings share a recording, they don't pretend to be extra takes.
// Leave purpose-built electronic voices and unsupported articulations on their
// existing synthesis path. No closest-GM fallback for explicitly named hits.
const aliases = {
  hat:['closedhat'], lowtom:['tomlow'], midtom:['tomhigh',.789], tommid:['tomhigh',.789],
  hightom:['tomhigh'], rockkick:['kick',.90], rocksnare:['snare',.93],
  rockhat:['closedhat',.96], rockopen:['openhat',.96], rockhigh:['tomhigh',.96],
  rockmid:['tomhigh',.73], rockfloor:['tomlow',.84], rockcrash:['crash',.93],
  jazzkick:['kick',1.18], thinride:['ride',1.1], funkkick:['kick',1.13],
  funksnare:['snare',1.26], congahigh:['congaopen'], congalow:['congalow'],
  agogohigh:['agogo'], zill:['fingerzils'], riqshake:['tambshake'], palmas:['clap'],
  bendirpress:['framemute'], davuldum:['bassdrum',.86], davultokmak:['bassdrum',.86]
};
const electronic = new Set(['electronic','deep808','club909','synthwave','glitch']);
const tunings = {studio:1, jazz:1.13, funk:1.1, rock:.95, metal:.90, lofi:.83, reggae:1.06, hiphop:.87, breakbeat:1.08};
const buffers = new Map(), pending = new Map(), cycles = new WeakMap();
const order = ['kit','hats','hand','istanbul','toms','crash','ride','latin','wood','frames','metal','gong'];
let decoder, pageActive=true;
globalThis.addEventListener?.('pagehide',()=>{pageActive=false;});
globalThis.addEventListener?.('pageshow',event=>{
  pageActive=true;
  if(event.persisted && decoder)void prepareDrumRoom(decoder);
});

function canDecode(ctx) {
  return typeof ctx?.decodeAudioData === 'function' && typeof ctx?.createBuffer === 'function';
}

// Start the small transfers together, then bound the expensive part (PCM
// decoding and splitting) to two workers, even when several hosts call us.
// A completed decoder must never issue an XHR from a discarded document.
const decodes=[];
let busy=0;
function pump(){
  while(busy<2 && decodes.length){
    const {context,pack,bytes,resolve,reject}=decodes.shift();
    if(!pageActive || !studioEnabled()){resolve();continue;}
    busy++;
    unpack(context,pack,bytes).then(resolve,reject).finally(()=>{busy--;pump();});
  }
}
function schedule(context,pack,bytes){
  if(!bytes?.byteLength)return;
  return new Promise((resolve,reject)=>{
    decodes.push({context,pack,bytes,resolve,reject});
    pump();
  });
}

async function unpack(context, pack, bytes) {
  // Some pages share a second consumer of the encoded bytes. Web Audio takes
  // ownership of decodeAudioData's argument; never detach the cached copy.
  const data = await context.decodeAudioData(bytes.slice(0));
  const mono = data.getChannelData(0), ratio = data.sampleRate / 44100;
  const next = new Map();
  for (const [id, [name, , ranges]] of Object.entries(library)) {
    if (name !== pack) continue;
    const takes = ranges.map(([frame,length]) => {
      const first = Math.round(frame * ratio), frames = Math.round(length * ratio);
      if (first + frames > mono.length || frames <= 0) throw Error('Incomplete drum recording: ' + id);
      const take = context.createBuffer(1,frames,data.sampleRate);
      take.getChannelData(0).set(mono.subarray(first,first+frames));
      return take;
    });
    next.set(id,takes);
  }
  for (const [id, takes] of next) buffers.set(id,takes);
}

function load(context,pack) {
  if (pending.has(pack)) return pending.get(pack);
  const work = loadStudioAsset('drum-samples/' + pack + '.flac')
    .then(bytes=>schedule(context,pack,bytes)).then(() => {
    if (!buffers.has(Object.keys(library).find(id=>library[id][0]===pack))) pending.delete(pack);
  }).catch(() => {
    // Serve the original instrument on an offline cache miss. The next
    // activation or mode change retries this pack, not a delayed hit.
    pending.delete(pack);
  });
  pending.set(pack,work);
  return work;
}

// The critical four sounds are in the first 450 kB pack, which can decode
// before the audio unlock tap. All twelve FLACs together occupy only 4 MB.
export async function prepareDrumRoom(ctx) {
  if (!pageActive || !studioEnabled() || !canDecode(ctx)) return;
  await Promise.all(order.map(pack=>load(decoder || ctx,pack)));
}
function prime() {
  if (!studioEnabled() || !globalThis.OfflineAudioContext) return;
  try {
    decoder ??= new globalThis.OfflineAudioContext(1,1,44100);
    void load(decoder,'kit');
  } catch { /* The host AudioContext is the fallback decoder. */ }
}
if (typeof document !== 'undefined') {
  if (document.querySelector?.('#penKitSound, #accompanimentKit, #drum-tone, #players')) prime();
  onStudioMode(() => {
    prime();
    if (decoder && studioEnabled()) void prepareDrumRoom(decoder);
  });
}

// Synchronous note-on. Connect the returned source to the existing host
// mixer, including its choke, panic, seat, gain and polyphony ownership.
export function drumTake(ctx, hit, velocity, kit = 'studio') {
  if (!studioEnabled() || electronic.has(kit) || !(velocity > 0) || !Number.isFinite(velocity)) return null;
  const id = typeof hit === 'number' ? gm[hit] : String(hit).toLowerCase();
  if (!id) return null;
  const [name, transpose=1] = Object.hasOwn(aliases,id) ? aliases[id] : [id];
  const takes = buffers.get(name);
  if (!takes || !ctx?.createBufferSource) return null;
  const [,count] = library[name], layers = takes.length/count;
  const v = Math.min(1,velocity);
  const layer = Math.max(0,Math.min(layers-1,Math.floor(v * layers - .10)));
  if (!cycles.has(ctx)) cycles.set(ctx,new Map());
  const cycle = cycles.get(ctx), key = name + ':' + layer;
  const turn = cycle.get(key) || 0;
  cycle.set(key,(turn+1)%count);
  const source = ctx.createBufferSource();
  const drum = ['kick','snare','tomlow','tomhigh','closedhat','openhat','pedalhat','ride','crash'].includes(name);
  const tuning = drum && Object.hasOwn(tunings,kit) ? tunings[kit] : 1;
  const natural = name==='kick' ? .82 : name==='snare' ? .86 : 1;
  const rate = natural * tuning * transpose;
  source.buffer = takes[layer*count+turn];
  source.playbackRate.value = rate;
  return {source, gain:v**1.05, seconds:source.buffer.duration/rate};
}
