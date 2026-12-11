'use strict';
const descriptions = {
  en: {heading:'Unified Desktop',intro:'Launch multiple studios together. All musical engines remain in their original TIHULU pages.',studios:'Studios',openAll:'Open performance workspace',hardware:'Device compatibility',hardwareNote:'Mac native inputs require the Swift companion/bridge. This Electron shell does not claim unsupported sensors are ready.',companion:'Open installed Mac companion',open:'Open',
    names:{stage:'Stage',performance:'Performance Studio',pocket:'Pocket Studio',hand:'Hand Studio',drums:'Air Drums',gamepad:'Gamepad Studio',scale:'Scale Piano'}},
  tr: {heading:'Birleşik Masaüstü',intro:'Birden fazla stüdyoyu aynı anda aç. Müzik motorları mevcut TIHULU sayfalarında çalışmaya devam eder.',studios:'Stüdyolar',openAll:'Performans çalışma alanını aç',hardware:'Donanım uyumluluğu',hardwareNote:'Mac donanım girişleri Swift yardımcı uygulama/köprü gerektirir. Desteklenmeyen sensörler etkinmiş gibi gösterilmez.',companion:'Kurulu Mac yardımcı uygulamasını aç',open:'Aç',
    names:{stage:'Sahne',performance:'Performans Stüdyosu',pocket:'Pocket Studio',hand:'Hand Studio',drums:'Air Drums',gamepad:'Gamepad Studio',scale:'Scale Piano'}},
  de: {heading:'Vereinter Desktop',intro:'Mehrere Studios gleichzeitig starten. Die Instrumente bleiben auf ihren bestehenden TIHULU-Seiten.',studios:'Studios',openAll:'Performance-Arbeitsbereich öffnen',hardware:'Gerätekompatibilität',hardwareNote:'Mac-Sensoren benötigen die native Swift-Brücke. Nicht unterstützte Funktionen werden nicht als verfügbar angezeigt.',companion:'Installierte Mac-App öffnen',open:'Öffnen',
    names:{stage:'Bühne',performance:'Performance Studio',pocket:'Pocket Studio',hand:'Hand Studio',drums:'Air Drums',gamepad:'Gamepad Studio',scale:'Scale Piano'}}
};
const ids = ['stage','performance','pocket','hand','drums','gamepad','scale'];
let language = localStorage.getItem('tihulu-language') || 'en';
if (!descriptions[language]) language = 'en';
function showStatus(message) { document.getElementById('status').textContent = String(message); }
function render() {
  const t = descriptions[language];
  document.documentElement.lang = language;
  document.querySelectorAll('[data-i18n]').forEach(node => { node.textContent = t[node.dataset.i18n]; });
  document.getElementById('studios').replaceChildren(...ids.map(id => {
    const card = document.createElement('article'); card.className = 'tile';
    const name = document.createElement('h3'); name.textContent = t.names[id];
    const button = document.createElement('button'); button.textContent = t.open;
    button.addEventListener('click', () => window.tihuluDesktop.openStudio(id).catch(e => showStatus(e.message)));
    card.append(name,button); return card;
  }));
}
document.querySelectorAll('[data-lang]').forEach(button => button.addEventListener('click', () => {
  language = button.dataset.lang;
  localStorage.setItem('tihulu-language',language); render();
}));
document.getElementById('open-all').addEventListener('click', () => window.tihuluDesktop.openAll().catch(e => showStatus(e.message)));
document.getElementById('companion').addEventListener('click', async () => {
  const result = await window.tihuluDesktop.openMacCompanion();
  showStatus(result.message);
});
(async () => {
  render();
  const caps = await window.tihuluDesktop.getCapabilities();
  const list = document.getElementById('capabilities');
  const items = [['Platform', caps.platform + ' / ' + caps.architecture],['Web MIDI',caps.webMIDI],['Bluetooth MIDI',caps.bluetoothMIDI],
    ...Object.entries(caps.mac).filter(([key]) => key !== 'supported')];
  list.replaceChildren(...items.map(([name,value]) => {
    const el = document.createElement('div'); el.className='cap';
    const title=document.createElement('strong');title.textContent=name;
    const desc=document.createElement('span');desc.textContent=value;
    el.append(title,desc);return el;
  }));
  document.getElementById('companion').hidden = !caps.mac.supported;
})().catch(e => showStatus(e.message));
