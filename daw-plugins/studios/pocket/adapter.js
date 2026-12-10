// SPDX-License-Identifier: AGPL-3.0-only
// Loaded before Pocket Studio's module so its normal mixer restores these routes.
(() => {
  const fx = window.TihuluFX;
  if (!fx) return;

  const scriptURL = document.currentScript.src;
  let systemPanel;
  function getSystemPanel() {
    if (!systemPanel) {
      systemPanel = import(new URL('pocket-system-midi.js', scriptURL).href)
        .then(module => module.mountSystemMidi(new URL('event', scriptURL)));
    }
    return systemPanel;
  }
  window.TihuluPocketDaw = Object.freeze({
    refreshSystemDevices: async () => (await getSystemPanel()).showDevices(),
    ...(window.__TihuluBoot.pocketBluetoothSetup ? {
      openBluetoothSetup: async () => (await getSystemPanel()).openBluetoothSetup()
    } : {})
  });
  const store = 'tihulu-pocket-mixer-v1';
  const parts = ['chords', 'arp', 'bass', 'drums', 'air', 'helper', 'trackpad'];
  let saved, raw;
  try { raw = localStorage.getItem(store); saved = JSON.parse(raw); } catch { /* First run or old preferences. */ }
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) saved = {};
  const routes = {...saved.routes};
  for (const part of parts) {
    if (!routes[part]) {
      routes[part] = {mode: 'midi', output: fx.outputId};
      if (['chords', 'arp', 'bass'].includes(part)) routes[part].tuned = true;
    }
  }
  const initial = JSON.stringify({...saved, receiver: fx.outputId, routes});
  if (initial !== raw) localStorage.setItem(store, initial);

  function mount() {
    if (document.body.dataset.pocketReady !== 'true') return;
    const byId = id => document.getElementById(id);
    const pairButton = document.createElement('button');
    pairButton.type = 'button';
    pairButton.id = 'fx-pair-phone';
    pairButton.className = 'outline';
    pairButton.setAttribute('aria-controls', 'pairing');
    byId('mixer-open').before(pairButton);
    const dawButton = document.createElement('button');
    dawButton.id = 'fx-daw-pair';
    dawButton.type = 'button';
    dawButton.className = 'outline';
    dawButton.textContent = 'Bluetooth → DAW';
    dawButton.setAttribute('aria-controls', 'daw-pairing');
    pairButton.before(dawButton);
    dawButton.onclick = () => {
      if (!byId('mixer').open) byId('mixer-open').click();
      const panel = byId('daw-pairing');
      if (panel) {
        panel.open = true;
        panel.querySelector('summary')?.focus();
        panel.scrollIntoView({block:'nearest'});
      }
    };
    const routing = byId('pair-panel').querySelector('[data-mix-t="receiverTip"]');
    routing.removeAttribute('data-mix-t');
    function language() {
      const tr = document.documentElement.lang === 'tr';
      pairButton.textContent = tr ? 'Telefonu eşleştir' : 'Pair phone';
      routing.textContent = tr
        ? 'DAW için telefonda MIDI ve “Eşleşen MIDI alıcısı”nı seç. Mikrotonal akorlarda akordu aç ve synth’in pitch bend aralığını ±2 yarım ses yap. Telefonun seçtiği sesi bilgisayarın hoparlöründen de duymak için ses bankasını aç. Bu pencereyi açık tut.'
        : 'For DAW output, choose MIDI and “Paired MIDI receiver” on the phone. For microtonal chords, enable tuning and set the synth bend range to ±2 semitones. Enable the sound bank to hear the phone’s selected sound through the computer’s speakers. Keep this editor open.';
    }
    language();
    new MutationObserver(language).observe(document.documentElement, {attributes: true, attributeFilter: ['lang']});
    pairButton.onclick = () => {
      if (!byId('mixer').open) byId('mixer-open').click();
      byId('pairing').open = true;
      const output = byId('receiver-output');
      const quick = byId('peer-quick');
      // Reopening the mixer must leave a pending invitation or live performance intact.
      if (!byId('peer-close').disabled) {
        if (!byId('peer-qr-card').hidden) {
          byId('peer-link').focus({preventScroll:true});
          byId('peer-qr').scrollIntoView({block:'center'});
        } else {
          byId('peer-close').focus();
        }
      } else if ((output.value || byId('peer-bank')?.checked) && !quick.disabled) {
        quick.focus();
        quick.click();
      } else {
        output.focus();
      }
    };
    // The FX endpoint is provided by the host and needs no physical-port permission.
    byId('midi-connect').click();
    void getSystemPanel();
    byId('panic').addEventListener('click', () => fx.panic());
  }
  function onBodyReady() {
    if (document.body.dataset.pocketReady === 'true') { mount(); return; }
    const ready = new MutationObserver(() => {
      if (document.body.dataset.pocketReady !== 'true') return;
      ready.disconnect();
      mount();
    });
    ready.observe(document.body, {attributes: true, attributeFilter: ['data-pocket-ready']});
  }
  if (document.body) onBodyReady();
  else document.addEventListener('DOMContentLoaded', onBodyReady, {once: true});
})();
