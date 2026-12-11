// SPDX-License-Identifier: AGPL-3.0-or-later
const studioPaths = {pocket: 'mobile-studio/', hand: 'camera/', gamepad: 'gamepad-studio/', piano: 'scale-piano/'};
const releaseInputsEvent = 'tihulu-performance-release-inputs';

// A keyboard owner may miss its keyup when focus moves to another instrument.
// Captured touch contacts, external MIDI, latches and sensor sessions still belong to this frame.
export function releaseOnStudioBlur(releaseInputs) {
  let embedded = false;
  try {
    embedded = parent !== window && parent.location.origin === location.origin &&
      new URL(location.href).searchParams.get('performance') === '1';
  } catch { /* A third-party embed uses the standalone lifecycle. */ }
  if (!embedded) {
    window.addEventListener('blur', releaseInputs);
    return;
  }

  const keys = new Map();
  window.addEventListener('keydown', event => {
    if (!event.defaultPrevented || event.repeat || event.isComposing ||
        event.target.closest?.('input, select, textarea, [contenteditable=true]')) return;
    keys.set(event.code || event.key, {target: event.target, key: event.key, code: event.code});
  });
  window.addEventListener('keyup', event => keys.delete(event.code || event.key), true);
  window.addEventListener('blur', () => {
    for (const {target, key, code} of Array.from(keys.values())) {
      const recipient = target.isConnected ? target : document;
      recipient.dispatchEvent(new KeyboardEvent('keyup', {key, code, bubbles: true, cancelable: true}));
    }
    keys.clear();
    // Focus has settled by the next task. A blur within the desk keeps captured contacts alive.
    setTimeout(() => { if (!parent.document.hasFocus()) releaseInputs(); }, 0);
  });
  window.addEventListener(releaseInputsEvent, () => {
    keys.clear();
    releaseInputs();
  });
}

// Install after the studio load event. The Hand Studio player is independently
// published, so use the public controls shared by its live and packaged versions.
export function mountPerformanceStudio(frame, key, {onPanic, onSongTempo} = {}) {
  const doc = frame.contentDocument;
  if (!doc || !Object.hasOwn(studioPaths, key)) return null;
  const url = new URL(doc.URL);
  const expected = new URL('../' + studioPaths[key], import.meta.url);
  if (url.origin !== expected.origin || url.pathname.replace(/index\.html$/, '') !== expected.pathname ||
      url.searchParams.get('performance') !== '1') return null;

  const win = doc.defaultView;
  const host = frame.ownerDocument.defaultView;
  let blurTimer;
  function setHandLanguage(event) {
    const next = event.detail;
    if ((next !== 'tr' && next !== 'en') || doc.documentElement.lang === next) return;
    const control = doc.getElementById('cameraLanguage');
    if (!control) return;
    // The independently published Hand player exposes its translator through this
    // button. Keep its standalone preference when applying the desk's language.
    const preference = 'tihulu.handStudio.language.v1';
    let previous;
    try { previous = win.localStorage.getItem(preference); } catch { /* Private storage. */ }
    control.click();
    if (previous !== undefined) {
      try {
        if (previous === null) win.localStorage.removeItem(preference);
        else win.localStorage.setItem(preference, previous);
      } catch { /* Display language is already applied. */ }
    }
  }
  const panic = () => {
    if (frame.contentDocument !== doc) return false;
    if (key === 'gamepad') {
      win.dispatchEvent(new win.Event('tihulu-studio-pause'));
      return true;
    }
    const button = doc.getElementById(key === 'hand' ? 'songPanic' : 'panic');
    if (!button || button.disabled) return false;
    button.click();
    return true;
  };
  const escape = event => {
    if (!onPanic || event.key !== 'Escape' || event.isComposing || doc.querySelector('dialog[open]')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (!event.repeat) onPanic();
  };
  function keepInstrumentOpen(event) {
    const link = event.target.closest?.('a[href]');
    if (!link || link.hasAttribute('download') || link.getAttribute('href').startsWith('#') ||
        (link.target && link.target !== '_self')) return;
    if (link.protocol === 'http:' || link.protocol === 'https:') {
      link.target = '_blank';
      link.relList.add('noopener');
    }
  }
  const leaveDesk = () => {
    clearTimeout(blurTimer);
    blurTimer = setTimeout(() => {
      if (frame.contentDocument === doc && !host.document.hasFocus()) {
        win.dispatchEvent(new win.Event(releaseInputsEvent));
      }
    }, 0);
  };
  const songTempo = event => {
    if (frame.contentDocument === doc) onSongTempo?.(event.detail?.bpm,event.detail?.meter);
  };
  win.addEventListener('tihulu-song-tempo', songTempo);
  win.addEventListener('keydown', escape, true);
  doc.addEventListener('click', keepInstrumentOpen, true);
  host.addEventListener('blur', leaveDesk);
  if (key === 'hand') win.addEventListener('tihulu-performance-language', setHandLanguage);
  return {panic, dispose() {
    clearTimeout(blurTimer);
    host.removeEventListener('blur', leaveDesk);
    win.removeEventListener('tihulu-song-tempo', songTempo);
    win.removeEventListener('keydown', escape, true);
    doc.removeEventListener('click', keepInstrumentOpen, true);
    if (key === 'hand') win.removeEventListener('tihulu-performance-language', setHandLanguage);
  }};
}
