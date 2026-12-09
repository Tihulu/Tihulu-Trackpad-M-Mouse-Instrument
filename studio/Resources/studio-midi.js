// SPDX-License-Identifier: AGPL-3.0-or-later
// Injected at document start by the macOS host, only into the bundled studio's main frame.
(() => {
  "use strict";
  const handler = window.webkit?.messageHandlers?.tihuluMIDI;
  if (!handler || window.TihuluStudioMIDI) return;
  const request = message => handler.postMessage(message);
  const unavailable = () => new DOMException("The studio MIDI port is unavailable.", "InvalidStateError");
  const valid = bytes => Array.isArray(bytes) && Number.isInteger(bytes[0]) &&
    bytes[0] >= 0x80 && bytes[0] < 0xf0 && bytes.length === ([0xc0,0xd0].includes(bytes[0] & 0xf0) ? 2 : 3) &&
    bytes.slice(1).every(value => Number.isInteger(value) && value >= 0 && value <= 127);
  const access = new EventTarget();
  access.inputs = new Map();
  access.outputs = new Map();
  access.sysexEnabled = false;
  let opening = null;
  let output = null;

  function announce(port) {
    for (const target of [port, access]) {
      const event = Object.assign(new Event("statechange"), {port});
      target.dispatchEvent(event);
      target.onstatechange?.(event);
    }
  }

  class Input extends EventTarget {
    constructor(id, name) {
      super();
      Object.assign(this, {id, name, type:"input", state:"connected", connection:"closed"});
      this.version = 0;
      this.listeners = new Set();
      this.message = null;
      this.pending = null;
    }
    async open() {
      if (this.state !== "connected") throw unavailable();
      if (this.connection === "open") return this;
      if (this.pending) return this.pending;
      const version = ++this.version;
      this.connection = "pending";
      this.pending = (async () => {
        try {
          if (!await request({op:"input",id:this.id,enabled:true}) ||
              this.version !== version || this.state !== "connected") throw unavailable();
          this.connection = "open";
          return this;
        } finally {
          if (this.version === version) {
            if (this.connection === "pending") this.connection = "closed";
            this.pending = null;
          }
        }
      })();
      return this.pending;
    }
    async close() {
      if (this.connection === "closed") return this;
      ++this.version;
      this.pending = null;
      this.connection = "closed";
      if (this.state === "connected") await request({op:"input",id:this.id,enabled:false});
      return this;
    }
    set onmidimessage(fn) {
      this.message = typeof fn === "function" ? fn : null;
      if (this.message) void this.open().catch(() => {});
      else this.closeIfUnused();
    }
    get onmidimessage() { return this.message; }
    addEventListener(type, fn, options) {
      super.addEventListener(type, fn, options);
      if (type === "midimessage" && fn) {
        this.listeners.add(fn);
        void this.open().catch(() => {});
      }
    }
    removeEventListener(type, fn, options) {
      super.removeEventListener(type, fn, options);
      if (type === "midimessage") {
        this.listeners.delete(fn);
        this.closeIfUnused();
      }
    }
    closeIfUnused() {
      if (!this.message && !this.listeners.size) void this.close().catch(() => {});
    }
    disconnect() {
      ++this.version;
      this.pending = null;
      this.state = "disconnected";
      this.connection = "closed";
      announce(this);
    }
  }

  function setPorts(descriptors) {
    if (!Array.isArray(descriptors)) return;
    const live = new Map(descriptors.filter(p => typeof p?.id === "string" && typeof p.name === "string")
      .map(p => [p.id, p.name]));
    for (const [id, port] of access.inputs) {
      if (live.get(id) === port.name) continue;
      access.inputs.delete(id);
      port.disconnect();
    }
    for (const [id, name] of live) {
      if (access.inputs.has(id)) continue;
      const port = new Input(id, name);
      access.inputs.set(id,port);
      announce(port);
    }
  }

  function disconnect(port) {
    if (access.outputs.get(port.id) !== port) return;
    access.outputs.delete(port.id);
    if (port === output) output = null;
    port.state = "disconnected";
    port.connection = "closed";
    announce(port);
  }

  function makeOutput(info) {
    const port = Object.assign(new EventTarget(), {id:info.id, name:info.name, type:"output", state:"connected", connection:"open"});
    port.send = data => {
      const bytes = Array.from(data);
      if (!valid(bytes)) throw new TypeError("Expected one MIDI channel voice message.");
      if (access.outputs.get(port.id) !== port || port.state !== "connected") throw unavailable();
      request({op:"send",id:port.id,bytes}).then(ok => { if (!ok) disconnect(port); }, () => disconnect(port));
    };
    return port;
  }

  function setOutputs(descriptors) {
    if (!Array.isArray(descriptors)) return;
    const live = new Map(descriptors.filter(p => p && typeof p.id === "string" && p.id.startsWith("destination-")
      && typeof p.name === "string").map(p => [p.id,p.name]));
    for (const [id,port] of access.outputs)
      if (port !== output && live.get(id) !== port.name) disconnect(port);
    for (const [id,name] of live) if (!access.outputs.has(id)) {
      const port = makeOutput({id,name});
      access.outputs.set(id,port);
      announce(port);
    }
  }

  async function requestMIDIAccess(options = {}) {
    if (options?.sysex) throw new DOMException("System-exclusive MIDI is unavailable.", "NotSupportedError");
    if (output) return access;
    if (opening) return opening;
    opening = (async () => {
      const info = await request({op:"open"});
      if (info?.output?.id !== "studio-out" || !info.output.name) throw unavailable();
      output = makeOutput(info.output);
      access.outputs.set(output.id,output);
      setPorts(info.inputs);
      setOutputs(info.outputs);
      announce(output);
      return access;
    })();
    try { return await opening; } finally { opening = null; }
  }

  const pairing = window.webkit?.messageHandlers?.tihuluPocketPairing;
  if (pairing) Object.defineProperty(window,"TihuluPocketDaw",{value:Object.freeze({
    openBluetoothSetup:()=>pairing.postMessage("open"),
    refreshSystemDevices:async()=>{
      await requestMIDIAccess();
      setOutputs(await request({op:"destinations"}));
    }
  })});
  Object.defineProperty(navigator,"requestMIDIAccess",{value:requestMIDIAccess,configurable:true});
  Object.defineProperty(window,"TihuluStudioMIDI",{value:Object.freeze({
    setPorts, setOutputs,
    receive(id,bytes) {
      const port = access.inputs.get(id);
      if (!port || port.connection !== "open" || !valid(bytes)) return;
      const event = Object.assign(new Event("midimessage"),{data:Uint8Array.from(bytes),receivedTime:performance.now()});
      port.dispatchEvent(event);
      port.onmidimessage?.(event);
    },
  })});
})();
