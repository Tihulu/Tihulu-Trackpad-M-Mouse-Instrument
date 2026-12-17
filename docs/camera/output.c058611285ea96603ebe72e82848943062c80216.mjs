import {warmRange} from '../shared/studio-bank.mjs';
import {panelControls,assignableCCs,canonicalPanelAction} from './panel-controls.c058611285ea96603ebe72e82848943062c80216.js';
import {normalizeNoteRange,noteInRange} from './note-range.c058611285ea96603ebe72e82848943062c80216.js';
import {prepareDrumRoom} from '../shared/drum-room.mjs';
import {createDrumSynth} from './drums.c058611285ea96603ebe72e82848943062c80216.mjs';
import {createHandVoiceFactory,isHandTone} from './hand-voices.c058611285ea96603ebe72e82848943062c80216.mjs';
export {handTones,handToneGroups,isHandTone} from './hand-voices.c058611285ea96603ebe72e82848943062c80216.mjs';
import {performanceTimers} from './performance-timers.c058611285ea96603ebe72e82848943062c80216.mjs';
import {bridgeKeyboard} from "./keyboard-bridge.c058611285ea96603ebe72e82848943062c80216.mjs";
// MIDI pitch values can contain fractional semitones. Each helper owns one controller.
const effects = {
  modulation: {cc:1, neutral:0},
  vibrato: {cc:77, neutral:0},
  filter: {cc:74, neutral:64},
  wah: {cc:4, neutral:0},
  expression: {cc:11, neutral:127},
  volume: {cc:7, neutral:127},
  portamento: {cc:5, neutral:0},
  sustain: {cc:64, neutral:0},
  pitch: {neutral:8192}
};
// Panel and gesture helpers meet in one output so tuned pitches and pedal ownership stay coherent.
const panelAction = action => ({brightness:'filter',portamento:'portamentoGate'})[canonicalPanelAction(action)] ?? canonicalPanelAction(action);
for(const spec of panelControls){
  const id=panelAction(spec.action);
  if(!Object.hasOwn(effects,id))effects[id]={cc:spec.cc,neutral:spec.initial};
}
for(const cc of assignableCCs)effects['cc:'+cc]={cc,neutral:0};
const panelActions=new Set([...panelControls.map(c=>panelAction(c.action)),'sustain',...assignableCCs.map(cc=>'cc:'+cc)]);
const panelBackendHelpers=Object.keys(effects).filter(id=>!['vibrato','portamento'].includes(id));
function expandedHelpers(helpers,values,localSynth=false){
  const result=new Map();
  helpers.forEach((id,index)=>{
    const value=values[index] ?? null;
    if(id==='vibrato'){
      // The gesture synth has always used its one rounded 7-bit amount for
      // both depth and rate. Preserve that exact LFO rate while MIDI still
      // uses the original integer CC76 companion byte.
      const rate=value==null?null:64+(localSynth?Math.round(value*127)/127*63:Math.round(value*63));
      result.set('vibratoDepth',value);result.set('vibratoRate',rate==null?null:rate/127);
    }else if(id==='portamento'){
      result.set('glideTime',value);result.set('portamentoGate',value==null?null:value>0?1:0);
    }else result.set(id,value);
  });
  return result;
}
const voiceLimit = 12;
export const maximumOutputNotes = 24;
export const maximumNoteSources = 64;

// Times are seconds, cutoff/rate are Hz (arpRate is notes/second), vibrato is
// cents, and mix/sustain/feedback are unit intervals. A ratio of 1 bypasses the
// compressor; zero delay mix bypasses the entire delay graph.
export const defaultSynthSettings = Object.freeze({
  attack:.012, decay:.15, sustain:1, release:.035,
  filterType:"lowpass", cutoff:250*2**(64/127*6), resonance:.7,
  vibratoRate:5.3, vibratoDepth:0,
  delayTime:.25, delayFeedback:.25, delayMix:0,
  compressorThreshold:-24, compressorRatio:1, compressorAttack:.003, compressorRelease:.25,
  arpMode:"off", arpRate:4
});
const synthRanges = {
  attack:[0,4], decay:[0,4], sustain:[0,1], release:[0,4],
  cutoff:[20,16000], resonance:[.1,12], vibratoRate:[.1,12], vibratoDepth:[0,100],
  delayTime:[.01,1], delayFeedback:[0,.85], delayMix:[0,1],
  compressorThreshold:[-60,0], compressorRatio:[1,20], compressorAttack:[0,1], compressorRelease:[.01,1],
  arpRate:[.5,12]
};
const synthChoices = {filterType:["lowpass","bandpass"], arpMode:["off","up","down","upDown","asPlayed"]};

export function normalizeSynthSettings(patch={}, base=defaultSynthSettings) {
  for (const value of [base,patch]) {
    if (!value || typeof value !== "object" || Array.isArray(value) ||
        Object.keys(value).some(key=>!Object.hasOwn(defaultSynthSettings,key)))
      throw Error("Choose valid synth settings.");
  }
  const result={...defaultSynthSettings,...base,...patch};
  for (const [key,[min,max]] of Object.entries(synthRanges)) {
    if (!Number.isFinite(result[key])) throw Error("Invalid synth setting: "+key+".");
    result[key]=Math.max(min,Math.min(max,result[key]));
  }
  for (const [key,choices] of Object.entries(synthChoices))
    if (!choices.includes(result[key])) throw Error("Invalid synth setting: "+key+".");
  return Object.freeze(result);
}

function helperLevel(id, value, previous, preserveFraction=false) {
  const neutral = effects[id].neutral;
  if (value == null) return neutral;
  if(id==='sustain'&&value && typeof value==='object'&&Number.isInteger(value.midi)&&value.midi>=0&&value.midi<=127)return value.midi;
  if (!Number.isFinite(value) || value < 0 || value > 1) throw Error("Invalid helper value.");
  if (id === "sustain") return value >= (previous === 127 ? .45 : .55) ? 127 : 0;
  if (id === "pitch") return Math.round(value * 16383);
  return preserveFraction?value*127:Math.round(value * 127);
}

// Live camera/audition/score voices come first. A backing pulse may double an
// entire twelve-note grip while the bass has its own sounding pitch.
const backingRank = source => source === "accompaniment:arp" ? 2 : source === "accompaniment:bass" ? 1 : 0;
const onlyBacking = sources => sources?.size > 0 && [...sources].every(source => backingRank(source) > 0);
const soloCamera = sources => sources?.size===1 && sources.has("camera");
const autoGlideMS = 36;
// Reserve 50 cents of the MIDI receiver's ±2 range for each tuned key.
// Match that expression range in the internal microtonal synth.
const tunedWheel = wheel => Math.round((wheel-8192)*.75);
function portamentoMS(levels) {
  return levels.get("portamentoGate") >= 64 ? 600*(levels.get("glideTime") ?? 0)/127 : 0;
}

function pitchSet(pitches) {
  if (!Array.isArray(pitches)) throw Error("Expected camera pitches.");
  const notes = new Set();
  for (const n of pitches) {
    if (!Number.isFinite(n) || n < 0 || n > 127) throw Error("Pitch outside the MIDI range.");
    notes.add(n);
  }
  if (notes.size > maximumOutputNotes) throw Error("Too many simultaneous camera notes.");
  return notes;
}

export function setTwoSemitoneRange(send,channel) {
  if (!Number.isInteger(channel) || channel < 1 || channel > 16) throw Error("Choose MIDI channel 1–16.");
  const status = 0xb0 | (channel - 1);
  for (const [cc,value] of [[101,0],[100,0],[6,2],[38,0],[101,127],[100,127]]) send([status,cc,value]);
}

function makeMIDI(port, channel, microtonal, splitHelper, helpers, helperTarget, midiTuning, compositeHelpers=[]) {
  if (port?.state !== "connected" || typeof port.send !== "function" || !port.id)
    throw Error("Choose a connected MIDI destination.");
  if (!Number.isInteger(channel) || channel < 1 || channel > 16) throw Error("Choose MIDI channel 1–16.");
  if (!["primary","camera","keyboard"].includes(helperTarget)) throw Error("Choose a valid MIDI helper target.");

  const melody = midiTuning === "melody";
  if (melody && channel === 10) throw Error("Choose a melodic MIDI channel. Channel 10 is reserved for drums.");
  const main = channel - 1;
  const composites=new Map();
  for(const id of compositeHelpers){
    const pair=id==='vibrato'?['vibratoRate','vibratoDepth']:id==='portamento'?['glideTime','portamentoGate']:null;
    if(pair)for(const member of pair)composites.set(member,pair);
  }
  const members = Array.from({length:15}, (_, i) => (main + i + 1) % 16).filter(ch => ch !== 9);
  const cameraControls = !melody && microtonal && helperTarget === "camera";
  const bendRangeChannels = new Set();
  let selectedRPN = null;
  const voices = new Map(), levels = new Map();
  let destination = port, blocked = false;
  const drums=new Map();
  function releaseDrum(note) {
    if(!drums.has(note))return;
    performanceTimers.clearTimeout(drums.get(note));
    // A pitched owner on channel ten can keep a shared note until its own release.
    if(![...voices.values()].some(v=>v.keyDown && v.ch===9 && v.key===note))send([0x89,note,0]);
    drums.delete(note);
  }
  function releaseDrums(){
    for(const note of drums.keys()) {try {releaseDrum(note);} catch {}}
    if(drums.size)throw Error('Reconnect the original MIDI destination to release its drums.');
  }
  function drumHit({note,velocity}){
    if(blocked)throw Error('Release the previous MIDI notes before playing.');
    releaseDrum(note);
    if([...voices.values()].some(v=>v.keyDown && v.ch===9 && v.key===note))return;
    drums.set(note,null);
    send([0x99,note,velocity]);
    drums.set(note,performanceTimers.setTimeout(()=>{try {releaseDrum(note);}catch{blocked=true;}},85));
  }

  function send(bytes) {
    if (destination.state !== "connected") throw Error("MIDI destination disconnected.");
    destination.send(bytes);
  }
  function deselectBendRange() {
    if (selectedRPN === null) return;
    send([0xb0 | selectedRPN,101,127]);
    send([0xb0 | selectedRPN,100,127]);
    selectedRPN = null;
  }
  function configureBendRange(ch) {
    if (bendRangeChannels.has(ch)) return;
    selectedRPN = ch;
    setTwoSemitoneRange(send,ch+1);
    selectedRPN = null;
    bendRangeChannels.add(ch);
  }
  function control(ch, id, value) {
    if (id === "pitch") send([0xe0 | ch, value & 127, value >> 7]);
    else if (id === "vibrato") {
      // One logical owner retains debt until both companion CCs are delivered.
      if (value===0) { send([0xb0 | ch,77,0]); send([0xb0 | ch,76,64]); }
      else { send([0xb0 | ch,76,64+Math.round(value*63/127)]); send([0xb0 | ch,77,value]); }
    } else if (id === "portamento") {
      if (value===0) { send([0xb0 | ch,65,0]); send([0xb0 | ch,5,0]); }
      else { send([0xb0 | ch,5,value]); send([0xb0 | ch,65,127]); }
    }
    else send([0xb0 | ch, effects[id].cc, value]);
  }
  // Mark uncertain deliveries before sending. Cleanup can then restore even a
  // partial attack on exactly its original channel and destination.
  function setControl(ch, state, id, value) {
    if (value == null && !state.has(id)) return;
    const desired = value ?? effects[id].neutral;
    if (state.get(id) !== desired) {
      state.set(id,null);
      control(ch,id,desired);
      state.set(id,desired);
    }
    if (value == null) state.delete(id);
  }
  function setComposite(ch,state,pair,values){
    const owned=pair.filter(id=>values.get(id)!=null||state.has(id));
    if(!owned.length||pair.every(id=>values.get(id)==null?!state.has(id):state.get(id)===values.get(id)))return;
    const tail=pair[1],enabled=tail==='portamentoGate'?values.get(tail)>=64:values.get(tail)>0;
    const order=enabled?pair:[...pair].reverse();
    // Companion controls remain one delivery debt. If the second message
    // fails, retry the complete owned pair in its original safe release order.
    for(const id of owned)state.set(id,null);
    for(const id of order)if(owned.includes(id))control(ch,id,values.get(id)??effects[id].neutral);
    for(const id of owned){if(values.get(id)==null)state.delete(id);else state.set(id,values.get(id));}
  }
  function applyControls(ch,state,values,ids=helpers,keepGoing=false){
    const done=new Set();
    for(const id of ids){
      const pair=composites.get(id);
      if(pair&&done.has(pair))continue;
      if(pair)done.add(pair);
      try{if(pair)setComposite(ch,state,pair,values);else setControl(ch,state,id,values.get(id));}
      catch(error){if(!keepGoing)throw error;}
    }
  }
  function setBend(voice, value, repeat=false) {
    if (!repeat && voice.bend === value) return;
    voice.bend = null;
    control(voice.ch,"pitch",value);
    voice.bend = value;
  }
  function tuneMember(voice,repeat,lifting) {
    if (!microtonal && !melody) return;
    const wheel = cameraControls || melody ? (levels.get("pitch") ?? 8192) : 8192;
    const expression = tunedWheel(wheel);
    const bendFor=key=>8192+Math.round((voice.pitch-key)*4096)+expression;
    const fits=key=>bendFor(key)>=0 && bendFor(key)<=16384;
    // Keep the sounding key through the receiver's ±2 range. Crossing it
    // changes only the anchor, never the interpolated pitch or expression.
    const reanchor=!fits(voice.key);
    if (reanchor) {
      // The pitch on the wire is safer than attacking a new key on lift.
      if (lifting) return;
      const next=Math.round(voice.glide?.target ?? voice.pitch);
      const pedal=voice.controls.get("sustain")>=64;
      if (pedal) setControl(voice.ch,voice.controls,"sustain",null);
      setBend(voice,voice.bend,true);
      keyOff(voice);
      voice.key=fits(next) ? next : Math.round(voice.pitch);
    }
    setBend(voice,Math.min(16383,bendFor(voice.key)),repeat);
    if (reanchor) keyOn(voice);
  }
  function prepareMember(voice,{repeat=false,lifting=false}={}) {
    if (!voice.frozen) tuneMember(voice,repeat,lifting);
    if (!cameraControls) return;
    applyControls(voice.ch,voice.controls,levels,helpers.filter(id=>id!=="pitch"));
  }
  function keyOn(voice) {
    voice.keyDown = true;
    send([0x90 | voice.ch,voice.key,voice.velocity]);
  }
  function keyOff(voice) {
    if (!voice.keyDown) return;
    if(voice.ch!==9 || !drums.has(voice.key))send([0x80 | voice.ch,voice.key,0]);
    voice.keyDown = false;
  }
  function cancelGlide(voice) {
    if (!voice.glide) return;
    performanceTimers.clearTimeout(voice.glide.timer);
    voice.glide=null;
  }
  function glideTo(voice,target) {
    // A reversal can land between timer events. Sample the same ramp as
    // Web Audio at gesture time, before retiring its scheduled callback.
    const start=performance.now(),from=voice.glide?.at(start) ?? voice.pitch;
    cancelGlide(voice);
    voice.pitch=from;
    if (from===target) return;
    // A receiver with CC65 enabled owns the glide. Send just the tuned
    // endpoints on this member, without layering a software ramp on top.
    if (helperTarget!=="keyboard" && levels.get("portamentoGate")>=64) {
      setBend(voice,voice.bend,true);
      keyOff(voice);
      voice.pitch=target;
      voice.key=Math.round(target);
      prepareMember(voice);
      keyOn(voice);
      return;
    }
    const duration=autoGlideMS;
    const glide=voice.glide={target,at:now=>now>=start+duration ? target :
      from+(target-from)*Math.max(0,now-start)/duration};
    // Mark the exact end of the hold for interpolating sequencers.
    prepareMember(voice,{repeat:true});
    function advance() {
      if (voice.glide!==glide || voices.get(target)!==voice || blocked) return;
      const now=performance.now(),elapsed=Math.max(0,now-start);
      voice.pitch=glide.at(now);
      try { prepareMember(voice); }
      catch { blocked=true; return; } // Retry uncertain notes on the original port via silence().
      if (elapsed>=duration) voice.glide=null;
      else glide.timer=performanceTimers.setTimeout(advance,Math.min(5,duration-elapsed));
    }
    glide.timer=performanceTimers.setTimeout(advance,Math.min(5,duration));
  }
  function releaseVoice(pitch, voice) {
    cancelGlide(voice);
    // If pedal-up fails, this member must keep both its key and its bend until retry.
    setControl(voice.ch,voice.controls,"sustain",null);
    keyOff(voice);
    if (voice.bend !== undefined && voice.bend !== 8192) setBend(voice,8192);
    applyControls(voice.ch,voice.controls,new Map(),[...voice.controls.keys()]);
    voices.delete(pitch);
  }
  function silence(reconnectedPort) {
    if (reconnectedPort != null) {
      if (reconnectedPort.id !== port.id) throw Error("Reconnect the original MIDI destination to release.");
      destination = reconnectedPort;
    }
    for (const voice of voices.values()) cancelGlide(voice);
    // A receiving MPE master may propagate the primary pedal to every member.
    if (melody) {
      // These two controls are applied in software, never as raw channel events.
      levels.delete("sustain");
      levels.delete("pitch");
    } else if (cameraControls) levels.clear();
    else if (microtonal) {
      try { setControl(main,levels,"sustain",null); } catch {}
    }
    const masterPedalPending = !melody && microtonal && helperTarget === "primary" && levels.has("sustain");
    if (!masterPedalPending) {
      for (const [pitch,voice] of voices) {
        try { releaseVoice(pitch,voice); } catch {}
      }
    }
    applyControls(main,levels,new Map(),[...levels.keys()].filter(id=>!microtonal||id!=="sustain"),true);
    try {releaseDrums();} catch {}
    try {deselectBendRange();} catch {}
    bendRangeChannels.clear();
    blocked = Boolean(voices.size || levels.size || drums.size || selectedRPN !== null);
    if (blocked) throw Error("Release pending. Reconnect " + (port.name || "the original MIDI destination") + " and retry.");
  }

  function update(pitches, values, {velocities=new Map(),rearticulatePitches=new Set(),owners=new Map(),releaseSources=new Set(),moves=new Map()}={}) {
    if (blocked) throw Error("Release the previous MIDI notes before playing.");
    let wanted = pitchSet(pitches);
    if (melody && wanted.size) {
      // A generated high arpeggio or score voicing must not steal a played lead.
      const foreground = pitches.filter(pitch => [...(owners.get(pitch) ?? ["camera"])]
        .some(source => !backingRank(source) && !source.endsWith(":accompaniment")));
      wanted = new Set([Math.max(...(foreground.length ? foreground : pitches))]);
    }
    if (!voices.size) bendRangeChannels.clear(); // Reinitialize after silence if the DAW preset changed.
    if (!melody && !microtonal && [...wanted].some(n => !Number.isInteger(n)))
      throw Error("Choose microtonal MIDI to send fractional pitches.");
    const nextLevels = new Map(helpers.map((id,i) => [id,values[i] == null ? null : helperLevel(id,values[i],levels.get(id))]));
    const direct=helpers.filter(id=>!cameraControls&&!(melody&&(id==='sustain'||id==='pitch')));
    applyControls(main,levels,nextLevels,direct);
    for(const id of helpers)if(!direct.includes(id)){
      const value=nextLevels.get(id);if(value==null)levels.delete(id);else levels.set(id,value);
    }

    // In melody mode the last key can stay physically down while the software
    // pedal is held. End it before replacing its bend with a new note's tuning.
    const sustainMembers = levels.get("sustain") >= 64 &&
      (melody ? !wanted.size : microtonal && helperTarget !== "keyboard");
    if ((microtonal || melody) && !sustainMembers) for (const [pitch,old] of moves) {
      const voice=voices.get(old);
      if (!wanted.has(pitch) || !voice || !soloCamera(voice.sources) || voice.lifted || voices.has(pitch)) continue;
      voices.delete(old);voices.set(pitch,voice);
      voice.velocity=velocities.get(pitch) ?? 90;
      glideTo(voice,pitch);
    }
    for (const [pitch,voice] of voices) {
      for (const source of releaseSources) voice.sources.delete(source);
      if (!voice.sources.size && !owners.has(pitch)) {releaseVoice(pitch,voice);continue;}
      if (owners.has(pitch)) voice.sources=sustainMembers
        ? new Set([...voice.sources,...owners.get(pitch)]) : new Set(owners.get(pitch));
      if (!wanted.has(pitch) && !sustainMembers) {
        releaseVoice(pitch,voice);
        continue;
      }
      const lifting=!wanted.has(pitch);
      const strike=!lifting && (voice.lifted || rearticulatePitches.has(pitch));
      const freeze=lifting && Boolean(voice.glide);
      if (voice.glide && (lifting || !soloCamera(voice.sources) || strike)) {
        voice.pitch=lifting ? voice.glide.at(performance.now()) : pitch;
        cancelGlide(voice);
      }
      if (strike) {
        // Release the old anchor before tuning a fresh attack. The key
        // held by the pedal may be far from the original slide target.
        if (voice.controls.get("sustain")>=64) setControl(voice.ch,voice.controls,"sustain",null);
        keyOff(voice);
        voice.key=Math.round(pitch);
        voice.pitch=pitch;
        voice.velocity=velocities.get(pitch) ?? 90;
        voice.lifted = false;
        voice.frozen = false;
      }
      prepareMember(voice,{lifting});
      if (freeze) voice.frozen=true;
      if (strike) keyOn(voice);
      voice.lifted=lifting;
    }

    let waiting = 0;
    const occupied = new Set([...voices.values()].map(voice => voice.ch));
    for (const pitch of wanted) {
      if (voices.has(pitch)) continue;
      const key = Math.round(pitch);
      let ch = melody ? main : microtonal ? members.find(candidate => !occupied.has(candidate)) : splitHelper ? members[0] : main;
      const backing = onlyBacking(owners.get(pitch));
      // Sustained player notes retain their original bends. A generated-only
      // pulse can release its own member pedal to make room for a new grip.
      if (ch === undefined && !backing && (!sustainMembers || cameraControls)) {
        const donor = [...voices].find(([,voice]) => onlyBacking(voice.sources));
        if (donor) {
          ch = donor[1].ch;
          releaseVoice(donor[0],donor[1]);
        }
      }
      if (ch === undefined) { if (!backing) waiting++; continue; }
      if (melody || (microtonal && midiTuning === "poly")) configureBendRange(ch);
      const voice={ch,key,pitch,velocity:velocities.get(pitch) ?? 90,
        controls:new Map(),sources:new Set(owners.get(pitch) ?? ["camera"]),lifted:false,keyDown:false};
      voices.set(pitch,voice);
      prepareMember(voice);
      keyOn(voice);
      occupied.add(ch);
    }
    return waiting;
  }
  return {update,silence,close:silence,releaseDrums,drumHit};
}

function makeSynth(tone, helpers, audioFactory, onAudioState, initialSettings, microtonal) {
  const wheelCents = wheel => (microtonal ? tunedWheel(wheel) : wheel-8192)*100/4096;
  if (!isHandTone(tone)) throw Error("Choose a synth tone.");
  let settings=normalizeSynthSettings(initialSettings);
  const context=audioFactory();
  warmRange(context,tone);prepareDrumRoom(context);
  let drumSynth=null;
  function requireEffects(next) {
    if (next.delayMix>0 && typeof context.createDelay!=="function")
      throw Error("This browser cannot create the synth delay.");
    if (next.compressorRatio>1 && typeof context.createDynamicsCompressor!=="function")
      throw Error("This browser cannot create the synth compressor.");
  }
  try { requireEffects(settings); }
  catch (error) { void Promise.resolve(context.close?.()).catch(()=>{}); throw error; }
  const mixer=context.createGain();
  let filter=context.createBiquadFilter();
  const vibrato=context.createOscillator(), depth=context.createGain();
  const createVoice=createHandVoiceFactory(context,depth);
  filter.type=settings.filterType; filter.Q.value=settings.resonance;
  filter.frequency.value=settings.cutoff; mixer.gain.value=.085;
  vibrato.frequency.value=settings.vibratoRate; depth.gain.value=settings.vibratoDepth;
  vibrato.connect(depth); vibrato.start(); filter.connect(mixer);
  const voices=new Map(), fading=new Set(), levels=new Map(), arpKeys=new Map(), arpOwners=new Map(), arpVelocities=new Map();
  let closed=false, effectsMuted=false, delay=null, compressor=null, wah=null, lastWanted=new Set(), velocities=new Map(), sourceOwners=new Map(), sourceVelocities=new Map(), capacity=voiceLimit;
  let arpTimer=null, arpSequence=[], arpStep=0, arpNext=0, arpGate=null, arpKeySignature="";

  function hold(param, now=context.currentTime) {
    if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(now);
    else param.cancelScheduledValues(now);
  }
  function smooth(param, value, seconds=.012) {
    const now=context.currentTime;
    hold(param,now); param.setTargetAtTime(value,now,seconds);
  }
  function filterCutoff(level=levels.get("filter") ?? 64) {
    const ceiling=Math.min(16000,(context.sampleRate || 48000)*.475);
    return Math.max(20,Math.min(ceiling,settings.cutoff*2**((level-64)/127*6)));
  }
  function vibratoDepth(level=levels.get("modulation") ?? 0) {
    return settings.vibratoDepth+42*level/127+40*(levels.get("vibratoDepth") ?? 0)/127;
  }
  function vibratoRate() {
    return Math.max(.1,settings.vibratoRate+4*((levels.get("vibratoRate") ?? 64)-64)/63);
  }
  const envelopeIndex={attack:0,decay:1,release:3};
  function envelopeTime(id,voice) {
    let seconds=settings[id];
    if (voice.model) {
      // The existing neutral controls play each instrument's own envelope.
      // Both ends of the time sliders remain 0 and 4 seconds. Keep the
      // original absolute timing on the three legacy waveforms.
      const neutral=defaultSynthSettings[id], intrinsic=voice.model.adsr[envelopeIndex[id]];
      seconds=seconds<=neutral ? intrinsic*(seconds/neutral)
        : intrinsic+(seconds-neutral)*(4-intrinsic)/(4-neutral);
    }
    return seconds*2**(6*((levels.get(id) ?? 64)-64)/127);
  }
  const sustainLevel=voice=>settings.sustain*(voice.model?.adsr[2] ?? 1)*voice.velocity/90;

  function mixerLevel() {
    return .085*Math.min(1,voiceLimit/capacity)*(levels.get("expression") ?? 127)/127*(levels.get("volume") ?? 127)/127;
  }
  function setWah(level) {
    if (!level) {
      if (wah) { filter.disconnect(); wah.disconnect(); wah=null; filter.connect(mixer); }
      return;
    }
    if (!wah) {
      wah=context.createBiquadFilter();wah.type="bandpass";wah.Q.value=2;
      wah.frequency.value=300*2**(4*level/127);
      filter.disconnect();filter.connect(wah);wah.connect(mixer);
    } else smooth(wah.frequency,300*2**(4*level/127));
  }
  function disconnectEffects() {
    mixer.disconnect();
    if (delay) for (const node of Object.values(delay)) node.disconnect();
    compressor?.disconnect(); delay=null; compressor=null;
  }
  function rebuildEffects() {
    disconnectEffects();
    if (!effectsMuted && settings.compressorRatio>1) {
      compressor=context.createDynamicsCompressor();
      compressor.threshold.value=settings.compressorThreshold;
      compressor.ratio.value=settings.compressorRatio;
      compressor.attack.value=settings.compressorAttack;
      compressor.release.value=settings.compressorRelease;
      compressor.connect(context.destination);
    }
    const destination=compressor || context.destination;
    if (!effectsMuted && settings.delayMix>0) {
      const node=context.createDelay(1), feedback=context.createGain();
      const dry=context.createGain(), wet=context.createGain();
      node.delayTime.value=settings.delayTime; feedback.gain.value=settings.delayFeedback;
      dry.gain.value=1-settings.delayMix;
      // Normalize the sum of echoes: raising feedback cannot create an unbounded
      // level increase. The feedback loop itself always stays below unity.
      wet.gain.value=settings.delayMix*(1-settings.delayFeedback);
      mixer.connect(dry); dry.connect(destination);
      mixer.connect(node); node.connect(feedback); feedback.connect(node);
      node.connect(wet); wet.connect(destination);
      delay={node,feedback,dry,wet};
    } else mixer.connect(destination);
  }
  function refreshEffects(previous) {
    const wantsDelay=!effectsMuted && settings.delayMix>0;
    const wantsCompressor=!effectsMuted && settings.compressorRatio>1;
    if (wantsDelay!==Boolean(delay) || wantsCompressor!==Boolean(compressor)) {
      rebuildEffects(); return;
    }
    if (delay) {
      if (settings.delayTime!==previous.delayTime) smooth(delay.node.delayTime,settings.delayTime);
      if (settings.delayFeedback!==previous.delayFeedback) smooth(delay.feedback.gain,settings.delayFeedback);
      if (settings.delayMix!==previous.delayMix || settings.delayFeedback!==previous.delayFeedback) {
        smooth(delay.dry.gain,1-settings.delayMix);
        smooth(delay.wet.gain,settings.delayMix*(1-settings.delayFeedback));
      }
    }
    if (compressor) for (const [key,param] of [["compressorThreshold","threshold"],["compressorRatio","ratio"],
      ["compressorAttack","attack"],["compressorRelease","release"]])
      if (settings[key]!==previous[key]) smooth(compressor[param],settings[key]);
  }
  function wakeEffects() {
    if (!effectsMuted) return;
    // Silence may still be finishing its short dry fade. Neither those voices
    // nor the filter's retained samples may enter the next gesture's delay.
    for (const voice of fading) detach(voice,true);
    filter.disconnect(); filter=context.createBiquadFilter();
    filter.type=settings.filterType; filter.Q.value=settings.resonance;
    filter.frequency.value=filterCutoff();
    if (wah) { wah.disconnect(); wah=null; }
    filter.connect(mixer); setWah(levels.get("wah") ?? 0);
    effectsMuted=false; refreshEffects(settings);
  }
  rebuildEffects();

  function detach(voice, stopNow=false) {
    if (!fading.delete(voice)) return;
    voice.osc.onended=null;
    if (stopNow) voice.stop(context.currentTime);
    voice.detach();
  }
  function release(pitch, duration) {
    const voice=voices.get(pitch);
    if (!voice) return;
    duration ??= envelopeTime("release",voice);
    voices.delete(pitch); fading.add(voice);
    const now=context.currentTime, interrupted=context.state!=="running";
    hold(voice.amp.gain,now);
    if (interrupted || duration===0) voice.amp.gain.value=0;
    else voice.amp.gain.setTargetAtTime(0,now,duration/7);
    voice.osc.onended=()=>detach(voice);
    voice.stop(now+(interrupted ? 0 : duration));
    if (voice.sampleEnded || interrupted || duration===0) detach(voice);
    while (fading.size>capacity) detach(fading.values().next().value,true);
  }
  function releaseAll(duration) {
    for (const pitch of voices.keys()) release(pitch,duration);
  }
  function envelope(voice, at, pitch) {
    // Attack/decay describe a 95% transition. The default attack retains the
    // original .004s exponential constant; unity sustain adds no extra event.
    const attack=envelopeTime("attack",voice);
    voice.strike(at,attack,voice.velocity,440*2**((pitch-69)/12));
    voice.amp.gain.setTargetAtTime(voice.velocity/90,at,Math.max(.0001,attack/3));
    if (voice.model || settings.sustain!==1)
      voice.amp.gain.setTargetAtTime(sustainLevel(voice),at+attack,Math.max(.0001,envelopeTime("decay",voice)/3));
  }
  function start(pitch) {
    const now=context.currentTime;
    const arpStrengths=settings.arpMode!=="off" ? arpVelocities.get(pitch) : null;
    const velocity=arpStrengths?.size ? Math.max(...arpStrengths.values()) : velocities.get(pitch) ?? 90;
    const voice=createVoice(tone,pitch,wheelCents(levels.get("pitch") ?? 8192),velocity);
    voice.velocity=velocity;
    voice.held=true;
    voice.sources=new Set(arpOwners.get(pitch) ?? sourceOwners.get(pitch) ?? ["camera"]);
    envelope(voice,now,pitch);
    voice.begin(now,filter);
    if(voice.recorded)voice.osc.onended=()=>{voice.sampleEnded=true;};
    voices.set(pitch,voice);
  }
  function control(id,level) {
    if (levels.get(id)===level) return;
    levels.set(id,level);
    if (id==="modulation") smooth(depth.gain,vibratoDepth(level));
    if (id==="vibratoDepth") smooth(depth.gain,vibratoDepth());
    if (id==="vibratoRate") smooth(vibrato.frequency,vibratoRate());
    if (id==="resonance") smooth(filter.Q,settings.resonance+12*level/127);
    if (id==="expression" || id==="volume")
      smooth(mixer.gain,mixerLevel());
    if (id==="filter") smooth(filter.frequency,filterCutoff(level));
    if (id==="wah") setWah(level);
    if (id==="pitch") for (const voice of voices.values()) if (!voice.frozen)
      for (const {osc,offset} of voice.oscillators) smooth(osc.detune,wheelCents(level)+offset);
  }
  function stopArp() {
    if (arpTimer!==null) performanceTimers.clearInterval(arpTimer);
    arpTimer=null;arpKeys.clear();arpOwners.clear();arpVelocities.clear();arpSequence=[];arpStep=0;arpNext=0;arpGate=null;arpKeySignature="";
  }
  function tickArp() {
    if (closed) return;
    if (context.state!=="running") { silence(); return; }
    if (!arpSequence.length) return;
    const now=context.currentTime, period=1/settings.arpRate;
    if (now>=arpNext) {
      // Background stalls skip elapsed steps instead of queuing an audible burst.
      const missed=Math.floor((now-arpNext)/period);
      arpStep=(arpStep+missed)%arpSequence.length;
      releaseAll(); start(arpSequence[arpStep]);
      arpStep=(arpStep+1)%arpSequence.length;
      arpNext+=(missed+1)*period; arpGate=now+period*.8;
    } else if (arpGate!==null && now>=arpGate) {
      releaseAll(); arpGate=null;
    }
  }
  function updateArp(wanted) {
    function strengths(pitch) {
      const values=levels.get("sustain")===127 ? new Map(arpVelocities.get(pitch)) : new Map();
      for (const owner of sourceOwners.get(pitch) ?? ["camera"])
        values.set(owner,sourceVelocities.get(pitch)?.get(owner) ?? velocities.get(pitch) ?? 90);
      arpVelocities.set(pitch,values);
    }
    for (const pitch of arpKeys.keys()) {
      if (wanted.has(pitch)) {
        arpKeys.set(pitch,true);
        arpOwners.set(pitch,levels.get("sustain")===127 ? new Set([...(arpOwners.get(pitch) ?? []),...(sourceOwners.get(pitch) ?? [])])
          : new Set(sourceOwners.get(pitch) ?? ["camera"]));
        strengths(pitch);
      }
      else if (levels.get("sustain")===127) arpKeys.set(pitch,false);
      else {arpKeys.delete(pitch);arpOwners.delete(pitch);arpVelocities.delete(pitch);}
    }
    function discard(pitch){arpKeys.delete(pitch);arpOwners.delete(pitch);arpVelocities.delete(pitch);}
    while (arpKeys.size>capacity) discard([...arpKeys.keys()].find(pitch=>!wanted.has(pitch)));
    for (const pitch of wanted) if (!arpKeys.has(pitch)) {
      if (arpKeys.size===capacity) discard([...arpKeys.keys()].find(old=>!wanted.has(old)));
      arpKeys.set(pitch,true);
      arpOwners.set(pitch,new Set(sourceOwners.get(pitch) ?? ["camera"]));
      strengths(pitch);
    }
    const keys=[...arpKeys.keys()];
    if (!keys.length) { stopArp(); releaseAll(); return; }
    const keySignature=keys.join(","),changed=keySignature!==arpKeySignature;
    arpKeySignature=keySignature;
    if (changed) {
      arpSequence=settings.arpMode==="asPlayed" ? keys : [...keys].sort((a,b)=>a-b);
      if (settings.arpMode==="down") arpSequence.reverse();
      if (settings.arpMode==="upDown" && keys.length>2)
        arpSequence.push(...arpSequence.slice(1,-1).reverse());
      releaseAll(); arpStep=0; arpNext=context.currentTime; arpGate=null;
    }
    tickArp();
    if (arpTimer===null) {
      arpTimer=performanceTimers.setInterval(tickArp,20);
      arpTimer.unref?.();
    }
  }
  // AudioParam.value may lag a reversal or pedal lift by a render quantum.
  function frequencyAt(glide,now) {
    const fraction=Math.min(1,Math.max(0,(now-glide.start)/glide.duration));
    return glide.from*(glide.to/glide.from)**fraction;
  }
  function play(wanted, rearticulatePitches=new Set(), moves=new Map()) {
    if (settings.arpMode!=="off") {
      updateArp(wanted);
      for (const [pitch,voice] of voices) if(arpOwners.has(pitch))voice.sources=new Set(arpOwners.get(pitch));
      return;
    }
    // Reuse only departing voices. Common or separately-owned pitches cannot be
    // stolen by a glide, and frequency remains independent from wheel/LFO cents.
    const manual=portamentoMS(levels);
    if ((manual || moves.size) && levels.get("sustain")!==127) {
      const departing=new Set([...voices.keys()].filter(pitch=>!wanted.has(pitch) && voices.get(pitch).held && voices.get(pitch).id===tone));
      // Match tracked melodies before applying the existing nearest-voice
      // portamento to the remaining notes of the same source.
      for (const pitch of new Set([...moves.keys(),...wanted])) if (wanted.has(pitch) && !voices.has(pitch) && !rearticulatePitches.has(pitch)) {
        const owners=sourceOwners.get(pitch);
        if (owners?.size!==1) continue;
        const [source]=owners;
        const compatible=old=>departing.has(old) && voices.get(old).sources.size===1 && voices.get(old).sources.has(source);
        let old=moves.get(pitch);
        if (old===undefined && manual) old=[...departing].filter(compatible).sort((a,b)=>Math.abs(a-pitch)-Math.abs(b-pitch))[0];
        if (!compatible(old)) continue;
        departing.delete(old);
        const voice=voices.get(old),now=context.currentTime;
        voices.delete(old);voices.set(pitch,voice);voice.held=true;
        const duration=(manual || autoGlideMS)/1000;
        const endHz=440*2**((pitch-69)/12);
        for (const partial of voice.oscillators) {
          const {osc,ratio,glide}=partial;
          const from=glide ? frequencyAt(glide,now) : 440*2**((old-69)/12)*ratio;
          const to=Math.min(endHz*ratio,(context.sampleRate || 48000)/2);
          partial.glide={start:now,duration,from,to};
          hold(osc.frequency,now);
          osc.frequency.setValueAtTime(from,now);
          osc.frequency.exponentialRampToValueAtTime(to,now+duration);
        }
        // A plucked or struck voice may have decayed entirely before the
        // glide. Re-excite it at the start of the slide, keeping its tuning.
        if (voice.model?.naturalDecay) {
          voice.velocity=velocities.get(pitch) ?? 90;
          hold(voice.amp.gain,now);
          voice.amp.gain.setTargetAtTime(0,now,.002);
          envelope(voice,now+.008,pitch);
        }
      }
    }
    for (const [pitch,voice] of voices) {
      if (sourceOwners.has(pitch)) voice.sources=levels.get("sustain")===127
        ? new Set([...voice.sources,...sourceOwners.get(pitch)]) : new Set(sourceOwners.get(pitch));
      if (wanted.has(pitch)) continue;
      if (voice.held && levels.get("sustain")===127) {
        // Freeze an interrupted slide at the same fractional pitch as MIDI.
        const now=context.currentTime;
        for (const {osc,glide} of voice.oscillators) if (glide && now<glide.start+glide.duration) {
          hold(osc.frequency,now);
          osc.frequency.setValueAtTime(frequencyAt(glide,now),now);
          voice.frozen=true;
        }
      }
      voice.held=false;
      if (levels.get("sustain")!==127) release(pitch);
    }
    while (voices.size>capacity) release([...voices.keys()].find(pitch=>!wanted.has(pitch)));
    for (const pitch of wanted) {
      const voice=voices.get(pitch);
      if (voice) {
        if (!voice.held || rearticulatePitches.has(pitch)) {
          if (voice.id!==tone || voice.frozen) {
            release(pitch,.008);start(pitch);continue;
          }
          // Rearticulate a latched pitch on its original oscillator.
          voice.held=true;voice.velocity=velocities.get(pitch) ?? 90;
          const now=context.currentTime;
          hold(voice.amp.gain,now);
          voice.amp.gain.setTargetAtTime(0,now,.002);
          envelope(voice,now+.008,pitch);
        } else if (voice.velocity!==(velocities.get(pitch) ?? 90)) {
          voice.velocity=velocities.get(pitch) ?? 90;
          smooth(voice.amp.gain,sustainLevel(voice));
        }
        continue;
      }
      if (voices.size===capacity) release([...voices.keys()].find(old=>!wanted.has(old)));
      start(pitch);
    }
  }
  function update(pitches,values,options={}) {
    const wanted=pitchSet(pitches);
    const nextCapacity=Math.max(voiceLimit,wanted.size);
    if(capacity!==nextCapacity){capacity=nextCapacity;smooth(mixer.gain,mixerLevel());}
    if (context.state!=="running") { silence(); return; }
    lastWanted=wanted;
    velocities=options.velocities ?? new Map();
    sourceOwners=options.owners ?? new Map();
    sourceVelocities=options.ownerVelocities ?? new Map();
    for (const [pitch,owners] of arpOwners) {
      for (const source of options.releaseSources ?? []) {owners.delete(source);arpVelocities.get(pitch)?.delete(source);}
      if (!owners.size && !sourceOwners.has(pitch)) {arpOwners.delete(pitch);arpKeys.delete(pitch);arpVelocities.delete(pitch);}
    }
    for (const [pitch,voice] of voices) {
      if (settings.arpMode!=="off" && arpOwners.has(pitch))
        voice.sources=new Set([...arpOwners.get(pitch),...(sourceOwners.get(pitch) ?? [])]);
      for (const source of options.releaseSources ?? []) voice.sources.delete(source);
      if (!voice.sources.size && !sourceOwners.has(pitch)) release(pitch,0);
    }
    for (const voice of fading) {
      for (const source of options.releaseSources ?? []) voice.sources.delete(source);
      if (!voice.sources.size) detach(voice,true);
    }
    if (wanted.size) wakeEffects();
    helpers.forEach((id,i)=>control(id,helperLevel(id,values[i],levels.get(id),id==='vibratoRate')));
    play(wanted,options.rearticulatePitches,options.moves);
  }
  function configureSynth(patch) {
    if (closed) throw Error("This output is closed.");
    const next=normalizeSynthSettings(patch,settings);
    requireEffects(next);
    const previous=settings; settings=next;
    if (settings.filterType!==previous.filterType) filter.type=settings.filterType;
    if (settings.cutoff!==previous.cutoff) smooth(filter.frequency,filterCutoff());
    if (settings.resonance!==previous.resonance) smooth(filter.Q,settings.resonance+12*(levels.get("resonance") ?? 0)/127);
    if (settings.vibratoRate!==previous.vibratoRate) smooth(vibrato.frequency,vibratoRate());
    if (settings.vibratoDepth!==previous.vibratoDepth) smooth(depth.gain,vibratoDepth());
    if (settings.sustain!==previous.sustain)
      for (const voice of voices.values()) smooth(voice.amp.gain,sustainLevel(voice),Math.max(.001,envelopeTime("decay",voice)/3));
    refreshEffects(previous);
    if (settings.arpMode!==previous.arpMode) {
      stopArp(); releaseAll(defaultSynthSettings.release);
      if (context.state==="running") play(lastWanted);
    } else if (settings.arpRate!==previous.arpRate && arpSequence.length) {
      arpNext=context.currentTime+1/settings.arpRate;
      arpGate=context.currentTime+.8/settings.arpRate;
    }
    return settings;
  }
  function silence() {
    if (closed) return;
    drumSynth?.silence();
    stopArp(); lastWanted=new Set();
    // Panic/tracking loss never waits for a long user release or delayed echoes.
    // Normal note-off still uses the selected envelope release.
    for (const voice of fading) detach(voice,true);
    releaseAll(defaultSynthSettings.release);
    if (context.state!=="running") for (const voice of fading) detach(voice);
    effectsMuted=true;
    if (delay || compressor) rebuildEffects();
    for (const id of helpers) control(id,effects[id].neutral);
  }
  function stateChanged() {
    if (closed) return;
    // Suspended audio clocks must not replay a gesture, arpeggio or echo later.
    if (context.state!=="running") silence();
    onAudioState?.(context.state);
  }
  async function resumeAudio() {
    if (closed || context.state==="closed") throw Error("Start the synth again to enable sound.");
    if (context.state!=="running") await context.resume();
    if (closed) return false;
    stateChanged();
    return context.state==="running";
  }
  async function close() {
    if (closed) return;
    silence(); vibrato.stop();
    for (const voice of fading) detach(voice);
    vibrato.disconnect(); depth.disconnect(); filter.disconnect(); wah?.disconnect(); wah=null; disconnectEffects();
    closed=true;
    context.removeEventListener?.("statechange",stateChanged);
    if (context.state!=="closed") await context.close();
  }
  context.addEventListener?.("statechange",stateChanged);
  // Retain ownership while resume is pending so Stop/Enable sound remain usable.
  void resumeAudio().catch(stateChanged);
  return {update,silence,close,resumeAudio,configureSynth,
    get tone(){return tone;},
    setTone(id) {
      if (!isHandTone(id)) throw Error("Choose a synth tone.");
      // Only future attacks change. No MIDI, pedal, delay or camera restart.
      tone=id;warmRange(context,id);return tone;
    },
    drumHit({id,velocity}){drumSynth ??= createDrumSynth(()=>context);drumSynth.hit(id,velocity/127);},
    releaseDrums(){drumSynth?.silence();},
    get synthSettings(){return settings;},get audioState(){return context.state;},get audioClock(){return context.currentTime;}};
}

/**
 * midiTuning "melody" sounds the highest foreground pitch on the selected melodic
 * channel, with a software sustain gate. Both this option and explicit "poly"
 * microtonal output set the receiving channels to a ±2-semitone bend range.
 * The primary channel receives helpers by default. In standard tuning, camera notes share that channel
 * unless splitHelper is set. In split mode, notes use the next melodic channel (skipping CH10).
 * With microtonal MIDI, each camera pitch has its own other melodic channel; reserve those channels
 * for this player and set the receiver bend range to ±2. In microtonal mode, helperTarget "camera"
 * applies expression to owned members and "keyboard" controls the primary channel independently.
 * In the legacy primary and camera modes, own sustain retains lifted notes on
 * those channels until pedal-up; additional pitches wait if all channels are occupied. update()
 * returns the number waiting in this frame. Creating an output sends no MIDI.
 * A failed release retains the original port's debt; retry silence/close with its reconnected port.
 */
export async function createGestureOutput({mode, port, channel=1, microtonal=false, midiTuning, splitHelper=false, helperTarget="primary",
  helper="modulation", secondHelper=null, controllers=null, keyboardInput=null, onKeyboardNotes, onKeyboardError, onAudioState, tone="triangle", synth,
  noteRange=null, audioFactory=()=>new (globalThis.AudioContext || globalThis.webkitAudioContext)()} = {}) {
  if (!["midi","synth"].includes(mode)) throw Error("Choose a sound or MIDI destination.");
  if (helper == null && secondHelper != null) throw Error("Choose a first helper assignment.");
  if (controllers != null && !Array.isArray(controllers)) throw Error("Choose a valid set of controllers.");
  const helpers=controllers == null ? [helper,secondHelper].filter(id => id != null) : [...controllers];
  if (helpers.some(id => !Object.hasOwn(effects,id)) || new Set(helpers).size !== helpers.length)
    throw Error("Choose distinct helper assignments.");
  if (keyboardInput && (mode !== "midi" || microtonal || midiTuning === "melody" || splitHelper || helperTarget === "camera"))
    throw Error("Use the keyboard input with a primary-channel MIDI helper.");
  const backendHelpers=[...new Set([...expandedHelpers(helpers,[]).keys(),...panelBackendHelpers])];
  let range=normalizeNoteRange(noteRange);
  if(range===undefined)throw Error("Choose valid lowest and highest MIDI notes.");
  let closed=false, closing=null, sources=new Map(), controls=helpers.map(()=>null), panicEpoch=0;
  let melodies=new Map();
  const panelClaims=new Map(),helperClaims=new Map(),physicalClaims=new Map(),adoptedControls=new Set();let controlOrder=0;
  function setPanelClaim(action,value,owner){
    action=panelAction(action);
    if(!panelActions.has(action)||!Number.isFinite(value)||value<(action==='pitch'?-1:0)||value>1)return false;
    if(action==='pitch')value=(value+1)/2;
    const claims=panelClaims.get(action) ?? new Map();
    if(action==='sustain'&&value<.5)claims.delete(owner);else claims.set(owner,{value,order:++controlOrder});
    if(claims.size)panelClaims.set(action,claims);else panelClaims.delete(action);
    if(keyboardInput){
      adoptedControls.add(action);output?.adoptControl?.(action==='pitch'?'pitch':effects[action].cc);
    }
    return true;
  }
  function releasePanelClaims(owner,only){
    let changed=false;
    for(const [action,claims] of [...panelClaims])if((!only||only===action)&&claims.delete(owner)){
      changed=true;if(!claims.size)panelClaims.delete(action);
    }
    return changed;
  }
  function combinedControls(values){
    const expanded=expandedHelpers(helpers,values,mode==='synth');
    for(const [id,value] of expanded){
      const prior=helperClaims.get(id);
      if(value==null)helperClaims.delete(id);
      else if(prior?.value!==value)helperClaims.set(id,{value,order:++controlOrder});
    }
    return backendHelpers.map(id=>{
      const claims=[...(panelClaims.get(id)?.values() ?? [])];
      if(helperClaims.has(id))claims.push(helperClaims.get(id));
      const physical=adoptedControls.has(id)?physicalClaims.get(id):null;
      if(physical)claims.push(physical);
      if(!claims.length)return null;
      if(id==='sustain'){
        const value=Math.max(...claims.map(c=>c.value));
        return mode==='midi'&&physical?.value===value?{midi:Math.round(value*127)}:value;
      }
      return claims.reduce((a,b)=>a.order>b.order?a:b).value;
    });
  }
  function audioChanged(state) {
    if (state!=="running") {
      sources.clear();controls=helpers.map(()=>null);panelClaims.clear();helperClaims.clear();panicEpoch++;
    }
    onAudioState?.(state);
  }
  const backend = mode==="midi" ? makeMIDI(port,channel,microtonal,splitHelper,backendHelpers,helperTarget,midiTuning,helpers) : makeSynth(tone,backendHelpers,audioFactory,audioChanged,synth,microtonal);
  let output=Object.create(backend);
  output.update=(pitches,values,options)=>backend.update(pitches.filter(pitch=>noteInRange(pitch,range)),combinedControls(values),options);
  const percussion=output;
  if (keyboardInput) {
    const bridge = bridgeKeyboard(output, {input:keyboardInput,port,channel,controllers:helpers,onNotes:onKeyboardNotes,onError:onKeyboardError,
      allowNote:pitch=>noteInRange(pitch,range),
      onUnassignedControl:([status,a,b])=>{
        const family=status&0xf0;
        const named=family===0xe0?'pitch':family===0xb0?(a===64?'sustain':panelControls.find(spec=>spec.cc===a)?.action):null;
        if(!named)return false;
        const action=panelAction(named),midiValue=action==='pitch'?a+(b<<7):b;
        if(midiValue===effects[action].neutral)physicalClaims.delete(action);
        else physicalClaims.set(action,{value:midiValue/(action==='pitch'?16383:127),order:++controlOrder});
        return adoptedControls.has(action);
      },
      onResetControls:action=>{if(action)physicalClaims.delete(action);else physicalClaims.clear();}});
    try { await keyboardInput.open?.(); }
    catch (error) { bridge.close(); throw error; }
    output = bridge;
  }
  function assertOpen() {
    if (closed || closing) throw Error("This output is closed.");
  }
  function sourceName(name) {
    if (typeof name!=="string" || !/^[a-zA-Z0-9][a-zA-Z0-9:_.-]{0,63}$/.test(name))
      throw Error("Choose a valid note source.");
  }
  function notesFor(pitches, velocity=90) {
    if (!Array.isArray(pitches) || !Number.isInteger(velocity) || velocity<0 || velocity>127)
      throw Error("Choose valid source notes and velocity.");
    const notes=new Map();
    for (const note of pitches) {
      const pitch=typeof note==="number" ? note : note?.pitch;
      const strength=typeof note==="number" ? velocity : note?.velocity ?? velocity;
      pitchSet([pitch]);
      if (!Number.isInteger(strength) || strength<0 || strength>127) throw Error("Choose velocity 0–127.");
      if (strength>0 && noteInRange(pitch,range)) notes.set(pitch,Math.max(notes.get(pitch) ?? 0,strength));
    }
    pitchSet([...notes.keys()]);return notes;
  }
  function panic(reconnectedPort) {
    sources.clear();controls=helpers.map(()=>null);panelClaims.clear();helperClaims.clear();panicEpoch++;
    try {output.silence(reconnectedPort);} finally {if(keyboardInput)percussion.releaseDrums();}
  }
  function updateSources(changes, nextControls=controls) {
    assertOpen();
    if (!changes || typeof changes!=="object" || Array.isArray(changes)) throw Error("Choose valid note sources.");
    const next=new Map(sources), requested=new Map(), releaseSources=new Set();
    for (const [name,change] of Object.entries(changes)) {
      sourceName(name);
      if (change==null) {next.delete(name);releaseSources.add(name);continue;}
      if (typeof change!=="object" || Array.isArray(change)) throw Error("Choose valid source notes.");
      const notes=notesFor(change.pitches,change.velocity);
      const retrigger=change.rearticulate ? new Set(notes.keys()) : new Set();
      if (change.rearticulatePitches!=null)
        for (const pitch of pitchSet(change.rearticulatePitches)) if (notes.has(pitch)) retrigger.add(pitch);
      requested.set(name,retrigger);
      if (notes.size) next.set(name,notes);else next.delete(name);
    }
    if (next.size>maximumNoteSources) throw Error("Too many simultaneous note sources.");
    const velocities=new Map(), owners=new Map(), ownerVelocities=new Map();
    const sorted = next.has("accompaniment:arp") || next.has("accompaniment:bass")
      ? [...next].sort(([a],[b]) => backingRank(a) - backingRank(b)) : next;
    for (const [source,notes] of sorted) for (const [pitch,velocity] of notes) {
      if (backingRank(source) && velocities.size >= maximumOutputNotes && !owners.has(pitch)) continue;
      velocities.set(pitch,Math.max(velocities.get(pitch) ?? 0,velocity));
      if (!owners.has(pitch)) owners.set(pitch,new Set());
      owners.get(pitch).add(source);
      if(!ownerVelocities.has(pitch))ownerVelocities.set(pitch,new Map());
      ownerVelocities.get(pitch).set(source,velocity);
    }
    const pitches=[...velocities.keys()];pitchSet(pitches);
    const rearticulatePitches=new Set();
    for (const [owner,pitches] of requested) for (const pitch of pitches)
      if (![...next].some(([name,notes])=>name!==owner && notes.has(pitch))) rearticulatePitches.add(pitch);
    if (output.audioState && output.audioState!=="running") {panic();return 0;}
    const moves=new Map();
    if (Object.hasOwn(changes,"camera")) {
      const current=changes.camera?.melodies ?? new Map();
      for (const [track,pitch] of current) {
        const old=melodies.get(track);
        // A new pinch, a common tone or a shared source must not take
        // ownership of another player's oscillator or MIDI channel.
        if (!sources.get("camera")?.has(old) || owners.has(old) || !soloCamera(owners.get(pitch)) ||
            rearticulatePitches.has(pitch) || !microtonal && Number.isInteger(old) && Number.isInteger(pitch)) continue;
        moves.set(pitch,old);
      }
      melodies=new Map(current);
    }
    sources=next;controls=nextControls;
    try {return output.update(pitches,controls,{velocities,rearticulatePitches,owners,ownerVelocities,releaseSources,moves}) ?? 0;}
    catch (error) {panic();throw error;}
  }
  function update(pitches, values, options={}) {
    assertOpen();
    const epoch=panicEpoch;
    try {
      if (values.some(value=>value!=null && (!Number.isFinite(value) || value<0 || value>1)))
        throw Error("Invalid helper value.");
      return updateSources({camera:{...options,pitches}},values);
    } catch (error) {if(panicEpoch===epoch)panic();throw error;}
  }
  return {
    get audioState() {return output.audioState ?? null;},
    get audioClock() {return output.audioClock ?? null;},
    get panicEpoch() {return panicEpoch;},
    get noteRange(){return range ? {...range} : null;},
    setNoteRange(value){
      assertOpen();const next=normalizeNoteRange(value);if(next===undefined)return false;
      if(JSON.stringify(next)===JSON.stringify(range))return true;
      output.releaseKeyboardNotes?.();backend.silence();sources.clear();range=next;updateSources({});return true;
    },
    panelControl(action,value,owner='panel'){
      assertOpen();if(!setPanelClaim(action,value,owner))return false;
      updateSources({});return true;
    },
    releasePanelControl(owner){
      assertOpen();if(releasePanelClaims(owner))updateSources({});
    },
    drumHit(hit){assertOpen();percussion.drumHit(hit);},
    releaseDrums(){if(!closed)percussion.releaseDrums();},
    get synthSettings() {return output.synthSettings ?? null;},
    get tone() {return output.tone ?? null;},
    setTone(id) {
      assertOpen();
      if (!output.setTone) throw Error("Synth controls require the device synth output.");
      return output.setTone(id);
    },
    configureSynth(settings) {
      assertOpen();
      if (!output.configureSynth) throw Error("Synth controls require the device synth output.");
      return output.configureSynth(settings);
    },
    async resumeAudio() {
      assertOpen();return output.resumeAudio ? output.resumeAudio() : false;
    },
    update(pitches, value=null, secondValue=null, options={}) {
      if (secondValue && typeof secondValue==="object") {options=secondValue;secondValue=null;}
      return update(pitches,[value,secondValue],options);
    },
    updateControls(pitches, values={}, options={}) {
      if (!values || typeof values!=="object" || Object.keys(values).some(id=>!helpers.includes(id)))
        throw Error("A camera control is not assigned to this output.");
      return update(pitches,helpers.map(id=>values[id]),options);
    },
    updateSource(name,pitches,options={}) {sourceName(name);return updateSources({[name]:{...options,pitches}});},
    updateSources,
    releaseSource(name) {sourceName(name);return updateSources({[name]:null});},
    silence(reconnectedPort) {if(!closed)panic(reconnectedPort);},
    async close(reconnectedPort) {
      if (closed) return;
      if (!closing) {
        sources.clear();controls=helpers.map(()=>null);panelClaims.clear();helperClaims.clear();physicalClaims.clear();adoptedControls.clear();panicEpoch++;
        closing=Promise.resolve().then(()=>output.close(reconnectedPort))
          .then(()=>{closed=true;}).finally(()=>{closing=null;});
      }
      await closing;
    }
  };
}
