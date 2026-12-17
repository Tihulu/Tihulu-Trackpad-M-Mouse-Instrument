// SPDX-License-Identifier: AGPL-3.0-or-later
import {studioSample,startSampleNode,sampleCutoff,warmInstrument,warmRange} from '../shared/studio-bank.mjs';
import {panelControls,controlCC,customAction,canonicalPanelAction} from '../mobile-studio/panel-controls.js';
import {normalizeNoteRange,noteInRange} from '../mobile-studio/note-range.js';
import {PIANO_PRESETS,PIANO_GROUPS} from './sound-bank.js';
import {studioLayers} from '../camera/studio-synth.mjs';
import {strikeShape,strikeMode} from '../camera/tone-dynamics.mjs';
import {CHORD_PATCHES} from '../mobile-studio/pad-sounds.js';
export {PIANO_PRESETS,PIANO_GROUPS};
export const CHORD_PRESETS=Object.freeze([...CHORD_PATCHES,...PIANO_PRESETS]);
const chordPresets = new Map(CHORD_PRESETS.map(p=>[p.id,p]));
// Member channels carry a single tuned pitch. Channel 1 carries common expression.
export const PIANO_CHANNELS = Object.freeze([2,3,4,5,6,7,8,9,11,12,13,14,15,16]);
export const MIDI_BEND_RANGE = 12;
const bounded = (x, low, high) => Math.min(high, Math.max(low, x));
const byte = x => bounded(Math.round(x), 0, 127);
const normal = { ...Object.fromEntries(panelControls.map(c=>[c.action,c.initial])), pitch:0, expression:127, modulation:0, sustain:0 };
const initialControl=name=>normal[name] ?? 0;
const ccNumber = { ...controlCC, expression:11, modulation:1, sustain:64 };
const controlNumber=name=>ccNumber[name] ?? (customAction(name)?Number(name.slice(3)):null);

const presets = new Map(PIANO_PRESETS.map(item=>[item.id,item]));

export function parseMIDI(data) {
  if (!data || !Number.isInteger(data[0]) || data[0]<0x80 || data[0]>=0xf0) return null;
  const family=data[0]>>4, channel=(data[0]&15)+1, a=data[1], b=data[2];
  if (data.length!==3 || !Number.isInteger(a)||a<0||a>127 || !Number.isInteger(b)||b<0||b>127) return null;
  if (family===8||family===9) return {type:family===9&&b?'noteon':'noteoff',channel,note:a,velocity:b};
  if (family===14) {
    const bend=(b<<7|a)-8192;
    return {type:'control',channel,control:'pitch',value:bend/(bend<0?8192:8191)};
  }
  if (family===11) {
    if (a===120||a===123) return {type:'panic',channel};
    if (a===121) return {type:'reset',channel};
    const control={1:'modulation',11:'expression',64:'sustain'}[a];
    if (control) return {type:'control',channel,control,value:b};
  }
  return null;
}

// Some Web Audio engines omit cancelAndHoldAtTime. Track the scheduled release
// as well so Panic can shorten a quiet tail without bringing its gain back up.
function envelopeRelease(param,now,end,current,previous) {
  if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(now);
  else {
    const progress=previous ? bounded((now-previous.start)/(previous.end-previous.start),0,1) : 0;
    if (previous) current=previous.level*(.00001/previous.level)**progress;
    current=Math.max(.00001,current);
    param.cancelScheduledValues(now);param.setValueAtTime(current,now);
  }
  param.exponentialRampToValueAtTime(.00001,end);
  return {start:now,end,level:Math.max(.00001,current)};
}
const later = (param,value,time,seconds=.013) => {
  param.cancelScheduledValues(time);
  param.setTargetAtTime(value,time,seconds);
};

// All partials and samples follow the same linear path in cents. Keep the
// detune parameter free for the vibrato LFO and the live pitch wheel.
function pitchRamp(ctx,pitch,parameters){
  let from=pitch,to=pitch,start=0,end=0;
  return (target,ms)=>{
    const now=ctx.currentTime;
    from=now>=end ? to : from+(to-from)*bounded((now-start)/(end-start),0,1);
    start=now;end=now+ms/1000;to=target;
    for(const [param,initial] of parameters){
      param.cancelScheduledValues(now);
      param.setValueAtTime(initial*2**(((ms?from:to)-pitch)/12),now);
      if(ms)param.exponentialRampToValueAtTime(initial*2**((to-pitch)/12),end);
    }
  };
}

class Synth {
  constructor(context) {
    this.ctx=context; this.waves=new Map(); this.live=new Set();
    this.volume=context.createGain();
    this.limiter=context.createDynamicsCompressor();
    this.limiter.threshold.value=-13; this.limiter.ratio.value=5;
    this.pan=context.createStereoPanner?.();
    this.volume.connect(this.pan || this.limiter);this.pan?.connect(this.limiter);this.limiter.connect(context.destination);
    this.vibrato=context.createOscillator(); this.vibrato.frequency.value=5.4;
    this.depth=context.createGain(); this.depth.gain.value=0;
    this.vibrato.connect(this.depth); this.vibrato.start();
    this.noise=context.createBuffer(1,context.sampleRate,context.sampleRate);
    const samples=this.noise.getChannelData(0);
    for (let i=0;i<samples.length;i++) samples[i]=Math.random()*2-1;
  }
  controls(values) {
    const t=this.ctx.currentTime;
    this.values=values;
    later(this.volume.gain,.34*(values.expression/127)*(values.volume/127),t);
    later(this.depth.gain,55*Math.max(values.modulation,values.vibratoDepth)/127,t);
    later(this.vibrato.frequency,5.4*2**(3*(values.vibratoRate-64)/127),t);
    if(this.pan)later(this.pan.pan,(values.pan-64)/(values.pan<64?64:63),t);
    for(const voice of this.live)voice.shape?.(values);
  }
  playSample(bank,pitch,velocity,wheel,zone=null) {
    const ctx=this.ctx, t=ctx.currentTime;
    const closest=zone || bank.reduce((best,item)=>Math.abs(pitch-item.midi)<Math.abs(pitch-best.midi)?item:best);
    const source=startSampleNode(ctx,closest,pitch),amp=ctx.createGain();
    const filter=zone?ctx.createBiquadFilter():null;
    const factor=id=>2**(6*((this.values?.[id] ?? 64)-64)/127);
    source.detune.value=wheel*100;this.depth.connect(source.detune);
    const level=(zone?.gain??1)*(zone ? (zone.buffer.numberOfChannels===2 ? .73 : .68) : .82)*(velocity/127)**(zone ? .9 : .72);
    const attack=zone?.release ? .0015*factor('attack') : .004;
    amp.gain.setValueAtTime(.00001,t);amp.gain.linearRampToValueAtTime(level,t+attack);
    if(filter){
      filter.type='lowpass';filter.Q.value=.4;
      filter.frequency.value=sampleCutoff(ctx,zone,velocity);
      source.connect(filter);filter.connect(amp);
    }else source.connect(amp);
    amp.connect(this.volume);
    let finished=false, releaseStage=null;
    const voice={
      recorded:true,
      shape:values=>{
        if(!filter)return;
        later(filter.frequency,Math.min(ctx.sampleRate*.46,sampleCutoff(ctx,zone,velocity)*2**(5*(values.brightness-104)/127)),ctx.currentTime,.009);
        later(filter.Q,.4+8*values.resonance/127,ctx.currentTime);
      },
      glide:pitchRamp(ctx,pitch,[[source.playbackRate,source.playbackRate.value]]),
      bend:semitones=>{if(!finished)later(source.detune,semitones*100,ctx.currentTime,.007);},
      stop:(immediate=false)=>{
        if (finished || (releaseStage && !immediate)) return;
        const now=ctx.currentTime, end=now+(immediate ? .006 : zone?zone.release*factor('release'):.19);
        releaseStage=envelopeRelease(amp.gain,now,end,level*Math.min(1,(now-t)/attack),releaseStage);
        source.stop(end+.004);
      },
    };
    source.onended=()=>{
      finished=true;this.live.delete(voice);
      try {this.depth.disconnect(source.detune);} catch {}
      source.disconnect();filter?.disconnect();amp.disconnect();
    };
    voice.shape(this.values??normal);source.start(t);this.register(voice);return voice;
  }
  get atCapacity(){return this.live.size>=64;}
  register(voice) {
    // Long release envelopes remain audible without admitting unbounded polyphony.
    if(this.atCapacity){
      // An audition must yield to the next live key, even during release.
      const previous=[...this.live].find(v=>v.audition) || this.live.values().next().value;
      previous.audition?.();
      previous.stop(true);this.live.delete(previous);
    }
    this.live.add(voice);
  }
  play(sound,pitch,velocity,wheel) {
    // Scale Piano has a separate explicit recorded kanun program.
    const zone=sound.id!=='kanun' && studioSample(this.ctx,sound.id,pitch,velocity);
    if(zone)return this.playSample(null,pitch,velocity,wheel,zone);
    const ctx=this.ctx,t=ctx.currentTime,freq=440*2**((pitch-69)/12);
    const amp=ctx.createGain(), filter=ctx.createBiquadFilter();
    filter.type='lowpass'; filter.Q.value=.6;
    const strength=velocity/127, nyquist=ctx.sampleRate*.46;
    const {cutoff:baseCutoff,bloom,noise:attackNoise}=strikeShape(sound,freq,strength);
    filter.connect(amp); amp.connect(this.volume);
    const factor=id=>2**(6*((this.values?.[id] ?? 64)-64)/127);
    const [a,d,sustain,r]=sound.adsr,attack=a*factor('attack'),decay=d*factor('decay'),release=r;
    const peak=.29*strength**.72*sound.gain;
    const natural=age=>sound.naturalDecay ? Math.exp(-Math.max(0,age-attack)/sound.naturalDecay) : 1;
    const level=amp.gain;
    level.setValueAtTime(.00001,t); level.linearRampToValueAtTime(peak,t+attack);
    const body=Math.max(.00001,peak*sustain*natural(attack+decay));
    level.exponentialRampToValueAtTime(body,t+attack+decay);
    // A held piano or plucked string still loses energy. Continue the natural
    // decay after its ADSR body instead of sustaining an organ-like plateau.
    const naturalEnd=sound.naturalDecay ? t+attack+decay+sound.naturalDecay*Math.max(.001,Math.log(body/.00001)) : null;
    if(naturalEnd)level.exponentialRampToValueAtTime(.00001,naturalEnd);
    const normalization=1/sound.partials.reduce((sum,n)=>sum+Math.abs(n),0);
    if (!sound.studio && sound.kind==='harmonic' && !this.waves.has(sound.id)) {
      const imaginary=Float32Array.from([0,...sound.partials]);
      // Use the same explicit partial normalization as the native renderers.
      this.waves.set(sound.id,ctx.createPeriodicWave(new Float32Array(imaginary.length),imaginary,{disableNormalization:true}));
    }
    const oscillators=[], nodes=[filter,amp], sources=[];
    let releaseStage=null;
    let finished=false;
    const detach=()=>{
      if (finished) return;
      finished=true;this.live.delete(voice);
      for (const [osc] of oscillators) { try {this.depth.disconnect(osc.detune);} catch {} }
      for (const node of nodes) node.disconnect();
    };
    const tone=(wave,detune,destination,ratio=1)=>{
      const osc=ctx.createOscillator();
      if(wave)osc.setPeriodicWave(wave);
      else osc.type='sine';
      osc.frequency.value=freq*ratio;
      osc.detune.value=wheel*100+detune;
      osc.connect(destination);this.depth.connect(osc.detune);
      sources.push(osc);oscillators.push([osc,detune]);nodes.push(osc);osc.start(t);
    };
    const oscillator=(detune,volume,ratio=1)=>{
      const blend=ctx.createGain();blend.gain.value=volume*normalization;
      if(ratio>1)strikeMode(blend.gain,volume*normalization,ratio,sound,strength,t);
      blend.connect(filter);nodes.push(blend);
      tone(this.waves.get(sound.id),detune,blend,ratio);
    };
    if(sound.studio){
      const strike=studioLayers(ctx,sound,filter,nodes,tone);
      strike(t,attack,strength);
    }else if(sound.kind==='inharmonic'){
      // Bells and struck bars need their own noninteger modes. The catalog
      // bounds this to eight sine sources, and modes above Nyquist are omitted.
      for(let i=0;i<sound.ratios.length;i++)if(freq*sound.ratios[i]<nyquist && sound.partials[i])
        oscillator(0,sound.partials[i],sound.ratios[i]);
    }else{
      oscillator(sound.pair?-sound.pair*.32:0,sound.pair ? .68 : 1);
      if (sound.pair) oscillator(sound.pair*.68,.32);
    }
    if (sound.air || sound.noise) {
      const noise=ctx.createBufferSource(), color=ctx.createBiquadFilter(), gain=ctx.createGain();
      noise.buffer=this.noise;noise.loop=true;
      color.type='bandpass';color.frequency.value=Math.min(nyquist,Math.max(1000,freq*4));color.Q.value=.8;
      gain.gain.setValueAtTime(attackNoise+sound.air+.00001,t);
      gain.gain.exponentialRampToValueAtTime((sound.air||0)+.00001,t+.045);
      noise.connect(color);color.connect(gain);gain.connect(filter);noise.start(t,Math.random()*this.noise.duration);
      sources.push(noise);nodes.push(noise,color,gain);
    }
    const voice={
      shape:values=>{
        const now=ctx.currentTime,age=Math.max(0,now-t);
        const bodyCutoff=baseCutoff*2**(5*(values.brightness-104)/127);
        const transient=sound.brightnessDecay ? 1+bloom*Math.exp(-age/sound.brightnessDecay) : 1;
        filter.frequency.cancelScheduledValues(now);
        if(age<.001)filter.frequency.setValueAtTime(Math.min(nyquist,bodyCutoff*transient),now);
        else filter.frequency.linearRampToValueAtTime(Math.min(nyquist,bodyCutoff*transient),now+.013);
        if(sound.brightnessDecay)filter.frequency.setTargetAtTime(Math.min(nyquist,bodyCutoff),now+(age<.001?0:.013),sound.brightnessDecay);
        later(filter.Q,.6+12*values.resonance/127,now);
      },
      glide:pitchRamp(ctx,pitch,oscillators.map(([osc])=>[osc.frequency,osc.frequency.value])),
      bend:semitones=>{for (const [osc,detune] of oscillators) later(osc.detune,semitones*100+detune,ctx.currentTime,.007);},
      stop:(immediate=false)=>{
        if (finished || (releaseStage && !immediate)) return;
        const now=ctx.currentTime, age=Math.max(0,now-t);
        const current=(age<attack?peak*age/attack:peak*sustain**Math.min(1,(age-attack)/decay))*natural(age);
        const end=now+(immediate ? .006 : release*factor('release'));
        releaseStage=envelopeRelease(level,now,end,current,releaseStage);
        for(const source of sources)source.stop(end+.004);
      },
    };
    // At a reduced device sample rate, the top MIDI notes may have no audible
    // modes. Keep note ownership valid without leaking an empty audio graph.
    if(!sources.length){detach();return voice;}
    sources[0].onended=detach;
    if(naturalEnd)for(const source of sources)source.stop(naturalEnd+.004);
    voice.shape(this.values ?? normal);this.register(voice);return voice;
  }
}

export class PianoEngine {
  constructor({onStatus=()=>{},onChange=()=>{},createContext,loadSamples,
    clock={now:()=>performance.now(),set:(fn,ms)=>setTimeout(fn,ms),clear:id=>clearTimeout(id)}}={}) {
    this.clock=clock;
    this.onStatus=onStatus;this.onChange=onChange;
    this.createContext=createContext || (()=>new (globalThis.AudioContext || globalThis.webkitAudioContext)({latencyHint:'interactive'}));
    this.loadSamples=loadSamples || (async context=>(await import('./samples.js')).loadKanun(context));
    this.mode='internal';this.midiTuning='poly';this.melodyVoice=null;this.preset='grand-piano';this.output=null;
    this.bendRange=2;this.channels=[...PIANO_CHANNELS];this.controls={...normal};
    this.voices=new Set();this.held=new Map();this.controlOwners=new Map();this.controlClaims=new Map();this.controlOrder=0;this.noteRange=null;this.used=new Map();this.serial=0;
    this.debts=new Map();this.controlDebts=new Map();this.initialized=new Set();this.synth=null;this.starting=null;
    this.sampleTask=null;this.sampleBank=null;this.full=false;this.soundGeneration=0;this.audioGeneration=0;
  }
  get melodyOutput(){return this.mode!=='internal' && this.midiTuning==='melody';}
  get receiverRange(){return this.melodyOutput?2:Math.max(MIDI_BEND_RANGE,Math.ceil(this.bendRange+.5));}
  get activeCount(){return this.voices.size;}
  get wheelSemitones(){
    // A nearest-note anchor can already be half a semitone off center.
    const range=this.melodyOutput?Math.min(1.5,this.bendRange):this.bendRange;
    return this.controls.pitch*range;
  }
  configure(options={}) {
    const mode=options.mode??this.mode;
    if (!['midi','both','internal'].includes(mode)) throw new RangeError('Choose an available output mode.');
    const output='output' in options ? options.output : this.output;
    const channels=options.channels ? [...new Set(options.channels)].filter(x=>PIANO_CHANNELS.includes(x)) : this.channels;
    if (!channels.length) throw new RangeError('Choose at least one melodic member channel.');
    const preset=options.preset??this.preset;
    if (!presets.has(preset)) throw new RangeError('Unknown piano preset.');
    const range=options.bendRange??this.bendRange;
    if (!Number.isFinite(range)||range<0||range>24) throw new RangeError('Choose a pitch wheel range from 0 to 24 semitones.');
    const midiTuning=options.midiTuning??this.midiTuning;
    if (!['poly','melody'].includes(midiTuning)) throw new RangeError('Choose an available MIDI tuning mode.');
    const routeChanged=mode!==this.mode || midiTuning!==this.midiTuning || output!==this.output || channels.join()!==this.channels.join();
    const soundChanged=preset!==this.preset;
    if (routeChanged || soundChanged) this.panic();
    if(soundChanged)this.soundGeneration++;
    this.mode=mode;this.midiTuning=midiTuning;this.output=output;this.channels=channels;this.preset=preset;
    if (routeChanged) {this.initialized.clear();this.used.clear();this.flushDebt();}
    const previousRange=this.receiverRange, wheelChanged=range!==this.bendRange;
    this.bendRange=range;
    if (this.receiverRange!==previousRange) this.initialized.clear();
    if (wheelChanged)this.updateBends();
    if(this.mode!=='midi' && this.synth && preset!=='kanun')warmRange(this.synth.ctx,preset);
    if (preset==='kanun-sampled' && this.synth && this.mode!=='midi') void this.preloadSamples();
    this.onChange();
  }
  startAudio(){
    if (this.mode==='midi') return Promise.resolve(true);
    if (this.starting && this.startingContext===this.synth?.ctx && this.synth.ctx.state!=='closed') return this.starting;
    try {
      if (!this.synth || this.synth.ctx.state==='closed') {
        this.synth=new Synth(this.createContext());this.synth.controls(this.controls);
        this.sampleTask=null;this.sampleBank=null;this.audioGeneration++;
        if(this.preset!=='kanun')warmRange(this.synth.ctx,this.preset);
      }
      if(this.preset==='kanun-sampled') void this.preloadSamples();
      if (this.synth.ctx.state==='running') return Promise.resolve(true);
      const ctx=this.synth.ctx;
      const task=Promise.resolve(ctx.resume()).then(()=>this.synth?.ctx===ctx && ctx.state==='running')
        .catch(()=>{if(this.synth?.ctx===ctx)this.onStatus('Audio could not start.');return false;})
        .finally(()=>{if(this.starting===task){this.starting=null;this.startingContext=null;}});
      this.starting=task;this.startingContext=ctx;
      return task;
    } catch {this.onStatus('Audio could not start.');return Promise.resolve(false);}
  }
  // Auditions share the existing graph and recordings, but never claim a
  // performance key, reconfigure the selected sound, or send anything to MIDI.
  stopPreview(immediate=true){
    const pending=this.preview;
    if(!pending)return;
    this.preview=null;clearTimeout(pending.timer);
    pending.voice?.stop(immediate);pending.onEnd();
  }
  async previewSound(id,pitch=60,onEnd=()=>{}){
    const sound=presets.get(id);
    if(!sound || this.mode==='midi' || !Number.isFinite(pitch) || pitch<0 || pitch>127)return false;
    this.stopPreview();
    const pending=this.preview={onEnd};
    const ready=await this.startAudio();
    if(this.preview!==pending)return false;
    if(!ready){this.stopPreview();return false;}
    const synth=this.synth;
    const bank=sound.kind==='sample'?await this.preloadSamples():null;
    if(id!=='kanun')await warmInstrument(synth.ctx,id,pitch,100);
    if(this.preview!==pending)return false;
    if(synth!==this.synth || synth.atCapacity || synth.ctx.state!=='running' || (sound.kind==='sample'&&!bank)){
      this.stopPreview();return false;
    }
    try{
      pending.voice=bank?synth.playSample(bank,pitch,100,0):synth.play(sound,pitch,100,0);
      pending.voice.audition=()=>{if(this.preview===pending)this.stopPreview();};
      pending.timer=setTimeout(()=>{if(this.preview===pending)this.stopPreview(false);},1050);
      return true;
    }catch{this.stopPreview();return false;}
  }
  preloadSamples() {
    if (this.sampleTask) return this.sampleTask;
    if (!this.synth) return Promise.resolve(null);
    const synth=this.synth,generation=this.audioGeneration;
    this.sampleTask=Promise.resolve().then(()=>this.loadSamples(synth.ctx)).then(bank=>{
      if (!Array.isArray(bank) || !bank.length || !bank.every(x=>Number.isFinite(x.midi)&&x.buffer?.duration>0))
        throw Error('No playable samples.');
      if (this.synth!==synth || this.audioGeneration!==generation)return null;
      this.sampleBank=bank;return bank;
    }).catch(()=>{
      if (this.synth===synth && this.audioGeneration===generation) {
        this.sampleTask=null;
        if(this.mode!=='midi' && (this.preset==='kanun-sampled' || [...this.voices].some(v=>v.preset==='kanun-sampled')))this.onStatus('Kanun samples could not load. Select modeled Kanun or retry.');
      }
      return null;
    });
    return this.sampleTask;
  }
  send(bytes,port=this.output){
    if (!port || port.state==='disconnected') return false;
    try {return port.send(bytes)!==false;} catch {return false;}
  }
  sendControl(cc,value){
    const id=this.output?.id??this.output;
    const sent=this.send([0xb0,cc,value]);
    if(!id)return sent;
    if(sent){
      const debt=this.controlDebts.get(id);debt?.delete(cc);if(!debt?.size)this.controlDebts.delete(id);
    }else{
      if(!this.controlDebts.has(id))this.controlDebts.set(id,new Map());
      this.controlDebts.get(id).set(cc,value);
    }
    return sent;
  }
  flushDebt(){
    const port=this.output,id=port?.id??port,debt=this.debts.get(id),controls=this.controlDebts.get(id);
    if (!debt && !controls) return true;
    // Recover a missed Note Off on its own member. Lifting the common pedal
    // here would also silence unrelated sustained notes on a live route.
    if (debt && (this.melodyOutput || this.controls.sustain<64) && !this.send([0xb0,64,0])) return false;
    for (const channel of [...(debt ?? [])]) {
      const ctrl=0xb0+channel-1;
      if (!this.send([ctrl,120,0])||!this.send([ctrl,123,0])||!this.send([0xe0+channel-1,0,64])) return false;
      debt.delete(channel);
    }
    this.debts.delete(id);
    for(const [cc,value] of controls ?? []){
      if(!this.send([0xb0,cc,value]))return false;
      controls.delete(cc);
    }
    this.controlDebts.delete(id);return true;
  }
  remember(member,port=this.output){
    const id=port?.id??port;
    if (!id) return;
    if(!this.debts.has(id))this.debts.set(id,new Set());
    this.debts.get(id).add(member);
  }
  sendBendRange(member){
    const status=0xb0+member-1;
    for (const [cc,value] of [[101,0],[100,0],[6,this.receiverRange],[38,0],[101,127],[100,127]]) {
      if (!this.send([status,cc,value])) return false;
    }
    return true;
  }
  initMember(member){
    if (this.initialized.has(member)) return true;
    if (!this.sendBendRange(member)) return false;
    this.initialized.add(member);return true;
  }
  bendAmount(voice){
    const fraction=((voice.position??voice.pitch)-voice.note+this.wheelSemitones)/this.receiverRange;
    return bounded(Math.round(8192+fraction*(fraction<0?8192:8191)),0,16383);
  }
  fitsBend(voice,pitch){
    return Math.abs(pitch-voice.note+this.wheelSemitones)<=this.receiverRange;
  }
  updateBends(){
    for(const voice of this.voices){
      // A released MPE member's pedal tail keeps the tuning at Note Off.
      // Melody holds its actual gate open and still follows the wheel.
      if(!voice.down && voice!==this.melodyVoice && this.mode!=='internal')continue;
      if(voice.member)this.bendVoice(voice);
      voice.sound?.bend(this.wheelSemitones);
    }
  }
  sendBend(voice){
    const amount=this.bendAmount(voice);
    if(!this.initMember(voice.member) || !this.send([0xe0+voice.member-1,amount&127,amount>>7])){
      voice.bendPending=true;
      this.onStatus('MIDI output unavailable.');
      return false;
    }
    voice.bendPending=false;voice.lastBend=amount;voice.lastRange=this.receiverRange;
    return true;
  }
  bendVoice(voice){
    if(!voice.down && voice!==this.melodyVoice)return false;
    // A long slide may outgrow the receiver's bend range. Change only this
    // finger's anchor, sending the new bend before Note On, with no reset.
    if(voice.position!=null && !this.fitsBend(voice,voice.position)){
      const member=voice.member;
      if(!this.send([0x80+member-1,voice.note,0])){
        // The old gate is still live. Retry from that anchor on the next
        // update, never schedule an unrelated attack to kill this finger.
        voice.bendPending=true;this.onStatus('MIDI output unavailable.');return false;
      }
      const target=Math.round(voice.pitch);
      voice.note=Math.abs(voice.position-target+this.wheelSemitones)<=this.receiverRange
        ? target : Math.round(voice.position);
      for(let attempt=0;attempt<2;attempt++){
        if(this.sendBend(voice) && this.send([0x90+member-1,voice.note,voice.velocity]))return true;
      }
      // Neither attack arrived after the successful Note Off. Do not keep
      // sending bends or a later Note Off for a gate the receiver never got.
      this.remember(member);voice.member=null;
      if(voice===this.melodyVoice)this.melodyVoice=null;
      if(this.mode==='midi'){this.retire(voice);this.syncMelody();}
      this.onStatus('MIDI output unavailable.');this.onChange();return false;
    }
    return this.sendBend(voice);
  }
  stopSlide(voice){
    voice.ramp=null;
    if(voice.slide==null)return;
    this.clock.clear(voice.slide);voice.slide=null;
  }
  glide(owner,pitch,ms){
    const voice=this.held.get(String(owner));
    if(!voice || !Number.isFinite(ms) || ms<=0 || !Number.isFinite(pitch) ||
       pitch<0 || pitch>127 || !noteInRange(pitch,this.noteRange))return false;
    if(voice.sound && !this.synth.live.has(voice.sound))return false;
    // A new touch can arrive before the first timer tick. Sample the old
    // ramp at event time just as the local Web Audio ramp does.
    const start=this.clock.now(),from=voice.ramp?.(start) ?? voice.position ?? voice.pitch;
    this.stopSlide(voice);
    voice.pitch=pitch;
    voice.sound?.glide(pitch,ms);
    const ramp=now=>now>=start+ms?pitch:from+(pitch-from)*bounded((now-start)/ms,0,1);
    voice.ramp=ramp;
    if(this.mode==='internal')return true;
    // Stamp the held pitch at the start of a gesture. A DAW interpolating
    // between sparse bend events should not start sliding during the hold.
    const step=(first=false)=>{
      if(voice.ramp!==ramp || !voice.down || this.held.get(voice.owner)!==voice)return;
      const now=first?start:this.clock.now(),remaining=start+ms-now;
      voice.position=ramp(now);
      if(voice.member)this.bendVoice(voice);
      if(voice.ramp!==ramp)return;
      if(remaining<=0){voice.ramp=null;voice.slide=null;}
      else voice.slide=this.clock.set(step,Math.min(5,remaining));
    };
    step(true);return true;
  }
  startMember(voice){
    if (!this.output) return;
    // After Note Off the DAW owns the pedal tail. Keep its member untouched
    // while possible, but never count it as a physically held key.
    const owners=new Map();
    for(const v of this.voices)if(v.member)owners.set(v.member,v);
    const free=this.channels.filter(ch=>!owners.get(ch)?.down)
      .sort((a,b)=>(this.used.get(a)||0)-(this.used.get(b)||0));
    const bend=this.bendAmount(voice);
    // A slide may reach the same pitch with a very different MIDI note
    // and bend. Compare the actual last wire value, even if the wheel moved.
    const matches=ch=>owners.get(ch)?.lastBend===bend && owners.get(ch).lastRange===this.receiverRange;
    const member=free.findLast(ch=>owners.get(ch)?.note===voice.note && matches(ch))
      ?? free.find(ch=>!owners.has(ch))
      ?? free.find(matches)
      ?? free[0];
    if (!member) {
      if(!this.full){this.full=true;this.onStatus('All MIDI voice channels are in use.');}
      return;
    }
    const previous=owners.get(member);
    if(previous){
      // Its Note Off was already sent. Detach before any later source cleanup
      // can send All Sound Off to the new owner. Local audio sustains separately.
      previous.member=null;
      if(this.mode==='midi')this.voices.delete(previous);
    }
    this.attackMember(voice,member);
  }
  attackMember(voice,member){
    if (!this.flushDebt()) return;
    if (!this.initialized.size) {
      // Zone-wide controllers belong on the common channel. Pitch already combines
      // the wheel and tuning on each member, so the common pitch wheel stays centered.
      if (!this.send([0xe0,0,64])) return;
      for (const control of new Set(['expression','modulation','sustain',...this.controlClaims.keys()])) {
        const cc=controlNumber(control);if(cc==null)continue;
        if (!this.sendControl(cc,this.melodyOutput && control==='sustain'?0:this.controls[control])) return;
      }
    }
    // An inactive Melody finger can move while another one owns the output.
    // On return it needs one attack, anchored at its current position.
    if(voice.position!=null)voice.note=Math.round(voice.position);
    voice.member=member;
    if (!this.sendBend(voice)||!this.send([0x90+member-1,voice.note,voice.velocity])) {
      this.remember(member);voice.member=null;this.onStatus('MIDI output unavailable.');return;
    }
    this.used.set(member,++this.serial);this.full=false;
  }
  syncMelody(){
    if (!this.melodyOutput || !this.output) return;
    const previous=this.melodyVoice;
    const held=[...this.held.values()].at(-1);
    const next=held || (this.controls.sustain>=64 && this.voices.has(previous)?previous:null);
    if (next===previous) return;
    if (previous) {
      if (!this.send([0x80,previous.note,0])) this.remember(1);
      previous.member=null;
      if (!previous.down && this.mode==='midi') this.voices.delete(previous);
      if (!next && !this.send([0xe0,0,64])) this.remember(1);
    }
    this.melodyVoice=null;
    if (next) {
      this.attackMember(next,1);
      if (next.member) this.melodyVoice=next;
    }
  }
  setNoteRange(value){
    const next=normalizeNoteRange(value);if(next===undefined)return false;
    this.noteRange=next;
    for(const voice of [...this.voices])if(!noteInRange(voice.pitch,next))this.retire(voice,true);
    this.syncMelody();this.onChange();return true;
  }
  noteOn(owner,pitch,velocity=96,padPreset=this.preset){
    const instrument=chordPresets.get(padPreset) ?? presets.get(this.preset);
    if (!Number.isFinite(pitch)||pitch<0||pitch>127 || !Number.isFinite(velocity)) return false;
    if (velocity<=0) return this.noteOff(owner);
    if (!noteInRange(pitch,this.noteRange)) {this.noteOff(owner);return false;}
    owner=String(owner);
    if (this.held.has(owner)) this.releaseKey(this.held.get(owner));
    if(this.voices.size>=96 && this.mode==='both'){
      // Long pedals can outlive the local synth's 64-voice pool.
      for(const v of this.voices)if(!v.down && !v.member && !this.synth?.live.has(v.sound))this.voices.delete(v);
    }
    if (this.voices.size>=96) return false;
    const voice={owner,pitch,preset:instrument.id,note:Math.round(pitch),velocity:byte(velocity)||1,down:true,member:null,sound:null};
    if (!this.melodyOutput && this.mode!=='internal') {
      this.startMember(voice);
      if(this.mode==='midi' && this.output && !voice.member){this.onChange();return false;}
    }
    this.voices.add(voice);this.held.set(owner,voice);
    if (this.melodyOutput) {
      this.syncMelody();
      if(this.mode==='midi' && this.output && !voice.member){
        this.retire(voice);this.syncMelody();this.onChange();return false;
      }
    }
    if (this.mode!=='midi') {
      void this.startAudio();
      const synth=this.synth,soundGeneration=this.soundGeneration,audioGeneration=this.audioGeneration;
      if (synth && instrument.kind==='sample') {
        const play=bank=>{
          if (bank && this.voices.has(voice) && voice.down && this.synth===synth &&
              this.soundGeneration===soundGeneration && this.audioGeneration===audioGeneration)
            voice.sound=synth.playSample(bank,voice.pitch,voice.velocity,this.wheelSemitones);
        };
        if (this.sampleBank) play(this.sampleBank);else void this.preloadSamples().then(play);
      } else if (synth) voice.sound=synth.play(instrument,pitch,voice.velocity,this.wheelSemitones);
    }
    this.onChange();return true;
  }
  noteOff(owner){
    const voice=this.held.get(String(owner));
    if (!voice) return false;
    this.releaseKey(voice);this.syncMelody();
    this.onChange();return true;
  }
  releaseKey(voice){
    // Sample before cancelling. A pedal catches the pitch at key-up, even
    // when that falls between two MIDI ticks or there is no MIDI output.
    const held=this.controls.sustain>=64 ? voice.ramp?.(this.clock.now()) : undefined;
    this.stopSlide(voice);
    if(held!=null){
      // Never re-attack on lift. If the next key would be needed, keep
      // the last playable position in both the synth and the receiver.
      if(!voice.member || this.fitsBend(voice,held)){
        if(voice.position!==held){
          voice.position=held;
          if(voice.member)this.bendVoice(voice);
        }
      }
      voice.pitch=voice.position;
      voice.sound?.glide(voice.position,0);
    }
    this.held.delete(voice.owner);voice.down=false;
    if (!this.melodyOutput && voice.member) {
      // Retry a lost pedal edge before key-up so the receiver sustains it.
      if(this.controlDebts.get(this.output?.id??this.output)?.has(64))this.sendControl(64,this.controls.sustain);
      if (!this.send([0x80+voice.member-1,voice.note,0])) this.remember(voice.member);
      this.used.set(voice.member,++this.serial);
    }
    if (this.controls.sustain<64 || (this.mode==='midi' && !voice.member)) this.retire(voice);
  }
  retire(voice,cut=false){
    this.stopSlide(voice);
    if(cut && voice.member && !this.melodyOutput){
      if(voice.down && !this.send([0x80+voice.member-1,voice.note,0]))this.remember(voice.member);
      if(!this.send([0xb0+voice.member-1,120,0]))this.remember(voice.member);
    }
    if (this.held.get(voice.owner)===voice)this.held.delete(voice.owner);
    voice.sound?.stop(cut);this.voices.delete(voice);this.full=false;
  }
  control(name,value,source='screen'){
    name=canonicalPanelAction(name);
    if ((!Object.hasOwn(normal,name)&&!customAction(name))||!Number.isFinite(Number(value))) return false;
    value=name==='pitch'?bounded(Number(value),-1,1):byte(name==='sustain' && value===true?127:value);
    source=String(source);
    const claims=this.controlClaims.get(name) ?? new Map();
    if(name==='sustain' && value<64)claims.delete(source);
    else claims.set(source,{value,order:++this.controlOrder});
    if(claims.size)this.controlClaims.set(name,claims);else this.controlClaims.delete(name);
    this.applyControlClaims(name);return true;
  }
  applyControlClaims(name){
    const claims=[...(this.controlClaims.get(name)?.entries() ?? [])];
    const latest=claims.sort((a,b)=>b[1].order-a[1].order)[0];
    if(latest)this.controlOwners.set(name,latest[0]);else this.controlOwners.delete(name);
    const value=name==='sustain'?Math.max(0,...claims.map(([,c])=>c.value)):(latest?.[1].value ?? initialControl(name));
    if(value===this.controls[name]){
      if(name==='pitch'){
        for(const v of this.voices)if(v.member && v.bendPending)this.bendVoice(v);
      }else{
        const cc=controlNumber(name);
        if(this.controlDebts.get(this.output?.id??this.output)?.has(cc))this.sendControl(cc,value);
      }
      return;
    }
    this.controls[name]=value;
    if(name==='pitch'){
      this.updateBends();
    }else{
      const cc=controlNumber(name),wireControl=!(this.melodyOutput&&name==='sustain');
      // sendControl queues failed CCs by port. A missed control is not a
      // missed note release and must not schedule panic on every held key.
      if(cc!=null&&wireControl&&this.output&&this.mode!=='internal')this.sendControl(cc,value);
      if(name==='sustain'&&value<64){for(const v of [...this.voices])if(!v.down)this.retire(v);this.syncMelody();}
      if(name!=='sustain')this.synth?.controls(this.controls);
    }
    this.onChange();
  }
  releaseControl(source){
    // CC121 can lift a Melody pedal and reset a large wheel bend together.
    // End its gate first so recentering cannot re-attack a released key.
    for(const name of new Set(['sustain',...this.controlClaims.keys()])){
      const claims=this.controlClaims.get(name);
      if(!claims?.delete(String(source)))continue;
      if(!claims.size)this.controlClaims.delete(name);this.applyControlClaims(name);
    }
  }
  releaseSource(prefix){
    for(const voice of [...this.voices])if(voice.owner.startsWith(prefix))this.retire(voice,true);
    for(const [name,claims] of [...this.controlClaims]){
      let changed=false;
      for(const owner of [...claims.keys()])if(owner.startsWith(prefix)){claims.delete(owner);changed=true;}
      if(!claims.size)this.controlClaims.delete(name);
      if(changed)this.applyControlClaims(name);
    }
    this.syncMelody();this.onChange();
  }
  handleMIDI(data,{source='midi',mapNote=n=>n}={}){
    const message=parseMIDI(data);
    if (!message) return null;
    const owner=String(source)+':'+message.channel+':';
    if(message.type==='noteon') this.noteOn(owner+message.note,mapNote(message.note,message),message.velocity);
    else if(message.type==='noteoff') this.noteOff(owner+message.note);
    else if(message.type==='control') this.control(message.control,message.value,owner);
    else if(message.type==='reset') this.releaseControl(owner);
    else this.releaseSource(owner);
    return message;
  }
  panic(){
    this.stopPreview();
    for(const voice of this.voices)this.stopSlide(voice);
    if(this.mode!=='internal' && this.output){
      const pedalReset=this.sendControl(64,0);
      for(const voice of this.voices) if(voice.member && (voice.down || voice===this.melodyVoice) && !this.send([0x80+voice.member-1,voice.note,0]))this.remember(voice.member);
      for(const member of this.used.keys()){
        const b=0xb0+member-1;
        const silenced=this.send([b,120,0]),released=this.send([b,123,0]),centered=this.send([0xe0+member-1,0,64]);
        if(!pedalReset||!silenced||!released||!centered)this.remember(member);
      }
      this.sendControl(1,0);this.sendControl(11,127);
      for(const action of this.controlClaims.keys()){const cc=controlNumber(action);if(cc!=null&&!['modulation','expression','sustain'].includes(action))this.sendControl(cc,initialControl(action));}
    }
    for(const v of this.synth?.live||[]) v.stop(true);
    this.initialized.clear();
    this.melodyVoice=null;this.voices.clear();this.held.clear();this.controlOwners.clear();this.controlClaims.clear();this.controls={...normal};this.full=false;
    this.synth?.controls(this.controls);this.onChange();
  }
}
