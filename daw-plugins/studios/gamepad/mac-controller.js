// SPDX-License-Identifier: AGPL-3.0-only
// This script runs before the packaged gamepad app. Desktop browsers use their own Gamepad API.
(() => {
  const backend = window.__JUCE__?.backend;
  if (!window.tihuluEmbeddedGamepad || !backend) return;
  let pads = [], serial = 0;
  const pending = new Map();
  function request(index, identity, action, values = {}) {
    const id = serial = (serial % 0x7ffffffe) + 1;
    return new Promise(resolve => {
      const finish = ok => {
        clearTimeout(timeout);
        pending.delete(id);
        resolve(ok ? 'complete' : 'not-supported');
      };
      const timeout = setTimeout(() => finish(false), 600);
      pending.set(id, finish);
      backend.emitEvent('tihuluMotorRequest', {request:id, index, identity, action, ...values});
    });
  }
  backend.addEventListener('tihuluMotorReply', ({request,ok}) => pending.get(request)?.(ok === true));
  backend.addEventListener('tihuluControllerFrame', frame => {
    const stamp = performance.now(), old = pads;
    pads = frame.map((p,index) => {
      if (!p) return null;
      const motor = p.motor ? {
        type:'dual-rumble', effects:['dual-rumble'],
        playEffect(type,opts = {}) {
          if (type !== 'dual-rumble') return Promise.resolve('not-supported');
          return request(index, p.identity, 'play', {strong:opts.strongMagnitude,
                         weak:opts.weakMagnitude, duration:opts.duration});
        },
        reset: () => request(index,p.identity,'reset')
      } : null;
      return {id:p.name, index, connected:true, mapping:'standard', timestamp:stamp,
        identity:p.identity, axes:p.axes, vibrationActuator:motor,
        buttons:p.buttons.map(value => ({value, pressed:value > 0.5, touched:value > 0}))};
    });
    old.forEach((prev,i) => {
      if (prev && prev.identity !== pads[i]?.identity) {
        const event = new Event('gamepaddisconnected');
        Object.defineProperty(event,'gamepad',{value:prev});
        window.dispatchEvent(event);
      }
    });
    window.dispatchEvent(new Event('tihulu-gamepad-frame'));
  });
  Object.defineProperty(navigator,'getGamepads',{configurable:true,value:() => pads.slice()});
  window.addEventListener('pagehide',() => {
    pads = [];
    for (const finish of pending.values()) finish(false);
  });
})();
