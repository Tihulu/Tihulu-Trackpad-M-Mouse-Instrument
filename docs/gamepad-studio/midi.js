import {controlCC,controlRest,canonicalPanelAction} from '../mobile-studio/panel-controls.js';
// SPDX-License-Identifier: AGPL-3.0-or-later
import {MelodyMidi} from './melody-midi.js';
import {TunedMidi} from './tuned-midi.js?v=xbox-tuning-1';
/** Web MIDI routing with explicit destinations and note/control ownership. */
const number = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
const clamp = (value, min, max, fallback = min) => Math.min(max, Math.max(min, number(value, fallback)));
const int = (value, min, max, fallback = min) => Math.round(clamp(value, min, max, fallback));
const CONTROL_CC = Object.freeze({ ...controlCC, modulation: 1, volume: 7, pan: 10, expression: 11, sustain: 64, brightness: 74, reverb: 91, chorus: 93 });
const RESET = Object.freeze({ ...controlRest, pitch: 0, modulation: 0, expression: 1, volume: 1, pan: 0.5, sustain: 0, brightness: 0.82, reverb: 0.08, chorus: 0 });
const destinationKey = (port, channel, value) => JSON.stringify([port, channel, value]);
const now = () => globalThis.performance?.now?.() || Date.now();

export class MidiManager {
  constructor({ onChange = () => {}, onMessage = () => {}, onStatus = () => {}, onSend = () => {}, requestMIDIAccess } = {}) {
    this.onChange = onChange; this.onMessage = onMessage; this.onStatus = onStatus; this.onSend = onSend;
    this._requestMIDIAccess = requestMIDIAccess;
    this.access = null; this.state = 'idle'; this.selectedInput = '';
    this._connectPromise = null; this._inputPort = null; this._inputGeneration = 0; this._requestedInput = '';
    this._notes = new Map(); this._ownerNotes = new Map(); this._controls = new Map();
    this._channels = new Map(); this._pendingSilence = new Map(); this._knownOutputs = new Set();
    this._lastFull = -Infinity;
    this.melody = new MelodyMidi({send:(id,bytes)=>this._sendMember(id,bytes), remember:(...args)=>this._rememberSilence(...args)});
    this.tuning = new TunedMidi({
      send:(id,bytes)=>this._sendMember(id,bytes), remember:(...args)=>this._rememberSilence(...args),
      busy:(id,ch)=>this.melody.ownsChannel(id,ch) || [...this._notes.values()].some(n=>n.portId===id && n.channel===ch),
      onFull:()=>{if(now()-this._lastFull>1500){this._lastFull=now();this.onStatus('tuning-full','tuning-full');}},
    });
    this._sequence = 0; this.sentCount = 0; this.lastSent = null;
    this._pedalsDown = new Set();
    this._stateChange = event => this._refresh(event);
    this._inputMessage = event => {
      const data = Array.from(event.data || []);
      if (data.length && data[0] !== 0xf0) this.onMessage({ data, timestamp: event.receivedTime ?? event.timeStamp ?? now(), inputId: this.selectedInput });
    };
  }
  get supported() { return Boolean(this._requestMIDIAccess || globalThis.navigator?.requestMIDIAccess); }
  get ready() { return this.state === 'ready'; }
  get outputs() {
    return this.access ? Array.from(this.access.outputs.values()).filter(port => port.state !== 'disconnected').map(port => ({ id: port.id, name: port.name || 'MIDI output', manufacturer: port.manufacturer || '', state: port.state, connection: port.connection })) : [];
  }
  get inputs() {
    return this.access ? Array.from(this.access.inputs.values()).filter(port => port.state !== 'disconnected').map(port => ({ id: port.id, name: port.name || 'MIDI input', manufacturer: port.manufacturer || '', state: port.state, connection: port.connection })) : [];
  }
  async connect() {
    if (this.ready) { this._refresh(); return true; }
    if (this._connectPromise) return this._connectPromise;
    if (!this.supported) { this.state = 'unsupported'; this.onStatus('Web MIDI is not available in this browser.', 'unsupported'); return false; }
    this.state = 'connecting';
    this._connectPromise = (async () => {
      try {
        const request = this._requestMIDIAccess || globalThis.navigator.requestMIDIAccess.bind(globalThis.navigator);
        this.access = await request({ sysex: false });
        this.access.onstatechange = this._stateChange;
        this.state = 'ready'; this._refresh();
        this.onStatus(this.outputs.length ? 'MIDI ready.' : 'MIDI is ready. Connect or enable an output port.', 'ready');
        return true;
      } catch (error) {
        this.state = error?.name === 'NotAllowedError' || error?.name === 'SecurityError' ? 'denied' : 'error';
        this.onStatus(this.state === 'denied' ? 'MIDI permission was denied or blocked by this page’s permissions policy.' : 'MIDI could not be opened. You can continue with the built-in sounds.', this.state);
        return false;
      } finally { this._connectPromise = null; }
    })();
    return this._connectPromise;
  }
  _port(id) {
    const exactId = id || this.outputs[0]?.id;
    const port = exactId ? this.access?.outputs.get(exactId) : null;
    return port && port.state !== 'disconnected' ? port : null;
  }
  _channel(port, channel) {
    if (!this._channels.has(port)) this._channels.set(port, new Set());
    this._channels.get(port).add(channel);
  }
  _sendPort(port, bytes) {
    if (!port || port.state === 'disconnected') return false;
    try {
      port.send(bytes);
      if ((bytes[0] & 0xf0) === 0xb0 && bytes[1] === 64) {
        const key = destinationKey(port.id, (bytes[0] & 15) + 1, 'sustain');
        if (bytes[2] >= 64) this._pedalsDown.add(key);
        else this._pedalsDown.delete(key);
      }
      this.sentCount++; this.lastSent = { portId: port.id, data: [...bytes], timestamp: now() };
      this.onSend(this.lastSent);
      return true;
    } catch { return false; }
  }
  hasTunedVoices(outputId, channel) {
    // Sustained notes still use a member and follow bends until pedal-up.
    return [...this.tuning.voices.values()].some(v=>!v.mpe && v.port===outputId && v.route.channel===channel);
  }
  revisePitch(outputId, channel, owner, value) {
    // Rescale held controls without changing their priority or replaying an
    // older controller over the current one.
    const control=this._controls.get(destinationKey(outputId,channel,'pitch'));
    const claim=control?.owners.get(owner);
    if (!claim) return;
    claim.value=value;
    this._applyControl(control);
  }
  sustainActive(outputId, channel) {
    if (!outputId || !this._port(outputId)) return false;
    return this.melody.sustainActive(outputId,channel) || this._pedalsDown.has(destinationKey(outputId, channel, 'sustain'));
  }
  send(outputId, bytes, mode) {
    const data = Array.from(bytes || []);
    if (!data.length || !data.every(Number.isInteger) || data[0] < 0x80 || data[0] > 0xef || data.slice(1).some(value => value < 0 || value > 127)) return false;
    const expected = (data[0] & 0xf0) === 0xc0 || (data[0] & 0xf0) === 0xd0 ? 2 : 3;
    if (data.length !== expected) return false;
    const port = this._port(outputId);
    if (!port) return false;
    this._channel(port.id, (data[0] & 15) + 1);
    if(mode==='melody' && this.melody.control(port.id,data))return true;
    const sent = this._sendPort(port, data);
    if(sent)this.tuning.mainMessage(port.id,data);
    return sent;
  }
  _sendMember(outputId, bytes) {
    const port=this._port(outputId);
    if(!port)return false;
    this._channel(port.id,(bytes[0]&15)+1);
    return this._sendPort(port,bytes);
  }
  noteOn(outputId, channel, note, velocity = 100, owner, members = null, mode = null) {
    const port = this._port(outputId);
    if (!port) return false;
    channel = int(channel, 1, 16, 1);
    velocity = int(velocity, 0, 127, 100);
    if (!velocity) return this.noteOff(port.id, channel, note, owner);
    const fractional=Number.isFinite(note) && !Number.isInteger(note);
    if(mode==='melody' || mode==='mpe' || (members && fractional)) {
      if(!Number.isFinite(note) || note<0 || note>127)return false;
      const voiceOwner=String(owner ?? `note:${port.id}:${channel}:${note}`);
      if(mode==='melody') {
        if([...this._notes.values()].some(v=>v.portId===port.id && v.channel===channel) ||
          [...this.tuning.voices.values()].some(v=>v.port===port.id && v.member===channel))return false;
        return this.melody.noteOn(port.id,channel,note,velocity,voiceOwner);
      }
      return this.tuning.noteOn(port.id,channel,note,velocity,voiceOwner,members??[],mode);
    }
    note = int(note, 0, 127, 60);
    owner = String(owner ?? `note:${port.id}:${channel}:${note}`);
    if(this.melody.ownsChannel(port.id,channel))return false;
    const key = destinationKey(port.id, channel, note);
    let active = this._notes.get(key);
    // Sharing a pitch on the same MIDI channel cannot create independent voices.
    // One sounding note survives until its final owner releases it.
    if (!active) {
      if (!this.send(port.id, [0x90 | (channel - 1), note, velocity])) return false;
      active = { portId: port.id, channel, note, owners: new Set() }; this._notes.set(key, active);
    } else if (active.owners.size === 1 && active.owners.has(owner)) {
      this.send(port.id, [0x80 | (channel - 1), note, 0]);
      if (!this.send(port.id, [0x90 | (channel - 1), note, velocity])) return false;
    }
    active.owners.add(owner);
    if (!this._ownerNotes.has(owner)) this._ownerNotes.set(owner, new Set());
    this._ownerNotes.get(owner).add(key);
    return true;
  }
  _rememberSilence(portId, channel, note, action) {
    if (!this._pendingSilence.has(portId)) this._pendingSilence.set(portId, { notes: new Map(), channels: new Set(), controls: new Map() });
    const pending = this._pendingSilence.get(portId);
    pending.channels.add(channel);
    if (note !== undefined) pending.notes.set(`${channel}:${note}`, { channel, note });
    if (action) pending.controls.set(`${channel}:${action}`, { channel, action });
  }
  _releaseNoteOwner(owner, key) {
    const active = this._notes.get(key);
    if (!active || !active.owners.has(owner)) return false;
    active.owners.delete(owner);
    const ownerKeys = this._ownerNotes.get(owner); ownerKeys?.delete(key);
    if (!ownerKeys?.size) this._ownerNotes.delete(owner);
    if (!active.owners.size) {
      if (!this.send(active.portId, [0x80 | (active.channel - 1), active.note, 0])) this._rememberSilence(active.portId, active.channel, active.note);
      this._notes.delete(key);
    }
    return true;
  }
  noteOff(outputId, channel, note, owner) {
    channel = int(channel, 1, 16, 1);
    const portId = outputId || this.outputs[0]?.id || '';
    const voiceOwner=String(owner ?? `note:${portId}:${channel}:${note}`);
    if(this.melody.noteOff(voiceOwner) || this.tuning.noteOff(voiceOwner))return true;
    note = int(note, 0, 127, 60);
    owner = String(owner ?? `note:${portId}:${channel}:${note}`);
    let released = false;
    // Release the original destination even if its player was rerouted meanwhile.
    for (const key of [...(this._ownerNotes.get(owner) || [])]) {
      if (this._notes.get(key)?.note === note) released = this._releaseNoteOwner(owner, key) || released;
    }
    return released;
  }
  _controlValue(action, value) { return action === 'pitch' ? clamp(value, -1, 1, 0) : action === 'sustain' ? (number(value) >= 0.5 ? 1 : 0) : clamp(value, 0, 1, 0); }
  _controlBytes(channel, action, value) {
    if (action === 'pitch') {
      const pitch = Math.round(8192 + value * (value < 0 ? 8192 : 8191));
      return [0xe0 | (channel - 1), pitch & 127, (pitch >> 7) & 127];
    }
    const cc = CONTROL_CC[action] ?? (/^cc:(\d{1,3})$/.test(action) ? Number(action.slice(3)) : undefined);
    if (!Number.isInteger(cc) || cc < 0 || cc > 127) return null;
    return [0xb0 | (channel - 1), cc, Math.round(value * 127)];
  }
  _effectiveControl(control) {
    if (!control.owners.size) return RESET[control.action] ?? 0;
    if (control.action === 'sustain') return Math.max(...[...control.owners.values()].map(item => item.value));
    return [...control.owners.values()].reduce((latest, item) => item.sequence > latest.sequence ? item : latest).value;
  }
  _applyControl(control, force = false) {
    const value = this._effectiveControl(control);
    const bytes = this._controlBytes(control.channel, control.action, value);
    if (!bytes) return false;
    const encoded = bytes.join(',');
    if (!force && encoded === control.lastEncoded) return true;
    if (!this.send(control.portId, bytes,control.mode)) { this._rememberSilence(control.portId, control.channel, undefined, control.action); return false; }
    this._pendingSilence.get(control.portId)?.controls.delete(`${control.channel}:${control.action}`);
    control.lastEncoded = encoded;
    return true;
  }
  control(outputId, channel, action, value, owner = 'global', mode = null) {
    action=canonicalPanelAction(action);
    if (action === 'panic') { if (value) this.panic(outputId); return true; }
    if (action === 'pitchReset') { action = 'pitch'; value = 0; }
    const port = this._port(outputId);
    if (!port) return false;
    channel = int(channel, 1, 16, 1);
    value = this._controlValue(action, value);
    if (!this._controlBytes(channel, action, value)) return false;
    // Named pedal switches and a mapped CC64 axis address the same physical
    // pedal. Preserve the axis's half-pedal value when a full switch releases.
    if (/^cc:0?64$/.test(action)) action = 'sustain';
    const key = destinationKey(port.id, channel, action);
    if (!this._controls.has(key)) this._controls.set(key, { portId: port.id, channel, action, owners: new Map(), lastEncoded: '' });
    const control = this._controls.get(key);
    if(control.mode!==mode)control.lastEncoded='';
    control.mode=mode;
    control.owners.set(String(owner), { value, sequence: ++this._sequence });
    return this._applyControl(control);
  }
  releaseOwner(owner, resetControls = true) {
    owner = String(owner);
    this.melody.releaseOwner(owner);
    this.tuning.releaseOwner(owner);
    for (const key of [...(this._ownerNotes.get(owner) || [])]) this._releaseNoteOwner(owner, key);
    if (resetControls) for (const [key, control] of [...this._controls]) {
      if (!control.owners.delete(owner)) continue;
      this._applyControl(control);
      if (!control.owners.size) this._controls.delete(key);
    }
  }
  releasePrefix(prefix, resetControls = true) {
    prefix = String(prefix);
    this.melody.releaseWhere(v=>v.owner.startsWith(prefix));
    this.tuning.releaseWhere(v=>v.owner.startsWith(prefix));
    const owners = new Set(this._ownerNotes.keys());
    if (resetControls) for (const control of this._controls.values()) for (const owner of control.owners.keys()) owners.add(owner);
    for (const owner of owners) if (owner.startsWith(prefix)) this.releaseOwner(owner, resetControls);
  }
  stopPlayer(playerKey) { this.releasePrefix(typeof playerKey === 'number' ? `p${playerKey}:` : String(playerKey)); }
  panic(outputId) {
    const target = outputId || null;
    this.melody.clear(target);
    this.tuning.clear(target);
    for (const [key, active] of [...this._notes]) {
      if (target && active.portId !== target) continue;
      for (const owner of [...active.owners]) this._releaseNoteOwner(owner, key);
    }
    for (const [key, control] of [...this._controls]) if (!target || control.portId === target) {
      const bytes = this._controlBytes(control.channel, control.action, RESET[control.action] ?? 0);
      if (bytes && !this.send(control.portId, bytes)) this._rememberSilence(control.portId, control.channel, undefined, control.action);
      this._controls.delete(key);
    }
    for (const [portId, channels] of this._channels) {
      if (target && portId !== target) continue;
      for (const channel of channels) {
        const status = 0xb0 | (channel - 1);
        const ok = this.send(portId, [status, 64, 0]);
        this.send(portId, [status, 123, 0]); this.send(portId, [status, 120, 0]);
        this.send(portId, [0xe0 | (channel - 1), 0, 64]);
        this.send(portId, [status, 1, 0]); this.send(portId, [status, 11, 127]);
        if (!ok) this._rememberSilence(portId, channel);
      }
    }
  }
  async setInput(id = '') {
    const generation = ++this._inputGeneration;
    this._requestedInput = id;
    if (this._inputPort) this._inputPort.onmidimessage = null;
    this._inputPort = null; this.selectedInput = '';
    if (!id) { this.onChange({ outputs: this.outputs, inputs: this.inputs, ready: this.ready }); return true; }
    const port = this.access?.inputs.get(id);
    if (!port || port.state === 'disconnected') return false;
    try {
      if (port.open) await port.open();
      // Another selection or a disconnect can occur while the port is opening.
      if (generation !== this._inputGeneration || port.state === 'disconnected') return false;
      this._inputPort = port; this.selectedInput = id; port.onmidimessage = this._inputMessage;
      this.onChange({ outputs: this.outputs, inputs: this.inputs, ready: this.ready });
      return true;
    } catch {
      if (generation === this._inputGeneration) this.onStatus('The selected MIDI input could not be opened.', 'error');
      return false;
    }
  }
  _refresh(event) {
    const connected = new Set(this.outputs.map(port => port.id));
    for (const id of this._knownOutputs) if (!connected.has(id)) {
      this.melody.clear(id);
      this.tuning.clear(id);
      for (const channel of this._channels.get(id) || []) {
        if(this._pedalsDown.delete(destinationKey(id,channel,'sustain')))this._rememberSilence(id,channel,undefined,'sustain');
      }
      for (const [key, active] of [...this._notes]) if (active.portId === id) {
        this._rememberSilence(id, active.channel, active.note);
        for (const owner of [...active.owners]) this._releaseNoteOwner(owner, key);
      }
      for (const [key, control] of [...this._controls]) if (control.portId === id) { this._rememberSilence(id, control.channel, undefined, control.action); this._controls.delete(key); }
    }
    this._knownOutputs = connected;
    for (const id of connected) {
      const pending = this._pendingSilence.get(id);
      if (!pending) continue;
      let success = true;
      for (const { channel, note } of pending.notes.values()) success = this.send(id, [0x80 | (channel - 1), note, 0]) && success;
      for (const channel of pending.channels) {
        success = this.send(id, [0xb0 | (channel - 1), 64, 0]) && success;
        success = this.send(id, [0xb0 | (channel - 1), 123, 0]) && success;
        success = this.send(id, [0xe0 | (channel - 1), 0, 64]) && success;
      }
      for (const { channel, action } of pending.controls.values()) {
        const bytes = this._controlBytes(channel, action, RESET[action] ?? 0);
        if (bytes) success = this.send(id, bytes) && success;
      }
      if (success) this._pendingSilence.delete(id);
    }
    if ((this._requestedInput && !this.inputs.some(port => port.id === this._requestedInput)) || this._inputPort?.state === 'disconnected') {
      if (this._inputPort) this._inputPort.onmidimessage = null;
      this._inputPort = null; this.selectedInput = ''; this._requestedInput = ''; this._inputGeneration++;
    }
    this.onChange({ outputs: this.outputs, inputs: this.inputs, ready: this.ready, event });
  }
  dispose() {
    this.panic();
    this._pedalsDown.clear();
    if (this.access) this.access.onstatechange = null;
    if (this._inputPort) this._inputPort.onmidimessage = null;
    this._inputPort = null; this.selectedInput = ''; this._requestedInput = ''; this._inputGeneration++;
    this.access = null; this.state = 'idle';
  }
}
