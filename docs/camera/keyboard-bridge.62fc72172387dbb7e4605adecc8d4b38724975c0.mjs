// This bridge owns a single chosen keyboard channel. Listening to only this output in
// the instrument lets us combine the keyboard's pedal and wheel with camera changes.
const midiCC = {1:"modulation",4:"wah",5:"portamento",7:"volume",11:"expression",64:"sustain",
  65:"portamentoGate",74:"filter",76:"vibratoRate",77:"vibrato"};
const neutral = {modulation:0,vibrato:0,vibratoRate:64,wah:0,portamento:0,portamentoGate:0,
  volume:127,expression:127,sustain:0,filter:64,pitch:8192};
const maximum = id => id === "pitch" ? 16383 : 127;
function combine(id, keyboard, camera) {
  if (keyboard == null && camera == null) return null;
  const base = keyboard ?? neutral[id];
  if (camera == null) return base / maximum(id);
  const live = Math.round(camera * maximum(id));
  let value;
  if (id === "sustain") value = (base >= 64 || live >= 64) ? 127 : 0;
  else if (["modulation","vibrato","portamento"].includes(id)) value = Math.max(base,live);
  else if (id === "expression" || id === "volume") value = base * live / 127;
  else value = base + live - neutral[id];
  return Math.min(maximum(id),Math.max(0,value)) / maximum(id);
}

export function bridgeKeyboard(engine, {input, port, channel, controllers, onNotes, onError,
  allowNote=()=>true,onUnassignedControl,onResetControls}) {
  if (input.type !== "input" || input.state !== "connected" || typeof input.addEventListener !== "function")
    throw Error("Choose a connected keyboard input.");
  const inputName = input.name?.trim().toLowerCase();
  if ((input.id && input.id === port.id) ||
      (inputName && inputName === port.name?.trim().toLowerCase() && /^(iac\b|loopmidi\b|loopbe)/.test(inputName)))
    throw Error("Choose a physical keyboard or a different MIDI bus as input to avoid MIDI feedback.");
  const main = channel - 1;
  const owned = new Map(), physical = new Map();
  // The camera never writes these unselected controllers. Track physical non-neutral
  // messages forwarded through this bridge so stopping it cannot strand the wheel or pedal.
  const forwarded = new Map();
  let camera = [], cameraPitches = [], cameraOptions={}, destination = port, stopped = false, failed = false;
  function send(bytes) {
    if (destination.state !== "connected") throw Error("Keyboard MIDI destination disconnected.");
    destination.send(bytes);
  }
  function render() {
    const values = controllers.map((id,i) => combine(id,
      id==="portamento" && (physical.get("portamentoGate") ?? 0)<64 ? 0 : physical.get(id),camera[i]));
    const options=cameraOptions;
    cameraOptions={...cameraOptions,rearticulatePitches:new Set()};
    return engine.update(cameraPitches,values,options);
  }
  function releaseForwarded(id) {
    if (!forwarded.has(id)) return;
    const value = neutral[id];
    if (id === "pitch") send([0xe0|main,value & 127,value >> 7]);
    else send([0xb0|main,forwarded.get(id),value]);
    forwarded.delete(id);
  }
  function releaseKeys() {
    for (const [key, count] of owned) {
      for (let n=count;n>0;n--) {
        send([0x80|main,key,0]);
        if (n===1) owned.delete(key); else owned.set(key,n-1);
      }
    }
  }
  function detach() {
    stopped = true;onNotes?.([]);
    input.removeEventListener("midimessage",message);
    input.removeEventListener("statechange",state);
  }
  function fail() {
    if (failed) return;
    failed=true; detach();
    try { close(); } catch {}
    onError?.("Keyboard connection interrupted. Reconnect the keyboard and MIDI output, then start again.");
  }
  function state() {
    if (input.state !== "connected") fail();
  }
  function message({data}) {
    if (stopped || !data?.length) return;
    const [status,a,b] = data, kind = status & 0xf0;
    if (status < 0x80 || status >= 0xf0 || (status & 0x0f) !== main) return;
    try {
      if (kind === 0x90 && b>0) {
        if(!allowNote(a))return;
        owned.set(a,(owned.get(a)||0)+1); send([status,a,b]);onNotes?.([...owned.keys()]);
      } else if (kind === 0x80 || kind === 0x90) {
        const count=owned.get(a);
        if (count) {
          send([status,a,b]); if (count===1) owned.delete(a); else owned.set(a,count-1);onNotes?.([...owned.keys()]);
        }
      } else if (kind===0xb0 && (a===120 || a===123)) {
        releaseKeys();onNotes?.([]);
        if (a===120) { physical.delete("sustain"); releaseForwarded("sustain"); onResetControls?.('sustain');render(); }
      } else if (kind===0xb0 && a===121) {
        physical.clear();
        onResetControls?.();
        for (const id of forwarded.keys()) releaseForwarded(id);
        render();
      } else {
        const id = kind===0xe0 ? "pitch" : kind===0xb0 ? midiCC[a] : null;
        const value = kind===0xe0 ? a + (b << 7) : b;
        if (id==="portamentoGate" && controllers.includes("portamento")) {
          physical.set(id,value>=64 ? 127 : 0);render();
        } else if (id && controllers.includes(id)) {
          physical.set(id,value); render();
        } else {
          if(onUnassignedControl?.(Array.from(data))){render();return;}
          if (id && value !== neutral[id]) forwarded.set(id,a);
          send(Array.from(data));
          if (id && value === neutral[id]) forwarded.delete(id);
        }
      }
    } catch { fail(); }
  }
  function close(reconnected) {
    detach();
    if (reconnected) {
      if (reconnected.id!==port.id) throw Error("Reconnect the original MIDI destination to release.");
      destination=reconnected;
    }
    let releaseError;
    try { releaseKeys(); } catch (error) { releaseError=error; }
    for (const id of forwarded.keys()) {
      try { releaseForwarded(id); } catch (error) { releaseError ??= error; }
    }
    try { engine.close(reconnected); } catch (error) { releaseError ??= error; }
    if (releaseError) throw releaseError;
  }
  input.addEventListener("midimessage",message);
  input.addEventListener("statechange",state);
  return {
    releaseKeyboardNotes(){releaseKeys();onNotes?.([]);},
    adoptControl(control){
      for(const [id,cc] of forwarded)if(control==='pitch'?id==='pitch':id!=='pitch'&&cc===control)forwarded.delete(id);
    },
    update(pitches,values,options={}) {
      if (stopped) throw Error("Keyboard input closed.");
      cameraPitches=pitches;camera=values;cameraOptions=options;return render();
    },
    silence(reconnected) {
      if (stopped) return close(reconnected);
      cameraPitches=[];camera=[];cameraOptions={};
      render();
    },
    close, fail
  };
}
