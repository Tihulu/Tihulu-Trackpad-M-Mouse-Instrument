// SPDX-License-Identifier: AGPL-3.0-or-later
// Pure, bounded parsers shared by the studios and the optional URL importer.
// Imported text is data: never evaluate scripts or return the page's lyrics/HTML.
export const IMPORT_LIMITS = Object.freeze({text: 160000, html: 1500000, sequence: 2048, songs: 128});
export const IMPORT_STORAGE_PREFIX = 'tihulu.songImport.v1.';
// The common, lossless tempo range supported by all four studio transports.
export const IMPORT_TEMPO = Object.freeze({min:40,max:240,step:1});
export const IMPORT_GITHUB_REPO = 'Tihulu/Tihulu-Web-Studio';
export const IMPORT_RESULTS_BASE = `https://raw.githubusercontent.com/${IMPORT_GITHUB_REPO}/song-import-results`;
export const IMPORT_HOSTS = Object.freeze(['akorlar.com', 'www.akorlar.com', 'ns1.akorlar.com', 'ns2.akorlar.com', 'tabs.ultimate-guitar.com', 'www.ultimate-guitar.com', 'ultimate-guitar.com']);
const pcs = {C:0,D:2,E:4,F:5,G:7,A:9,B:11};
const pitchNames = ['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'];
const clean = (value, max=200) => String(value ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0,max);
const mod = (x,n) => ((x%n)+n)%n;
export const pitchName = midi => pitchNames[mod(Math.round(midi),12)];
export async function importRequestKey(url) {
  const source=safeSourceURL(url,{supportedOnly:true});
  if(!source)throw new RangeError('INVALID_SOURCE');
  const bytes=await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(source));
  return [...new Uint8Array(bytes)].map(byte=>byte.toString(16).padStart(2,'0')).join('');
}

export function safeSourceURL(value, {supportedOnly=false}={}) {
  try {
    const url = new URL(String(value));
    if(url.protocol!=='https:' || url.username || url.password || (url.port && url.port!=='443')) return '';
    if(supportedOnly && !IMPORT_HOSTS.includes(url.hostname.toLowerCase())) return '';
    if(!url.hostname.includes('.') || /^\[|^\d+(?:\.\d+){3}$/.test(url.hostname)) return '';
    url.hash='';
    // Drop tracking parameters. Public chord links never need credentials.
    for(const key of [...url.searchParams.keys()]) if(/token|secret|password|auth|^utm_|^fbclid$|^gclid$/i.test(key)) url.searchParams.delete(key);
    return url.href.length<=2048 ? url.href : '';
  } catch { return ''; }
}

export function normalizeChordSymbol(value) {
  let text = clean(value,64).replace(/♯/g,'#').replace(/♭/g,'b').replace(/Δ/g,'maj').replace(/−/g,'-').replace(/ø7?/g,'m7b5').replace(/°/g,'dim');
  if(!text || /\s/.test(text)) return null;
  text=text.replace(/^([A-G][#b]?)min/,'$1m').replace(/^([A-G][#b]?)-/,'$1m').replace(/^([A-G][#b]?)M(?=\d|$)/,'$1maj');
  text=text.replace(/^([A-G][#b]?(?:m|maj)?)6(?:\/9|9)(?=\/[A-G]|$)/,(_,root)=>root+'6add9');
  const found=/^([A-G])([#b]?)([^/]*)(?:\/([A-G])([#b]?))?$/.exec(text);
  if(!found) return null;
  const suffix=found[3];
  if(!/^(?:m|maj|dim|aug|\+|sus[24]?|add(?:2|4|6|9|11|13)|no[35]|omit[35]|[#b](?:5|9|11|13)|(?:2|4|5|6|7|9|11|13)|[(),])*$/.test(suffix)) return null;
  return found[1]+found[2]+suffix+(found[4]?'/'+found[4]+found[5]:'');
}

export function chordVoicing(symbol, transpose=0) {
  const normalized=normalizeChordSymbol(symbol);
  if(!normalized || !Number.isInteger(transpose) || Math.abs(transpose)>36) return null;
  const [,letter,acc,suffixRaw,bassLetter,bassAcc]=/^([A-G])([#b]?)([^/]*)(?:\/([A-G])([#b]?))?$/.exec(normalized);
  const suffix=suffixRaw.replace(/[(),]/g,'');
  const accidental=x=>x==='#'?1:x==='b'?-1:0;
  const pc=mod(pcs[letter]+accidental(acc),12);
  let intervals=suffix==='5'?[0,7]:/^dim/.test(suffix)?[0,3,6]:/^aug|^\+/.test(suffix)?[0,4,8]:/^m(?!aj)/.test(suffix)?[0,3,7]:[0,4,7];
  if(/sus2/.test(suffix)) intervals=[0,2,7];
  else if(/sus/.test(suffix)) intervals=[0,5,7];
  if(/b5/.test(suffix)) intervals=intervals.map(x=>x===7?6:x);
  if(/#5/.test(suffix)) intervals=intervals.map(x=>x===7?8:x);
  const extensions=suffix.replace(/(?:add|no|omit)[0-9]+|[#b](?:5|9|11|13)/g,'');
  if(/7|9|11|13/.test(extensions)) intervals.push(/maj/.test(suffix)?11:/^dim/.test(suffix)?9:10);
  if(/6/.test(extensions)) intervals.push(9);
  if(/9|11|13/.test(extensions)) intervals.push(14);
  if(/11|13/.test(extensions)) intervals.push(17);
  if(/13/.test(extensions)) intervals.push(21);
  if(suffix==='2') intervals.push(2);
  if(suffix==='4') intervals.push(5);
  const addIntervals={2:2,4:5,6:9,9:14,11:17,13:21};
  for(const match of suffix.matchAll(/add(2|4|6|9|11|13)/g)) intervals.push(addIntervals[match[1]]);
  for(const match of suffix.matchAll(/([#b])(9|11|13)/g)) { const base=addIntervals[match[2]]; intervals=intervals.filter(x=>x!==base); intervals.push(base+(match[1]==='#'?1:-1)); }
  if(/(?:no|omit)3/.test(suffix)) intervals=intervals.filter(x=>x!==3&&x!==4);
  if(/(?:no|omit)5/.test(suffix)) intervals=intervals.filter(x=>x!==6&&x!==7&&x!==8);
  const root=48+pc+transpose;
  const notes=[...new Set(intervals)].sort((a,b)=>a-b).map(interval=>({midi:root+interval,cents:0}));
  if(bassLetter) {
    let bass=48+mod(pcs[bassLetter]+accidental(bassAcc),12)+transpose;
    while(bass>=root) bass-=12;
    notes.unshift({midi:bass,cents:0});
  }
  return {label:normalized,notes:notes.slice(0,8)};
}

export function decodeEntities(input) {
  const names={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',sharp:'♯',flat:'♭'};
  return String(input).replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi,(all,key)=>{
    if(key[0]==='#') { const n=parseInt(key.slice(key[1]?.toLowerCase()==='x'?2:1),key[1]?.toLowerCase()==='x'?16:10); return n>0&&n<=0x10ffff?String.fromCodePoint(n):''; }
    return names[key.toLowerCase()]??all;
  });
}
const stripHTML = input => decodeEntities(String(input).replace(/<!--[\s\S]*?-->/g,' ').replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,' ').replace(/<br\s*\/?\s*>|<\/(?:p|div|pre|li|h[1-6])\s*>/gi,'\n').replace(/<[^>]*>/g,' '));
function attr(tag,name) { const match=new RegExp('(?:^|\\s)'+name+'\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')','i').exec(tag); return decodeEntities(match?.[1]??match?.[2]??''); }
function numberInRange(value,min,max) { const n=Number(value); return Number.isFinite(n)&&n>=min&&n<=max?n:null; }
function metadataFromText(text) {
  const field=names=>clean(new RegExp('(?:^|[\\n{])\\s*(?:'+names+')\\s*[:=]\\s*([^}\\n]+)','im').exec(text)?.[1]);
  const bpm=numberInRange(field('bpm|tempo').match(/\d+(?:[.,]\d+)?/)?.[0]?.replace(',','.') ?? /\b(\d{2,3}(?:\.\d+)?)\s*bpm\b/i.exec(text)?.[1],20,300);
  const meter=field('meter|time|time signature|measure|ölçü|olcu').match(/\b(?:[1-9]|1[0-9])\s*\/\s*(?:2|4|8|16)\b/)?.[0]?.replace(/\s/g,'')??'';
  const key=(field('key|tonality|ton|tonalite')||/(?:^|\n)[ \t]*(?:orijinal ton|original key)[ \t:]+([^\n]+)/i.exec(text)?.[1]||'').match(/^[A-G][#b♯♭]?(?:m(?:inor)?|[ \t]*major|[ \t]*minor)?/i)?.[0]??'';
  const rhythm=field('rhythm|strumming|strum|ritim|usul')||clean(/(?:^|\n)[ \t]*(?:rhythm|strumming|ritim)[ \t]+([^\n]+)/i.exec(text)?.[1]);
  const capo=numberInRange(field('capo|kapo').match(/\d{1,2}/)?.[0],0,12)??0;
  return {title:field('title|t|başlık|baslik'),artist:field('artist|performer|sanatçı|sanatci'),bpm,meter:meter||rhythm.match(/\b(?:[1-9]|1[0-9])\s*\/\s*(?:2|4|8|16)\b/)?.[0]?.replace(/\s/g,'')||'',key,rhythm,capo};
}

export function parseSongText(input, {url='',title='',artist=''}={}) {
  const text=String(input??'');
  if(text.length>IMPORT_LIMITS.text) throw new RangeError('TEXT_TOO_LARGE');
  const info=metadataFromText(text);
  const marked=[...text.matchAll(/\[ch\]([^\[]+)\[\/ch\]|\[([^\[\]\n]+)\]/g)].map(m=>normalizeChordSymbol(m[1]??m[2])).filter(Boolean);
  let sequence=marked;
  if(!sequence.length) {
    sequence=[];
    for(const line of text.split(/\r?\n/)) {
      const trimmed=line.trim();
      if(!trimmed || /[:{}=]/.test(trimmed)) continue;
      const tokens=trimmed.replace(/[|:]/g,' ').replace(/(?:\bx\d+|\(x\d+\)|\bN\.?C\.?)\s*$/i,'').trim().split(/\s+/).filter(Boolean);
      const chords=tokens.map(normalizeChordSymbol);
      if(chords.length && chords.every(Boolean)) sequence.push(...chords);
    }
  }
  if(sequence.length>IMPORT_LIMITS.sequence) throw new RangeError('TOO_MANY_CHORDS');
  return {...info,title:clean(title||info.title||'Imported song'),artist:clean(artist||info.artist),url:safeSourceURL(url),sequence,uniqueChords:[...new Set(sequence)],warnings:[]};
}

export function parseSongHTML(input, {url=''}={}) {
  const html=String(input??'');
  if(html.length>IMPORT_LIMITS.html) throw new RangeError('HTML_TOO_LARGE');
  const objects=[];
  for(const tag of html.matchAll(/<[^>]+\bdata-content\s*=\s*(?:"[^"]*"|'[^']*')[^>]*>/gi)) {
    const value=attr(tag[0],'data-content');
    if(value.length>20) { try { objects.push(JSON.parse(value)); } catch {} }
  }
  for(const match of html.matchAll(/<script\b[^>]*(?:type\s*=\s*["']application\/ld\+json["']|id\s*=\s*["']__NEXT_DATA__["'])[^>]*>([\s\S]*?)<\/script\s*>/gi)) {
    try { objects.push(JSON.parse(match[1])); } catch {}
  }
  let wiki='', title='', artist='', structuredBpm=null, structuredKey='', structuredCapo=0, structuredMeter='', structuredRhythm='';
  const directions=[];
  let remaining=12000,chart=null;
  function findChart(value,parents=[],depth=0) {
    if(chart||!value||typeof value!=='object'||depth>16||remaining--<=0)return;
    if(typeof value.wiki_tab?.content==='string'){chart={value,parents};return;}
    const preferred=['store','page','data','tab_view','tab'];
    const keys=[...preferred.filter(key=>Object.hasOwn(value,key)),...Object.keys(value).filter(key=>!preferred.includes(key)&&!/recommend|related|suggest/i.test(key))];
    for(const key of keys)findChart(value[key],[...parents,value],depth+1);
  }
  for(const object of objects)findChart(object);
  function readFields(value) {
    if(!value||typeof value!=='object')return;
    if(typeof value.song_name==='string') title=clean(value.song_name);
    if(typeof value.artist_name==='string') artist=clean(value.artist_name);
    if(value['@type']==='MusicComposition'||value['@type']==='MusicRecording') { title=clean(value.name)||title; artist=clean(value.byArtist?.name||value.composer?.name)||artist; }
    if(numberInRange(value.tempo??value.bpm,20,300)!==null) structuredBpm=numberInRange(value.tempo??value.bpm,20,300);
    if(typeof value.tonality_name==='string') structuredKey=clean(value.tonality_name,30);
    if(value.capo!==undefined) structuredCapo=numberInRange(value.capo,0,12)??structuredCapo;
    if(typeof value.time_signature==='string') structuredMeter=clean(value.time_signature,20);
    if(typeof value.strumming==='string') structuredRhythm=clean(value.strumming,200);
    if(typeof value.rhythm==='string') structuredRhythm=clean(value.rhythm,200);
    if(typeof value.strumming_pattern==='string') structuredRhythm=clean(value.strumming_pattern,200);
  }
  function readDirections(value,depth=0) {
    if(!value||typeof value!=='object'||depth>8||directions.length>=64)return;
    if(/^(?:down|up)$/i.test(value.direction??''))directions.push(value.direction.toLowerCase()==='down'?'↓':'↑');
    for(const child of Object.values(value))if(child&&typeof child==='object')readDirections(child,depth+1);
  }
  if(chart){
    wiki=chart.value.wiki_tab.content.slice(0,IMPORT_LIMITS.text);
    // Chart metadata may be in an intended sibling (UG's tab/meta). Read only
    // that scope, never another song in recommendations or search results.
    for(const value of [...chart.parents,chart.value]){
      readFields(value);for(const key of ['tab','song','song_info','meta','metadata'])readFields(value[key]);
    }
    for(const value of [chart.value,chart.value.meta])for(const key of ['strumming','strummings','strum_patterns'])readDirections(value?.[key]);
  }else{
    for(const object of objects){
      const candidates=Array.isArray(object)?object:Array.isArray(object?.['@graph'])?object['@graph']:[object];
      const music=candidates.find(value=>value?.['@type']==='MusicComposition'||value?.['@type']==='MusicRecording');
      if(music){readFields(music);break;}
    }
  }
  const heading=/<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(html)?.[1]??'';
  const pageTitle=stripHTML(heading||(/<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1]??''));
  if(!title&&url.includes('akorlar.com')){
    const linked=/<a\b[^>]*>([\s\S]*?)<\/a>\s*[-–—]\s*([\s\S]*)/i.exec(heading);
    if(linked){artist=clean(stripHTML(linked[1]));title=clean(stripHTML(linked[2]));}
  }
  if(!title) title=clean(pageTitle.replace(/\s*(?:\|| -)\s*(?:Akorlar\.com|Ultimate Guitar|Chords.*$).*$/i,''));
  const pre=[...html.matchAll(/<pre\b[^>]*>([\s\S]*?)<\/pre>/gi)].map(m=>stripHTML(m[1])).join('\n');
  const chordTags=[];
  for(const tag of html.matchAll(/<([a-z][a-z0-9]*)\b([^>]*\b(?:class|data-chord)\s*=\s*(?:"[^"]*"|'[^']*')[^>]*)>([^<]*)<\/\1>/gi)) {
    const dataChord=attr(tag[2],'data-chord');
    if(dataChord || /(?:^|\s)(?:chord|chord-name|js-chord|chord__symbol|akor)(?:\s|$)/i.test(attr(tag[2],'class'))) {
      const chord=normalizeChordSymbol(dataChord||decodeEntities(tag[3]).trim()); if(chord) chordTags.push(chord);
    }
  }
  const pageText=stripHTML(html).slice(0,IMPORT_LIMITS.text);
  const metadata=metadataFromText(pageText);
  const parsed=parseSongText(wiki||pre||pageText,{url,title,artist});
  if(!wiki && chordTags.length) { parsed.sequence=chordTags.slice(0,IMPORT_LIMITS.sequence); parsed.uniqueChords=[...new Set(parsed.sequence)]; }
  return {...parsed,bpm:structuredBpm??parsed.bpm??metadata.bpm,key:structuredKey||parsed.key||metadata.key,capo:structuredCapo||parsed.capo||metadata.capo,meter:structuredMeter||parsed.meter||metadata.meter,rhythm:structuredRhythm||parsed.rhythm||metadata.rhythm||directions.join(' ')};
}

export function keyPitchClass(key) {
  const match=/^([A-G])([#b♯♭]?)/i.exec(String(key??'').trim());
  return match?mod(pcs[match[1].toUpperCase()]+(/[#♯]/.test(match[2])?1:/[b♭]/.test(match[2])?-1:0),12):null;
}
export function tuneVoicing(chord,scale,tonic) {
  if(!scale?.octavePeriodic || !Array.isArray(scale.steps) || !scale.steps.length) return chord;
  return {...chord,notes:chord.notes.map(note=>{
    const relative=note.midi-tonic;
    let best=null, distance=Infinity;
    for(const step of scale.steps) for(const octave of [-1,0,1]) {
      const candidate=tonic+12*(Math.floor(relative/12)+octave)+step;
      const delta=Math.abs(candidate-note.midi);
      if(delta<distance) {best=candidate;distance=delta;}
    }
    // Tune only matching pitch classes. Do not turn chromatic jazz chords into
    // unrelated diatonic chords merely because a different scale was selected.
    if(best===null || distance>.51) return note;
    const midi=Math.round(best); return {midi,cents:(best-midi)*100};
  })};
}

export function makeImportedSong(parsed, {id,title,artist,scaleId='classical.Natural Minor',scale,tonicMidi,transpose=0,capo=0,bpm=parsed.bpm??90,meter='',rhythm='',bank=0,tune=false}={}) {
  const symbols=[...new Set((parsed.sequence??[]).map(normalizeChordSymbol).filter(Boolean))];
  if(!symbols.length) throw new RangeError('NO_CHORDS');
  if(!Number.isInteger(bank)||bank<0||bank>=Math.ceil(symbols.length/5)) throw new RangeError('INVALID_BANK');
  if(!Number.isInteger(transpose)||Math.abs(transpose)>24||!Number.isInteger(capo)||capo<0||capo>12) throw new RangeError('INVALID_TRANSPOSE');
  const tonic=Number.isInteger(tonicMidi)?tonicMidi:48+(keyPitchClass(parsed.key)??keyPitchClass(symbols[0])??0)+transpose+capo;
  const retained=symbols.slice(bank*5,bank*5+5);
  const chords=Array.from({length:5},(_,i)=>{
    const chord=chordVoicing(retained[i%retained.length],transpose+capo);
    return tune?tuneVoicing(chord,scale,tonic):chord;
  });
  const chosenBpm=numberInRange(bpm,IMPORT_TEMPO.min,IMPORT_TEMPO.max);
  if(chosenBpm===null || !Number.isInteger(chosenBpm)) throw new RangeError('INVALID_BPM');
  const label=clean(title||parsed.title||'Imported song',160)+(symbols.length>5?` · ${bank+1}/${Math.ceil(symbols.length/5)}`:'');
  const sourceURL=safeSourceURL(parsed.url);
  const song={
    id:id??`imported-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,10)}`,
    category:'popular',origin:'imported',title:label,artist:clean(artist??parsed.artist,120),root:pitchName(tonic),tonicMidi:tonic,scaleId:clean(scaleId,100),bpm:chosenBpm,
    tempoKind:parsed.bpm!==null&&parsed.bpm!==undefined&&Math.abs(Number(parsed.bpm)-chosenBpm)<.001?'source':'arrangement',
    meter:clean(meter||parsed.meter||'—',80),source:{label:sourceURL?new URL(sourceURL).hostname:'Personal import',url:sourceURL},
    description:{en:'Personal chord bank. Source chord symbols are retained; voicings are generated and editable. Review the key, scale and rhythm before playing.'+(rhythm||parsed.rhythm?' Rhythm: '+clean(rhythm||parsed.rhythm,240):''),tr:'Kişisel akor bankası. Kaynak akor adları korunur; seslendirmeler burada oluşturulur ve düzenlenebilir. Çalmadan önce tonu, diziyi ve ritmi kontrol et.'+(rhythm||parsed.rhythm?' Ritim: '+clean(rhythm||parsed.rhythm,240):'')},
    chords,importData:{version:1,sequence:(parsed.sequence??[]).slice(0,IMPORT_LIMITS.sequence),uniqueChords:symbols,bank,capo,transpose,rhythm:clean(rhythm||parsed.rhythm,240),sourceKey:clean(parsed.key,40),sourceBpm:parsed.bpm??null,sourceMeter:clean(parsed.meter,80),tuned:!!tune,importedAt:new Date().toISOString()}
  };
  if(!validateImportedSong(song)) throw new RangeError('INVALID_SONG');
  return song;
}

export function validateImportedSong(song) {
  return !!song && typeof song==='object' && typeof song.id==='string' && /^imported-[a-zA-Z0-9_-]{1,120}$/.test(song.id)
    && song.origin==='imported' && typeof song.title==='string' && song.title.length>0&&song.title.length<=200
    && typeof song.scaleId==='string'&&song.scaleId.trim().length>0&&song.scaleId.length<=100 && Number.isInteger(song.tonicMidi)&&song.tonicMidi>=0&&song.tonicMidi<=127
    && Number.isInteger(song.bpm)&&numberInRange(song.bpm,IMPORT_TEMPO.min,IMPORT_TEMPO.max)!==null && Array.isArray(song.chords)&&song.chords.length===5
    && song.chords.every(c=>c&&typeof c.label==='string'&&c.label.length<=64&&Array.isArray(c.notes)&&c.notes.length>=1&&c.notes.length<=8&&c.notes.every(n=>Number.isInteger(n.midi)&&n.midi>=0&&n.midi<=127&&Number.isFinite(n.cents)&&Math.abs(n.cents)<=100&&n.midi+n.cents/100>=0&&n.midi+n.cents/100<=127))
    && (!song.source?.url||!!safeSourceURL(song.source.url));
}
