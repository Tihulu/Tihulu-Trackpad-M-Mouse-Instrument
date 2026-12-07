// SPDX-License-Identifier: AGPL-3.0-or-later
const endpoint = 'ws://127.0.0.1:47631/studio';
const protocol = 'tihulu-studio-v1';
const motorCommands = new Set(['haptic', 'hapticTone', 'hapticGain', 'panic']);

// A single user-initiated session. Late callbacks from a closed socket must never
// affect a new session or replay note attacks when a suspended tab wakes up.
export function createTabBridge({onState, onHardware, canStart = () => document.hasFocus() && !document.hidden}) {
  let socket = null;
  let state = 'idle';
  let watchdog;
  let deadline = 0;

  function transition(next) {
    state = next;
    onState(next);
  }
  function finish(next) {
    const previous = socket;
    socket = null;
    clearInterval(watchdog);
    if (previous) {
      if (previous.readyState === 1) {
        try { previous.send(JSON.stringify({type:'stop'})); } catch {}
      }
      previous.close();
    }
    transition(next);
  }
  function write(message) {
    if (!socket || socket.readyState !== 1) return false;
    try {
      // Stop on sustained backpressure rather than playing obsolete motor frames.
      if (socket.bufferedAmount > 65536) { finish('lost'); return false; }
      socket.send(JSON.stringify(message));
      return true;
    } catch {
      finish('lost');
      return false;
    }
  }
  function start() {
    if (!canStart()) return;
    transition('starting');
    deadline = performance.now() + 3000;
    write({type:'start'});
  }
  function connect() {
    if (socket) return;
    let current;
    try { current = new WebSocket(endpoint, protocol); }
    catch { transition('unavailable'); return; }
    socket = current;
    transition('connecting');
    deadline = performance.now() + 30000; // The browser may ask for local network access.
    current.onopen = () => {
      if (socket !== current) return;
      if (current.protocol !== protocol) { finish('incompatible'); return; }
      deadline = performance.now() + 3000;
    };
    current.onmessage = event => {
      if (socket !== current) return;
      let message;
      try {
        if (typeof event.data !== 'string' || event.data.length > 32768) throw new Error();
        message = JSON.parse(event.data);
        if (!message || typeof message.type !== 'string') throw new Error();
      } catch { finish('incompatible'); return; }
      if (state === 'connecting') {
        if (message.type !== 'hello' || message.version !== 1) { finish('incompatible'); return; }
        transition('focus');
        deadline = performance.now() + 3000;
        start();
        return;
      }
      if (state === 'focus') return;
      if (message.type === 'devices') {
        if (state === 'starting') {
          deadline = performance.now() + 3000;
          transition('connected');
        }
        onHardware(message);
      } else if (message.type === 'pong' && state === 'connected') {
        deadline = performance.now() + 3000;
      } else if (message.type === 'capture' && message.active === false) {
        finish('lost');
      } else if (state === 'connected' && ['contacts','button','inputReset','status'].includes(message.type)) {
        onHardware(message);
      }
    };
    const closed = () => {
      if (socket === current) finish(state === 'connected' ? 'lost' : 'unavailable');
    };
    current.onerror = closed;
    current.onclose = closed;
    watchdog = setInterval(() => {
      if (socket !== current) return;
      if (performance.now() >= deadline) { closed(); return; }
      if (state === 'focus') start();
      if (state === 'connected') write({type:'ping'});
    }, 750);
  }
  return {
    get state() { return state; },
    get pendingOrActive() { return Boolean(socket); },
    connect,
    disconnect(reason = 'idle') { if (socket) finish(reason); },
    send(message) { return state === 'connected' && motorCommands.has(message.type) && write(message); }
  };
}
