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
    dawButton.textContent = 'Bluetooth → Logic / DAW';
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
    const guide = byId('pair-panel').querySelector('[data-mix-t="pairHelp"]');
    const routing = byId('pair-panel').querySelector('[data-mix-t="receiverTip"]');
    guide.removeAttribute('data-mix-t');
    routing.removeAttribute('data-mix-t');
    const phone = document.createElement('a');
    phone.href = 'https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/mobile-studio/';
    phone.target = '_blank';
    phone.rel = 'noopener noreferrer';
    function language() {
      const tr = document.documentElement.lang === 'tr';
      pairButton.textContent = tr ? 'Telefonu eşleştir' : 'Pair phone';
      phone.textContent = tr ? 'Pocket Studio’yu' : 'Pocket Studio';
      guide.replaceChildren(
        tr ? 'Telefonunu ve bilgisayarını aynı Wi-Fi ağına bağla. Burada “Davet oluştur”a tıkla. Telefonda '
           : 'Connect both devices to the same Wi-Fi. Click “Create invite” here. On the phone, open ',
        phone,
        tr ? ' aç, Mikser → MIDI alıcısıyla eşleştir bölümünde daveti yapıştır ve “Davete yanıt ver”e dokun. Yanıtı buraya yapıştırıp “Yanıtı kabul et”e tıkla.'
           : ', then Mixer → Pair with a MIDI receiver. Paste the invite and tap “Reply to invite”. Paste the reply here and click “Accept reply”.'
      );
      routing.textContent = tr
        ? 'Telefonda Mikser → Parti çıkışları bölümünde çalacağın her parti için MIDI ve “Eşleşen MIDI alıcısı”nı seç. Mikrotonal akorlar için akort seçeneğini aç ve synth’in pitch bend aralığını ±2 yarım ses yap. Bu pencereyi ve telefondaki stüdyoyu açık tut.'
        : 'On the phone, open Mixer → Part outputs. Set each part you want to send to MIDI and “Paired MIDI receiver”. For microtonal chords, enable tuning and set your synth’s pitch-bend range to ±2 semitones. Keep this window and the phone studio open.';
    }
    language();
    new MutationObserver(language).observe(document.documentElement, {attributes: true, attributeFilter: ['lang']});
    pairButton.onclick = () => {
      byId('mixer-open').click();
      byId('pairing').open = true;
      byId('peer-offer').focus();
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
