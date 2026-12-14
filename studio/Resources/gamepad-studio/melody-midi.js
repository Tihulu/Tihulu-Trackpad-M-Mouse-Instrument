// SPDX-License-Identifier: AGPL-3.0-or-later
// A ±2 semitone receiver needs 50 cents at either end for the note's tuning.
export const TUNED_WHEEL_SCALE = 0.75;

// A conventional instrument has one bend per channel. Keep one sounding voice
// there, and remember which held pad to resume when a later pad is released.
export class MelodyMidi {
  constructor({send, remember}) {
    this.send = send;
    this.remember = remember;
    this.routes = new Map();
    this.voices = new Map();
  }

  route(port, channel) {
    const id = JSON.stringify([port, channel]);
    if (!this.routes.has(id)) {
      this.routes.set(id, {port, channel, current:null, wheel:8192, sustain:false});
    }
    return this.routes.get(id);
  }

  write(route, status, a, b) {
    return this.send(route.port, [status + route.channel - 1, a, b]);
  }

  bend(route, voice) {
    const amount = 8192 + Math.round((route.wheel - 8192) * TUNED_WHEEL_SCALE + voice.offset * 4096);
    const word = Math.max(0, Math.min(16383, amount));
    return this.write(route, 0xe0, word & 127, word >> 7);
  }

  releaseSound(route) {
    const previous = route.current;
    if (!previous) return;
    if (!this.write(route, 0x80, previous.note, 0)) this.remember(route.port, route.channel, previous.note);
    if (!previous.down && this.voices.get(previous.owner) === previous) this.voices.delete(previous.owner);
    route.current = null;
  }

  center(route) {
    if (!this.write(route, 0xe0, 0, 64)) this.remember(route.port, route.channel, undefined, 'pitch');
  }

  sound(route, next) {
    if (next === route.current) return true;
    this.releaseSound(route);
    if (!next) { this.center(route); return true; }
    if (this.bend(route, next) && this.write(route, 0x90, next.note, next.velocity)) {
      route.current = next;
      return true;
    }
    this.remember(route.port, route.channel, next.note);
    this.center(route);
    return false;
  }

  resume(route) {
    let next = null;
    for (const voice of this.voices.values()) if (voice.route === route && voice.down) next = voice;
    if (!next && route.sustain && route.current && this.voices.get(route.current.owner) === route.current) next = route.current;
    return this.sound(route, next);
  }

  noteOn(port, channel, pitch, velocity, owner) {
    const route = this.route(port, channel);
    // Initialize the destination at each new phrase. An instrument preset or
    // test on this same port may have changed its bend sensitivity since then.
    if (!route.current) {
      for (const [cc,value] of [[101,0],[100,0],[6,2],[38,0],[101,127],[100,127]]) {
        if (!this.write(route, 0xb0, cc, value)) return false;
      }
    }
    const old = this.voices.get(owner);
    if (old) {
      this.voices.delete(owner);
      if (old.route !== route) this.resume(old.route);
    }
    const note = Math.round(pitch);
    const voice = {route, port, channel, owner, note, offset:pitch-note, velocity, down:true};
    this.voices.set(owner, voice);
    if (this.sound(route, voice)) return true;
    this.voices.delete(owner);
    return false;
  }

  noteOff(owner) {
    const voice = this.voices.get(owner);
    if (!voice) return false;
    voice.down = false;
    // The receiver pedal stays up. Keeping the gate here prevents a subsequent
    // note's bend from changing the pitch of a sustained previous note.
    if (voice !== voice.route.current || !voice.route.sustain) this.voices.delete(owner);
    this.resume(voice.route);
    return true;
  }

  control(port, bytes) {
    const [status,a,b] = bytes;
    const family = status & 0xf0, channel = (status & 15) + 1;
    if (family !== 0xe0 && !(family === 0xb0 && a === 64)) return false;
    const route = this.route(port, channel);
    if (family === 0xe0) {
      route.wheel = a + b*128;
      if (route.current && !this.bend(route, route.current)) this.remember(port,channel,undefined,'pitch');
    } else {
      route.sustain = b >= 64;
      if (!route.sustain && route.current && !route.current.down) {
        this.voices.delete(route.current.owner);
        this.resume(route);
      }
    }
    return true;
  }

  ownsChannel(port, channel) {
    return Boolean(this.routes.get(JSON.stringify([port,channel]))?.current);
  }

  sustainActive(port, channel) {
    return Boolean(this.routes.get(JSON.stringify([port,channel]))?.sustain);
  }

  releaseOwner(owner) {
    const voice = this.voices.get(owner);
    if (!voice) return;
    this.voices.delete(owner);
    this.resume(voice.route);
  }

  releaseWhere(matches) {
    const changed = new Set();
    for (const [owner,voice] of this.voices) if (matches(voice)) {
      this.voices.delete(owner); changed.add(voice.route);
    }
    for (const route of changed) this.resume(route);
  }

  clear(port) {
    this.releaseWhere(voice => !port || voice.port === port);
    for (const [id,route] of this.routes) if (!port || port === route.port) this.routes.delete(id);
  }
}
