import {AirDrumGesture, createDrumSynth, drumKit} from "./drums.2dd677ff2d9e2da537de740ca2448cb8d688c367.mjs";

import {mountPenCamera} from "./pen-camera.2dd677ff2d9e2da537de740ca2448cb8d688c367.mjs";
import {mountDrumMidi} from "./drum-midi.2dd677ff2d9e2da537de740ca2448cb8d688c367.mjs";
import {mountCameraLanguage,putCameraText} from "./camera-language.2dd677ff2d9e2da537de740ca2448cb8d688c367.mjs";
const get = id => document.getElementById(id);
const gesture = new AirDrumGesture();
const buttons = new Map(), highlights = new Map();
let penCamera = null, midiRoute = null, lastLocal = true;
let synth = null, audioPending = null, audioEpoch = 0, motionState = "off", motionEpoch = 0, lastMotion = null, lastAudioState = null;

function status(id, value) {
  putCameraText(get(id),value);
}

function sync() {
  const local = midiRoute?.local !== false;
  if (lastLocal && !local) synth?.silence();
  if (!lastLocal && local) status("soundStatus",synth?.state==="running" ? "Sound ready · this device" : "This device · percussion");
  lastLocal = local;
  const ready = (local && synth?.state === "running") || midiRoute?.ready === true;
  if (synth && synth.state !== lastAudioState) {
    lastAudioState = synth.state;
    if (!ready && !audioPending) {
      synth.silence();
      if (motionState === "on" && !midiRoute?.ready) stopMotion("Audio paused · enable sound and start the air stick again.");
      status("soundStatus", "Audio paused · tap Enable sound to resume.");
    }
  }
  if (!local) status("soundStatus", ready ? "MIDI drums ready" : "Choose a drum MIDI destination below.");
  get("enableSound").disabled = !local && !ready;
  putCameraText(get("enableSound"),ready || !local ? "Test drum sound" : "Enable sound");
  get("stop").disabled = !synth && !audioPending && !midiRoute?.held && !penCamera?.active && motionState === "off";
  for (const button of buttons.values()) button.disabled = !ready;
  get("startMotion").disabled = motionState !== "off";
  get("stopMotion").disabled = motionState === "off";
}

async function enableSound() {
  if (midiRoute?.local === false) return midiRoute.ready;
  const attempt = ++audioEpoch, epoch = motionEpoch;
  try {
    // Keep ownership before resume, which some browsers leave pending until a new tap.
    synth ??= createDrumSynth();
    const current = synth;
    audioPending = current;
    status("soundStatus", "Activating audio · tap Enable sound again if playback stays paused.");
    sync();
    const ready = await current.resume();
    if (!ready || attempt !== audioEpoch || epoch !== motionEpoch || document.hidden || synth !== current) return false;
    status("soundStatus", "Sound ready · this device");
    return true;
  } catch (error) {
    if (attempt === audioEpoch) status("soundStatus", error.message);
    return false;
  } finally {
    if (attempt === audioEpoch) { audioPending = null; sync(); }
  }
}

function hit(id, velocity = .8, owner = "pad") {
  if (document.hidden) return false;
  try {
    const wired = midiRoute?.hit(id,velocity,owner);
    const local = midiRoute?.local !== false && synth?.state === "running";
    if (local) synth.hit(id,velocity);
    if (!local && !wired) return false;
    const button = buttons.get(id);
    clearTimeout(highlights.get(id));
    button.dataset.hit = "true";
    highlights.set(id, setTimeout(() => { button.dataset.hit = "false"; highlights.delete(id); }, 100));
    return true;
  } catch (error) { status("soundStatus", error.message); stopMotion(); sync(); return false; }
}

for (const drum of drumKit) {
  const button = document.createElement("button");
  button.type = "button"; button.className = "pad"; button.disabled = true;
  const title = document.createElement("strong"), key = document.createElement("small");
  title.textContent = drum.name; key.textContent = drum.key.toUpperCase();
  button.append(title, key);
  button.addEventListener("pointerdown", event => {
    if (event.button !== 0 || button.disabled) return;
    event.preventDefault();
    hit(drum.id);
  });
  button.addEventListener("click", event => { if (event.detail === 0) hit(drum.id); });
  get("pads").append(button); buttons.set(drum.id, button);
  const option = document.createElement("option"); option.value = drum.id; option.textContent = drum.name;
  get("strikePad").append(option);
}

function stopMotion(message = "Motion off") {
  motionEpoch++;
  motionState = "off"; lastMotion = null; gesture.reset();
  window.removeEventListener("devicemotion", motion);
  status("motionStatus", message); sync();
}

async function startMotion() {
  if (motionState !== "off") return;
  if (!window.isSecureContext || typeof window.DeviceMotionEvent === "undefined") {
    status("motionStatus", "Open the private HTTPS address on a phone with motion sensors. The pads can be played here.");
    return;
  }
  const epoch = ++motionEpoch;
  motionState = "requesting"; sync();
  status("motionStatus", "Allow motion access on this device.");
  try {
    // Both permission requests originate in the same tap on iOS.
    const api = window.DeviceMotionEvent;
    const permission = typeof api.requestPermission === "function" ? api.requestPermission() : Promise.resolve("granted");
    const audio = enableSound();
    const [result, ready] = await Promise.all([permission, audio]);
    if (epoch !== motionEpoch || document.hidden) return;
    if (result !== "granted" || !ready) { stopMotion(result !== "granted" ? "Motion permission denied. Tap a drum pad to play." : "Enable sound before using the air stick."); return; }
    gesture.reset(); lastMotion = performance.now(); motionState = "on";
    window.addEventListener("devicemotion", motion);
    status("motionStatus", "Hold still to arm."); sync();
  } catch (error) {
    if (epoch === motionEpoch) stopMotion("Motion access unavailable. " + error.message);
  }
}

function motion(event) {
  if (motionState !== "on" || document.hidden) return;
  const now = performance.now(), result = gesture.sample(event.acceleration, now);
  if (result.state === "invalid") {
    status("motionStatus", "Waiting for gravity-free acceleration. You can play the pads.");
    return;
  }
  lastMotion = now;
  if (result.state === "hit") {
    hit(get("strikePad").value, result.velocity,"motion");
    status("motionStatus", "Strike played · hold still to re-arm.");
  } else {
    status("motionStatus", result.state === "ready" ? "Ready · make a small controlled strike." : "Hold still to arm.");
  }
}

function stopAll() {
  audioEpoch++;
  penCamera?.stop();
  midiRoute?.silence();
  if (audioPending) {
    const closing = synth;
    synth = null;
    audioPending = null;
    closing?.close().catch(() => {});
  }
  stopMotion();
  synth?.silence();
  status("soundStatus", synth?.state === "running" ? "Sound ready · all drums released" :
    synth ? "Audio paused · tap Enable sound to resume." : "Sound off");
}

get("enableSound").addEventListener("click", async () => { if (await enableSound()) hit("kick"); });
get("startMotion").addEventListener("click", startMotion);
get("stopMotion").addEventListener("click", () => stopMotion());
get("stop").addEventListener("click", stopAll);
get("strikePad").addEventListener("change", () => {
  gesture.reset();
  if (motionState === "on") status("motionStatus", "New drum selected · hold still to arm.");
});
get("sensitivity").addEventListener("change", () => {
  gesture.configure(Number(get("sensitivity").value));
  if (motionState === "on") status("motionStatus", "Sensitivity changed · hold still to arm.");
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape") { stopAll(); return; }
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey ||
      event.target.closest("input,select,textarea,[contenteditable=true]")) return;
  const drum = drumKit.find(item => item.key === event.key.toLowerCase());
  if (drum) { event.preventDefault(); hit(drum.id); }
});
document.addEventListener("visibilitychange", () => { if (document.hidden) stopAll(); });
window.addEventListener("pagehide", () => { stopAll(); synth?.close().catch(() => {}); synth = null; });
window.addEventListener("orientationchange", () => {
  gesture.reset();
  if (motionState === "on") status("motionStatus", "Screen rotated · hold still to arm.");
});
setInterval(() => {
  if (motionState === "on" && lastMotion !== null && performance.now() - lastMotion > 400) {
    gesture.reset();
    status("motionStatus", "Motion paused · hold still when the sensor resumes.");
  }
  sync();
}, 200);
midiRoute=mountDrumMidi(sync);
penCamera=mountPenCamera({activateSound:enableSound,hit,release:owner=>midiRoute.silence(owner),onChange:sync});
window.addEventListener("tihulu-camera-pause", stopAll);
window.addEventListener("pageshow",sync);
sync();

mountCameraLanguage(get("cameraLanguage"));
