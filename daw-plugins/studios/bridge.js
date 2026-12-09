// SPDX-License-Identifier: AGPL-3.0-only
// One browser document owns one live lease in one plug-in instance.
(() => {
  'use strict';
  const boot = window.__TihuluBoot;
  const endpoint = new URL('event', document.currentScript.src);
  if (!boot || typeof boot.client !== 'string' || endpoint.origin !== location.origin) {
    throw new Error('Missing Tihulu plug-in session');
  }
  const outputId = 'tihulu-daw', outputName = 'DAW track';
  const maxPending = 512, batchSize = 128;
  const encoder = new TextEncoder();
  const contents = new Map(Object.entries(boot.storage || {}));
  let sequence = 0;
  const packet = fields => ({client: boot.client, revision: boot.revision, seq: ++sequence, ...fields});
  let storageVersion = 0, savedVersion = 0;
  let waiting = [], scheduled = [], scheduleTimer;
  let inFlight = false, pumping = false, ended = false, recovering = false;
  let panicPending = false, heartbeatPending = false, storageTimer;
  let notice = null, interruptedAt = 0;
  const interruptionLimitMs = 10000;
  function readHostContext(value) {
    const programs = [], channels = new Set();
    const byte = value => Number.isInteger(value) && value >= 0 && value <= 127;
    if (Array.isArray(value?.programs)) for (const program of value.programs.slice(0, 16)) {
      if (!program || !Number.isInteger(program.channel) || program.channel < 1 || program.channel > 16 ||
          channels.has(program.channel) || !byte(program.program) ||
          (program.bankMSB != null && !byte(program.bankMSB)) ||
          (program.bankLSB != null && !byte(program.bankLSB))) continue;
      channels.add(program.channel);
      programs.push(Object.freeze({channel:program.channel, program:program.program,
        bankMSB:program.bankMSB ?? null, bankLSB:program.bankLSB ?? null}));
    }
    return Object.freeze({trackName:typeof value?.trackName === 'string' ? value.trackName.slice(0, 160) : '',
      programs:Object.freeze(programs)});
  }
  let hostContext = readHostContext(boot.hostContext);
  function updateHostContext(value) {
    const next = readHostContext(value);
    if (JSON.stringify(next) === JSON.stringify(hostContext)) return;
    hostContext = next;
    window.dispatchEvent(new CustomEvent('tihulu-host-context', {detail:hostContext}));
  }

  // Never expose the browser origin's storage. Several DAW projects may have
  // editors at identical loopback origins during the lifetime of the browser.
  function changed() {
    storageVersion++;
    clearTimeout(storageTimer);
    storageTimer = setTimeout(queuePump, 12);
  }
  const projectStorage = {
    get length() { return contents.size; },
    key(index) { return [...contents.keys()][index] ?? null; },
    getItem(key) { return contents.get(String(key)) ?? null; },
    setItem(key, value) {
      key = String(key); value = String(value);
      if (contents.get(key) === value) return;
      const old = contents.get(key);
      contents.set(key, value);
      if (contents.size > 2048 || encoder.encode(JSON.stringify(Object.fromEntries(contents))).length > 4 * 1024 * 1024) {
        if (old === undefined) contents.delete(key); else contents.set(key, old);
        throw new DOMException('This plug-in instance has reached its preset storage limit.', 'QuotaExceededError');
      }
      changed();
    },
    removeItem(key) { if (contents.delete(String(key))) changed(); },
    clear() { if (contents.size) { contents.clear(); changed(); } },
  };
  Object.defineProperty(window, 'localStorage', {value: projectStorage});

  function status(en, tr) {
    if (!document.body) return;
    if (!en) { notice?.remove(); notice = null; return; }
    if (!notice) {
      notice = document.createElement('p');
      notice.setAttribute('role', 'alert');
      Object.assign(notice.style, {position:'fixed', bottom:'0', left:'0', right:'0', zIndex:'2147483647',
        padding:'12px 20px', margin:'0', color:'white', background:'#362a20', font:'14px system-ui'});
      document.body.append(notice);
    }
    notice.textContent = document.documentElement.lang === 'tr' ? tr : en;
  }
  function clearUnsent() {
    waiting = []; scheduled = [];
    clearTimeout(scheduleTimer); scheduleTimer = undefined;
  }
  function panic() {
    if (ended) return;
    clearUnsent();
    panicPending = true;
    queuePump();
  }
  function deliverDue() {
    scheduleTimer = undefined;
    const now = performance.now();
    while (scheduled.length && scheduled[0].when <= now) waiting.push(scheduled.shift().bytes);
    if (waiting.length) queuePump();
    if (scheduled.length) scheduleTimer = setTimeout(deliverDue, Math.max(1, scheduled[0].when - now));
  }
  function queue(bytes, when) {
    if (waiting.length + scheduled.length >= maxPending) {
      panic();
      throw new DOMException('MIDI queue full. Pending notes were released.', 'QuotaExceededError');
    }
    if (!when || when <= performance.now()) { waiting.push(bytes); queuePump(); return; }
    scheduled.push({when, bytes});
    // Stable sort keeps a bend and its following note in order at the same timestamp.
    scheduled.sort((a, b) => a.when - b.when);
    if (scheduled[0].when === when) {
      clearTimeout(scheduleTimer);
      scheduleTimer = setTimeout(deliverDue, Math.max(1, when - performance.now()));
    }
  }
  const port = Object.assign(new EventTarget(), {
    id: outputId, name: outputName, manufacturer: 'Tihulu', version: '1', type: 'output',
    state: 'connected', connection: 'open', onstatechange: null,
    async open() {
      if (ended) throw new DOMException('DAW editor session ended.', 'InvalidStateError');
      this.connection = 'open'; return this;
    },
    async close() { this.connection = 'closed'; panic(); return this; },
    clear() { clearUnsent(); },
    send(data, timestamp = 0) {
      if (ended || recovering) throw new DOMException('DAW output unavailable.', 'InvalidStateError');
      const bytes = Array.from(data);
      if (!bytes.length) return;
      const kind = bytes[0] >> 4;
      const expected = kind === 12 || kind === 13 ? 2 : 3;
      if (kind < 8 || kind > 14 || bytes.length !== expected ||
          !bytes.every((n, i) => Number.isInteger(n) && n >= 0 && n <= (i === 0 ? 239 : 127))) {
        throw new TypeError('Expected a MIDI channel voice message');
      }
      if (!Number.isFinite(timestamp)) throw new TypeError('Invalid MIDI timestamp');
      this.connection = 'open';
      queue(bytes, timestamp);
    },
  });
  const access = Object.assign(new EventTarget(), {
    inputs: new Map(), outputs: new Map([[outputId, port]]), sysexEnabled: false, onstatechange: null,
  });
  Object.defineProperty(navigator, 'requestMIDIAccess', {value: async () => access});
  // Only the Gamepad plug-in advertises this input. Return notes never enter the
  // editor's performance MIDI input/output and therefore cannot be echoed.
  let getRumbleChannels, receiveRumble, rumbleTimer;
  let lastChannels = '';
  function attachRumbleReturn(channels, receive) {
    getRumbleChannels = channels;
    receiveRumble = receive;
    function poll() {
      if (ended) return;
      const current = channels();
      if (current || lastChannels) {
        heartbeatPending = true;
        queuePump();
      }
      rumbleTimer = setTimeout(poll, current ? 20 : 100);
    }
    poll();
  }
  window.TihuluFX = Object.freeze(boot.gamepadRumble
    ? {outputId, outputName, panic, attachRumbleReturn, getHostContext:() => hostContext}
    : {outputId, outputName, panic, getHostContext:() => hostContext});

  function queuePump() {
    if (pumping || inFlight || ended) return;
    pumping = true;
    queueMicrotask(() => { pumping = false; void flush(); });
  }
  function retire() {
    ended = true;
    updateHostContext(null);
    clearUnsent(); clearInterval(heartbeat); clearTimeout(storageTimer); clearTimeout(rumbleTimer);
    port.state = 'disconnected'; port.connection = 'closed';
    for (const target of [port, access]) {
      const event = Object.assign(new Event('statechange'), {port});
      target.dispatchEvent(event); target.onstatechange?.call(target, event);
    }
  }
  function endSession() {
    retire();
    const tr = document.documentElement.lang === 'tr';
    const title = tr ? 'Stüdyo oturumu sona erdi' : 'Studio session ended';
    const instruction = tr ? 'Devam etmek için DAW kanalındaki eklentiden düzenleyiciyi yeniden aç.'
                           : 'To resume, reopen the editor from the plug-in on your DAW track.';
    // Replacing the active document also releases its camera, audio contexts,
    // controller polling and WebRTC peers, including pending media requests.
    // This page is local and can load even when the native server has stopped.
    const html = `<!doctype html><html lang="${tr ? 'tr' : 'en'}"><meta charset="utf-8">
      <meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
      <style>:root{color-scheme:light dark;font:18px system-ui}body{max-width:36rem;margin:14vh auto;padding:0 24px}h1{font-size:1.7rem}</style>
      <main><h1>${title}</h1><p>${instruction}</p></main></html>`;
    location.replace(URL.createObjectURL(new Blob([html], {type:'text/html;charset=utf-8'})));
  }
  async function flush() {
    if (ended || inFlight) return;
    const sendingVersion = storageVersion;
    const sentAt = performance.now();
    const message = packet({midi: []});
    if (panicPending) { message.op = 'panic'; panicPending = false; }
    else message.midi = waiting.splice(0, batchSize);
    if (sendingVersion !== savedVersion) message.storage = Object.fromEntries(contents);
    if (!message.midi.length && !message.op && !message.storage && !heartbeatPending) return;
    heartbeatPending = false;
    const channels = getRumbleChannels?.();
    if (getRumbleChannels && (channels || lastChannels)) message.rumbleChannels = channels || [0,0];
    inFlight = true;
    const abort = new AbortController();
    const timeout = setTimeout(() => abort.abort(), 2400);
    let succeeded = false;
    try {
      const response = await fetch(endpoint, {method:'POST', cache:'no-store',
        headers:{'Content-Type':'application/json'}, body:JSON.stringify(message), signal:abort.signal});
      if (ended) return;
      if (response.status === 409) {
        endSession();
        return;
      }
      if (!response.ok) throw new Error('Bridge unavailable');
      const result = await response.json();
      if (result.reload) { retire(); location.reload(); return; }
      if (!result.ok) throw new Error('Bridge unavailable');
      if (message.rumbleChannels) {
        lastChannels = channels ? channels.join(',') : '';
        if (!message.op && channels && performance.now() - sentAt <= 150 && lastChannels === getRumbleChannels()?.join(','))
          for (const note of result.rumbleNotes || []) receiveRumble(note);
      }
      if (Object.hasOwn(result, 'hostContext')) updateHostContext(result.hostContext);
      savedVersion = sendingVersion;
      if (recovering) { recovering = false; interruptedAt = 0; status(); }
      succeeded = true;
    } catch {
      if (ended) return;
      // A missed reply may follow delivery. Replaying the batch can double notes.
      // Release the host's owned notes before accepting any more performance input.
      const now = performance.now();
      if (!recovering) interruptedAt = now;
      if (now - interruptedAt >= interruptionLimitMs) { endSession(); return; }
      clearUnsent(); panicPending = true; recovering = true;
      updateHostContext(null);
      status('DAW output interrupted. Reconnecting…', 'DAW çıkışı kesildi. Yeniden bağlanılıyor…');
    } finally {
      clearTimeout(timeout); inFlight = false;
      if (succeeded && !ended && (waiting.length || panicPending || storageVersion !== savedVersion)) queuePump();
    }
  }

  const heartbeat = setInterval(() => { heartbeatPending = true; queuePump(); }, 1000);
  function closeSession() {
    if (ended) return;
    const message = packet({op:'close', midi:[]});
    if (storageVersion !== savedVersion) message.storage = Object.fromEntries(contents);
    const submit = fields => navigator.sendBeacon(endpoint, new Blob([JSON.stringify(fields)], {type:'application/json'}));
    // The browser limits keepalive/beacon data to 64 KiB. Large snapshots go by
    // ordinary POST while editing; always reserve a path for the final release.
    const accepted = submit(message);
    if (!accepted && message.storage) { delete message.storage; submit(message); }
    retire();
  }
  window.addEventListener('pagehide', closeSession);
  // A cached document has a revoked lease after pagehide.
  window.addEventListener('pageshow', event => { if (event.persisted && ended) location.reload(); });
})();
