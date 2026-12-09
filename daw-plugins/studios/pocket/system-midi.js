// SPDX-License-Identifier: AGPL-3.0-only
import {MidiReceiver} from './mobile-studio/receiver.js';

const words = {
  en: ['System MIDI / Bluetooth MIDI', 'Connect the device in your system’s MIDI settings, then refresh. Choose an input to play the receiver output and an output for individual Pocket parts.', 'Input from device', 'Output to device', 'Off', 'Refresh devices', 'Connect', 'Disconnect', 'Connected', 'Choose an input or output.', 'Device unavailable. Refresh and reconnect.', 'No system MIDI devices found.'],
  tr: ['Sistem MIDI / Bluetooth MIDI', 'Aygıtı sistemin MIDI ayarlarında bağla ve listeyi yenile. Alıcı çıkışını çalmak için giriş, Pocket partilerini göndermek için çıkış seç.', 'Aygıttan giriş', 'Aygıta çıkış', 'Kapalı', 'Aygıtları yenile', 'Bağlan', 'Bağlantıyı kes', 'Bağlandı', 'Bir giriş veya çıkış seç.', 'Aygıt kullanılamıyor. Listeyi yenile ve yeniden bağlan.', 'Sistemde MIDI aygıtı bulunamadı.'],
  de: ['System-MIDI / Bluetooth-MIDI', 'Verbinde das Gerät in den MIDI-Einstellungen des Systems und aktualisiere die Liste. Wähle einen Eingang für den Empfängerausgang und einen Ausgang für einzelne Pocket-Stimmen.', 'Eingang vom Gerät', 'Ausgang zum Gerät', 'Aus', 'Geräte aktualisieren', 'Verbinden', 'Trennen', 'Verbunden', 'Einen Eingang oder Ausgang wählen.', 'Gerät nicht verfügbar. Liste aktualisieren und neu verbinden.', 'Keine System-MIDI-Geräte gefunden.']
};

export async function mountSystemMidi(endpoint) {
  const boot = window.__TihuluBoot;
  const access = await navigator.requestMIDIAccess({sysex:false});
  const section = document.createElement('details');
  section.id = 'fx-system-midi';
  section.innerHTML = `<summary></summary><p class="help"></p>
    <label class="midi-input"><span></span><select id="fx-midi-input"></select></label>
    <label class="midi-input"><span></span><select id="fx-midi-output"></select></label>
    <button class="outline" type="button" id="fx-midi-refresh"></button>
    <button class="outline" type="button" id="fx-midi-connect"></button>
    <button class="outline" type="button" id="fx-midi-close"></button>
    <p class="help" role="status" id="fx-midi-status"></p>`;
  const daw = document.getElementById('daw-pairing');
  if (daw) (daw.querySelector('#daw-system-midi')?.closest('.daw-block') || daw).append(section);
  else document.getElementById('pairing').before(section);
  const el = selector => section.querySelector(selector);
  const input = el('#fx-midi-input'), output = el('#fx-midi-output');
  const refresh = el('#fx-midi-refresh'), connect = el('#fx-midi-connect'), close = el('#fx-midi-close');
  const receiverField = document.getElementById('receiver-output');
  let session, busy = false, deviceList, status = 0, timer;
  const receiver = new MidiReceiver(id => access.outputs.get(id));
  function selectReceiver() { receiver.select(receiverField.value); }
  receiverField.addEventListener('change', selectReceiver);
  function language() {
    return words[document.getElementById('daw-language')?.value || document.documentElement.dataset.desktopLanguage || document.documentElement.lang] || words.en;
  }
  function options(field, list, off) {
    const current = field.value;
    field.replaceChildren(new Option(off, ''), ...list.map(d => new Option(d.name || d.id, d.id)));
    field.value = [...field.options].some(o => o.value === current) ? current : '';
  }
  function draw() {
    const t = language();
    el('summary').textContent = t[0];
    el('p').textContent = t[1];
    const labels = section.querySelectorAll('label span');
    labels[0].textContent = t[2]; labels[1].textContent = t[3];
    for (const [field, list] of [[input, deviceList?.inputs], [output, deviceList?.outputs]]) {
      options(field, list || [], t[4]); field.disabled = busy || !!session;
    }
    refresh.textContent = t[5]; connect.textContent = t[6]; close.textContent = t[7];
    refresh.disabled = busy || !!session;
    connect.disabled = busy || !!session || (!input.value && !output.value);
    close.disabled = busy || !session;
    el('#fx-midi-status').textContent = session ? [t[8], ...session.names].join(' · ') : (t[status] && status ? t[status] : '');
  }

  async function request(fields) {
    const response = await fetch(endpoint, {method:'POST', cache:'no-store',
      headers:{'Content-Type':'application/json'}, body:JSON.stringify({client:boot.client, revision:boot.revision, systemMidi:fields}),
      signal:AbortSignal.timeout(3500)});
    if (!response.ok) throw new Error('System MIDI session unavailable');
    const result = await response.json();
    if (!result.ok) throw new Error(result.error || 'System MIDI unavailable');
    return result;
  }
  function changed(port) {
    const event = Object.assign(new Event('statechange'), {port});
    access.dispatchEvent(event); access.onstatechange?.call(access, event);
    selectReceiver();
  }
  async function end(active, error = false) {
    if (session !== active) return;
    clearTimeout(timer);
    receiver.silence();
    session = undefined; busy = true;
    if (active.port) {
      active.port.state = 'disconnected'; active.port.connection = 'closed';
      access.outputs.delete(active.port.id); changed(active.port);
    }
    draw();
    try { await request({op:'close', token:active.token}); } catch { /* The host also expires disconnected sessions. */ }
    status = error ? 10 : 9; busy = false; draw();
  }
  function schedule(active, delay) {
    if (session !== active || active.pending) return;
    clearTimeout(timer);
    timer = setTimeout(() => exchange(active), delay);
  }
  async function exchange(active) {
    if (session !== active || active.pending) return;
    active.pending = true;
    const check = performance.now() >= active.nextCheck;
    if (check) active.nextCheck = performance.now() + 2000;
    try {
      const resetOutput = active.resetOutput; active.resetOutput = false;
      const result = await request({op:'exchange', token:active.token, messages:active.queue.splice(0,128), check, resetOutput});
      if (session !== active) return;
      selectReceiver();
      if (result.reset) receiver.silence();
      for (const message of result.messages || []) receiver.receive(message);
    } catch { await end(active, true); }
    finally {
      active.pending = false;
      schedule(active, active.queue.length ? 0 : (active.input ? 12 : 1000));
    }
  }
  async function list() {
    if (busy || session) return;
    busy = true; draw();
    try {
      deviceList = await request({op:'list'});
      status = deviceList.inputs.length || deviceList.outputs.length ? 9 : 11;
    } catch { status = 10; }
    finally { busy = false; draw(); }
  }
  section.addEventListener('toggle', () => { if (section.open && !deviceList) void list(); });
  refresh.onclick = list;
  input.onchange = output.onchange = draw;
  connect.onclick = async () => {
    if (busy || session || (!input.value && !output.value)) return;
    busy = true;
    const inID = input.value, outID = output.value;
    const names = [input, output].filter(field => field.value).map(field => field.selectedOptions[0].text);
    const outName = output.selectedOptions[0]?.text;
    draw();
    try {
      const {token} = await request({op:'open', input:inID, output:outID});
      const active = {token, input:inID, names:[...new Set(names)], queue:[], pending:false, nextCheck:0};
      session = active;
      if (outID) {
        const port = active.port = {
          id:'system-midi:' + outID, type:'output', state:'connected', connection:'open',
          name:outName, manufacturer:'System MIDI',
          send(data) {
            if (session !== active) throw new Error('Disconnected');
            if (active.queue.length >= 512) { void end(active, true); throw new Error('MIDI queue full'); }
            active.queue.push(Array.from(data)); schedule(active, 0);
          }
        };
        access.outputs.set(port.id, port); changed(port);
      }
      schedule(active, 0);
    } catch { status = 10; }
    finally { busy = false; draw(); }
  };
  close.onclick = () => { if (session) void end(session); };
  document.getElementById('panic').addEventListener('click', () => {
    receiver.silence();
    if (session) { session.queue.length = 0; session.resetOutput = true; schedule(session, 0); }
  });
  window.addEventListener('pagehide', () => { clearTimeout(timer); receiver.silence(); session = undefined; });
  document.getElementById('daw-language')?.addEventListener('change', draw);
  new MutationObserver(draw).observe(document.documentElement, {attributes:true, attributeFilter:['lang','data-desktop-language']});
  draw();
  return {
    async showDevices() {
      section.open = true;
      await list();
    },
    openBluetoothSetup: () => request({op:'pairBluetooth'})
  };
}
