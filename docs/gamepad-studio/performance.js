// SPDX-License-Identifier: AGPL-3.0-or-later
// Performance state is kept separate from the interface so changing a view cannot lose a note-off.
const clamp = (v, min, max) => Math.min(max, Math.max(min, Number(v) || 0));
const neutral = action => ({ pitch: 0, sustain: false, expression: 1, volume: 1, pan: .5, brightness: .82, reverb: .08 })[action] ?? 0;
const actionFor = action => action === 'cc:64' ? 'sustain' : action;
const pedalDown = value => typeof value === 'boolean' ? value : Number(value) >= 0.5;
const idlePedal = () => ({ active: false, held: false, latched: false });
const localActions = new Set(['pitch', 'modulation', 'expression', 'volume', 'brightness', 'reverb', 'sustain']);

export class Performance {
  constructor({ audio, midi, getPlayers, onEvent = () => {}, onButton = () => {}, onControl = () => {}, onPedal = () => {}, onPadLatch = () => {} }) {
    this.audio = audio; this.midi = midi; this.getPlayers = getPlayers;
    this.onEvent = onEvent; this.onButton = onButton; this.onControl = onControl; this.onPedal = onPedal; this.onPadLatch = onPadLatch;
    this.reportedPedals = Array.from({length: 4}, idlePedal);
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
      const action = actionFor(mapping.action);
      if (action === 'panic') { this.stopPlayer(slot); return; }
      const controlSource = `button:${source}:${index}`;
      if (action === 'pitchReset') { this.control(slot, 'pitch', 0, controlSource, source); return; }
      if (mapping.mode === 'toggle' && this.controlButtons.has(key)) { this._releaseButtonControl(key); return; }
      const owner = this.control(slot, action, action === 'sustain' ? true : 1, controlSource, source);
      if (owner) this.controlButtons.set(key, { slot, source, owner, action, mode: mapping.mode || 'hold' });
      return;
    }
    const mode = mapping.type === 'drum' ? 'oneshot' : mapping.mode || 'hold';
    if (mode === 'toggle' && this.active.has(key)) { this._release(key); return; }
    this._release(key);
    const vel = clamp(Math.round((p.velocity ?? 100) * (index === 6 || index === 7 ? Math.max(.4, value) : 1)), 1, 127);
    const notes = [...new Set((mapping.type === 'chord' ? mapping.notes || [] : [mapping.note]).filter(note => Number.isInteger(note) && note >= 0 && note <= 127))];
    if (!notes.length) return;
    const record = { slot, index, key, mode, notes, target: this.target(p), output: p.midiOutput, channel: p.channel, internal: this.canInternal(p), midi: this.canMidi(p), drum: mapping.type === 'drum', timer: null };
    const firstLatch = mode === 'toggle' && !this.isPadLatched(slot, index);
    this.active.set(key, record);
    if (firstLatch) this.onPadLatch(slot, index, true);
    for (const note of notes) {
      if (record.midi) this.midi.noteOn(record.output, record.channel, note, vel, `${key}:n${note}`);
      if (record.internal && !record.drum) this.audio.noteOn(note, vel, record.target, `${key}:n${note}`);
    }
    if (record.internal && record.drum) this.audio.playDrum(mapping.drum, vel, record.target, `${key}:drum`);
    this.onEvent({ slot, kind: 'note', notes, velocity: vel, midi: record.midi, internal: record.internal, channel: p.channel });
    if (mode === 'oneshot') record.timer = setTimeout(() => { if (this.active.get(key) === record) this._release(key); }, record.drum ? 90 : 300);
  }
  /** A logical pad stays lit while any of its input sources owns a toggled note or chord. */
  isPadLatched(slot, index) {
    for (const record of this.active.values()) {
      if (record.slot === slot && record.index === index && record.mode === 'toggle') return true;
    }
    return false;
  }
  _release(key) {
    const r = this.active.get(key); if (!r) return;
    clearTimeout(r.timer);
    for (const note of r.notes) {
      if (r.midi) this.midi.noteOff(r.output, r.channel, note, `${key}:n${note}`);
      if (r.internal && !r.drum) this.audio.noteOff(note, r.target, `${key}:n${note}`);
    }
    this.active.delete(key);
    if (r.mode === 'toggle' && !this.isPadLatched(r.slot, r.index)) this.onPadLatch(r.slot, r.index, false);
  }
  control(slot, action, value, source = 'manual', inputSource = 'manual') {
    const midiAction = action;
    action = actionFor(action);
    const p = this.getPlayers()[slot]; if (!p || action === 'off') return;
    const owner = `p${slot}:control:${source}:${action}`;
    // An explicitly assigned CC64 axis retains its continuous travel on external
    // half-damper instruments. The local synth and pedal indicator use the MIDI midpoint.
    const partialPedal = midiAction === 'cc:64' && clamp(value, 0, 1) > 0;
    if (action === 'sustain' && !pedalDown(value) && !partialPedal) {
      // An up event relinquishes this owner's original route, even if routing or
      // playback changed before pointer-up/physical release arrived.
      this._releaseControl(owner);
      this._syncPedals(source);
      return;
    }
    if (!this.running) return;
    const val = action === 'sustain' ? pedalDown(value) : clamp(value, action === 'pitch' ? -1 : 0, 1);
    const target = this.target(p);
    const route = { slot, target, action, value: val, source, inputSource, order: ++this.clock, internal: this.canInternal(p), midi: this.canMidi(p), output: p.midiOutput, channel: p.channel };
    const old = this.controlRoutes.get(owner);
    if (old && (old.target !== target || old.internal !== route.internal || old.midi !== route.midi || old.output !== route.output || old.channel !== route.channel)) this._releaseControl(owner);
    this.controlRoutes.set(owner, route);
    if (this.canInternal(p)) {
      if (action === 'sustain' && !val) this.localControls.delete(owner);
      else this.localControls.set(owner, { target, action, value: val, order: route.order });
      this._applyLocal(target, action);
    }
    if (this.canMidi(p)) this.midi.control(p.midiOutput, p.channel, midiAction, partialPedal ? clamp(value, 0, 1) : val, owner);
    if (action === 'sustain') this._syncPedals(source);
    else this.onControl(slot, action, val, source);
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
    if (control.action === 'sustain') this._syncPedals(`button:${control.source}`);
    else this.onControl(control.slot, control.action, neutral(control.action), `button:${control.source}`);
  }
  /** Physical pedals, screen holds and the screen latch own CC64 independently. */
  setPedal(slot, down, source = 'screen') {
    if (typeof source !== 'string' || !source) return false;
    return Boolean(this.control(slot, 'sustain', down, `pedal:hold:${source}`, 'screen-pedal-hold'));
  }
  setPedalLatch(slot, enabled) {
    return Boolean(this.control(slot, 'sustain', enabled, 'pedal:latch', 'screen-pedal-latch'));
  }
  togglePedalLatch(slot) {
    return this.setPedalLatch(slot, !this.pedalState(slot).latched);
  }
  pedalState(slot) {
    const p = this.getPlayers()[slot];
    const state = idlePedal();
    if (!p) return state;
    const target = this.target(p);
    if (this.canInternal(p)) {
      for (const claim of this.localControls.values()) {
        if (claim.target === target && claim.action === 'sustain' && claim.value) { state.active = true; break; }
      }
    }
    const watchesMidi = this.canMidi(p);
    // A port can disappear while a local pedal stays down. Prefer the actual last
    // delivered CC64 state when the MIDI backend exposes it.
    const delivered = watchesMidi && typeof this.midi.sustainActive === 'function'
      ? this.midi.sustainActive(p.midiOutput, p.channel) : null;
    if (delivered) state.active = true;
    for (const route of this.controlRoutes.values()) {
      if (route.action !== 'sustain' || !route.value) continue;
      if (route.slot === slot) {
        if (route.inputSource === 'screen-pedal-hold') state.held = true;
        if (route.inputSource === 'screen-pedal-latch') state.latched = true;
      }
      if (watchesMidi && delivered === null && route.midi && route.output === p.midiOutput && route.channel === p.channel) state.active = true;
    }
    return state;
  }
  refreshPedals() { this._syncPedals('midi-state'); }
  _syncPedals(source) {
    for (let slot = 0; slot < this.getPlayers().length; slot++) {
      const state = this.pedalState(slot), prior = this.reportedPedals[slot];
      if (prior.active === state.active && prior.held === state.held && prior.latched === state.latched) continue;
      this.reportedPedals[slot] = state;
      this.onControl(slot, 'sustain', state.active, source);
      this.onPedal(slot, {...state});
    }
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
    action = actionFor(action);
    if (!this.running || typeof owner !== 'string' || !owner || !Number.isInteger(target) || target < 0 || target > 3 || !localActions.has(action)) return;
    const key = `local:${owner}:${action}`;
    const old = this.localControls.get(key);
    if (action === 'sustain' && !pedalDown(value)) {
      if (old) { this.localControls.delete(key); this._applyLocal(old.target, action); }
      this._syncPedals('midi-input');
      return;
    }
    if (old && old.target !== target) {
      this.localControls.delete(key);
      this._applyLocal(old.target, old.action);
    }
    const val = action === 'sustain' ? Boolean(value) : clamp(value, action === 'pitch' ? -1 : 0, 1);
    this.localControls.set(key, { target, action, value: val, order: ++this.clock, externalOwner: owner });
    this._applyLocal(target, action);
    if (action === 'sustain') this._syncPedals('midi-input');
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
    this._syncPedals('input-release');
  }
  axis(slot, axis, raw) {
    const p = this.getPlayers()[slot], mapping = p?.axes[axis];
    if (!p || !mapping || mapping.action === 'off' || !this.running) return;
    const trigger = axis === 'lt' || axis === 'rt';
    const physical = clamp(raw, trigger ? 0 : -1, 1);
    const centered = physical === 0;
    // Sensitivity changes the response between neutral and maximum travel. Even a
    // light setting can reach full bend, fully open a filter, or engage a pedal.
    const sensitivity = Number.isFinite(mapping.sensitivity) ? clamp(mapping.sensitivity, 0.25, 2) : 1;
    const input = Math.sign(physical) * Math.pow(Math.abs(physical), 1 / sensitivity);
    if (mapping.mode === 'keep' && centered) return;
    const base = Number(neutral(actionFor(mapping.action)));
    let value;
    if (mapping.action === 'pitch') value = centered ? 0 : (mapping.invert ? -input : input);
    else if (trigger) {
      // Inverting swaps the released and fully squeezed CC values. A reversed
      // expression pedal opens as it is squeezed, without a jump at either end.
      const far = base >= .5 ? 0 : 1;
      const rest = mapping.invert ? far : base;
      const end = mapping.invert ? base : far;
      value = rest + (end - rest) * input;
    } else {
      // A centered stick is musically neutral: no vibrato/bend, full expression/volume.
      // Each half travels toward its corresponding endpoint. Inversion swaps the halves.
      const signed = mapping.invert ? -input : input;
      value = base + (signed < 0 ? signed * base : signed * (1 - base));
    }
    const key = `${slot}:${axis}`;
    // At most one message per quantized MIDI value, even on high-rate gamepads.
    const quantized = mapping.action === 'pitch' ? Math.round(8192 + value * (value < 0 ? 8192 : 8191)) : Math.round(value * 127);
    const signature = `${mapping.action}:${mapping.mode}:${mapping.invert}:${sensitivity}:${this.target(p)}:${p.output}:${p.midiOutput}:${p.channel}:${quantized}:${centered}`;
    if (this.axisLast.get(key) === signature) return;
    this.axisLast.set(key, signature);
    // An analog sustain assignment transmits its full CC64 travel to the DAW. The
    // local synth uses the MIDI switch threshold; physical button pedals stay binary.
    const outbound = mapping.action === 'sustain' ? 'cc:64' : mapping.action;
    this.control(slot, outbound, value, axis, 'gamepad');
    return value;
  }
  /** Initialize only inverted spring CCs. Ordinary presets need no messages on Start. */
  primeTriggerRests(slot, isResting) {
    const applied = {};
    if (!this.running) return applied;
    for (const id of ['lt', 'rt']) {
      const mapping = this.getPlayers()[slot]?.axes[id];
      if (!mapping?.invert || mapping.mode !== 'spring' || ['off', 'pitch'].includes(mapping.action) || !isResting(id)) continue;
      const value = this.axis(slot, id, 0);
      if (value !== undefined) applied[id] = value;
    }
    return applied;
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
    for (const [owner, route] of this.controlRoutes) {
      if (route.inputSource === 'screen-pedal-hold') this._releaseControl(owner);
    }
    this._syncPedals('input-release');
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
    this._syncPedals('gamepad-release');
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
    this._syncPedals('player-release');
    this.onEvent({ slot, kind: 'release' });
  }
  panic() {
    for (const key of [...this.active.keys()]) this._release(key);
    this.toggles.clear(); this.localControls.clear(); this.controlRoutes.clear(); this.controlButtons.clear(); this.downKeys.clear(); this.axisLast.clear();
    this.audio.panic(); this.midi.panic(); this._syncPedals('panic');
  }
}
