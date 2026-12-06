// SPDX-License-Identifier: AGPL-3.0-or-later
// Performance state is kept separate from the interface so changing a view cannot lose a note-off.
const clamp = (v, min, max) => Math.min(max, Math.max(min, Number(v) || 0));
const neutral = action => ({ pitch: 0, sustain: false, expression: 1, volume: 1, brightness: .82, reverb: .08 })[action] ?? 0;
const localActions = new Set(['pitch', 'modulation', 'expression', 'volume', 'brightness', 'reverb', 'sustain']);

export class Performance {
  constructor({ audio, midi, getPlayers, onEvent = () => {}, onButton = () => {}, onControl = () => {} }) {
    this.audio = audio; this.midi = midi; this.getPlayers = getPlayers;
    this.onEvent = onEvent; this.onButton = onButton; this.onControl = onControl;
    this.running = false; this.active = new Map(); this.toggles = new Map();
    this.localControls = new Map(); this.controlRoutes = new Map(); this.controlButtons = new Map();
    this.downKeys = new Set(); this.axisLast = new Map(); this.clock = 0;
  }
  target(p) { return p.role === 'helper' ? p.helperTarget : p.id; }
  canInternal(p) { return p.output !== 'midi'; }
  canMidi(p) { return p.output !== 'internal' && Boolean(p.midiOutput); }

  button(slot, index, down, value = 1, source = 'gamepad') {
    const p = this.getPlayers()[slot];
    const key = `p${slot}:${source}:${index}`;
    const mapping = p?.buttons[index];
    this.onButton(slot, index, down, source);
    if (!down) {
      this.downKeys.delete(key);
      const active = this.active.get(key);
      if (active?.mode === 'hold') this._release(key);
      const control = this.controlButtons.get(key);
      if (control?.mode !== 'toggle' && control) this._releaseButtonControl(key);
      return;
    }
    // A held key is not another hit. Toggle mode also needs a real release before its next press.
    if (this.downKeys.has(key)) return;
    this.downKeys.add(key);
    if (!p || !this.running || !mapping || mapping.type === 'off') return;
    if (mapping.type === 'control') {
      if (mapping.action === 'panic') { this.stopPlayer(slot); return; }
      const controlSource = `button:${source}:${index}`;
      if (mapping.action === 'pitchReset') { this.control(slot, 'pitch', 0, controlSource, source); return; }
      if (mapping.mode === 'toggle' && this.controlButtons.has(key)) { this._releaseButtonControl(key); return; }
      const owner = this.control(slot, mapping.action, mapping.action === 'sustain' ? true : 1, controlSource, source);
      if (owner) this.controlButtons.set(key, { slot, source, owner, action: mapping.action, mode: mapping.mode || 'hold' });
      return;
    }
    const mode = mapping.type === 'drum' ? 'oneshot' : mapping.mode || 'hold';
    if (mode === 'toggle' && this.active.has(key)) { this._release(key); return; }
    this._release(key);
    const vel = clamp(Math.round((p.velocity ?? 100) * (index === 6 || index === 7 ? Math.max(.4, value) : 1)), 1, 127);
    const notes = [...new Set((mapping.type === 'chord' ? mapping.notes || [] : [mapping.note]).filter(note => Number.isInteger(note) && note >= 0 && note <= 127))];
    if (!notes.length) return;
    const record = { slot, index, key, mode, notes, target: this.target(p), output: p.midiOutput, channel: p.channel, internal: this.canInternal(p), midi: this.canMidi(p), drum: mapping.type === 'drum', timer: null };
    this.active.set(key, record);
    for (const note of notes) {
      if (record.midi) this.midi.noteOn(record.output, record.channel, note, vel, `${key}:n${note}`);
      if (record.internal && !record.drum) this.audio.noteOn(note, vel, record.target, `${key}:n${note}`);
    }
    if (record.internal && record.drum) this.audio.playDrum(mapping.drum, vel, record.target, `${key}:drum`);
    this.onEvent({ slot, kind: 'note', notes, velocity: vel, midi: record.midi, internal: record.internal, channel: p.channel });
    if (mode === 'oneshot') record.timer = setTimeout(() => { if (this.active.get(key) === record) this._release(key); }, record.drum ? 90 : 300);
  }
  _release(key) {
    const r = this.active.get(key); if (!r) return;
    clearTimeout(r.timer);
    for (const note of r.notes) {
      if (r.midi) this.midi.noteOff(r.output, r.channel, note, `${key}:n${note}`);
      if (r.internal && !r.drum) this.audio.noteOff(note, r.target, `${key}:n${note}`);
    }
    this.active.delete(key);
  }
  control(slot, action, value, source = 'manual', inputSource = 'manual') {
    const p = this.getPlayers()[slot]; if (!p || action === 'off' || !this.running) return;
    const owner = `p${slot}:control:${source}:${action}`;
    const val = action === 'sustain' ? Boolean(value) : clamp(value, action === 'pitch' ? -1 : 0, 1);
    const target = this.target(p);
    const route = { slot, target, action, inputSource, order: ++this.clock, internal: this.canInternal(p), midi: this.canMidi(p), output: p.midiOutput, channel: p.channel };
    const old = this.controlRoutes.get(owner);
    if (old && (old.target !== target || old.internal !== route.internal || old.midi !== route.midi || old.output !== route.output || old.channel !== route.channel)) this._releaseControl(owner);
    this.controlRoutes.set(owner, route);
    if (this.canInternal(p)) {
      this.localControls.set(owner, { target, action, value: val, order: route.order });
      this._applyLocal(target, action);
    }
    if (this.canMidi(p)) this.midi.control(p.midiOutput, p.channel, action, val, owner);
    this.onControl(slot, action, val, source);
    this.onEvent({ slot, kind: 'control', action, value: val, channel: p.channel, midi: this.canMidi(p), internal: this.canInternal(p) });
    return owner;
  }
  _releaseControl(owner, pendingLocal) {
    const old = this.controlRoutes.get(owner);
    const local = this.localControls.get(owner);
    this.localControls.delete(owner); this.controlRoutes.delete(owner);
    if (local && pendingLocal) pendingLocal.set(`${local.target}:${local.action}`, local);
    else if (local) this._applyLocal(local.target, local.action);
    if (old?.midi) this.midi.releaseOwner(owner);
  }
  _releaseButtonControl(key) {
    const control = this.controlButtons.get(key); if (!control) return;
    this._releaseControl(control.owner);
    this.controlButtons.delete(key); this.toggles.delete(key);
    this.onControl(control.slot, control.action, neutral(control.action), `button:${control.source}`);
  }
  _applyLocal(target, action) {
    const claims = [...this.localControls.values()].filter(c => c.target === target && c.action === action).sort((a,b) => b.order - a.order);
    const value = action === 'sustain' ? claims.some(c => c.value) : (claims[0]?.value ?? neutral(action));
    this.audio.setControl(target, action, value);
  }
  // External local sources (for example a MIDI keyboard) share the same control arbitration
  // as gamepads. The caller supplies a stable source owner; actions are keyed independently.
  // This method never forwards a MIDI message.
  localControl(owner, target, action, value) {
    if (!this.running || typeof owner !== 'string' || !owner || !Number.isInteger(target) || target < 0 || target > 3 || !localActions.has(action)) return;
    const key = `local:${owner}:${action}`;
    const old = this.localControls.get(key);
    if (old && old.target !== target) {
      this.localControls.delete(key);
      this._applyLocal(old.target, old.action);
    }
    const val = action === 'sustain' ? Boolean(value) : clamp(value, action === 'pitch' ? -1 : 0, 1);
    this.localControls.set(key, { target, action, value: val, order: ++this.clock, externalOwner: owner });
    this._applyLocal(target, action);
    return key;
  }
  // Prefix matching applies only to external local owners, never player/helper claims.
  releaseLocalOwner(prefix = 'midi-input:') {
    if (typeof prefix !== 'string') return;
    const dirty = new Map();
    for (const [key, claim] of this.localControls) if (claim.externalOwner?.startsWith(prefix)) {
      this.localControls.delete(key);
      dirty.set(`${claim.target}:${claim.action}`, claim);
    }
    for (const { target, action } of dirty.values()) this._applyLocal(target, action);
  }
  axis(slot, axis, raw) {
    const p = this.getPlayers()[slot], mapping = p?.axes[axis];
    if (!p || !mapping || mapping.action === 'off' || !this.running) return;
    const trigger = axis === 'lt' || axis === 'rt';
    const input = trigger ? clamp(raw, 0, 1) : clamp(raw, -1, 1);
    const centered = Math.abs(input) < .001;
    if (mapping.mode === 'keep' && centered) return;
    const base = Number(neutral(mapping.action));
    let value;
    if (centered) value = base;
    else if (mapping.action === 'pitch') value = mapping.invert ? -input : input;
    else if (trigger) {
      // Triggers travel from a safe rest value toward the far endpoint. Inverting reverses
      // the pressed travel; releasing a spring trigger always restores its safe rest value.
      const travel = mapping.invert ? 1 - input : input;
      const endpoint = base >= .5 ? 0 : 1;
      value = base + (endpoint - base) * travel;
    } else {
      // A centered stick is musically neutral: no vibrato/bend, full expression/volume.
      // Each half travels toward its corresponding endpoint. Inversion swaps the halves.
      const signed = mapping.invert ? -input : input;
      value = base + (signed < 0 ? signed * base : signed * (1 - base));
    }
    const key = `${slot}:${axis}`;
    // At most one message per quantized MIDI value, even on high-rate gamepads.
    const quantized = mapping.action === 'pitch' ? Math.round(value * 8191) : Math.round(value * 127);
    const signature = `${mapping.action}:${mapping.mode}:${mapping.invert}:${this.target(p)}:${p.output}:${p.midiOutput}:${p.channel}:${quantized}`;
    if (this.axisLast.get(key) === signature) return;
    this.axisLast.set(key, signature);
    this.control(slot, mapping.action, value, axis, 'gamepad');
  }
  localTest(slot, note, down, token = 'test') {
    const key = `p${slot}:test:${token}:${note}`;
    if (!down) { this._release(key); return; }
    const p = this.getPlayers()[slot];
    if (!p || !this.running || this.active.has(key) || !Number.isInteger(note) || note < 0 || note > 127) return;
    const target = this.target(p);
    this.active.set(key, { slot, key, mode: 'hold', notes: [note], target, internal: true, midi: false, drum: false, timer: null });
    this.audio.noteOn(note, 92, target, `${key}:n${note}`);
  }
  releaseHands() {
    for (const [key, record] of this.active) if (!key.includes(':gamepad:') && record.mode === 'hold') this._release(key);
    for (const [key, control] of this.controlButtons) if (control.source !== 'gamepad' && control.mode !== 'toggle') this._releaseButtonControl(key);
    for (const key of this.downKeys) if (!key.includes(':gamepad:')) this.downKeys.delete(key);
  }
  // A gap in this physical controller's samples invalidates its held state, including
  // toggle notes and pedal claims. Other input sources may still use the same player.
  releaseGamepad(slot) {
    if (!Number.isInteger(slot) || slot < 0 || slot >= 4) return;
    const prefix = `p${slot}:gamepad:`;
    for (const key of this.active.keys()) if (key.startsWith(prefix)) this._release(key);
    for (const key of this.downKeys) if (key.startsWith(prefix)) this.downKeys.delete(key);
    for (const key of this.toggles.keys()) if (key.startsWith(prefix)) this.toggles.delete(key);
    for (const key of this.controlButtons.keys()) if (key.startsWith(prefix)) this.controlButtons.delete(key);
    // Axis owners and button owners have different routing keys. Ownership is
    // recorded when the control arrives, independently of later mapping changes.
    const routes = [...this.controlRoutes].filter(([, route]) => route.slot === slot && route.inputSource === 'gamepad');
    const pendingLocal = new Map();
    // Remove older claims first so a stale axis value cannot briefly regain control
    // between two releases. Set each affected local parameter once, after all removals.
    routes.sort(([, first], [, second]) => first.order - second.order);
    for (const [owner] of routes) this._releaseControl(owner, pendingLocal);
    for (const { target, action } of pendingLocal.values()) this._applyLocal(target, action);
    this.midi.releasePrefix(prefix);
    this.audio.releasePrefix(prefix);
    for (const key of this.axisLast.keys()) if (key.startsWith(`${slot}:`)) this.axisLast.delete(key);
    this.onEvent({slot, kind: 'release', source: 'gamepad'});
  }
  stopPlayer(slot) {
    for (const [key, record] of this.active) if (record.slot === slot) this._release(key);
    for (const key of this.toggles.keys()) if (key.startsWith(`p${slot}:`)) this.toggles.delete(key);
    for (const key of this.downKeys) if (key.startsWith(`p${slot}:`)) this.downKeys.delete(key);
    for (const [key, control] of this.controlButtons) if (control.slot === slot) this.controlButtons.delete(key);
    this.midi.releasePrefix(`p${slot}:`);
    const dirty = [];
    for (const [owner, claim] of this.localControls) if (owner.startsWith(`p${slot}:`)) { dirty.push(claim); this.localControls.delete(owner); }
    for (const owner of this.controlRoutes.keys()) if (owner.startsWith(`p${slot}:`)) this.controlRoutes.delete(owner);
    // The sound bus can also contain a keyboard or another helper's test notes.
    // Stop only this source's voices, including already-released sustained notes.
    this.audio.releasePrefix(`p${slot}:`);
    for (const { target, action } of dirty) this._applyLocal(target, action);
    for (const key of this.axisLast.keys()) if (key.startsWith(`${slot}:`)) this.axisLast.delete(key);
    this.onEvent({ slot, kind: 'release' });
  }
  panic() {
    for (const key of [...this.active.keys()]) this._release(key);
    this.toggles.clear(); this.localControls.clear(); this.controlRoutes.clear(); this.controlButtons.clear(); this.downKeys.clear(); this.axisLast.clear();
    this.audio.panic(); this.midi.panic();
  }
}
