import {performanceTimers} from './performance-timers.5e84dd549deb4bed9e4b006f552a90ee7b278632.mjs';
import {cameraLanguage} from "./camera-language.5e84dd549deb4bed9e4b006f552a90ee7b278632.mjs";

const notes = {kick:36, snare:38, hat:42, openHat:46, highTom:50, midTom:47, lowTom:45, crash:49, clap:39, rim:37, ride:51, cowbell:56};
const preference = "tihulu.handStudio.drumOutput.v1";

// All percussion uses GM channel 10. Release just the notes this page owns.
export function mountDrumMidi(onChange) {
  const get = id => document.getElementById(id);
  const mode = get("drumOutput"), ports = get("drumPort"), button = get("scanDrumMIDI");
  const receipt = get("drumMidiStatus");
  let stored = {};
  try { stored = JSON.parse(localStorage.getItem(preference)) || {}; } catch {}
  mode.value = ["synth","midi","both"].includes(stored.mode) ? stored.mode : "synth";
  let wanted = typeof stored.port === "string" ? stored.port : "";
  let access = null, scanning = false, error = null;
  const sounding = new Map(), debt = new Map();
  const say = (en,tr) => cameraLanguage === "tr" ? tr : en;
  const selected = () => {
    const port = access?.outputs.get(wanted);
    return port && port.state !== "disconnected" ? port : null;
  };
  function save() {
    try { localStorage.setItem(preference,JSON.stringify({mode:mode.value,port:wanted})); } catch {}
  }
  function off(port, note) {
    try {
      if (port.state === "disconnected") throw Error();
      port.send([0x89,note,0]);
      return true;
    } catch {
      if (!debt.has(port.id)) debt.set(port.id,new Set());
      debt.get(port.id).add(note);
      return false;
    }
  }
  function release(note) {
    const gate = sounding.get(note);
    if (!gate) return;
    performanceTimers.clearTimeout(gate.timer); sounding.delete(note);
    if (!off(gate.port,note)) describe();
  }
  function silence(owner) {
    for (const [note,gate] of sounding) if (owner === undefined || gate.owner === owner) release(note);
  }
  function settle() {
    for (const [id, pending] of debt) {
      const port = access?.outputs.get(id);
      if (!port || port.state === "disconnected") continue;
      for (const note of pending) if (off(port,note)) pending.delete(note);
      if (!pending.size) debt.delete(id);
    }
  }
  function describe() {
    const external = mode.value !== "synth";
    ports.closest("label").hidden = !external;
    button.hidden = !external;
    button.disabled = scanning;
    receipt.hidden = !external && !debt.size;
    receipt.textContent = debt.size ? say("Reconnect the previous MIDI output to release its drum notes.","Davul notalarını bırakmak için önceki MIDI çıkışını yeniden bağla.")
      : error ? say(...error) : scanning ? say("Opening MIDI…","MIDI açılıyor…")
      : selected() ? selected().name+" · "+say("Drums, channel 10","Davul, kanal 10")
      : access ? say("Choose a MIDI output for channel 10.","Kanal 10 için bir MIDI çıkışı seç.")
      : say("Connect MIDI to choose your drum output.","Davul çıkışını seçmek için MIDI’yi bağla.");
  }
  function refresh() {
    for (const [note,gate] of sounding) if (!access?.outputs.get(gate.port.id) || gate.port.state === "disconnected") release(note);
    const connected = [...(access?.outputs.values() || [])].filter(port=>port.state!=="disconnected");
    if (access && !wanted && connected.length===1) wanted=connected[0].id;
    ports.replaceChildren(new Option(say("Choose an output","Çıkış seç"),""),...connected.map(p=>new Option(p.name || p.id,p.id)));
    ports.value=selected()?.id || "";
    settle(); describe(); onChange();
  }
  button.addEventListener("click",async()=>{
    if (scanning) return;
    scanning=true; error=null; describe();
    try {
      if (!navigator.requestMIDIAccess) {
        error=["Web MIDI is unavailable in this browser.","Bu tarayıcıda Web MIDI kullanılamıyor."];
        return;
      }
      const next = await navigator.requestMIDIAccess({sysex:false});
      if (access !== next) {
        access?.removeEventListener?.("statechange",refresh);
        access=next; access.addEventListener?.("statechange",refresh);
      }
    } catch { error=["MIDI access was unavailable. Check the device and browser permission.","MIDI açılamadı. Cihazı ve tarayıcı iznini kontrol et."]; }
    finally { scanning=false; refresh(); save(); }
  });
  mode.addEventListener("change",()=>{silence();error=null;save();refresh();});
  ports.addEventListener("change",()=>{silence();wanted=ports.value;error=null;save();refresh();});
  window.addEventListener("tihulu-camera-language",refresh);
  describe();
  return {
    get local(){return mode.value!=="midi";},
    get ready(){const port=selected();return mode.value!=="synth" && port!==null && !debt.has(port.id);},
    get held(){return sounding.size>0;},
    hit(id,velocity,owner) {
      if (!this.ready || !Object.hasOwn(notes,id) || !Number.isFinite(velocity)) return false;
      const port=selected(),note=notes[id];
      release(note);
      if (debt.has(port.id)) return false;
      try {
        port.send([0x99,note,Math.max(1,Math.min(127,Math.round(velocity*127)))]);
        const timer=performanceTimers.setTimeout(()=>release(note),85);
        sounding.set(note,{port,timer,owner});
        return true;
      } catch {error=["MIDI delivery failed. Reconnect the drum output.","MIDI gönderilemedi. Davul çıkışını yeniden bağla."];describe();return false;}
    },
    silence,
  };
}
