// SPDX-License-Identifier: AGPL-3.0-or-later
// A profile selects a known control bank. Host context and General MIDI
// programs identify its source; parameter assignments stay with the instrument.
export const instrumentFamilies = {
  mellotron:['Mellotron / tape','Mellotron / bant','Mellotron / Band'],
  strings:['Bowed strings','Yaylılar','Streicher'],
  winds:['Flute & winds','Flüt ve üflemeliler','Flöte & Bläser'],
  brass:['Brass','Bakır üflemeliler','Blechbläser'],
  keys:['Piano & electric keys','Piyano ve elektrikli tuşlular','Klavier & E-Piano'],
  plucked:['Guitar & plucked strings','Gitar ve telliler','Gitarre & Zupfinstrumente'],
  synth:['Synthesizer','Synthesizer','Synthesizer'],
};
const sources = new Set(['host-track','midi-program','manual']);
const byte = value=>Number.isInteger(value) && value>=0 && value<=127;
const family = value=>typeof value==='string' && Object.hasOwn(instrumentFamilies,value);

export function normalizeInstrumentProfile(value) {
  if (!value || value.version!==1 || !Array.isArray(value.profiles) || value.profiles.length>17) return null;
  const channels = new Set(), profiles = [];
  for (const item of value.profiles) {
    if (!item || !Number.isInteger(item.channel) || item.channel<0 || item.channel>16 || channels.has(item.channel) ||
        !family(item.family) || !sources.has(item.source) || typeof item.name!=='string' || item.name.length>120 ||
        /[\u0000-\u001f\u007f]/.test(item.name) || (item.program!==undefined && !byte(item.program))) return null;
    channels.add(item.channel);
    profiles.push({channel:item.channel,family:item.family,name:item.name,source:item.source,
      ...(item.program===undefined?{}:{program:item.program})});
  }
  return {version:1,profiles};
}

export function selectInstrumentProfile(snapshot,channel) {
  return snapshot?.profiles.find(p=>p.channel===channel) ?? snapshot?.profiles.find(p=>p.channel===0) ?? null;
}

const trackNames = [
  ['mellotron',/\b(mellotron|mellotronic|tape choir|tape strings|tape flute|m-tron|mtron)\b/i],
  ['strings',/\b(violin|viola|cello|contrabass|double bass|bowed|strings?|string ensemble|orchestra|streich\w*|keman|viyol\w*|yayl\w*)\b/i],
  ['winds',/\b(flute|piccolo|oboe|clarinet|bassoon|saxophone|sax|woodwinds?|recorder|pan flute|shakuhachi|ney|kaval|flut|klarinet|blaser|bläser)\b/i],
  ['brass',/\b(brass|trumpet|trombone|tuba|horns?|flugelhorn|trompet|korno|blech\w*)\b/i],
  ['keys',/\b(piano|piyano|electric keys|e[ -]?piano|rhodes|wurlitzer|clavi\w*|harpsichord|celesta|glockenspiel|vibraphone|marimba|xylophone|organ|orgel|klavier)\b/i],
  ['plucked',/\b(guitar|gitar|gitarre|plucked|pluck|harp|sitar|banjo|mandolin|ukulele|koto|oud|baglama|balama|bass guitar|electric bass)\b/i],
  ['synth',/\b(synth\w*|alchemy|retro synth|es1|es2|serum|massive|omnisphere|moog|analog|analogue|pad|lead|electronic bass)\b/i],
];
export function familyFromTrackName(name) {
  if (typeof name!=='string') return null;
  const normalized=name.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i');
  return trackNames.find(([,match])=>match.test(normalized))?.[0] ?? null;
}

// Program numbers are zero-based on the wire. Unknown bank selections and
// percussion stay unclassified because the GM melodic map does not apply.
export function familyFromProgram(program,bankMSB=0,bankLSB=0,channel=1) {
  if (!byte(program) || (bankMSB!=null && bankMSB!==0) || (bankLSB!=null && bankLSB!==0) || channel===10) return null;
  if (program<24) return 'keys';
  if (program<40) return 'plucked';
  if (program<48) return 'strings';
  if (program<52) return 'strings';
  if (program<56) return 'synth';
  if (program<64) return 'brass';
  if (program<80) return 'winds';
  if (program<104) return 'synth';
  if (program<108) return 'plucked';
  if (program===110) return 'strings';
  if (program===111) return 'winds';
  return null;
}

export function profilesFromHost(context) {
  if (!context || typeof context!=='object') return null;
  const name=typeof context.trackName==='string'?context.trackName.replace(/[\u0000-\u001f\u007f]/g,' ').slice(0,120):'';
  const detected=familyFromTrackName(name);
  if (detected) return {version:1,profiles:[{channel:0,family:detected,name,source:'host-track'}]};
  const profiles=[];
  for (const record of Array.isArray(context.programs)?context.programs.slice(0,16):[]) {
    if (!record || !Number.isInteger(record.channel) || record.channel<1 || record.channel>16) continue;
    const kind=familyFromProgram(record.program,record.bankMSB,record.bankLSB,record.channel);
    if (kind) profiles.push({channel:record.channel,family:kind,name:'General MIDI · '+(record.program+1),source:'midi-program',program:record.program});
  }
  return normalizeInstrumentProfile({version:1,profiles});
}

export function manualInstrumentProfile(kind,name='') {
  return family(kind)?{version:1,profiles:[{channel:0,family:kind,name:name||instrumentFamilies[kind][0],source:'manual'}]}:null;
}

export class ProgramProfiles {
  constructor() {this.input='';this.banks=new Map();this.programs=new Map();}
  clear(input='') {this.input=input;this.banks.clear();this.programs.clear();}
  receive({data,inputId=''}) {
    if (inputId!==this.input) this.clear(inputId);
    if (!Array.isArray(data) || data.length<2 || !byte(data[1])) return false;
    const kind=data[0]&240, channel=(data[0]&15)+1;
    if (kind===176 && [0,32].includes(data[1]) && byte(data[2])) {
      const bank=this.banks.get(channel)??{bankMSB:0,bankLSB:0};
      bank[data[1]===0?'bankMSB':'bankLSB']=data[2];this.banks.set(channel,bank);
      return false;
    }
    if (kind!==192) return false;
    this.programs.set(channel,{channel,program:data[1],...(this.banks.get(channel)??{bankMSB:0,bankLSB:0})});
    return true;
  }
  snapshot() {return profilesFromHost({programs:[...this.programs.values()]});}
}
