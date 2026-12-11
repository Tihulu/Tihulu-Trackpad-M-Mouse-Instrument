import {mountDawPairing} from './daw-pairing.js';
import {BluetoothMidi,BLE_ID} from './bluetooth-midi.mjs';
// SPDX-License-Identifier: AGPL-3.0-or-later
import {mountPitchCheck} from '../shared/pitch-check.js';
import {defaultMembers,parseMembers,validateRoutes} from './tuned-midi.js';
import {DEFAULT_CHANNELS} from './music.js';
import {MidiPeer} from './peer.js';
import {PeerSound} from './peer-sound.js';
import {MidiReceiver} from './receiver.js';
import {ComputerSequencer} from './computer-sequencer.js';
import {ScoreSender} from './score-sender.js';
import {linkedStudio} from './linked-studio.js';
import {midiDelays} from './midi-playout.js';
import {mountPairingPanel} from './pairing-panel.js';
import {readPairingCode} from './pairing-qr.js';
import {createAutoInvite,sendAutoReply} from './pairing-auto.js';
import {instrumentFamilies,manualInstrumentProfile,selectInstrumentProfile} from './instrument-profiles.js';
import {translator} from './language.js';

const STORE = 'tihulu-pocket-mixer-v1';
const PEER_ID = 'peer-midi';
const parts = Object.keys(DEFAULT_CHANNELS);
const accompanimentParts = ['chords','arp','bass'];
const $ = id => document.getElementById(id);

function options(select, entries, selected) {
  const items = entries.map(([value, label]) => new Option(label, value));
  select.replaceChildren(...items);
  select.value = String(selected ?? '');
}

function labeledSelect(id) {
  const label = document.createElement('label');
  const caption = document.createElement('span');
  const select = document.createElement('select');
  select.id = id;
  label.append(caption, select);
  return {label, caption, select};
}

export function makeMixer({engine, t, getLanguage, trackpadPart, onSignal = () => {}, onChange = () => {}, onProfileChange = () => {}, getReceiverProfile = () => null, initialRoutes, initialVolume} = {}) {
  const tr = key => getLanguage ? translator(getLanguage())(key) : t(key);
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(STORE)) || {}; } catch { /* private browsing */ }
  for (const part of parts) engine.setRoute(part, saved.routes?.[part] ?? initialRoutes?.[part] ?? {});
  const storedVolume = saved.volume ?? initialVolume ?? .72;
  let volume = Number.isFinite(storedVolume) ? Math.max(0, Math.min(1, storedVolume)) : .72;
  engine.setVolume(volume);

  let ports = engine.ports(), lastNote = null, inputGeneration = 0;
  let preferredInput = typeof saved.input === 'string' ? saved.input : '';
  let preferredReceiver = typeof saved.receiver === 'string' && saved.receiver !== PEER_ID ? saved.receiver : '';
  let restoringInput = '', midiError = '', busyMidi = false, pairMessage = '', busyPair = false, operation = 0;
  let peerProfile = null, qrView;
  let receiverFamily=Object.hasOwn(instrumentFamilies,saved.receiverFamily)?saved.receiverFamily:'';
  const receiver = new MidiReceiver(id=>engine.midi.access?.outputs.get(id),
    {delay:midiDelays.includes(saved.receiverDelay)?saved.receiverDelay:25});
  let computerMode=saved.computerSequencer===true;
  const computer=new ComputerSequencer({
    deliver:(bytes,group)=>receiver.receiveScore(bytes,group),
    onChange(active){
      $('receiver-delay').disabled=active;
      $('receiver-output').disabled=active;
      drawStats();
    },
  });
  function silenceReceiver(){
    computer.stopAll();
    receiver.silence();
  }
  const bleReceiver=new MidiReceiver(id=>engine.midi.access?.outputs.get(id));
  let bleName='', bleState='idle', bleBusy=false, bleWritable=false;
  let daw;
  const ble=new BluetoothMidi({bluetooth:navigator.bluetooth,
    onOpen(name,write) {
      bleName=name; bleState='connected'; bleWritable=write;
      if(write)engine.midi.setBluetoothPort({id:BLE_ID,name:'BLE · '+name,state:'connected',send:bytes=>ble.send(bytes)});
      if(write)daw?.selectBle(BLE_ID);
      drawBluetooth();
    },onClose() {
      bleReceiver.silence(); engine.midi.setBluetoothPort(null); bleState='idle'; bleName=''; bleWritable=false; drawBluetooth();
    },onData:bytes=>bleReceiver.receive(bytes)});
  function drawBluetooth() {
    daw?.refresh();
  }
  $('ble-connect').onclick=async()=>{
    bleBusy=true;drawBluetooth();
    try {await ble.connect();} catch (error) {bleState=error.name==='NotFoundError' ? 'idle':'failed';}
    finally {bleBusy=false;drawBluetooth();}
  };
  async function closeBluetooth() {
    if (!bleName) {ble.close(); return;}
    daw?.releaseTest();
    bleBusy=true; drawBluetooth();
    bleReceiver.silence();
    // Removing the port releases the mixer's owned notes while GATT is writable.
    engine.midi.setBluetoothPort(null);
    try {await ble.finishAndClose();} finally {bleBusy=false; drawBluetooth();}
  }
  $('ble-close').onclick=closeBluetooth;
  window.addEventListener('pagehide',closeBluetooth);
  const persist = () => {
    scores.sync();
    linked.draw();
    try { localStorage.setItem(STORE, JSON.stringify({volume, routes:engine.routes, input:preferredInput, receiver:preferredReceiver,receiverFamily,receiverDelay:receiver.playout.delay,computerSequencer:computerMode})); }
    catch { /* Storage can be unavailable in an embedded or private browser. */ }
  };
  const portLabel = port => {
    if (port.id === BLE_ID) return port.name;
    if (port.id === PEER_ID) return tr('peerPort');
    const input = engine.midi.access?.inputs.get(port.id);
    const physical = input || engine.midi.access?.outputs.get(port.id);
    return physical?.name || tr(input ? 'keyboard' : 'output') + ' · ' + port.id;
  };
  const addLabel = (id, list, selected, empty) => {
    const values = [['', tr(empty)], ...list.map(p => [p.id, portLabel(p)])];
    if (selected && !list.some(p => p.id === selected)) values.push([selected, tr('missingPort')]);
    options($(id), values, selected);
  };

  const routeFields = new Map();
  const testParts=parts.filter(part=>part!=='drums'), testSelect=$('pitch-check-part');
  let testPart='chords', tuningNotice='';
  function testRoute() {
    const route=engine.routes[testPart];
    if(route.mode==='internal' || !route.output)return null;
    const port=engine.midi._port(route.output);
    if(!port)return null;
    const channel=route.tuned ? parseMembers(route.members)?.[0] : route.channel;
    return channel?{port,channel,range:2}:null;
  }
  const pitchCheck=mountPitchCheck($('midi-pitch-check'),{
    route:testRoute,language:getLanguage,before:()=>{
      const active=testRoute(), base=engine.routes[testPart];
      return active && !engine.voices.size && !engine.trackpadVoices.size && !engine.tuned.voices.size && engine.airAnchor===null &&
        !engine.midi.sustainActive(base.output,base.channel) && !engine.midi.sustainActive(base.output,active.channel);
    }
  });
  $('midi-pitch-check').querySelector('button').className='outline';
  for(const el of $('midi-pitch-check').querySelectorAll('p'))el.className='help';
  function updatePitchTools() {
    const wired=testParts.filter(part=>engine.routes[part].mode!=='internal' && engine.routes[part].output);
    if(wired.length && !wired.includes(testPart))testPart=wired[0];
    options(testSelect,(wired.length?wired:testParts).map(part=>[part,tr(part)]),testPart);
    $('tune-pitched-parts').disabled=accompanimentParts.every(part=>engine.routes[part].tuned);
    $('tune-setup-status').textContent=tuningNotice?tr(tuningNotice):'';
    pitchCheck.refresh();
  }
  testSelect.onchange=()=>{pitchCheck.stop();testPart=testSelect.value;pitchCheck.refresh();};
  $('tune-pitched-parts').onclick=()=>{
    const next={...engine.routes};
    for(const part of accompanimentParts)next[part]={...next[part],tuned:true,members:next[part].members??defaultMembers[part]};
    tuningNotice=validateRoutes(next);
    if(!tuningNotice){
      pitchCheck.stop();
      for(const part of accompanimentParts)engine.setRoute(part,next[part]);
      tuningNotice='tunedPartsReady';persist();onChange();
    }
    render();
  };
  $('mixer').addEventListener('close',()=>pitchCheck.stop());
  function changeRoute(part, change) {
    pitchCheck.stop();tuningNotice='';engine.setRoute(part,change);
    renderRoute(part);renderTrackpadOutput();updatePitchTools();persist();onChange();
  }
  for (const part of parts) {
    const row = document.createElement('div');
    row.className = 'route'; row.dataset.part = part;
    const title = document.createElement('strong');
    const fields = {};
    for (const name of ['mode','output','channel']) {
      const field = labeledSelect('route-' + part + '-' + name);
      fields[name] = field;
      field.select.dataset.route = name;
      field.select.dataset.part = part;
      field.select.setAttribute('data-route-' + name, part);
      field.select.addEventListener('change', () => {
        const value = name === 'channel' ? Number(field.select.value) : field.select.value;
        changeRoute(part,{[name]:value});
      });
    }
    row.append(title, fields.mode.label, fields.output.label, fields.channel.label);
    const warning=document.createElement('p');warning.className='route-warning';warning.setAttribute('role','status');
    const showError=()=>{const nearest=Object.hasOwn(defaultMembers,part) && engine.routes[part].mode!=='internal' && !engine.routes[part].tuned;
      warning.textContent=engine.routeError?tr(engine.routeError):nearest?tr('nearestMode'):'';warning.hidden=!warning.textContent;};
    for(const field of Object.values(fields)) field.select.addEventListener('change',showError);
    if(Object.hasOwn(defaultMembers,part)) {
      const box=document.createElement('div');box.className='route-tuning';
      const label=document.createElement('label'), toggle=document.createElement('input'), caption=document.createElement('span');
      toggle.type='checkbox';toggle.id='tuned-'+part;label.append(toggle,caption);
      const poolLabel=document.createElement('label'),pool=document.createElement('input'),poolTitle=document.createElement('span');
      pool.type='text';pool.id='members-'+part;pool.placeholder=defaultMembers[part];pool.maxLength=48;poolLabel.append(poolTitle,pool);
      box.append(label,poolLabel);row.append(box);
      toggle.onchange=()=>{
        changeRoute(part,{tuned:toggle.checked});showError();
      };
      pool.onchange=()=>{
        changeRoute(part,{members:pool.value.trim()});showError();
      };
      fields.tuning={box,toggle,caption,poolLabel,poolTitle,pool};
    }
    row.append(warning);warning.hidden=true;
    $('routes').append(row);
    routeFields.set(part,{...fields,title,warning});
  }

  function renderRoute(part) {
    const f = routeFields.get(part), route = engine.routes[part];
    f.title.textContent = tr(part);
    if(f.tuning) {
      const {box,toggle,caption,poolLabel,poolTitle,pool}=f.tuning;
      box.hidden=route.mode==='internal';toggle.checked=Boolean(route.tuned);caption.textContent=tr('tuneOutput');
      poolTitle.textContent=tr('memberList');pool.value=route.members??defaultMembers[part];poolLabel.hidden=!route.tuned;
      f.warning.textContent=!box.hidden && !route.tuned?tr('nearestMode'):'';f.warning.hidden=!f.warning.textContent;
    }
    for (const [name, key] of [['mode','output'],['output','port'],['channel','channel']]) {
      f[name].caption.textContent = tr(key);
      f[name].select.setAttribute('aria-label', tr(part) + ' · ' + tr(key));
    }
    options(f.mode.select, ['internal','midi','both'].map(mode=>[mode,tr(mode)]), route.mode);
    addLabel(f.output.select.id, ports.outputs, route.output, 'selectPort');
    options(f.channel.select, Array.from({length:16},(_,i)=>[i+1,String(i+1)]), route.channel);
  }

  const panel = $('pair-panel');
  panel.innerHTML = `<div id="peer-receiver-setup">
    <p class="pair-help" data-qr-t="guide"></p>
    <label class="peer-toggle"><input type="checkbox" id="peer-bank"><span data-qr-t="bank"></span></label>
    <p class="pair-help" data-qr-t="bankHint"></p>
    <div id="peer-midi-setup" hidden>
      <button type="button" class="outline" id="peer-midi-connect" data-mix-t="connectMidi"></button>
      <p class="pair-help" role="status" id="peer-midi-hint"></p>
    </div>
    <label class="pair-field" id="peer-port-field"><span data-mix-t="receiverOutput"></span><select class="pair-select" id="receiver-output"></select></label>
    <div id="peer-midi-options" hidden>
    <label class="pair-field"><span id="receiver-delay-label"></span><select class="pair-select" id="receiver-delay" aria-describedby="receiver-delay-help"></select></label>
    <p class="pair-help" id="receiver-delay-help"></p>
    <label class="pair-field"><span id="receiver-profile-label"></span><select class="pair-select" id="receiver-profile"></select></label>
    <p class="pair-help" id="receiver-profile-help"></p>
    <p class="pair-help" data-mix-t="receiverTip"></p></div>
    <div class="peer-networks" id="peer-networks">
      <section><strong data-qr-t="local"></strong><button type="button" class="start" id="peer-quick" data-qr-t="quick"></button>
        <p id="peer-privacy" class="pair-help" data-qr-t="privacy"></p></section>
      <section><strong data-qr-t="online"></strong><button type="button" class="outline" id="peer-internet" data-qr-t="internet"></button>
        <p class="pair-help" data-qr-t="onlineInfo"></p></section>
    </div>
    <details id="peer-usb-guide" class="pair-manual">
      <summary data-qr-t="usbNetwork"></summary>
      <p class="pair-help" data-qr-t="usbGuide"></p>
      <button type="button" class="outline" id="peer-usb" data-qr-t="usbPair"></button>
    </details></div>
    <p id="peer-midi-stats" class="pair-help" hidden></p>
    <p class="pair-help" role="status" id="peer-status"></p>
    <p class="pair-help" role="status" id="peer-quick-status"></p>
    <div id="peer-bank-info" hidden><span data-qr-t="bankWaiting"></span><output id="peer-bank-name"></output></div>
    <label class="peer-toggle" id="peer-monitor-row" hidden><input type="checkbox" id="peer-monitor" checked><span data-qr-t="monitor"></span></label>
    <p id="peer-relay-info" class="pair-help" data-qr-t="onlineInfo" hidden></p>
    <div id="peer-qr-tools"></div>
    <details id="peer-backup" class="pair-manual"><summary data-qr-t="backup"></summary>
    <p class="pair-help" data-qr-t="offlineHelp"></p>
    <div class="pair-actions"><button type="button" class="outline" id="peer-offer" data-qr-t="offlineOffer"></button></div>
    <div id="peer-scan-slot"></div>
    <details id="peer-manual" class="pair-manual"><summary></summary>
    <label class="pair-field"><span data-mix-t="incoming"></span><textarea id="peer-paste" class="pair-code" spellcheck="false" autocapitalize="off" maxlength="23100"></textarea></label>
    <div class="pair-actions"><button type="button" class="outline" id="peer-join" data-mix-t="join"></button><button type="button" class="outline" id="peer-accept" data-mix-t="accept"></button></div>
    <label class="pair-field"><span data-mix-t="outgoing"></span><textarea id="peer-code" class="pair-code" readonly spellcheck="false"></textarea></label>
    <div class="pair-actions"><button type="button" class="outline" id="peer-copy" data-mix-t="copyCode"></button></div></details></details>
    <div class="pair-actions"><button type="button" class="outline" id="peer-close" data-mix-t="endPair"></button></div>`;

  let automatic=null,quickStatus='',internetInvite='',online=false,mirroring=false;
  let bankChoice=false;
  $('peer-bank').checked=!preferredReceiver;
  const bank=new PeerSound(engine,showSound,()=>document.documentElement.dataset.desktopLanguage || getLanguage?.() || 'en');
  function showSound() {
    const selected=bank.current;
    $('peer-bank-info').querySelector('span').hidden=Boolean(selected);
    $('peer-bank-name').textContent=selected?.label || '';
    $('peer-bank-name').dataset.patch=selected?.id || '';
  }
  const mirror=packet=>peer.sendSound(packet);
  $('peer-monitor').onchange=()=>bank.setMonitor($('peer-monitor').checked);
  function stopAuto(status='') {
    const prior=automatic;
    automatic=null;quickStatus=status;
    if(prior){clearTimeout(prior.timer);prior.controller.abort();}
  }
  function useBackup(session,reason) {
    if(!session || session!==automatic || peer.run!==session.run || peer.state==='connected')return;
    if(reason==='expired') {
      closeReceiver();pairMessage='';quickStatus='expired';drawPair();return;
    }
    stopAuto(session.run.role==='sender'?'returnQR':'offline');
    $('peer-backup').open=true;
    busyPair=false;drawPair();
  }

  const sendToPeer = (bytes,stamp) => {
    if (!peer.send(bytes,stamp)) throw new Error('peer-closed');
  };
  sendToPeer.panic=()=>peer.panic();
  const peer = new MidiPeer({
    onState(state) {
      if(['closed','failed','expired','connected','connecting'].includes(state)){
        internetInvite='';
        stopAuto();$('peer-code').value='';$('peer-paste').value='';
      }
      if(['closed','failed','expired'].includes(state)) {
        bank.close();
        if(state==='expired')quickStatus='expired';
        else if(online && state==='failed')quickStatus='onlineFailed';
        online=false;
      }
      pairMessage = ({gathering:'peerWait',connecting:'peerWait',waiting:'waitPeer',failed:'peerError',closed:'peerClosed'})[state] || '';
      drawPair();
    },
    onOpen(role) {
      if (role === 'sender') engine.setPeerOutput(sendToPeer);
      else refreshProfiles();
      pairMessage = role === 'sender' ? 'peerReady' : 'receiverReady';
      drawPair(); onSignal(pairMessage);
    },
    onBank(enabled) {
      mirroring=enabled;
      if(!enabled)$('peer-monitor').checked=true;
      bank.sendTo(enabled?mirror:null);drawPair();
    },
    onSound(packet) {if(peer.bank && bank.ready)bank.receive(packet);},
    onPanic:silenceReceiver,
    onSequence(command){
      if(computerMode && receiver.id)computer.receive(command);
    },
    onBytes(bytes,stamp) {
      if(!receiver.id && peer.bank)return;
      if (receiver.receive(bytes,stamp)) return;
      if (!receiver.id || !engine.midi.access?.outputs.get(receiver.id) ||
          engine.midi.access.outputs.get(receiver.id).state === 'disconnected') {
        closeReceiver(); pairMessage = 'peerSelect'; drawPair();
      }
    },
    onProfile(profile) {
      if(!peer.canSequence)scores.disconnect();
      peerProfile=profile;onProfileChange(profile);
    },
    onClose() {
      bank.close();
      scores.disconnect();silenceReceiver();engine.setPeerOutput(null);
      peerProfile=null;onProfileChange(null);
    },
  });
  const scores=new ScoreSender(engine,peer,drawStats);
  const linked=linkedStudio({host:$('peer-midi-stats'),scores,
    language:()=>document.documentElement.dataset.desktopLanguage || getLanguage?.() || 'en'});

  function receiverSnapshot(output) {
    if (!output || !ports.outputs.some(port=>port.id===output)) return null;
    return output===receiver.id && receiverFamily?manualInstrumentProfile(receiverFamily):getReceiverProfile(output);
  }
  function drawProfiles() {
    $('peer-midi-options').hidden=!receiver.id;
    const lang=document.documentElement.dataset.desktopLanguage || getLanguage?.() || 'en';
    const index=lang==='tr'?1:lang==='de'?2:0;
    $('receiver-delay-label').textContent=['Automatic MIDI timing','Otomatik MIDI zamanlaması','Automatisches MIDI-Timing'][index];
    const presets=[['Direct','Anında','Direkt'],['Light','Hafif','Leicht'],['Balanced','Dengeli','Ausgewogen'],
      ['Recording','Kayıt','Aufnahme'],['Unstable link','Dalgalı bağlantı','Schwankende Verbindung']];
    const choices=midiDelays.map((ms,i)=>[ms,presets[i][index]+' · '+ms+' ms']);
    choices.push(['computer','Computer Sequencer · '+['Local QR','Yerel QR','Lokaler QR'][index]]);
    options($('receiver-delay'),choices,computerMode?'computer':receiver.playout.delay);
    $('receiver-delay-help').textContent=computerMode ? [
      'Use Connect phone on the same network. Press Play on the phone to run song or custom set MIDI here. Live notes stay direct. Internet QR, tuned MIDI and large scores use the previous timing setting.',
      'Aynı ağda Telefon bağla ile eşleştir. Telefonda Play’e basınca şarkının veya kendi setinin MIDI eşliği bu bilgisayarda çalar. Canlı notalar anında gelir. İnternet QR, mikrotonal MIDI ve büyük düzenlemeler önceki zamanlama ayarını kullanır.',
      'Im selben Netz mit Telefon verbinden koppeln. Play am Telefon startet die MIDI-Begleitung für Songs und eigene Sets hier. Live-Noten bleiben direkt. Internet-QR, mikrotonales MIDI und große Arrangements nutzen das vorige Timing.'
    ][index] : [
      'Adds a fixed buffer to automatic chords, arp, bass and drums sent to the DAW. Live notes bypass it. Try 100 ms for recording. Change this before playing.',
      'DAW’a giden otomatik akor, arpej, bas ve davula sabit bekleme süresi ekler. Elle çaldığın notalar beklemez. Kayıt için 100 ms dene. Çalmadan önce seç.',
      'Puffert automatische Akkorde, Arpeggios, Bass und Drums zur DAW. Live-Noten bleiben direkt. Vor der Aufnahme 100 ms ausprobieren.'
    ][index];
    $('receiver-profile-label').textContent=['Receiver instrument set','Alıcının enstrüman seti','Instrument-Set des Empfängers'][index];
    options($('receiver-profile'),[['',['Automatic · host name / MIDI program','Otomatik · kanal adı / MIDI programı','Automatisch · Spurname / MIDI-Programm'][index]],
      ...Object.entries(instrumentFamilies).map(([id,names])=>[id,names[index]])],receiverFamily);
    $('receiver-profile').disabled=!receiver.id;
    $('receiver-profile-help').textContent=[
      'Sent to the paired phone when Follow DAW instrument is selected. Automatic uses a recognized host track name or a General MIDI program from the selected MIDI input.',
      'Telefonda DAW enstrümanını izle seçiliyken bu set gösterilir. Otomatik seçim, tanınan DAW kanal adını veya seçili MIDI girişinden gelen General MIDI programını kullanır.',
      'Wird am gekoppelten Telefon bei DAW-Instrument folgen angezeigt. Automatisch nutzt einen erkannten Spurnamen oder ein General-MIDI-Programm vom gewählten Eingang.'
    ][index];
  }
  function refreshProfiles() {
    const enabled=computerMode && !!receiver.id;
    if(peer.computerSequencer!==enabled)peer.setComputerSequencer(enabled);
    peer.setProfile(receiver.id ? receiverSnapshot(receiver.id) : null);
  }
  $('receiver-delay').onchange=()=>{
    if(computer.active){drawProfiles();return;}
    computerMode=$('receiver-delay').value==='computer';
    if(!computerMode)receiver.setDelay(Number($('receiver-delay').value));
    persist();refreshProfiles();drawProfiles();drawStats();
  };
  $('receiver-profile').onchange=()=>{
    receiverFamily=$('receiver-profile').value;
    persist();refreshProfiles();onProfileChange(peerProfile);
  };


  // Show only measurements from this connection. The transport round-trip
  // and clock variation do not measure the DAW or audio device latency.
  let statsTimer;
  function drawStats(){
    clearTimeout(statsTimer);
    linked.draw();
    const out=$('peer-midi-stats');
    out.hidden=peer.state!=='connected';
    if(out.hidden)return;
    const lang=document.documentElement.dataset.desktopLanguage||getLanguage?.()||'en';
    const say=(en,tr,de)=>lang==='tr'?tr:lang==='de'?de:en;
    const fields=[peer.run?.internet?'Internet QR':'WebRTC'];
    if(Number.isFinite(peer.rttMs))fields.push(say('Round trip','Gidiş dönüş','Hin und zurück')+' '+Math.round(peer.rttMs)+' ms');
    const selected=peer.run?.role==='receiver' ? computerMode && receiver.id : peer.canSequence;
    if(selected){
      const running=computer.active || scores.sessions.size;
      const last=receiver.playout.lastArrival;
      const streamed=peer.run?.internet || scores.fallback.size || (last!==null && performance.now()-last<2500);
      fields.push('Computer Sequencer',running ? say('Playing','Çalıyor','Spielt') :
        streamed ? say('MIDI fallback','Standart MIDI','MIDI-Ersatzmodus') :
        say('Ready for Play','Play için hazır','Bereit für Play'));
    }
    if(peer.run?.role==='receiver'&&receiver.id&&!computer.active){
      const {peak,late,frames,delay}=receiver.playout;
      if(frames)fields.push(say('Buffer','Tampon','Puffer')+' '+delay+' ms',
        say('Peak variation','En yüksek sapma','Max. Schwankung')+' '+Math.round(peak)+' ms',
        say('Late','Geç','Verspätet')+' '+late+'/'+frames);
      else if(!selected)fields.push(say('Waiting for timed MIDI','Zaman damgalı MIDI bekleniyor','Warte auf MIDI mit Zeitstempel'));
    }
    out.textContent=fields.join(' · ');
    if($('mixer').open)statsTimer=setTimeout(drawStats,750);
  }
  function drawPair() {
    drawStats();
    const connected=peer.state==='connected',sender=peer.run?.role==='sender';
    const bankActive=connected && !sender && peer.bank;
    const status=quickStatus || (bankActive?(receiver.id?'bankBoth':'bankLive'):mirroring?'bankPhone':'');
    $('peer-status').textContent = pairMessage && !status ? tr(pairMessage) : '';
    $('peer-bank-info').hidden=!bankActive;
    $('peer-monitor-row').hidden=!mirroring;
    $('peer-networks').hidden=connected;
    $('peer-usb-guide').hidden=connected;
    $('peer-usb').disabled=busyPair||connected;
    $('peer-relay-info').hidden=!peer.run?.internet || (!sender && !connected);
    $('peer-bank').disabled=busyPair;
    $('peer-backup').hidden=Boolean(peer.run?.internet || connected);
    showSound();
    $('peer-receiver-setup').hidden=peer.run?.role==='sender';
    $('peer-internet').disabled=$('peer-quick').disabled=busyPair || connected;
    $('peer-offer').disabled = busyPair;
    $('peer-join').disabled = busyPair;
    $('peer-accept').disabled = busyPair || peer.run?.role !== 'receiver' || peer.state !== 'waiting';
    $('peer-copy').disabled = !$('peer-code').value;
    $('peer-close').disabled = !peer.run && !busyPair;
    const hideReply=automatic && (automatic.run.role==='sender' || !automatic.ticket);
    qrView?.update({code:internetInvite || (hideReply?'':$('peer-code').value),busy:busyPair,state:peer.state,
      ticket:automatic?.ticket || '',status});
  }

  function closeReceiver() {
    ++operation;
    stopAuto();
    busyPair = false;
    silenceReceiver();
    engine.setPeerOutput(null);
    peer.close();bank.close();internetInvite='';online=false;
    $('peer-code').value = ''; $('peer-paste').value = '';
    qrView?.setInvite(false);qrView?.stopCamera();
    drawPair();
  }

  async function pairing(action,ticket='',incoming='') {
    if (busyPair) return;
    const internet=action==='internet';
    const offering=action==='offer' || action==='quick' || (internet && !ticket);
    if (offering && !$('peer-bank').checked && (!receiver.id || !ports.outputs.some(p=>p.id===receiver.id && p.id!==PEER_ID && p.id!==BLE_ID))) {
      quickStatus='';pairMessage = 'peerSelect'; drawPair();
      ($('peer-midi-setup').hidden || $('peer-midi-connect').hidden ? $('receiver-output') : $('peer-midi-connect')).focus();
      return;
    }
    if(offering && peer.run)closeReceiver();
    const current = ++operation;
    if(offering) {
      stopAuto();qrView?.stopCamera();$('peer-code').value='';$('peer-paste').value='';
      if(action!=='offer')$('peer-backup').open=false;
    }
    busyPair = true; pairMessage = 'peerWait'; drawPair();
    try {
      if(offering) {
        const requested=$('peer-bank').checked;
        if(requested) {
          const ok=await bank.start();
          if(current!==operation)return;
          if(!ok){bank.close();quickStatus='bankFailed';return;}
        }
        peer.setBank(requested);
      }
      if(internet) {
        stopAuto('onlineConnecting');online=true;
        const invite=await peer.internet(ticket);
        if(current!==operation || peer.state!=='waiting')return;
        if(offering){internetInvite=invite;quickStatus='onlineWaiting';}
        return;
      }
      const pasted = offering ? '' : await readPairingCode(incoming || $('peer-paste').value);
      if(current!==operation)return;
      let code;
      if(offering)code=await peer.makeOffer();
      else if(action==='join') {
        stopAuto();$('peer-code').value='';code=await peer.answer(pasted);
      }else await peer.accept(pasted);
      if (current !== operation) return;
      if (code && peer.state!=='connected') $('peer-code').value = code;
      $('peer-paste').value = '';
      qrView?.setInvite(false);
      if((action==='quick' || ticket) && peer.state==='waiting') {
        const session=automatic={controller:new AbortController(),run:peer.run,ticket:''};
        const signal=session.controller.signal;
        quickStatus=offering?'startingAuto':'sending';drawPair();
        try {
          if(offering) {
            const invite=await createAutoInvite(code,{signal,
              onAnswer:answer=>{
                if(session!==automatic || peer.run!==session.run || peer.state!=='waiting')return;
                // Retire the QR before applying the one authenticated answer.
                stopAuto();$('peer-code').value='';busyPair=false;
                void pairing('accept','',answer);
              },
              onFailure:reason=>useBackup(session,reason)
            });
            if(session!==automatic || current!==operation)return;
            session.ticket=invite.ticket;quickStatus='waitingAuto';
          }else {
            await sendAutoReply(pasted,code,ticket,{signal});
            if(session!==automatic || current!==operation)return;
            quickStatus='delivered';
            // Successful delivery to the service does not prove the original
            // receiver is online. Only the WebRTC data channel means paired.
            session.timer=setTimeout(()=>useBackup(session,'unavailable'),12000);
          }
        }catch(error){useBackup(session,error.message);}
      }
    } catch (error) {
      if (current !== operation) return;
      if(!peer.run)bank.close();
      if(internet) {quickStatus=error.message==='expired'?'expired':'onlineFailed';return;}
      pairMessage = error.message === 'unsupported' ? 'peerUnsupported' :
        ['wrong-role','invalid-code'].includes(error.message) ? 'peerBadCode' : 'peerError';
    } finally {
      if (current === operation) { busyPair = false; drawPair(); }
    }
  }

  $('peer-usb').onclick=$('peer-quick').onclick = () => pairing('quick');
  $('peer-internet').onclick = () => pairing('internet');
  $('peer-bank').onchange=async()=>{
    bankChoice=true;
    if(pairMessage==='peerSelect')pairMessage='';
    if(quickStatus==='bankFailed')quickStatus='';
    if(peer.run?.role!=='receiver'){drawPair();return;}
    if(!$('peer-bank').checked) {
      peer.setBank(false);bank.close();
      if(!receiver.id)closeReceiver();
    }else {
      const active=peer.run;
      const ok=await bank.start();
      if(active!==peer.run || !$('peer-bank').checked)return;
      if(ok)peer.setBank(true);
      else {$('peer-bank').checked=false;bank.close();quickStatus='bankFailed';}
    }
    drawPair();
  };
  $('peer-offer').onclick = () => pairing('offer');
  $('peer-join').onclick = () => pairing('join');
  $('peer-accept').onclick = () => pairing('accept');
  $('peer-close').onclick = closeReceiver;
  $('peer-copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText($('peer-code').value);
      onSignal('copied'); $('peer-status').textContent = tr('copied');
    } catch {
      $('peer-backup').open=true;$('peer-manual').open=true;
      $('peer-code').focus(); $('peer-code').select();
      $('peer-status').textContent = tr('copyManual');
    }
  };
  $('receiver-output').onchange = () => {
    const selected = $('receiver-output').value;
    receiverFamily='';
    bleReceiver.select(selected===BLE_ID?'':selected); receiver.select(selected); preferredReceiver = selected; persist();refreshProfiles();drawProfiles();onProfileChange(peerProfile);
    if(selected && pairMessage==='peerSelect'){pairMessage='';drawPair();}
    if(!peer.run && !bankChoice)$('peer-bank').checked=!selected;
    if (!selected && peer.run?.role === 'receiver' && !peer.bank) closeReceiver();
    drawPair();
  };

  function renderTrackpadOutput() {
    const route=engine.routes[trackpadPart()];
    const external=route.mode!=='internal';
    $('trackpad-output-mode').value=route.mode;
    $('trackpad-port-row').hidden=!external;
    $('trackpad-connect').hidden=!external || engine.midi.ready || !engine.midi.supported;
    $('trackpad-connect').disabled=busyMidi;
    addLabel('trackpad-output-port',ports.outputs,route.output,'selectPort');
    const connected=ports.outputs.some(port=>port.id===route.output);
    let status=engine.routeError;
    if(external && !connected && !status){
      if(busyMidi)status='trackpadConnecting';
      else if(route.output)status='missingPort';
      else if(ports.outputs.length)status='trackpadChoosePort';
      else if(!engine.midi.supported)status='trackpadPeerTip';
      else status=midiError || (engine.midi.ready?'noMidi':'trackpadConnectTip');
    }
    $('trackpad-route-status').hidden=!status;
    $('trackpad-route-status').textContent=status?tr(status):'';
    const tip=$('trackpad-glide-tip');
    tip.hidden=!(Number($('trackpad-glide').dataset.ms)>0);
    tip.textContent=tip.hidden?'':tr(external && !route.tuned?'glideMidi':'glideTip');
  }
  $('trackpad-output-mode').onchange=event=>{
    const part=trackpadPart();
    changeRoute(part,{mode:event.target.value});
    if(engine.routes[part].mode!=='internal' && !engine.midi.ready && engine.midi.supported && !ports.outputs.length)void connectMidi();
  };
  $('trackpad-output-port').onchange=event=>changeRoute(trackpadPart(),{output:event.target.value});

  function drawMidi() {
    daw?.refresh();
    renderTrackpadOutput();
    $('midi-connect').disabled = busyMidi;
    const status = midiError || (engine.midi.ready ?
      (ports.outputs.some(p=>p.id!==PEER_ID && p.id!==BLE_ID) || ports.inputs.length ? 'midiReady' : 'noMidi') :
      (engine.midi.supported ? 'midiIdle' : 'midiMissing'));
    $('midi-status').textContent = tr(status);
    const outputAvailable=ports.outputs.some(port=>port.id!==PEER_ID && port.id!==BLE_ID);
    $('peer-port-field').hidden=!engine.midi.supported && !outputAvailable;
    $('peer-midi-setup').hidden=outputAvailable || !engine.midi.supported;
    $('peer-midi-connect').disabled=busyMidi;
    $('peer-midi-connect').hidden=!engine.midi.supported;
    $('peer-midi-hint').textContent=tr(status==='midiReady'?'noMidi':status);
    addLabel('midi-input',ports.inputs,engine.midi.selectedInput,'off');
    addLabel('receiver-output',ports.outputs.filter(p => p.id !== PEER_ID && p.id !== BLE_ID),receiver.id,'selectPort');
    $('midi-note').textContent = lastNote ?
      tr('lastKey') + ' ' + lastNote.note + ' · ' + tr('channel') + ' ' + lastNote.channel : tr('firstKey');
  }

  async function selectInput(id, automatic) {
    const gen = ++inputGeneration;
    restoringInput = id;
    if (!automatic) { preferredInput = id; persist(); }
    const ok = await engine.setInput(id);
    if (gen !== inputGeneration) return;
    restoringInput = '';
    if (!ok && !automatic) midiError = 'midiError';
    drawMidi();
  }
  $('midi-input').onchange = () => selectInput($('midi-input').value, false);
  async function connectMidi() {
    if (busyMidi) return;
    midiError = ''; busyMidi = true; drawMidi();
    try { await engine.connectMIDI(); }
    catch (error) {
      midiError = ({denied:'midiDenied',unsupported:'midiMissing'})[error.code] || 'midiError';
    } finally { busyMidi = false; drawMidi(); }
  }
  $('midi-connect').onclick=$('trackpad-connect').onclick=$('peer-midi-connect').onclick=connectMidi;

  function portsChanged(list) {
    ports = list;
    receiver.refresh(); bleReceiver.refresh();
    if (receiver.id && !ports.outputs.some(p => p.id === receiver.id)) {
      computer.stopAll();
      receiver.select(''); bleReceiver.select('');
      if (peer.run?.role === 'receiver' && !peer.bank) { closeReceiver(); pairMessage = 'peerSelect'; }
    }
    if (!receiver.id && preferredReceiver && ports.outputs.some(p => p.id === preferredReceiver && p.id !== PEER_ID && p.id !== BLE_ID)) {
      receiver.select(preferredReceiver); bleReceiver.select(preferredReceiver===BLE_ID?'':preferredReceiver);
    }
    if (preferredInput && engine.midi.selectedInput !== preferredInput &&
        restoringInput !== preferredInput && ports.inputs.some(p=>p.id===preferredInput)) selectInput(preferredInput,true);
    refreshProfiles();drawProfiles();
    drawMidi(); drawPair(); parts.forEach(renderRoute);updatePitchTools();
  }

  function paintVolume() {
    const percent = String(Math.round(volume*100));
    for (const [id,readout] of [['volume','vol-value'],['global-volume','global-volume-value']]) {
      $(id).value = percent;
      $(id).setAttribute('aria-label',tr('volume'));
      $(id).setAttribute('aria-valuetext',percent+'%');
      $(readout).textContent = percent+'%';
    }
  }
  function render() {
    drawBluetooth();
    for (const el of panel.querySelectorAll('[data-mix-t]')) el.textContent = tr(el.dataset.mixT);
    $('mixer-close').setAttribute('aria-label',tr('close'));
    paintVolume();
    parts.forEach(renderRoute); drawMidi(); drawPair();drawProfiles();updatePitchTools();
  }
  $('global-volume').oninput = $('volume').oninput = event => {
    volume = Number(event.currentTarget.value) / 100;
    engine.setVolume(volume);
    paintVolume();
    persist();
  };
  $('mixer-open').onclick = () => { render(); $('mixer').showModal();drawStats(); };
  $('mixer-close').onclick = () => $('mixer').close();
  function openPairing() {
    if(!$('mixer').open)$('mixer-open').click();
    $('pairing').open=true;$('pairing').scrollIntoView({block:'start'});
  }
  qrView=mountPairingPanel($('peer-qr-tools'),{language:getLanguage || (()=>'en'),onOpen:openPairing,
    onTooLarge:()=>useBackup(automatic,'too-large'),
    onReply:()=>pairing('join'),
    async onRead(code,{automatic:scanned,ticket,internet}) {
      if(busyPair)return;
      if(ticket || internet) {
        // An untrusted embedding page must not silently initiate a connection.
        if(!scanned && window!==window.top) {
          try {if(window.top.location.origin!==location.origin)return;}catch{return;}
        }
        if(peer.run) {
          if(!automatic) {quickStatus='occupied';drawPair();}
          return;
        }
        // A fresh link or an explicit in-app scan is the join action. Never
        // let an incoming invitation take over an existing MIDI session.
        $('peer-backup').open=false;
        if(internet)await pairing('internet',internet);
        else await pairing('join',ticket,code);
        return;
      }
      $('peer-backup').open=true;
      // Scanning a reply must complete the original receiver, never replace it.
      const role=code.split('.')[1];
      $('peer-paste').value=code;
      if(role==='A') {
        if(peer.run?.role!=='receiver' || peer.state!=='waiting'){
          pairMessage='peerReplyWindow';drawPair();$('peer-manual').open=true;return;
        }
        await pairing('accept');
      }else if(scanned && !peer.run)await pairing('join');
      else {qrView.setInvite(true);pairMessage='peerInviteReady';drawPair();}
    }});
  function inputEvent(event) {
    if (event.velocity > 0) {
      lastNote = event;
      $('midi-note').textContent = tr('lastKey') + ' ' + event.note + ' · ' + tr('channel') + ' ' + event.channel;
    }
  }
  daw=mountDawPairing($('daw-pairing'),{midi:engine.midi,parts,language:getLanguage || (()=>'en'),connectMidi,
    bluetooth:()=>({name:bleName,writable:bleWritable,busy:bleBusy,supported:!!navigator.bluetooth,failed:bleState==='failed'}),
    routeParts(chosen,output) {
      const proposed={...engine.routes};
      for(const part of chosen)proposed[part]={...proposed[part],output,mode:proposed[part].mode==='internal'?'both':proposed[part].mode};
      const issue=validateRoutes(proposed);
      if(issue)return tr(issue);
      // Release stored voices and preserve each selected part's existing channel and tuning.
      pitchCheck.stop();
      for(const part of chosen)engine.setRoute(part,proposed[part]);
      render();persist();onChange();return '';
    }});
  const openDaw=()=>{
    if(location.hash!=='#daw-pairing')return;
    if(!$('mixer').open)$('mixer-open').click();
    $('daw-pairing').open=true;$('daw-pairing').scrollIntoView({block:'start'});
  };
  window.addEventListener('hashchange',openDaw);openDaw();
  const openPairLink=()=>{
    if(location.hash==='#pairing'){openPairing();return;}
    if(!location.hash.startsWith('#pair=') && !location.hash.startsWith('#internet='))return;
    const incoming=location.href;
    // Keep the offer out of subsequent navigation/history while retaining the
    // live receiver in this window. A reload cannot restore a WebRTC session.
    try {history.replaceState(history.state,'',location.pathname+location.search+'#pairing');}catch {}
    openPairing();void qrView.read(incoming);
  };
  window.addEventListener('hashchange',openPairLink);openPairLink();
  render();
  return {render,renderTrackpadOutput,portsChanged,inputEvent,closeReceiver,refreshProfiles,scores,silenceReceiver,stopPitchCheck:()=>pitchCheck.stop(),
    profileFor(route) {
      if(route.mode==='internal' || !ports.outputs.some(port=>port.id===route.output))return null;
      return selectInstrumentProfile(route.output===PEER_ID?peerProfile:receiverSnapshot(route.output),route.channel);
    },
    get peerProfile() { return peerProfile; }, get receiverOutput() { return receiver.id; },
    setRouteMode(part, mode) { changeRoute(part,{mode}); },
    get routes() { return engine.routes; }, get volume() { return volume; }};
}
