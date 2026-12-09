// SPDX-License-Identifier: AGPL-3.0-or-later
const copy = {
  en: {
    title:'Pair with Logic / DAW over Bluetooth MIDI', language:'Setup language', auto:'Follow studio',
    direct:'Connect over Bluetooth', scan:'Find a Bluetooth MIDI device', disconnect:'Disconnect', system:'Use a system or host MIDI port',
    steps:'Connection instructions', mac:'On the receiving Mac, open Audio MIDI Setup → Window → Show MIDI Studio → Configure Bluetooth → Advertise. On the other device, choose Find a Bluetooth MIDI device and select the Mac.',
    local:'Running Pocket and Logic on the same Mac? In MIDI Studio, open IAC Driver and turn on Device is online. Refresh the outputs and select an IAC bus. A plug-in can also send to its DAW track if the host offers that output.',
    systemGuide:'For an OS-paired Bluetooth device, open Bluetooth MIDI setup in the sending system, connect to the advertising Mac, then refresh the outputs below.',
    logic:'In Logic, load an instrument on a software instrument track. Select or record-enable the track and match its MIDI In Port and MIDI In Channel to your connection (or choose All). In another DAW, enable monitoring on its MIDI track.',
    safari:'If Safari has no Bluetooth or MIDI access, open this same Pocket URL in a CoreMIDI-enabled browser such as Web MIDI Browser on iPhone/iPad. Connect to the advertising Mac in its Bluetooth MIDI settings, then refresh and select the Mac’s output here. Wi-Fi pairing is available below.',
    setup:'Open Bluetooth MIDI setup', refresh:'Enable / refresh MIDI outputs', output:'Destination', select:'Choose a MIDI output', channel:'Test channel', test:'Send test note', parts:'Send selected parts to this output', apply:'Apply routing', chooseParts:'Select the parts to route. Their existing channels and local sounds are preserved.',
    idle:'Choose a connection and destination.', searching:'Looking for a Bluetooth MIDI device…', waiting:'Finishing Bluetooth MIDI writes…', connected:'Connected', inputOnly:'Connected for incoming MIDI only', unsupported:'Direct Web Bluetooth is unavailable here. Use a system MIDI output or a compatible browser.', failure:'Bluetooth connection failed. Check the Mac is advertising and retry.', noPorts:'No writable MIDI outputs have appeared yet.', missing:'Output disconnected', testing:'Sending test note…', sent:'Test note sent (60, velocity 96), then released. Check the MIDI activity or sound in your DAW.', failedTest:'Could not send the test to this output.', routed:'Routing applied.', denied:'System MIDI access is unavailable or was denied.', openError:'Could not open system Bluetooth MIDI setup.'
  },
  tr: {
    title:'Bluetooth MIDI ile Logic / DAW’a bağlan', language:'Kurulum dili', auto:'Stüdyo dilini kullan',
    direct:'Bluetooth üzerinden bağlan', scan:'Bluetooth MIDI aygıtı bul', disconnect:'Bağlantıyı kes', system:'Sistem veya DAW MIDI portunu kullan',
    steps:'Bağlantı adımları', mac:'Alıcı Mac’te Ses MIDI Ayarları → Pencere → MIDI Stüdyosunu Göster → Bluetooth’u Yapılandır → Advertise (Yayınla) seçeneğini aç. Gönderen cihazda Bluetooth MIDI aygıtı bul’a dokun ve Mac’i seç.',
    local:'Pocket ve Logic aynı Mac’teyse MIDI Stüdyosu’nda IAC Sürücüsü’nü aç ve Aygıt çevrimiçi seçeneğini işaretle. Çıkışları yenile ve bir IAC veri yolu seç. Eklenti içinde, DAW sunuyorsa doğrudan DAW izini de seçebilirsin.',
    systemGuide:'Sistem Bluetooth MIDI eşlemesi için gönderen cihazın Bluetooth MIDI ayarlarını aç, yayın yapan Mac’e bağlan ve aşağıdaki çıkışları yenile.',
    logic:'Logic’te bir yazılım enstrümanı izine enstrüman yükle. İzi seç veya kayda hazırla. MIDI giriş portu ile kanalını bağlantına göre ayarla (veya Tümü’nü seç). Diğer DAW’larda MIDI izinin giriş dinlemesini aç.',
    safari:'Safari Bluetooth veya MIDI erişimi sunmuyorsa iPhone/iPad’de bu Pocket adresini Web MIDI Browser gibi CoreMIDI destekli bir tarayıcıyla aç. Tarayıcının Bluetooth MIDI ayarlarında yayın yapan Mac’e bağlan, sonra burada çıkışları yenileyip Mac’i seç. Aşağıda Wi-Fi eşlemesi de bulunur.',
    setup:'Bluetooth MIDI ayarlarını aç', refresh:'MIDI çıkışlarını etkinleştir / yenile', output:'Hedef çıkış', select:'MIDI çıkışı seç', channel:'Test kanalı', test:'Test notası gönder', parts:'Seçilen partileri bu çıkışa gönder', apply:'Yönlendirmeyi uygula', chooseParts:'Göndermek istediğin partileri seç. Mevcut kanallar ve yerel sesler korunur.',
    idle:'Bağlantıyı ve hedef çıkışı seç.', searching:'Bluetooth MIDI aygıtı aranıyor…', waiting:'Bluetooth MIDI iletimi tamamlanıyor…', connected:'Bağlandı', inputOnly:'Yalnız gelen MIDI için bağlı', unsupported:'Burada doğrudan Web Bluetooth yok. Sistem MIDI çıkışını veya uyumlu bir tarayıcı kullan.', failure:'Bluetooth bağlantısı kurulamadı. Mac’in yayın yaptığını kontrol edip yeniden dene.', noPorts:'Henüz yazılabilir bir MIDI çıkışı bulunamadı.', missing:'Çıkışın bağlantısı kesildi', testing:'Test notası gönderiliyor…', sent:'Test notası gönderildi (60, vuruş şiddeti 96) ve bırakıldı. DAW’da MIDI göstergesini veya sesi kontrol et.', failedTest:'Bu çıkışa test notası gönderilemedi.', routed:'Yönlendirme uygulandı.', denied:'Sistem MIDI erişimi yok veya izin verilmedi.', openError:'Sistem Bluetooth MIDI ayarları açılamadı.'
  },
  de: {
    title:'Logic / DAW über Bluetooth-MIDI koppeln', language:'Sprache der Einrichtung', auto:'Studiosprache verwenden',
    direct:'Über Bluetooth verbinden', scan:'Bluetooth-MIDI-Gerät suchen', disconnect:'Verbindung trennen', system:'MIDI-Port des Systems oder Hosts verwenden',
    steps:'Verbindung einrichten', mac:'Auf dem empfangenden Mac in Audio-MIDI-Setup Fenster → MIDI-Studio einblenden → Bluetooth konfigurieren → Bekanntgeben (Advertise) wählen. Auf dem sendenden Gerät Bluetooth-MIDI-Gerät suchen und den Mac auswählen.',
    local:'Laufen Pocket und Logic auf demselben Mac? Im MIDI-Studio den IAC-Treiber öffnen und Gerät ist bereit aktivieren. Dann die Ausgänge aktualisieren und einen IAC-Bus wählen. Ein Plug-in kann auch direkt an die DAW-Spur senden, wenn der Host diesen Ausgang bereitstellt.',
    systemGuide:'Für eine Kopplung über das Betriebssystem dessen Bluetooth-MIDI-Einstellungen auf dem sendenden Gerät öffnen, mit dem sichtbaren Mac verbinden und die Ausgänge unten aktualisieren.',
    logic:'In Logic ein Instrument auf eine Software-Instrument-Spur laden. Die Spur auswählen oder scharfschalten und MIDI-Eingangsport und -kanal passend zur Verbindung wählen (oder Alle). In einer anderen DAW das Monitoring der MIDI-Spur einschalten.',
    safari:'Bietet Safari keinen Bluetooth- oder MIDI-Zugriff, dieselbe Pocket-Adresse auf dem iPhone/iPad in einem CoreMIDI-fähigen Browser wie Web MIDI Browser öffnen. Dort den sichtbaren Mac über die Bluetooth-MIDI-Einstellungen koppeln, dann hier die Ausgänge aktualisieren und den Mac wählen. Unten ist auch die WLAN-Kopplung verfügbar.',
    setup:'Bluetooth-MIDI-Einstellungen öffnen', refresh:'MIDI-Ausgänge aktivieren / aktualisieren', output:'Zielausgang', select:'MIDI-Ausgang wählen', channel:'Testkanal', test:'Testnote senden', parts:'Ausgewählte Stimmen an diesen Ausgang senden', apply:'Routing übernehmen', chooseParts:'Die gewünschten Stimmen auswählen. Vorhandene Kanäle und lokale Klänge bleiben erhalten.',
    idle:'Verbindung und Zielausgang wählen.', searching:'Bluetooth-MIDI-Gerät wird gesucht …', waiting:'Bluetooth-MIDI-Übertragung wird beendet …', connected:'Verbunden', inputOnly:'Nur für eingehendes MIDI verbunden', unsupported:'Web Bluetooth ist hier nicht verfügbar. Einen System-MIDI-Ausgang oder kompatiblen Browser verwenden.', failure:'Bluetooth-Verbindung fehlgeschlagen. Prüfen, ob der Mac sichtbar ist, und erneut versuchen.', noPorts:'Es ist noch kein beschreibbarer MIDI-Ausgang verfügbar.', missing:'Ausgang getrennt', testing:'Testnote wird gesendet …', sent:'Testnote gesendet (60, Anschlagstärke 96) und losgelassen. MIDI-Anzeige oder Klang in der DAW prüfen.', failedTest:'Die Testnote konnte nicht an diesen Ausgang gesendet werden.', routed:'Routing übernommen.', denied:'System-MIDI ist nicht verfügbar oder die Berechtigung wurde verweigert.', openError:'Die Bluetooth-MIDI-Einstellungen konnten nicht geöffnet werden.'
  }
};
const partNames = {
  chords:['Chords','Akorlar','Akkorde'], arp:['Arpeggiator','Arpej','Arpeggiator'], bass:['Bass','Bas','Bass'], drums:['Drums','Davul','Schlagzeug'], air:['Air instrument','Hava enstrümanı','Luftinstrument'], helper:['Helper','Yardımcı','Hilfsstimme'], trackpad:['Trackpad','İzleme dörtgeni','Trackpad']
};

export function mountDawPairing(root,{midi,parts,language,connectMidi,routeParts,bluetooth}) {
  const get=id=>root.querySelector('#'+id);
  const output=get('daw-output'), channel=get('daw-channel'), locale=get('daw-language');
  let selected='', status='', routeError='', timer, active, nativeBusy=false;
  for(let n=1;n<=16;n++)channel.add(new Option(String(n),String(n)));
  const checks=parts.map(part=>{
    const label=document.createElement('label'), box=document.createElement('input'), name=document.createElement('span');
    box.type='checkbox';box.dataset.dawPart=part;label.append(box,name);get('daw-parts').append(label);
    box.onchange=()=>{status='';routeError='';refresh();};return {part,box,name};
  });
  const localeKey=()=>{const l=locale.value || document.documentElement.dataset.desktopLanguage || language();return copy[l]?l:'en';};
  function destinations(){return midi.outputs.filter(p=>p.id!=='peer-midi' && p.state!=='disconnected');}
  function releaseTest() {
    clearTimeout(timer);
    if(!active)return;
    const {id,ch}=active;active=null;
    const sent=midi.noteOff(id,ch,60,'pocket:daw-pair-test');
    status=sent?'sent':'failedTest';refresh();
  }
  function refresh() {
    const lang=localeKey(),words=copy[lang],index=['en','tr','de'].indexOf(lang);
    for(const node of root.querySelectorAll('[data-daw-t]'))node.textContent=words[node.dataset.dawT];
    for(const {part,name} of checks)name.textContent=partNames[part]?.[index] || part;
    const ports=destinations(), port=ports.find(p=>p.id===selected);
    const choices=[new Option(words.select,'')];
    for(const p of ports)choices.push(new Option(p.name||p.id,p.id));
    if(selected && !port)choices.push(new Option(words.missing,selected));
    if(output.options.length!==choices.length || choices.some((item,i)=>output.options[i]?.value!==item.value || output.options[i]?.text!==item.text))
      output.replaceChildren(...choices);
    output.value=selected;
    const ble=bluetooth();
    get('ble-connect').disabled=!ble.supported || ble.busy || !!ble.name;
    get('ble-close').disabled=!ble.name && !ble.busy;
    get('ble-status').textContent=ble.busy ? words[ble.name?'waiting':'searching'] : ble.name ? (ble.writable?words.connected:words.inputOnly)+' · '+ble.name : !ble.supported ? words.unsupported : ble.failed ? words.failure : '';
    get('daw-system-pair').hidden=typeof window.TihuluPocketDaw?.openBluetoothSetup!=='function';
    get('daw-system-pair').disabled=nativeBusy;
    get('daw-system-midi').disabled=nativeBusy;
    get('daw-test').disabled=!port || !!active;
    get('daw-apply').disabled=!port || !checks.some(c=>c.box.checked);
    get('daw-status').textContent=routeError || (status?words[status]:selected&&!port?words.missing:!ports.length?words.noPorts:words.idle);
  }
  get('daw-system-pair').onclick=async()=>{
    nativeBusy=true;refresh();
    try {await window.TihuluPocketDaw.openBluetoothSetup();}catch {status='openError';}
    finally {nativeBusy=false;refresh();}
  };
  get('daw-system-midi').onclick=async()=>{
    nativeBusy=true;status='';routeError='';refresh();
    try {await window.TihuluPocketDaw?.refreshSystemDevices?.();await connectMidi();if(!midi.ready&&!destinations().length)status='denied';}
    catch {status='denied';}finally {nativeBusy=false;refresh();}
  };
  get('daw-test').onclick=()=>{
    if(!selected || !destinations().some(p=>p.id===selected) || active)return;
    const ch=Number(channel.value);
    routeError='';
    if(!midi.noteOn(selected,ch,60,96,'pocket:daw-pair-test')){status='failedTest';refresh();return;}
    active={id:selected,ch};status='testing';refresh();timer=setTimeout(releaseTest,260);
  };
  get('daw-apply').onclick=()=>{
    if(!selected || !destinations().some(p=>p.id===selected))return;
    const chosen=checks.filter(c=>c.box.checked).map(c=>c.part);
    if(!chosen.length)return;
    routeError=routeParts(chosen,selected)||'';status=routeError?'':'routed';refresh();
  };
  output.onchange=()=>{const next=output.value;releaseTest();selected=next;status='';routeError='';refresh();};
  channel.onchange=()=>{releaseTest();status='';refresh();};
  locale.onchange=refresh;
  root.closest('dialog')?.addEventListener('close',releaseTest);
  window.addEventListener('pagehide',releaseTest);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)releaseTest();});
  return {refresh,selectBle(id){releaseTest();selected=id;status='';routeError='';refresh();},releaseTest};
}
