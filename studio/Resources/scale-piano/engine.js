// SPDX-License-Identifier: AGPL-3.0-or-later
import {panelControls,controlCC,customAction,canonicalPanelAction} from '../mobile-studio/panel-controls.js';
import {normalizeNoteRange,noteInRange} from '../mobile-studio/note-range.js';
// Member channels carry a single tuned pitch. Channel 1 carries common expression.
export const PIANO_CHANNELS = Object.freeze([2,3,4,5,6,7,8,9,11,12,13,14,15,16]);
export const MIDI_BEND_RANGE = 12;
const bounded = (x, low, high) => Math.min(high, Math.max(low, x));
const byte = x => bounded(Math.round(x), 0, 127);
const normal = { ...Object.fromEntries(panelControls.map(c=>[c.action,c.initial])), pitch:0, expression:127, modulation:0, sustain:0 };
const initialControl=name=>normal[name] ?? 0;
const ccNumber = { ...controlCC, expression:11, modulation:1, sustain:64 };
const controlNumber=name=>ccNumber[name] ?? (customAction(name)?Number(name.slice(3)):null);

// Harmonic series, envelope times (s), brightness (Hz), string pairs (cents),
// and the breath/pick transient describe synthesized instruments, not recordings.
const patch = (id,group,en,tr,partials,adsr,cutoff,extras={}) => ({
  id,group,name:{en,tr},partials,adsr,cutoff,...extras,
});
export const PIANO_PRESETS = Object.freeze([
  patch('grand-piano','keys','Grand piano','Kuyruklu piyano',[1,.64,.30,.27,.12,.09,.06,.04],[.006,1.35,.12,.46],7200,{pair:2.3,noise:.12}),
  patch('electric-piano','keys','Electric piano','Elektrik piyano',[1,.14,.41,.03,.09,.02,.13],[.008,1.15,.20,.55],5900,{pair:.8}),
  patch('drawbar-organ','keys','Drawbar organ','Çekme çubuklu org',[1,.68,.5,.33,0,.3,0,.2],[.012,.10,.83,.09],7900),
  patch('baglama','turkish','Bağlama','Bağlama',[1,.72,.29,.48,.20,.30,.10,.17,.07,.09],[.004,.78,.13,.27],6100,{pair:4.8,noise:.27}),
  patch('oud','turkish','Oud','Ud',[1,.6,.32,.18,.07,.05,.025],[.005,.59,.075,.30],3350,{pair:2,noise:.30}),
  patch('kanun-sampled','turkish','Kanun · recorded','Kanun · kayıt',[],[],0),
  patch('kanun','turkish','Kanun','Kanun',[1,.75,.58,.35,.39,.23,.30,.13,.15,.09,.08],[.002,1.05,.08,.57],9600,{pair:7,noise:.12}),
  patch('ney','turkish','Ney','Ney',[1,.06,.21,.025,.09,.016,.04],[.13,.30,.78,.19],3700,{air:.24,noise:.16}),
  patch('tanbur','turkish','Tanbur','Tanbur',[1,.54,.35,.21,.19,.15,.12,.07,.05,.05,.04,.035],[.005,1.52,.13,.67],5400,{pair:1.2,noise:.17}),
  patch('kemence','turkish','Kemençe','Kemençe',[1,.79,.57,.33,.40,.21,.16,.14,.09,.07],[.07,.20,.80,.16],4150,{air:.065}),
  patch('mey','turkish','Mey','Mey',[1,.08,.69,.04,.38,.03,.20,.02,.09],[.05,.16,.72,.15],2550,{air:.085}),
  patch('analog-lead','synth','Analog lead','Analog solo',[1,.53,.34,.25,.20,.17,.14,.13,.11,.10,.09,.08],[.012,.24,.70,.14],6100,{pair:5.5}),
  patch('warm-pad','synth','Warm pad','Sıcak pad',[1,.42,.26,.12,.10,.065,.036,.019],[.36,.70,.71,.92],2950,{pair:7}),
  patch('pulse-keys','synth','Pulse keys','Darbe dalgası tuşları',[1,.58,.12,.36,.29,.10,.20,.17,.085],[.014,.43,.38,.24],5300),
  patch('sub-bass','synth','Sub bass','Derin bas',[1,.23,.065,.018],[.014,.24,.64,.18],1450),
]);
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
  playSample(bank,pitch,velocity,wheel) {
    const ctx=this.ctx, t=ctx.currentTime;
    const closest=bank.reduce((best,item)=>Math.abs(pitch-item.midi)<Math.abs(pitch-best.midi)?item:best);
    const source=ctx.createBufferSource(),amp=ctx.createGain();
    source.buffer=closest.buffer;source.playbackRate.value=2**((pitch-closest.midi)/12);
    source.detune.value=wheel*100;this.depth.connect(source.detune);
    const level=.82*(velocity/127)**.72;
    amp.gain.setValueAtTime(.00001,t);amp.gain.linearRampToValueAtTime(level,t+.004);
    source.connect(amp);amp.connect(this.volume);
    let finished=false, releaseStage=null;
    const voice={
      bend:semitones=>{if(!finished)later(source.detune,semitones*100,ctx.currentTime,.007);},
      stop:(immediate=false)=>{
        if (finished || (releaseStage && !immediate)) return;
        const now=ctx.currentTime, end=now+(immediate ? .006 : .19);
        releaseStage=envelopeRelease(amp.gain,now,end,level*Math.min(1,(now-t)/.004),releaseStage);
        source.stop(end+.004);
      },
    };
    source.onended=()=>{
      finished=true;this.live.delete(voice);
      try {this.depth.disconnect(source.detune);} catch {}
      source.disconnect();amp.disconnect();
    };
    source.start(t);this.register(voice);return voice;
  }
  register(voice) {
    // Long release envelopes remain audible without admitting unbounded polyphony.
    if(this.live.size>=64){
      const previous=this.live.values().next().value;
      previous.stop(true);this.live.delete(previous);
    }
    this.live.add(voice);
  }
  play(sound,pitch,velocity,wheel) {
    const ctx=this.ctx,t=ctx.currentTime,freq=440*2**((pitch-69)/12);
    const amp=ctx.createGain(), filter=ctx.createBiquadFilter();
    filter.type='lowpass'; filter.Q.value=.6;
    const strength=velocity/127, nyquist=ctx.sampleRate*.46;
    filter.frequency.value=Math.min(nyquist,Math.max(2*freq,sound.cutoff*(.55+.45*strength)));
    filter.connect(amp); amp.connect(this.volume);
    const factor=id=>2**(6*((this.values?.[id] ?? 64)-64)/127);
    const [a,d,sustain,r]=sound.adsr,attack=a*factor('attack'),decay=d*factor('decay'),release=r;
    const peak=.29*strength**.72,baseCutoff=filter.frequency.value;
    const level=amp.gain;
    level.setValueAtTime(.00001,t); level.linearRampToValueAtTime(peak,t+attack);
    level.exponentialRampToValueAtTime(Math.max(.00001,peak*sustain),t+attack+decay);
    if (!this.waves.has(sound.id)) {
      const imaginary=Float32Array.from([0,...sound.partials]);
      this.waves.set(sound.id,ctx.createPeriodicWave(new Float32Array(imaginary.length),imaginary));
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
    const string=(detune,volume)=>{
      const osc=ctx.createOscillator(), blend=ctx.createGain();
      osc.setPeriodicWave(this.waves.get(sound.id));osc.frequency.value=freq;
      osc.detune.value=wheel*100+detune; blend.gain.value=volume;
      osc.connect(blend);blend.connect(filter);this.depth.connect(osc.detune);
      sources.push(osc);oscillators.push([osc,detune]);nodes.push(osc,blend);osc.start(t);
    };
    string(sound.pair?-sound.pair*.32:0,sound.pair ? .68 : 1);
    if (sound.pair) string(sound.pair*.68,.32);
    if (sound.air || sound.noise) {
      const noise=ctx.createBufferSource(), color=ctx.createBiquadFilter(), gain=ctx.createGain();
      noise.buffer=this.noise;noise.loop=true;
      color.type='bandpass';color.frequency.value=Math.min(nyquist,Math.max(1000,freq*4));color.Q.value=.8;
      gain.gain.setValueAtTime((sound.noise||0)+(sound.air||0)+.00001,t);
      gain.gain.exponentialRampToValueAtTime((sound.air||0)+.00001,t+.045);
      noise.connect(color);color.connect(gain);gain.connect(filter);noise.start(t);
      sources.push(noise);nodes.push(noise,color,gain);
    }
    const voice={
      shape:values=>{later(filter.frequency,Math.min(nyquist,baseCutoff*2**(5*(values.brightness-104)/127)),ctx.currentTime);later(filter.Q,.6+12*values.resonance/127,ctx.currentTime);},
      bend:semitones=>{for (const [osc,detune] of oscillators) later(osc.detune,semitones*100+detune,ctx.currentTime,.007);},
      stop:(immediate=false)=>{
        if (finished || (releaseStage && !immediate)) return;
        const now=ctx.currentTime, age=Math.max(0,now-t);
        const current=age<attack?peak*age/attack:peak*sustain**Math.min(1,(age-attack)/decay);
        const end=now+(immediate ? .006 : release*factor('release'));
        releaseStage=envelopeRelease(level,now,end,current,releaseStage);
        for(const source of sources)source.stop(end+.004);
      },
    };
    sources[0].onended=detach;
    voice.shape(this.values ?? normal);this.register(voice);return voice;
  }
}

export class PianoEngine {
  constructor({onStatus=()=>{},onChange=()=>{},createContext,loadSamples}={}) {
    this.onStatus=onStatus;this.onChange=onChange;
    this.createContext=createContext || (()=>new (globalThis.AudioContext || globalThis.webkitAudioContext)({latencyHint:'interactive'}));
    this.loadSamples=loadSamples || (async context=>(await import('./samples.js')).loadKanun(context));
    this.mode='internal';this.midiTuning='poly';this.melodyVoice=null;this.preset='grand-piano';this.output=null;
    this.bendRange=2;this.channels=[...PIANO_CHANNELS];this.controls={...normal};
    this.voices=new Set();this.held=new Map();this.controlOwners=new Map();this.controlClaims=new Map();this.controlOrder=0;this.noteRange=null;this.used=new Map();this.serial=0;
    this.debts=new Map();this.controlDebts=new Map();this.initialized=new Set();this.synth=null;this.starting=null;
    this.sampleTask=null;this.sampleBank=null;this.full=false;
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
    if (routeChanged) this.panic();
    this.mode=mode;this.midiTuning=midiTuning;this.output=output;this.channels=channels;this.preset=preset;
    if (routeChanged) {this.initialized.clear();this.used.clear();this.flushDebt();}
    const previousRange=this.receiverRange, wheelChanged=range!==this.bendRange;
    this.bendRange=range;
    if (this.receiverRange!==previousRange) this.initialized.clear();
    if (wheelChanged) for (const voice of this.voices) {
      if (voice.member) {this.initMember(voice.member);this.bendVoice(voice);}
      voice.sound?.bend(this.wheelSemitones);
    }
    if (preset==='kanun-sampled' && this.synth && this.mode!=='midi') void this.preloadSamples();
    this.onChange();
  }
  startAudio(){
    if (this.mode==='midi') return Promise.resolve(true);
    if (this.starting) return this.starting;
    try {
      if (!this.synth || this.synth.ctx.state==='closed') {
        this.synth=new Synth(this.createContext());this.synth.controls(this.controls);
        this.sampleTask=null;this.sampleBank=null;
      }
      if(this.preset==='kanun-sampled') void this.preloadSamples();
      if (this.synth.ctx.state==='running') return Promise.resolve(true);
      const ctx=this.synth.ctx;
      this.starting=Promise.resolve(ctx.resume()).then(()=>ctx.state==='running')
        .catch(()=>{this.onStatus('Audio could not start.');return false;})
        .finally(()=>{this.starting=null;});
      return this.starting;
    } catch {this.onStatus('Audio could not start.');return Promise.resolve(false);}
  }
  preloadSamples() {
    if (this.sampleTask) return this.sampleTask;
    if (!this.synth) return Promise.resolve(null);
    const synth=this.synth;
    this.sampleTask=Promise.resolve().then(()=>this.loadSamples(synth.ctx)).then(bank=>{
      if (!Array.isArray(bank) || !bank.length || !bank.every(x=>Number.isFinite(x.midi)&&x.buffer?.duration>0))
        throw Error('No playable samples.');
      if (this.synth===synth) this.sampleBank=bank;
      return bank;
    }).catch(()=>{
      if (this.synth===synth) {this.sampleTask=null;this.onStatus('Kanun samples could not load. Select modeled Kanun or retry.');}
      return null;
    });
    return this.sampleTask;
  }
  send(bytes,port=this.output){
    if (!port || port.state==='disconnected') return false;
    try {port.send(bytes);return true;} catch {return false;}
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
    if (debt && !this.send([0xb0,64,0])) return false;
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
  remember(member){
    const id=this.output?.id??this.output;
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
  bendVoice(voice){
    const fraction=(voice.pitch-voice.note+this.wheelSemitones)/this.receiverRange;
    const amount=bounded(Math.round(8192+fraction*(fraction<0?8192:8191)),0,16383);
    return this.send([0xe0+voice.member-1,amount&127,amount>>7]);
  }
  startMember(voice){
    if (!this.output) return;
    const occupied=new Set([...this.voices].map(v=>v.member));
    const available=this.channels.filter(ch=>!occupied.has(ch)).sort((a,b)=>(this.used.get(a)||0)-(this.used.get(b)||0));
    const member=available[0];
    if (!member) {
      if(!this.full){this.full=true;this.onStatus('All MIDI voice channels are in use.');}
      return;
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
    voice.member=member;
    if (!this.initMember(member)||!this.bendVoice(voice)||!this.send([0x90+member-1,voice.note,voice.velocity])) {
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
  noteOn(owner,pitch,velocity=96){
    if (!Number.isFinite(pitch)||pitch<0||pitch>127 || !Number.isFinite(velocity)) return false;
    if (velocity<=0) return this.noteOff(owner);
    if (!noteInRange(pitch,this.noteRange)) {this.noteOff(owner);return false;}
    owner=String(owner);
    if (this.held.has(owner)) this.releaseKey(this.held.get(owner));
    if (this.voices.size>=96) return false;
    const voice={owner,pitch,note:Math.round(pitch),velocity:byte(velocity)||1,down:true,member:null,sound:null};
    this.voices.add(voice);this.held.set(owner,voice);
    if (this.melodyOutput) this.syncMelody();
    else if (this.mode!=='internal') this.startMember(voice);
    if (this.mode!=='midi') {
      void this.startAudio();
      if (this.synth && this.preset==='kanun-sampled') {
        const play=bank=>{
          if (bank && this.voices.has(voice) && voice.down)
            voice.sound=this.synth.playSample(bank,pitch,voice.velocity,this.wheelSemitones);
        };
        if (this.sampleBank) play(this.sampleBank);else void this.preloadSamples().then(play);
      } else if (this.synth) voice.sound=this.synth.play(presets.get(this.preset),pitch,voice.velocity,this.wheelSemitones);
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
    this.held.delete(voice.owner);voice.down=false;
    if (!this.melodyOutput && voice.member && !this.send([0x80+voice.member-1,voice.note,0])) this.remember(voice.member);
    if (this.controls.sustain<64 || (this.melodyOutput && this.mode==='midi' && !voice.member)) this.retire(voice);
  }
  retire(voice,cut=false){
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
    if(value===this.controls[name])return;
    this.controls[name]=value;
    if(name==='pitch'){
      for(const v of this.voices){if(v.member)this.bendVoice(v);v.sound?.bend(this.wheelSemitones);}
    }else{
      const cc=controlNumber(name),wireControl=!(this.melodyOutput&&name==='sustain');
      if(cc!=null&&wireControl&&this.output&&this.mode!=='internal'&&!this.sendControl(cc,value))
        for(const v of this.voices)if(v.member)this.remember(v.member);
      if(name==='sustain'&&value<64){for(const v of [...this.voices])if(!v.down)this.retire(v);this.syncMelody();}
      if(name!=='sustain')this.synth?.controls(this.controls);
    }
    this.onChange();
  }
  releaseControl(source){
    for(const [name,claims] of [...this.controlClaims])if(claims.delete(String(source))){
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
    else this.releaseSource(owner);
    return message;
  }
  panic(){
    if(this.mode!=='internal' && this.output){
      const pedalReset=this.sendControl(64,0);
      for(const voice of this.voices) if(voice.member && (voice.down || voice===this.melodyVoice) && !this.send([0x80+voice.member-1,voice.note,0]))this.remember(voice.member);
      for(const member of this.used.keys()){
        const b=0xb0+member-1;
        if(!pedalReset||!this.send([b,120,0])||!this.send([b,123,0])||!this.send([0xe0+member-1,0,64]))this.remember(member);
      }
      this.sendControl(1,0);this.sendControl(11,127);
      for(const action of this.controlClaims.keys()){const cc=controlNumber(action);if(cc!=null&&!['modulation','expression','sustain'].includes(action))this.sendControl(cc,initialControl(action));}
    }
    for(const v of this.synth?.live||[]) v.stop(true);
    this.melodyVoice=null;this.voices.clear();this.held.clear();this.controlOwners.clear();this.controlClaims.clear();this.controls={...normal};this.full=false;
    this.synth?.controls(this.controls);this.onChange();
  }
}
