// SPDX-License-Identifier: AGPL-3.0-or-later
import {MusicEngine} from '../mobile-studio/music.js';
import {parseMembers, validateRoutes} from '../mobile-studio/tuned-midi.js';
import {CoreMidiAccess} from './core-midi.js';

export {trackpadLayout, pitchAtX, vibratoDepth} from '../mobile-studio/trackpad.js';
export {DEFAULT_DRUMS, DRUM_KITS, drumBank} from '../mobile-studio/pad-library.js';

const parts = ['chords','helper','drums','trackpad'];
const helperWireActions = new Map([['pitch','pitch'], ['vibrato','modulation'], ['expression','expression'], ['filter','brightness'], ['sustain','sustain']]);
const ccActions = {1:'vibrato',11:'expression',64:'sustain',74:'filter'};
const otherCC = {7:'volume',10:'pan',91:'reverb',93:'chorus'};
const keyboardActions = {pitch:'pitch',modulation:'vibrato',brightness:'filter',expression:'expression',sustain:'sustain'};
const validChannel = value => Number.isInteger(value) && value >= 1 && value <= 16;
const sameRoute = (old, next) => Object.entries(next).every(([key,value]) => old[key] === value);

function fixedChannels(profiles) {
  const channels = [profiles?.trackpad, profiles?.mouse]
    .filter(surface => surface && surface.surfaceRoute !== 'motor')
    .map(surface => surface.surfaceChannel);
  const strip = profiles?.touchbarProfile;
  if (strip?.enabled && strip.output !== 'motor') channels.push(strip.channel);
  return new Set(channels.filter(validChannel));
}

function defaultPool(channel, drumChannel) {
  const available = [5,6,7,8,9,11,12,13,14,15,16,2,3,4,1]
    .filter(member => member !== channel && member !== drumChannel).slice(0, 5);
  return available.every((member, i) => member === available[0] + i)
    ? available[0] + '-' + available.at(-1) : available.join(',');
}

export class MacStudioEngine extends MusicEngine {
  constructor({nativeSend, onInput = () => {}, getProfiles = () => null, ...options} = {}) {
    const native = typeof nativeSend === 'function' ? new CoreMidiAccess(nativeSend) : null;
    super({...options, ...(native ? {requestMIDIAccess:async () => native} : {}),
      onInput:event => onInput({type:'note', ...event})});
    this.notifyInput = onInput;
    this.native = native;
    this.getProfiles = getProfiles;
    this.helperOwners = new Set();
    this.inputControls = new Set();
    this.fixedControls = new Map();
    this.setHelperKeyboardThrough(true);
    if (native) void this.connectMIDI().catch(() => this.notice('midiError'));
  }

  nativeMessage(message) {
    return this.native?.receive(message) ?? false;
  }

  async setInput(id = '') {
    if (this.native && !this.midi.ready) await this.connectMIDI();
    return super.setInput(id);
  }

  setOutput(changes = {}) {
    const old = this.routes.trackpad;
    const mode = changes.mode ?? old.mode, output = changes.output ?? old.output;
    const channel = changes.channel ?? old.channel, drumChannel = changes.drumChannel ?? this.routes.drums.channel;
    const tuned = changes.tuned ?? old.tuned ?? false;
    const members = changes.members ?? (channel === old.channel && drumChannel === this.routes.drums.channel ? old.members : null)
      ?? defaultPool(channel, drumChannel);
    const base = {mode, output, channel};
    const next = {helper:base, chords:{...base, tuned:false}, drums:{...base, channel:drumChannel}, trackpad:{...base, tuned, members}};
    this.routeError = '';
    if (!['internal','both','midi'].includes(mode) || typeof output !== 'string' || !validChannel(channel) ||
        !validChannel(drumChannel) || typeof tuned !== 'boolean') this.routeError = 'invalidRoute';
    else if (!parseMembers(members)) this.routeError = 'invalidMembers';
    else this.routeError = validateRoutes({...this.routes, ...next});
    if (this.routeError) { this.notice(this.routeError); return false; }
    if (parts.every(part => sameRoute(this.routes[part], next[part]))) return true;

    // Release old claims before moving MIDI destinations. A new base channel
    // can legitimately coincide with a member of the old tuning pool.
    for (const owner of this.helperOwners) this.releaseHelper(owner);
    if (this.routes.trackpad.tuned && this.routes.trackpad.mode !== 'internal') this.setRoute('trackpad', {mode:'internal'});
    for (const part of parts) this.setRoute(part, next[part]);
    for (const physical of [...this.controls.values()]) {
      if (physical.inputChannel && !physical.fromLoop) this._touchInputControl(physical.inputChannel, keyboardActions[physical.action], physical.value);
    }
    return true;
  }

  surfaceNoteOn(owner, pitch, velocity, depth, source, profiles) {
    const base = this.routes.trackpad, fixed = profiles[source].surfaceChannel;
    let route = base;
    if (fixed) {
      // A channel with a held member cannot be repurposed until it is silent.
      const busy = [...this.tuned.voices.values()].some(v => v.output === base.output && v.channel === fixed);
      route = {...base, tuned:false, channel:fixed, output:busy ? '' : base.output};
      if (busy && base.mode !== 'internal') this.notice('memberConflict');
    }
    return this.trackpadOn(owner, pitch, velocity, depth, route, profiles);
  }

  trackpadOn(owner, pitch, velocity, depth, route = this.routes.trackpad, profiles = this.getProfiles()) {
    const reserved = fixedChannels(profiles);
    this.syncFixedControls(reserved);
    if (route.tuned && reserved.size) {
      const members = parseMembers(route.members).filter(channel => !reserved.has(channel));
      route = {...route, members:members.join(',')};
    }
    return super.trackpadOn(owner, pitch, velocity, depth, route);
  }

  // A held shared controller follows explicitly assigned instrument channels. Restore an
  // old destination before the microtonal allocator can reuse it for an unrelated note.
  syncFixedControls(channels, changed) {
    if (!this.fixedControls.size) return;
    const route = this.routes.trackpad;
    const destinations = new Set(channels);
    destinations.delete(route.channel);
    for (const voice of this.tuned.voices.values()) {
      if (voice.output === route.output) destinations.delete(voice.channel);
    }
    for (const [key, claim] of this.fixedControls) {
      for (const [channel, wireOwner] of claim.outputs) {
        if (!destinations.has(channel)) {
          this.midi.releaseOwner(wireOwner);
          claim.outputs.delete(channel);
        }
      }
      for (const channel of destinations) {
        if (claim !== changed && claim.outputs.has(channel)) continue;
        const wireOwner = JSON.stringify(['mac-fixed', key, channel]);
        if (this.midi.control(route.output, channel, claim.action, claim.value, wireOwner, claim.neutral)) {
          claim.outputs.set(channel, wireOwner);
        }
      }
    }
  }

  setSurfacePedal(source, owner, active, profiles) {
    const cfg = profiles[source], route = this.routes.trackpad;
    if (!cfg.surfaceChannel || !cfg.separateSustain) {
      if (active) this.setHelper('sustain',1,owner,undefined,profiles);
      else this.releaseHelper(owner);
      return;
    }
    if (!active) { this.releaseHelper(owner); return; }
    const other = profiles[source === 'mouse' ? 'trackpad' : 'mouse'];
    const strip = profiles.touchbarProfile;
    if ((other.surfaceChannel || (!route.tuned && route.channel)) === cfg.surfaceChannel ||
        (strip?.enabled && (strip.channel || (!route.tuned && route.channel)) === cfg.surfaceChannel) ||
        [...this.tuned.voices.values()].some(v=>v.output===route.output && v.channel===cfg.surfaceChannel)) {
      this.notice('memberConflict'); return;
    }
    // This option models the original independent *DAW* pedal on a fixed
    // channel. Browser voices continue to use the ordinary shared sustain.
    if (route.mode === 'internal' || !route.output) return;
    this.helperOwners.add(owner);
    this.midi.control(route.output,cfg.surfaceChannel,'sustain',1,'mac:' + owner);
  }

  setHelper(action, value, owner = 'helper', ccNumber, profiles = this.getProfiles(), neutral) {
    if (!this.running || !Number.isFinite(value)) return false;
    const key = 'mac:' + String(owner);
    const route = this.routes.trackpad;
    const external = route.mode !== 'internal' && Boolean(route.output);
    if (action === 'cc' && (!Number.isInteger(ccNumber) || ccNumber < 0 || ccNumber > 127)) return false;
    if (action === 'cc' && ccActions[ccNumber]) action = ccActions[ccNumber];
    let wireAction = helperWireActions.get(action);
    if (action === 'cc') {
      wireAction = otherCC[ccNumber] ?? 'cc:' + ccNumber;
      if (!external || !this.midi.control(route.output, route.channel, wireAction, value, key, neutral)) return false;
    } else {
      if (!wireAction) return false;
      this.control('helper', action, value, key, false, neutral);
      this.control('trackpad', action, value, key, false, neutral);
    }
    this.helperOwners.add(owner);
    if (external) {
      const claimKey = JSON.stringify([key, wireAction]);
      const claim = this.fixedControls.get(claimKey) ?? {owner:key, action:wireAction, outputs:new Map()};
      claim.value = value;
      claim.neutral = neutral;
      // If several hands share a controller, replay their latest order on a newly assigned channel.
      this.fixedControls.delete(claimKey);
      this.fixedControls.set(claimKey, claim);
      this.syncFixedControls(fixedChannels(profiles), claim);
    }
    return true;
  }

  releaseHelper(owner = 'helper') {
    const key = 'mac:' + String(owner);
    for (const [claimKey, claim] of this.fixedControls) {
      if (claim.owner !== key) continue;
      for (const wireOwner of claim.outputs.values()) this.midi.releaseOwner(wireOwner);
      this.fixedControls.delete(claimKey);
    }
    this.releaseControl('helper', key);
    this.releaseControl('trackpad', key);
    this.midi.releaseOwner(key);
    this.helperOwners.delete(owner);
  }

  _touchInputControl(channel, action, value) {
    if (!this.running || !action || this._keyboardLocalOnly()) return;
    this.inputControls.add(channel);
    this.control('trackpad', action, value, 'mac-input:' + channel);
  }

  _clearKeyboard(channel, options = {}) {
    super._clearKeyboard(channel, options);
    if (options.resetControls === false) return;
    for (const source of this.inputControls) {
      if (channel && source !== channel) continue;
      this.releaseControl('trackpad', 'mac-input:' + source);
      this.inputControls.delete(source);
    }
  }

  _input(bytes) {
    super._input(bytes);
    const [status, data1, data2] = bytes;
    const channel = (status & 15) + 1, kind = status & 0xf0;
    if (kind === 0xe0) {
      const delta = ((data2 << 7) | data1) - 8192;
      const value = delta / (delta > 0 ? 8191 : 8192);
      this.notifyInput({type:'pitch', channel, value});
      this._touchInputControl(channel, 'pitch', value);
    }
    if (kind === 0xb0) {
      this.notifyInput({type:'cc', channel, controller:data1, value:data2});
      this._touchInputControl(channel, ccActions[data1], data2 / 127);
      // The shared engine already routes expressive keyboard controls.
      if (!this.running || ccActions[data1] || data1 >= 120 || this._keyboardLocalOnly()) return;
      const route = this.routes.helper;
      if (route.mode !== 'internal' && route.output) this.midi.send(route.output, [0xb0 + route.channel - 1, data1, data2]);
    }
  }

  panic() {
    super.panic();
    this.helperOwners.clear();
    this.fixedControls.clear();
    this.inputControls.clear();
  }
}
