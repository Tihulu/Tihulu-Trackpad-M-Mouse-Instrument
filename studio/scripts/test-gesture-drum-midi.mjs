// SPDX-License-Identifier: AGPL-3.0-or-later
import assert from "node:assert/strict";
import test from "node:test";
import {mountDrumMidi} from "../Resources/gesture-player/drum-midi.mjs";

const preference = "tihulu.handStudio.drumOutput.v1";
const on = (note, velocity = 127) => [0x99, note, velocity];
const off = note => [0x89, note, 0];

class EventSource {
  listeners = new Map();
  addEventListener(type, callback) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(callback);
  }
  removeEventListener(type, callback) {
    this.listeners.get(type)?.delete(callback);
  }
  async emit(type) {
    for (const callback of this.listeners.get(type) || []) await callback({type, target: this});
  }
}

class Control extends EventSource {
  label = {};
  value = "";
  closest() { return this.label; }
  replaceChildren(...options) { this.options = options; }
  async select(value) { this.value = value; await this.emit("change"); }
}

class Port {
  constructor(id) {
    this.id = id;
    this.name = id;
    this.state = "connected";
    this.sent = [];
  }
  send(bytes) {
    if (this.state === "disconnected" || this.failStatus === bytes[0]) throw Error("Port unavailable");
    this.sent.push([...bytes]);
  }
}

function fixture(t, {stored, devices = ["Logic", "other"]} = {}) {
  const controls = Object.fromEntries(["drumOutput", "drumPort", "scanDrumMIDI", "drumMidiStatus"].map(id => [id, new Control()]));
  const memory = new Map(stored ? [[preference, stored]] : []);
  const access = new EventSource();
  access.outputs = new Map(devices.map(id => [id, new Port(id)]));
  const requests = [];
  const midi = {requestMIDIAccess: async options => { requests.push(options); return access; }};
  const timers = new Map();
  let time = 0, serial = 0;
  const globals = {
    document: {getElementById: id => controls[id]},
    window: new EventSource(),
    Option: class { constructor(text, value) { this.text = text; this.value = value; } },
    localStorage: {getItem: id => memory.get(id) ?? null, setItem: (id, value) => memory.set(id, value)},
    navigator: midi,
    setTimeout(callback, delay) {
      timers.set(++serial, {callback, due: time + delay});
      return serial;
    },
    clearTimeout: id => timers.delete(id),
  };
  for (const [name, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, {configurable: true, value});
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, name, previous);
      else delete globalThis[name];
    });
  }
  const {drumOutput: mode, drumPort: selector, scanDrumMIDI: scan, drumMidiStatus: status} = controls;
  return {
    route: mountDrumMidi(() => {}), mode, selector, scan, status, access, requests, midi, memory,
    async connect(id = "Logic", output = "midi") {
      await mode.select(output);
      await scan.emit("click");
      await selector.select(id);
    },
    advance(milliseconds) {
      time += milliseconds;
      for (const [id, timer] of timers) {
        if (timer.due <= time) {
          timers.delete(id);
          timer.callback();
        }
      }
    },
  };
}

test("fresh or unreadable preferences start with local synth and never request MIDI on mount", async t => {
  for (const stored of [undefined, "broken JSON", '{"mode":"unknown"}']) {
    await t.test(String(stored), t => {
      const {route, mode, scan, selector, status, requests} = fixture(t, {stored});
      assert.equal(mode.value, "synth");
      assert.equal(route.local, true);
      assert.equal(route.ready, false);
      assert.equal(route.hit("kick", 1, "pen"), false);
      assert.equal(route.held, false);
      assert.equal(selector.label.hidden, true);
      assert.equal(scan.hidden, true);
      assert.equal(status.hidden, true);
      assert.deepEqual(requests, []);
    });
  }
});

test("the eight GM sounds use channel 10 and release only the owned notes", async t => {
  const app = fixture(t);
  await app.connect("Logic", "both");
  assert.equal(app.route.local, true);
  assert.equal(app.route.ready, true);
  assert.deepEqual(app.requests, [{sysex:false}]);
  const logic = app.access.outputs.get("Logic");
  const names = ["kick","snare","hat","openHat","highTom","midTom","lowTom","crash"];
  const pitches = [36,38,42,46,50,47,45,49];
  for (const name of names) assert.equal(app.route.hit(name, .5, "pen"), true);
  assert.equal(app.route.hit("made-up", .5, "pen"), false);
  assert.equal(app.route.hit("kick", NaN, "pen"), false);
  app.advance(84);
  assert.deepEqual(logic.sent, pitches.map(note => on(note,64)));
  app.advance(1);
  assert.deepEqual(logic.sent, [...pitches.map(note => on(note,64)), ...pitches.map(off)]);
  assert.equal(app.route.held, false);
  assert.deepEqual(app.access.outputs.get("other").sent, []);
});

test("retriggering one note gives its new attack to the second player and cancels the first timer", async t => {
  const app = fixture(t);
  await app.connect();
  const logic = app.access.outputs.get("Logic");
  app.route.hit("snare", .7, "pen 1");
  app.route.hit("hat", 1, "pen 1");
  app.advance(40);
  app.route.hit("snare", 1.5, "pen 2");
  app.route.silence("pen 1");
  assert.deepEqual(logic.sent, [on(38,89), on(42), off(38), on(38), off(42)]);
  assert.equal(app.route.held, true);
  app.advance(45); // The first snare timer would expire here.
  assert.deepEqual(logic.sent.at(-1), off(42));
  app.advance(40);
  assert.deepEqual(logic.sent, [on(38,89), on(42), off(38), on(38), off(42), off(38)]);
  assert.equal(app.route.held, false);
});

test("switching ports releases the old port and switching to synth releases external notes", async t => {
  const app = fixture(t);
  await app.connect();
  const logic = app.access.outputs.get("Logic"), other = app.access.outputs.get("other");
  app.route.hit("kick", 0, "pen");
  await app.selector.select("other");
  assert.deepEqual(logic.sent, [on(36,1), off(36)]);
  assert.deepEqual(other.sent, []);
  assert.equal(app.route.local, false);
  app.route.hit("crash", 1, "pad");
  await app.mode.select("synth");
  assert.deepEqual(other.sent, [on(49), off(49)]);
  app.advance(100);
  assert.equal(other.sent.length, 2);
  assert.equal(app.route.local, true);
  assert.equal(app.route.ready, false);
  assert.equal(app.route.hit("hat", 1, "pen"), false);
  assert.deepEqual(JSON.parse(app.memory.get(preference)), {mode:"synth",port:"other"});
});

test("a replacement port with the original ID receives only its deferred note-offs, even in synth mode", async t => {
  const app = fixture(t);
  await app.connect();
  const logic = app.access.outputs.get("Logic"), other = app.access.outputs.get("other");
  app.route.hit("hat", 1, "pen");
  app.route.hit("kick", 1, "pad");
  logic.state = "disconnected";
  app.access.outputs.delete(logic.id);
  await app.access.emit("statechange");
  assert.equal(app.route.ready, false);
  assert.equal(app.route.held, false);
  assert.match(app.status.textContent, /Reconnect/);
  await app.selector.select("other");
  assert.equal(app.route.ready, true);
  app.route.hit("snare", .5, "pen");
  await app.mode.select("synth");
  assert.equal(app.status.hidden, false);
  const restored = new Port("Logic");
  app.access.outputs.set(restored.id, restored);
  await app.access.emit("statechange");
  await app.access.emit("statechange");
  app.advance(150);
  assert.deepEqual(logic.sent, [on(42), on(36)]);
  assert.deepEqual(other.sent, [on(38,64), off(38)]);
  assert.deepEqual(restored.sent, [off(42),off(36)]);
  assert.equal(app.status.hidden, true);
});

test("a failed note-off blocks new hits on that port until the old note is released", async t => {
  const app = fixture(t, {devices:["Logic"], stored:JSON.stringify({mode:"both",port:"Logic"})});
  await app.scan.emit("click");
  const logic = app.access.outputs.get("Logic");
  assert.equal(app.route.ready, true);
  app.route.hit("kick", 1, "pen");
  logic.failStatus = 0x89;
  assert.equal(app.route.hit("kick", .5, "pad"), false);
  assert.equal(app.route.held, false);
  assert.equal(app.route.local, true);
  assert.equal(app.route.ready, false);
  assert.deepEqual(logic.sent, [on(36)]);
  await app.access.emit("statechange");
  assert.equal(app.route.ready, false);
  logic.failStatus = null;
  await app.access.emit("statechange");
  assert.equal(app.route.ready, true);
  assert.equal(app.route.hit("kick", .5, "pad"), true);
  app.advance(85);
  assert.deepEqual(logic.sent, [on(36),off(36),on(36,64),off(36)]);
});

test("an unknown destination, denied access and a port rejecting note-on never create a held note", async t => {
  const app = fixture(t, {stored:JSON.stringify({mode:"both",port:"missing"})});
  const request = app.midi.requestMIDIAccess;
  app.midi.requestMIDIAccess = undefined;
  await app.scan.emit("click");
  assert.match(app.status.textContent, /unavailable/);
  assert.equal(app.route.local, true);
  app.midi.requestMIDIAccess = async () => { throw Error("denied"); };
  await app.scan.emit("click");
  assert.match(app.status.textContent, /permission/);
  assert.equal(app.route.ready, false);
  app.midi.requestMIDIAccess = request;
  await app.scan.emit("click");
  assert.equal(app.selector.value, "");
  assert.equal(app.route.hit("hat", 1, "pen"), false);
  await app.selector.select("Logic");
  const logic = app.access.outputs.get("Logic");
  logic.failStatus = 0x99;
  assert.equal(app.route.hit("kick", 1, "pen"), false);
  assert.equal(app.route.held, false);
  assert.match(app.status.textContent, /delivery failed/);
  app.advance(100);
  assert.deepEqual(logic.sent, []);
  logic.failStatus = null;
  await app.scan.emit("click");
  assert.equal(app.route.hit("hat", 1, "pad"), true);
  app.advance(85);
  assert.deepEqual(logic.sent, [on(42),off(42)]);
});

test("new percussion matches its GM equivalent and a kit switch cannot cut another owner's note",async t=>{
  const app=fixture(t);await app.connect("Logic","both");
  const logic=app.access.outputs.get("Logic");
  assert.equal(app.route.hit("darbukaDum",1,"pen"),true);
  assert.equal(app.route.hit("darbukaTek",.5,"pad"),true);
  assert.equal(app.route.hit("darbukaKa",.25,"motion"),true);
  app.advance(40);
  assert.equal(app.route.hit("congaLow",.5,"pad"),true);
  app.route.silence("pen");
  assert.deepEqual(logic.sent,[on(64),on(63,64),on(62,32),off(64),on(64,64)]);
  app.advance(45);
  assert.deepEqual(logic.sent.slice(-2),[off(63),off(62)]);
  assert.equal(app.route.held,true);
  app.advance(40);
  assert.deepEqual(logic.sent.at(-1),off(64));
  assert.equal(app.route.held,false);
});
