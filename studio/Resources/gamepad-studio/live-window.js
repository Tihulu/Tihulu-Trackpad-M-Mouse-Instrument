// SPDX-License-Identifier: AGPL-3.0-or-later
// The studio keeps a single audio engine and MIDI connection. The small window
// supplies a visible Gamepad API document when the main studio tab is in the background.
export function createLiveWindow({ getState, onSource, onToggle, onPanic }) {
  let current = null, opening = false, floating = false;
  const q = selector => current?.document.querySelector(selector);

  function update() {
    if (!current || current.closed) return;
    const state = getState(), tr = (en, turkish) => state.lang === 'tr' ? turkish : en;
    current.document.documentElement.lang = state.lang;
    q('h1').textContent = tr('Live window', 'Canlı pencere');
    q('[data-live-instructions]').textContent = floating
      ? tr('Press a button on each controller here, then switch to your DAW or another tab.', 'Bu penceredeyken her kolda bir tuşa bas, sonra DAW’a veya başka bir sekmeye geç.')
      : tr('Press a button on each controller here. Keep this window visible beside your DAW.', 'Bu penceredeyken her kolda bir tuşa bas. Pencereyi DAW’ın yanında görünür tut.');
    q('[data-live-status]').textContent = state.running
      ? tr('Playing', 'Oturum canlı') : tr('Stopped', 'Durdu');
    q('[data-live-status]').classList.toggle('running', state.running);
    q('[data-live-toggle]').textContent = state.running ? tr('Stop', 'Durdur') : tr('Start playing', 'Sesi başlat');
    q('[data-live-panic]').textContent = tr('Panic', 'Panik');
    q('[data-live-devices]').textContent = state.connected + '/4 ' + tr('connected', 'kol bağlı');
    q('[data-live-warning]').textContent = state.warning || '';
    q('[data-live-warning]').hidden = !state.warning;
  }

  async function open() {
    if (current && !current.closed) { current.focus(); return true; }
    if (opening) return false;
    opening = true;
    let child = null;
    try {
      if (window.documentPictureInPicture && window.top === window) {
        try {
          child = await window.documentPictureInPicture.requestWindow({width:380, height:245});
          floating = true;
        } catch { /* A separate window is available on browsers without this permission. */ }
      }
      if (!child) {
        child = window.open('', '_blank', 'popup,width=420,height=290,resizable=yes');
        floating = false;
      }
      if (!child || child.closed) return false;
      current = child;
      const doc = child.document;
      doc.title = 'TIHULU · Gamepad Studio';
      const css = doc.createElement('link');
      css.rel = 'stylesheet'; css.href = new URL('./live-window.css', import.meta.url).href;
      doc.head.append(css);
      doc.body.innerHTML = `<main><header><h1></h1><span data-live-status></span></header>
        <p data-live-instructions></p><div class="devices"><span data-live-devices></span><span data-live-hit></span></div>
        <p role="status" data-live-warning hidden></p><footer><button data-live-toggle></button><button data-live-panic></button></footer></main>`;
      q('[data-live-toggle]').addEventListener('click', onToggle);
      q('[data-live-panic]').addEventListener('click', onPanic);
      child.addEventListener('keydown', e => { if (e.key === 'Escape') onPanic(); });
      child.addEventListener('pagehide', () => {
        if (current !== child) return;
        current = null; onSource(null);
      }, {once:true});
      onSource(child);
      update();
      return true;
    } catch {
      if (child) child.close();
      current = null;
      onSource(null);
      return false;
    } finally { opening = false; }
  }

  function activity(slot, label) {
    if (current && !current.closed) {
      const hit = q('[data-live-hit]');
      if (hit) hit.textContent = label ? `P${slot + 1} · ${label}` : `P${slot + 1}`;
    }
  }

  return { open, update, activity, close() { current?.close(); } };
}
