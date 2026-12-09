import {mountDawPairing} from './daw-pairing.js';
import {BluetoothMidi,BLE_ID} from './bluetooth-midi.mjs';
// SPDX-License-Identifier: AGPL-3.0-or-later
import {mountPitchCheck} from '../shared/pitch-check.js';
import {defaultMembers,parseMembers,validateRoutes} from './tuned-midi.js';
import {DEFAULT_CHANNELS} from './music.js';
import {MidiPeer} from './peer.js';
import {MidiReceiver} from './receiver.js';
import {mountPairingPanel} from './pairing-panel.js';
import {readPairingCode} from './pairing-qr.js';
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
  const receiver = new MidiReceiver(id => engine.midi.access?.outputs.get(id));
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
    try { localStorage.setItem(STORE, JSON.stringify({volume, routes:engine.routes, input:preferredInput, receiver:preferredReceiver,receiverFamily})); }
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
  panel.innerHTML = `<p class="pair-help" data-mix-t="pairHelp"></p>
    <label class="pair-field"><span data-mix-t="receiverOutput"></span><select class="pair-select" id="receiver-output"></select></label>
    <label class="pair-field"><span id="receiver-profile-label"></span><select class="pair-select" id="receiver-profile"></select></label>
    <p class="pair-help" id="receiver-profile-help"></p>
    <p class="pair-help" data-mix-t="receiverTip"></p>
    <div class="pair-actions"><button type="button" class="outline" id="peer-offer" data-mix-t="makeOffer"></button></div>
    <div id="peer-qr-tools"></div>
    <details id="peer-manual" class="pair-manual"><summary></summary>
    <label class="pair-field"><span data-mix-t="incoming"></span><textarea id="peer-paste" class="pair-code" spellcheck="false" autocapitalize="off" maxlength="23100"></textarea></label>
    <div class="pair-actions"><button type="button" class="outline" id="peer-join" data-mix-t="join"></button><button type="button" class="outline" id="peer-accept" data-mix-t="accept"></button></div>
    <label class="pair-field"><span data-mix-t="outgoing"></span><textarea id="peer-code" class="pair-code" readonly spellcheck="false"></textarea></label>
    <div class="pair-actions"><button type="button" class="outline" id="peer-copy" data-mix-t="copyCode"></button></div></details>
    <div class="pair-actions"><button type="button" class="outline" id="peer-close" data-mix-t="endPair"></button></div>
    <p class="pair-help" role="status" id="peer-status"></p>`;

  const sendToPeer = bytes => {
    if (!peer.send(bytes)) throw new Error('peer-closed');
  };
  const peer = new MidiPeer({
    onState(state) {
      if(state==='closed' || state==='failed')$('peer-code').value='';
      pairMessage = ({gathering:'peerWait',connecting:'peerWait',waiting:'waitPeer',failed:'peerError',closed:'peerClosed'})[state] || '';
      drawPair();
    },
    onOpen(role) {
      if (role === 'sender') engine.setPeerOutput(sendToPeer);
      else refreshProfiles();
      pairMessage = role === 'sender' ? 'peerReady' : 'receiverReady';
      drawPair(); onSignal(pairMessage);
    },
    onBytes(bytes) {
      if (receiver.receive(bytes)) return;
      if (!receiver.id || !engine.midi.access?.outputs.get(receiver.id) ||
          engine.midi.access.outputs.get(receiver.id).state === 'disconnected') {
        closeReceiver(); pairMessage = 'peerSelect'; drawPair();
      }
    },
    onProfile(profile) { peerProfile=profile;onProfileChange(profile); },
    onClose() {
      receiver.silence();engine.setPeerOutput(null);
      peerProfile=null;onProfileChange(null);
    },
  });

  function receiverSnapshot(output) {
    if (!output || !ports.outputs.some(port=>port.id===output)) return null;
    return output===receiver.id && receiverFamily?manualInstrumentProfile(receiverFamily):getReceiverProfile(output);
  }
  function drawProfiles() {
    const lang=document.documentElement.dataset.desktopLanguage || getLanguage?.() || 'en';
    const index=lang==='tr'?1:lang==='de'?2:0;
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
    peer.setProfile(receiver.id ? receiverSnapshot(receiver.id) : null);
  }
  $('receiver-profile').onchange=()=>{
    receiverFamily=$('receiver-profile').value;
    persist();refreshProfiles();onProfileChange(peerProfile);
  };


  function drawPair() {
    $('peer-status').textContent = pairMessage ? tr(pairMessage) : '';
    $('peer-offer').disabled = busyPair;
    $('peer-join').disabled = busyPair;
    $('peer-accept').disabled = busyPair || peer.run?.role !== 'receiver' || peer.state !== 'waiting';
    $('peer-copy').disabled = !$('peer-code').value;
    $('peer-close').disabled = !peer.run && !busyPair;
    qrView?.update({code:$('peer-code').value,busy:busyPair,state:peer.state});
  }

  function closeReceiver() {
    ++operation;
    busyPair = false;
    receiver.silence();
    engine.setPeerOutput(null);
    peer.close();
    $('peer-code').value = ''; $('peer-paste').value = '';
    qrView?.setInvite(false);qrView?.stopCamera();
    drawPair();
  }

  async function pairing(action) {
    if (busyPair) return;
    if (action === 'offer' && (!receiver.id || !ports.outputs.some(p=>p.id===receiver.id && p.id!==PEER_ID && p.id!==BLE_ID))) {
      pairMessage = 'peerSelect'; drawPair(); return;
    }
    const current = ++operation;
    busyPair = true; pairMessage = 'peerWait'; drawPair();
    try {
      const pasted = action==='offer' ? '' : await readPairingCode($('peer-paste').value);
      if(current!==operation)return;
      let code;
      if (action === 'offer') code = await peer.makeOffer();
      else if (action === 'join') code = await peer.answer(pasted);
      else await peer.accept(pasted);
      if (current !== operation) return;
      if (code) $('peer-code').value = code;
      $('peer-paste').value = '';
      qrView?.setInvite(false);
    } catch (error) {
      if (current !== operation) return;
      pairMessage = error.message === 'unsupported' ? 'peerUnsupported' :
        ['wrong-role','invalid-code'].includes(error.message) ? 'peerBadCode' : 'peerError';
    } finally {
      if (current === operation) { busyPair = false; drawPair(); }
    }
  }

  $('peer-offer').onclick = () => pairing('offer');
  $('peer-join').onclick = () => pairing('join');
  $('peer-accept').onclick = () => pairing('accept');
  $('peer-close').onclick = closeReceiver;
  $('peer-copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText($('peer-code').value);
      onSignal('copied'); $('peer-status').textContent = tr('copied');
    } catch {
      $('peer-manual').open=true;
      $('peer-code').focus(); $('peer-code').select();
      $('peer-status').textContent = tr('copyManual');
    }
  };
  $('receiver-output').onchange = () => {
    const selected = $('receiver-output').value;
    receiverFamily='';
    bleReceiver.select(selected===BLE_ID?'':selected); receiver.select(selected); preferredReceiver = selected; persist();refreshProfiles();drawProfiles();onProfileChange(peerProfile);
    if (!selected && peer.run?.role === 'receiver') closeReceiver();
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
  $('midi-connect').onclick=$('trackpad-connect').onclick=connectMidi;

  function portsChanged(list) {
    ports = list;
    receiver.refresh(); bleReceiver.refresh();
    if (receiver.id && !ports.outputs.some(p => p.id === receiver.id)) {
      receiver.select(''); bleReceiver.select('');
      if (peer.run?.role === 'receiver') { closeReceiver(); pairMessage = 'peerSelect'; }
    }
    if (!receiver.id && preferredReceiver && ports.outputs.some(p => p.id === preferredReceiver && p.id !== PEER_ID && p.id !== BLE_ID)) {
      receiver.select(preferredReceiver); bleReceiver.select(preferredReceiver===BLE_ID?'':preferredReceiver);
    }
    if (preferredInput && engine.midi.selectedInput !== preferredInput &&
        restoringInput !== preferredInput && ports.inputs.some(p=>p.id===preferredInput)) selectInput(preferredInput,true);
    refreshProfiles();drawProfiles();
    drawMidi(); drawPair(); parts.forEach(renderRoute);updatePitchTools();
  }

  function render() {
    drawBluetooth();
    for (const el of panel.querySelectorAll('[data-mix-t]')) el.textContent = tr(el.dataset.mixT);
    $('mixer-close').setAttribute('aria-label',tr('close'));
    $('volume').value = String(Math.round(volume*100));
    $('vol-value').textContent = $('volume').value + '%';
    parts.forEach(renderRoute); drawMidi(); drawPair();drawProfiles();updatePitchTools();
  }
  $('volume').oninput = () => {
    volume = Number($('volume').value) / 100;
    engine.setVolume(volume); $('vol-value').textContent = Math.round(volume * 100) + '%';
    persist(); onChange();
  };
  $('mixer-open').onclick = () => { render(); $('mixer').showModal(); };
  $('mixer-close').onclick = () => $('mixer').close();
  function openPairing() {
    if(!$('mixer').open)$('mixer-open').click();
    $('pairing').open=true;$('pairing').scrollIntoView({block:'start'});
  }
  qrView=mountPairingPanel($('peer-qr-tools'),{language:getLanguage || (()=>'en'),onOpen:openPairing,
    onReply:()=>pairing('join'),
    async onRead(code,{automatic}) {
      if(busyPair)return;
      // Scanning a reply must complete the original receiver, never replace it.
      const role=code.split('.')[1];
      $('peer-paste').value=code;
      if(role==='A') {
        if(peer.run?.role!=='receiver' || peer.state!=='waiting'){
          pairMessage='peerReplyWindow';drawPair();$('peer-manual').open=true;return;
        }
        await pairing('accept');
      }else if(automatic && !peer.run)await pairing('join');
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
    if(!location.hash.startsWith('#pair='))return;
    const incoming=location.href;
    // Keep the offer out of subsequent navigation/history while retaining the
    // live receiver in this window. A reload cannot restore a WebRTC session.
    try {history.replaceState(history.state,'',location.pathname+location.search+'#pairing');}catch {}
    openPairing();void qrView.read(incoming);
  };
  window.addEventListener('hashchange',openPairLink);openPairLink();
  render();
  return {render,renderTrackpadOutput,portsChanged,inputEvent,closeReceiver,refreshProfiles,stopPitchCheck:()=>pitchCheck.stop(),
    profileFor(route) {
      if(route.mode==='internal' || !ports.outputs.some(port=>port.id===route.output))return null;
      return selectInstrumentProfile(route.output===PEER_ID?peerProfile:receiverSnapshot(route.output),route.channel);
    },
    get peerProfile() { return peerProfile; }, get receiverOutput() { return receiver.id; },
    setRouteMode(part, mode) { changeRoute(part,{mode}); },
    get routes() { return engine.routes; }, get volume() { return volume; }};
}
