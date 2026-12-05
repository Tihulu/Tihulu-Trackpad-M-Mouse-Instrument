import {bridgeKeyboard} from "./keyboard-bridge.mjs";
// MIDI pitch values can contain fractional semitones. Each helper owns one controller.
const effects = {
  modulation: {cc:1, neutral:0},
  filter: {cc:74, neutral:64},
  expression: {cc:11, neutral:127},
  sustain: {cc:64, neutral:0},
  pitch: {neutral:8192}
};
const voiceLimit = 12;

function helperLevel(id, value, previous) {
  const neutral = effects[id].neutral;
  if (value == null) return neutral;
  if (!Number.isFinite(value) || value < 0 || value > 1) throw Error("Invalid helper value.");
  if (id === "sustain") return value >= (previous === 127 ? .45 : .55) ? 127 : 0;
  if (id === "pitch") return Math.round(value * 16383);
  return Math.round(value * 127);
}

function pitchSet(pitches) {
  if (!Array.isArray(pitches)) throw Error("Expected camera pitches.");
  const notes = new Set();
  for (const n of pitches) {
    if (!Number.isFinite(n) || n < 0 || n > 127) throw Error("Pitch outside the MIDI range.");
    notes.add(n);
  }
  if (notes.size > voiceLimit) throw Error("Too many simultaneous camera notes.");
  return notes;
}

function makeMIDI(port, channel, microtonal, splitHelper, helpers, helperTarget) {
  if (port?.state !== "connected" || typeof port.send !== "function" || !port.id)
    throw Error("Choose a connected MIDI destination.");
  if (!Number.isInteger(channel) || channel < 1 || channel > 16) throw Error("Choose MIDI channel 1–16.");
  if (!["primary","camera","keyboard"].includes(helperTarget)) throw Error("Choose a valid MIDI helper target.");

  const main = channel - 1;
  const members = Array.from({length:15}, (_, i) => (main + i + 1) % 16).filter(ch => ch !== 9);
  const cameraControls = microtonal && helperTarget === "camera";
  const voices = new Map(), levels = new Map();
  let destination = port, blocked = false;

  function send(bytes) {
    if (destination.state !== "connected") throw Error("MIDI destination disconnected.");
    destination.send(bytes);
  }
  function control(ch, id, value) {
    if (id === "pitch") send([0xe0 | ch, value & 127, value >> 7]);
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
  function setBend(voice, value) {
    if (voice.bend === value) return;
    voice.bend = null;
    control(voice.ch,"pitch",value);
    voice.bend = value;
  }
  function prepareMember(voice) {
    if (!microtonal) return;
    const wheel = cameraControls ? (levels.get("pitch") ?? 8192) : 8192;
    // Leave 50 cents of the receiver's ±2 range for tuning. A common ±150
    // cents of expression preserves intervals even at the two wheel extremes.
    const expression = Math.round((wheel - 8192) * 0.75);
    setBend(voice,8192 + voice.offset + expression);
    if (!cameraControls) return;
    for (const id of helpers) {
      if (id !== "pitch") setControl(voice.ch,voice.controls,id,levels.get(id));
    }
  }
  function keyOn(voice) {
    voice.keyDown = true;
    send([0x90 | voice.ch,voice.key,90]);
  }
  function keyOff(voice) {
    if (!voice.keyDown) return;
    send([0x80 | voice.ch,voice.key,0]);
    voice.keyDown = false;
  }
  function releaseVoice(pitch, voice) {
    // If pedal-up fails, this member must keep both its key and its bend until retry.
    setControl(voice.ch,voice.controls,"sustain",null);
    keyOff(voice);
    if (voice.bend !== undefined && voice.bend !== 8192) setBend(voice,8192);
    for (const id of voice.controls.keys()) setControl(voice.ch,voice.controls,id,null);
    voices.delete(pitch);
  }
  function silence(reconnectedPort) {
    if (reconnectedPort != null) {
      if (reconnectedPort.id !== port.id) throw Error("Reconnect the original MIDI destination to release.");
      destination = reconnectedPort;
    }
    // A receiving MPE master may propagate the primary pedal to every member.
    if (cameraControls) levels.clear();
    else if (microtonal) {
      try { setControl(main,levels,"sustain",null); } catch {}
    }
    const masterPedalPending = microtonal && helperTarget === "primary" && levels.has("sustain");
    if (!masterPedalPending) {
      for (const [pitch,voice] of voices) {
        try { releaseVoice(pitch,voice); } catch {}
      }
    }
    for (const id of levels.keys()) {
      if (microtonal && id === "sustain") continue;
      try { setControl(main,levels,id,null); } catch {}
    }
    blocked = Boolean(voices.size || levels.size);
    if (blocked) throw Error("Release pending. Reconnect " + (port.name || "the original MIDI destination") + " and retry.");
  }

  function update(pitches, values) {
    if (blocked) throw Error("Release the previous MIDI notes before playing.");
    const wanted = pitchSet(pitches);
    if (!microtonal && [...wanted].some(n => !Number.isInteger(n)))
      throw Error("Choose microtonal MIDI to send fractional pitches.");
    const nextLevels = helpers.map((id,i) => values[i] == null ? null : helperLevel(id,values[i],levels.get(id)));
    helpers.forEach((id,i) => {
      const value = nextLevels[i];
      if (!cameraControls) setControl(main,levels,id,value);
      else if (value == null) levels.delete(id);
      else levels.set(id,value);
    });

    const sustainMembers = microtonal && helperTarget !== "keyboard" && levels.get("sustain") === 127;
    for (const [pitch,voice] of voices) {
      if (!wanted.has(pitch) && !sustainMembers) {
        releaseVoice(pitch,voice);
        continue;
      }
      prepareMember(voice);
      if (!wanted.has(pitch)) voice.lifted = true;
      else if (voice.lifted) {
        // Reattack a latched pitch without accumulating duplicate sustained voices.
        const cyclePedal = voice.controls.get("sustain") === 127;
        if (cyclePedal) setControl(voice.ch,voice.controls,"sustain",null);
        keyOff(voice);
        if (cyclePedal) setControl(voice.ch,voice.controls,"sustain",127);
        keyOn(voice);
        voice.lifted = false;
      }
    }

    let waiting = 0;
    const occupied = new Set([...voices.values()].map(voice => voice.ch));
    for (const pitch of wanted) {
      if (voices.has(pitch)) continue;
      const key = Math.round(pitch);
      const ch = microtonal ? members.find(candidate => !occupied.has(candidate)) : splitHelper ? members[0] : main;
      if (ch === undefined) { waiting++; continue; }
      const voice={ch,key,offset:Math.round((pitch-key)*4096),controls:new Map(),lifted:false,keyDown:false};
      voices.set(pitch,voice);
      prepareMember(voice);
      keyOn(voice);
      occupied.add(ch);
    }
    return waiting;
  }
  return {update,silence,close:silence};
}

function makeSynth(tone, helpers, audioFactory, onAudioState) {
  if (!["sine","triangle","sawtooth"].includes(tone)) throw Error("Choose a synth tone.");
  const context = audioFactory();
  const mixer=context.createGain(), filter=context.createBiquadFilter();
  const vibrato=context.createOscillator(), depth=context.createGain();
  filter.type="lowpass"; filter.Q.value=.7;
  const cutoff = value => 250 * 2 ** (value / 127 * 6);
  filter.frequency.value=cutoff(64); mixer.gain.value=.085;
  vibrato.frequency.value=5.3; depth.gain.value=0;
  vibrato.connect(depth); vibrato.start();
  filter.connect(mixer); mixer.connect(context.destination);
  const voices=new Map(), fading=new Set(), levels=new Map();
  let closed=false;

  function detach(voice) {
    if (!fading.delete(voice)) return;
    voice.osc.onended=null;
    depth.disconnect(voice.osc.detune);
    voice.osc.disconnect(); voice.amp.disconnect();
  }
  function release(pitch) {
    const voice=voices.get(pitch);
    voices.delete(pitch); fading.add(voice);
    const now=context.currentTime;
    voice.amp.gain.cancelScheduledValues(now);
    const interrupted = context.state !== "running";
    if (interrupted) voice.amp.gain.value=0;
    else voice.amp.gain.setTargetAtTime(0,now,.005);
    voice.osc.onended=()=>detach(voice);
    voice.osc.stop(now+(interrupted ? 0 : .035));
    if (interrupted) detach(voice);
    if (fading.size > voiceLimit) detach(fading.values().next().value);
  }
  function start(pitch) {
    const osc=context.createOscillator(), amp=context.createGain(), now=context.currentTime;
    osc.type=tone; osc.frequency.value=440*2**((pitch-69)/12);
    osc.detune.value=((levels.get("pitch") ?? 8192)-8192)/8192*200;
    amp.gain.value=0; amp.gain.setTargetAtTime(1,now,.004);
    depth.connect(osc.detune); osc.connect(amp); amp.connect(filter); osc.start();
    voices.set(pitch,{osc,amp,held:true});
  }
  function control(id,level) {
    if (levels.get(id)===level) return;
    levels.set(id,level);
    const now=context.currentTime;
    if(id==="modulation") depth.gain.setTargetAtTime(42*level/127,now,.012);
    if(id==="expression") mixer.gain.setTargetAtTime(.085*level/127,now,.012);
    if(id==="filter") filter.frequency.setTargetAtTime(cutoff(level),now,.012);
    if(id==="pitch") for (const {osc} of voices.values()) osc.detune.setTargetAtTime((level-8192)/8192*200,now,.012);
  }
  function update(pitches,values) {
    const wanted=pitchSet(pitches);
    if (context.state !== "running") {
      silence();
      return;
    }
    helpers.forEach((id,i) => control(id,helperLevel(id,values[i],levels.get(id))));
    for (const [pitch,voice] of voices) {
      if (wanted.has(pitch)) continue;
      voice.held=false;
      if (levels.get("sustain")!==127) release(pitch);
    }
    for(const pitch of wanted) {
      const voice = voices.get(pitch);
      if (voice) {
        if (!voice.held) {
          // Rearticulate a sustained pitch without allocating another oscillator.
          voice.held=true;
          const now=context.currentTime;
          voice.amp.gain.cancelScheduledValues(now);
          voice.amp.gain.setTargetAtTime(0,now,.002);
          voice.amp.gain.setTargetAtTime(1,now+.008,.004);
        }
        continue;
      }
      if(voices.size===voiceLimit) release([...voices.keys()].find(old => !wanted.has(old)));
      start(pitch);
    }
  }
  function silence() {
    if(closed) return;
    for(const pitch of voices.keys()) release(pitch);
    if(context.state !== "running") for(const voice of fading) detach(voice);
    for(const id of helpers) control(id,effects[id].neutral);
  }
  function stateChanged() {
    if (closed) return;
    // Audio clocks stop during interruption. Retire silent voices immediately so
    // recovering the device cannot replay a gesture made while its sound was paused.
    if (context.state !== "running") silence();
    onAudioState?.(context.state);
  }
  async function resumeAudio() {
    if (closed || context.state === "closed") throw Error("Start the synth again to enable sound.");
    if (context.state !== "running") await context.resume();
    if (closed) return false;
    stateChanged();
    return context.state === "running";
  }
  async function close() {
    if(closed) return;
    silence(); vibrato.stop();
    for(const voice of fading) detach(voice);
    vibrato.disconnect(); depth.disconnect(); filter.disconnect(); mixer.disconnect();
    closed=true;
    context.removeEventListener?.("statechange",stateChanged);
    if (context.state !== "closed") await context.close();
  }
  context.addEventListener?.("statechange",stateChanged);
  // Start this request within the click's user activation. A browser may leave
  // resume() pending until a later gesture, so keep Stop and Enable sound usable.
  void resumeAudio().catch(stateChanged);
  return {update,silence,close,resumeAudio,get audioState(){return context.state;}};
}

/**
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
export async function createGestureOutput({mode, port, channel=1, microtonal=false, splitHelper=false, helperTarget="primary",
  helper="modulation", secondHelper=null, controllers=null, keyboardInput=null, onKeyboardError, onAudioState, tone="triangle", audioFactory=()=>new (globalThis.AudioContext || globalThis.webkitAudioContext)()} = {}) {
  if (!["midi","synth"].includes(mode)) throw Error("Choose a sound or MIDI destination.");
  if (helper == null && secondHelper != null) throw Error("Choose a first helper assignment.");
  if (controllers != null && !Array.isArray(controllers)) throw Error("Choose a valid set of controllers.");
  const helpers=controllers == null ? [helper,secondHelper].filter(id => id != null) : [...controllers];
  if (helpers.some(id => !Object.hasOwn(effects,id)) || new Set(helpers).size !== helpers.length)
    throw Error("Choose distinct helper assignments.");
  if (keyboardInput && (mode !== "midi" || microtonal || splitHelper || helperTarget === "camera"))
    throw Error("Use the keyboard input with a primary-channel MIDI helper.");
  let output = mode==="midi" ? makeMIDI(port,channel,microtonal,splitHelper,helpers,helperTarget) : makeSynth(tone,helpers,audioFactory,onAudioState);
  if (keyboardInput) {
    const bridge = bridgeKeyboard(output, {input:keyboardInput,port,channel,controllers:helpers,onError:onKeyboardError});
    try { await keyboardInput.open?.(); }
    catch (error) { bridge.close(); throw error; }
    output = bridge;
  }
  let closed=false, closing=null;
  function update(pitches, values) {
    if(closed || closing) throw Error("This output is closed.");
    try {
      if (values.some(v => v != null && (!Number.isFinite(v) || v<0 || v>1))) throw Error("Invalid helper value.");
      return output.update(pitches,values) ?? 0;
    } catch(error) { output.silence(); throw error; }
  }
  return {
    get audioState() { return output.audioState ?? null; },
    async resumeAudio() {
      if (closed || closing) throw Error("This output is closed.");
      return output.resumeAudio ? output.resumeAudio() : false;
    },
    update(pitches, value=null, secondValue=null) { return update(pitches,[value,secondValue]); },
    updateControls(pitches, values={}) {
      if (!values || typeof values !== "object" || Object.keys(values).some(id => !helpers.includes(id)))
        throw Error("A camera control is not assigned to this output.");
      return update(pitches,helpers.map(id => values[id]));
    },
    silence(reconnectedPort) { if(!closed) output.silence(reconnectedPort); },
    async close(reconnectedPort) {
      if(closed) return;
      if (!closing) {
        closing=Promise.resolve().then(()=>output.close(reconnectedPort))
          .then(()=>{closed=true;}).finally(()=>{closing=null;});
      }
      await closing;
    }
  };
}
