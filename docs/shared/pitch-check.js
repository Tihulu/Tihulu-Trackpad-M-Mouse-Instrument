// SPDX-License-Identifier: AGPL-3.0-or-later
// Audition the receiving instrument without also sounding the browser synth.
const words = {
  en: {
    play: 'Test tuning in Logic', stop: 'Stop tuning test',
    guide: 'Listen to two A notes from your MIDI instrument. The second should be 40 cents higher. Release your keys and sustain pedal first.',
    missing: 'Select a MIDI output for this instrument first.',
    busy: 'Release the playing notes and sustain pedal, then try again.',
    reference: 'First A · 0 cents', raised: 'Second A · +40 cents',
    done: 'Both notes sent. If they sounded identical, check the Pitch Bend input filter and the instrument’s bend range in Logic.',
    error: 'Could not send to this MIDI output. Reconnect the destination and try again.',
    channel: 'Channel', range: 'bend range', semitones: 'semitones',
  },
  tr: {
    play: 'Logic’te akordu test et', stop: 'Akort testini durdur',
    guide: 'MIDI enstrümanından iki La duyacaksın. İkinci La 40 sent daha tiz olmalı. Önce tuşları ve sustain pedalını bırak.',
    missing: 'Önce bu enstrüman için bir MIDI çıkışı seç.',
    busy: 'Çalan notaları ve sustain pedalını bırakıp yeniden dene.',
    reference: 'İlk La · 0 sent', raised: 'İkinci La · +40 sent',
    done: 'İki nota gönderildi. Aynı duyulduysa Logic’te Pitch Bend giriş filtresini ve enstrümanın bükme aralığını kontrol et.',
    error: 'Bu MIDI çıkışına gönderilemedi. Hedefi tekrar bağlayıp dene.',
    channel: 'Kanal', range: 'bükme aralığı', semitones: 'yarım ses',
  },
};

function validRoute(route) {
  return route && typeof route.port?.send === 'function' && route.port.state !== 'disconnected' &&
    Number.isInteger(route.channel) && route.channel >= 1 && route.channel <= 16 &&
    Number.isFinite(route.range) && route.range >= 0.4 && route.range <= 96;
}

function sameRoute(a, b) {
  return validRoute(a) && validRoute(b) &&
    (a.port === b.port || (a.port.id && a.port.id === b.port.id)) &&
    a.channel === b.channel && a.range === b.range;
}

export function mountPitchCheck(container, {route, language = () => 'en', before} = {}) {
  const doc = container.ownerDocument;
  const page = doc.defaultView;
  const button = doc.createElement('button');
  button.type = 'button';
  const guide = doc.createElement('p');
  const status = doc.createElement('p');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  container.append(button, guide, status);
  let active = null;
  let message = '';
  let destination = null;
  let timers = [];

  function render() {
    const copy = String(language()).startsWith('tr') ? words.tr : words.en;
    const action = active ? copy.stop : copy.play;
    if (button.textContent !== action) button.textContent = action;
    if (guide.textContent !== copy.guide) guide.textContent = copy.guide;
    const label = destination && [destination.port.name, copy.channel + ' ' + destination.channel,
      copy.range + ' ±' + destination.range + ' ' + copy.semitones].filter(Boolean).join(' · ');
    const text = [copy[message], label].filter(Boolean).join(' — ');
    if (status.textContent !== text) status.textContent = text;
  }

  function write(target, status, a, b) {
    if (target.port.send([status | (target.channel - 1), a, b]) === false) throw Error('MIDI output unavailable');
  }

  function finish(nextMessage = '') {
    for (const id of timers) page.clearTimeout(id);
    timers = [];
    const current = active;
    active = null;
    if (current) {
      try {
        if (current.down) write(current, 0x80, 69, 0);
      } catch { nextMessage = 'error'; }
      try {
        if (current.bent) write(current, 0xe0, 0, 64);
      } catch { nextMessage = 'error'; }
    }
    message = nextMessage;
    if (!message) destination = null;
    render();
  }

  function start() {
    if (active) { finish(); return; }
    const next = route?.();
    destination = null;
    if (!validRoute(next)) { message = 'missing'; render(); return; }
    if (before?.() === false) { message = 'busy'; render(); return; }
    const current = {...next, down: false, bent: false};
    active = current;
    destination = current;
    function later(ms, action) {
      timers.push(page.setTimeout(() => {
        if (active !== current) return;
        if (!sameRoute(current, route?.())) { finish(); return; }
        try { action(); } catch { finish('error'); }
      }, ms));
    }
    try {
      write(current, 0xe0, 0, 64);
      current.down = true;
      write(current, 0x90, 69, 92);
      message = 'reference'; render();
      later(1250, () => {
        write(current, 0x80, 69, 0);
        current.down = false;
      });
      later(1500, () => {
        const bend = 8192 + Math.round(8191 * 0.4 / current.range);
        current.bent = true;
        write(current, 0xe0, bend & 127, bend >> 7);
        current.down = true;
        write(current, 0x90, 69, 92);
        message = 'raised'; render();
      });
      later(3000, () => finish('done'));
    } catch { finish('error'); }
  }

  function refresh() {
    if (destination && !sameRoute(destination, route?.())) finish();
    else render();
  }
  function stop() { if (active || message) finish(); }
  function destroy() {
    stop();
    button.removeEventListener('click', start);
    page.removeEventListener('pagehide', stop);
    button.remove(); guide.remove(); status.remove();
  }
  button.addEventListener('click', start);
  page.addEventListener('pagehide', stop);
  render();
  return {refresh, stop, destroy};
}
