// SPDX-License-Identifier: AGPL-3.0-or-later
const STORE = 'tihulu.gamepad.rumble.v1';
// Positive drum and bass hits start at 20% of the chosen intensity and rise to 100%.
const MIN_HIT_LEVEL = .20;
export function settings(raw = {}) {
  const ch = (value, fallback) => Number.isInteger(value) && value >= 1 && value <= 16 ? value : fallback;
  return { enabled:raw.enabled === true, shared:raw.shared === true,
    slots:[0,1,2,3].map(i => raw.slots ? raw.slots[i] === true : i === 0),
    gain:Number.isFinite(raw.gain) ? Math.min(1,Math.max(0,raw.gain)) : .8,
    listen:raw.listen === true, drum:ch(raw.drum,10), bass:ch(raw.bass,2) };
}

export function effect(part, note, velocity, gain) {
  if (!['drum','bass'].includes(part) || !Number.isFinite(velocity) || velocity <= 0 || !Number.isFinite(gain) || gain <= 0) return null;
  const intensity = Math.min(1,gain);
  const normalizedVelocity = Math.min(127,velocity) / 127;
  const level = intensity * (MIN_HIT_LEVEL + (1 - MIN_HIT_LEVEL) * normalizedVelocity);
  // The upper half of the slider adds the second motor and a longer impact.
  const boost = Math.max(0,(intensity - .5) * 2);
  const deep = part === 'bass' || [35,36,41,43,45].includes(note);
  const duration = part === 'bass' ? 100 : deep ? 76 : 42;
  return { duration:Math.round(duration * (1 + .4 * boost)),
    strongMagnitude:level * (deep ? 1 : .24 + .36 * boost),
    weakMagnitude:level * (deep ? .28 + .32 * boost : 1) };
}

// A browser may return a sparse array or expose devices only in the live window.
// Match the physical index and identity that the input layer actually assigned to this player.
export function findRumblePad(state, windows) {
  if (!state) return null;
  let connected=null;
  for (const win of windows) {
    try {
      const pads=Array.from(win?.navigator?.getGamepads?.() || []);
      const pad=pads.find((item,offset)=>item && item.connected!==false &&
        (Number.isInteger(item.index)?item.index:offset)===state.index && String(item.id || '')===state.id);
      if (pad) {
        connected=pad;
        if (actuators(pad).length) return pad;
      }
    } catch { /* Another same-origin window may still expose this controller. */ }
  }
  return connected;
}
function actuators(pad) {
  return [...new Set([pad.vibrationActuator,...Array.from(pad.hapticActuators || [])])]
    .filter(motor=>typeof motor?.playEffect==='function' || typeof motor?.pulse==='function');
}
function methods(motor) {
  const names=[];
  if (typeof motor.playEffect==='function') {
    const supported=motor.effects;
    if (supported==null) names.push(...(motor.type==='trigger-rumble'?['trigger-rumble']:['dual-rumble','trigger-rumble']));
    else for (const type of ['dual-rumble','trigger-rumble']) if (Array.from(supported).includes(type)) names.push(type);
  }
  if (typeof motor.pulse==='function') names.push('pulse');
  return names;
}
export class ControllerRumble {
  constructor(getPad, config = {}, timers = globalThis, onStatus = () => {}) {
    this.getPad=getPad; this.config=settings(config); this.timers=timers;
    this.onStatus=onStatus; this.requests=new Map();
    this.pending=new Map(); this.motors=new Map(); this.timer=null;
  }
  update(raw) { this.stop(); this.config=settings(raw); }
  disconnect(slot) {
    this.pending.delete(slot);
    this.requests.delete(slot);
    const motor = this.motors.get(slot);
    this.motors.delete(slot);
    try { Promise.resolve(motor?.reset ? motor.reset() : motor?.pulse?.(0,0)).catch(()=>{}); } catch { /* detached */ }
  }
  stop() {
    this.timers.clearTimeout(this.timer); this.timer=null; this.pending.clear(); this.requests.clear();
    for (const actuator of this.motors.values()) {
      try { Promise.resolve(actuator.reset ? actuator.reset() : actuator.pulse?.(0,0)).catch(()=>{}); } catch { /* detached */ }
    }
    this.motors.clear();
  }
  hit(part,note,velocity,slot) {
    if (!this.config.enabled) return;
    const pulse=effect(part,note,velocity,this.config.gain);
    if (!pulse) return;
    // External MIDI has no physical source and always uses the selected recipients.
    const targets=this.config.shared || slot == null ? this.config.slots : [0,1,2,3].map(i=>i===slot);
    targets.forEach((on,i)=>{
      if (!on) return;
      const previous=this.pending.get(i);
      this.pending.set(i,previous ? {
        duration:Math.max(pulse.duration,previous.duration),
        strongMagnitude:Math.max(pulse.strongMagnitude,previous.strongMagnitude),
        weakMagnitude:Math.max(pulse.weakMagnitude,previous.weakMagnitude)
      } : pulse);
    });
    if (this.timer === null && this.pending.size) this.timer=this.timers.setTimeout(()=>this.flush(),6);
  }
  async play(slot,pulse,manual=false) {
    // Enter the first hardware call synchronously so a Test click carries its user activation.
    if (!manual && this.requests.get(slot)?.testUntil>Date.now()) return 'preempted';
    const request={testUntil:manual?Date.now()+pulse.duration:0}; this.requests.set(slot,request);
    const report=status=>{
      if (this.requests.get(slot)===request && (manual || !['sent','submitted','preempted'].includes(status))) this.onStatus(slot,status);
      return status;
    };
    let failure='unsupported';
    try {
      const pad=this.getPad(slot);
      if (!pad || pad.connected===false) return report('disconnected');
      for (const motor of actuators(pad)) {
        for (const type of methods(motor)) {
          if (this.requests.get(slot)!==request) return 'preempted';
          this.motors.set(slot,motor);
          try {
            let result;
            if (type==='pulse') result=await motor.pulse(Math.max(pulse.strongMagnitude,pulse.weakMagnitude),pulse.duration);
            else {
              const params=type==='trigger-rumble' ? {...pulse,leftTrigger:pulse.strongMagnitude,rightTrigger:pulse.weakMagnitude} : pulse;
              result=await motor.playEffect(type,params);
            }
            if (result==='preempted') return report('preempted');
            if (result==='complete' || result===true) return report('sent');
            if (result==null) return report('submitted');
            if (result!=='not-supported') failure='failed';
          } catch (error) {
            if (error?.name==='NotAllowedError' || error?.name==='SecurityError') return report('blocked');
            if (error?.name!=='NotSupportedError') failure='failed';
          }
        }
      }
    } catch { failure='failed'; }
    return report(failure);
  }
  testSelected() {
    this.timers.clearTimeout(this.timer); this.timer=null;
    const tests=[];
    this.config.slots.forEach((on,slot)=>{
      if (!on) return;
      this.pending.delete(slot);
      const strength=this.config.gain;
      if (!strength) {this.onStatus(slot,'silent');return;}
      this.onStatus(slot,'testing');
      tests.push(this.play(slot,{duration:550,strongMagnitude:strength,weakMagnitude:strength},true));
    });
    this.flush();
    return Promise.all(tests);
  }
  flush() {
    this.timer=null;
    for (const [slot,pulse] of this.pending) void this.play(slot,pulse);
    this.pending.clear();
  }
  receive(bytes) {
    if (!this.config.enabled || !this.config.listen || bytes.length!==3) return false;
    const [status,note,velocity]=bytes, kind=status & 240, channel=(status & 15)+1;
    const part=channel===this.config.drum ? 'drum' : channel===this.config.bass ? 'bass' : '';
    if (!part || ![0x90,0x80].includes(kind)) return false;
    if (kind===0x90 && velocity>0) this.hit(part,note,velocity,null);
    return true; // terminal return route, including note-offs; do not re-sequence or echo
  }
}
export function attachRumble(getPad) {
  let saved; try { saved=JSON.parse(localStorage.getItem(STORE)) || {}; } catch {}
  const statuses=new Map();
  let language='en';
  const engine=new ControllerRumble(getPad,saved,globalThis,(slot,status)=>{
    if (statuses.get(slot)===status) return;
    statuses.set(slot,status); statusText();
  });
  const panel=document.querySelector('#rumble');
  const words={
    en:['Controller vibration','Drum & bass vibration','Share local hits with selected controllers','Intensity','Receive drum and bass from MIDI In','Drum channel','Bass channel','Return MIDI always uses the selected controllers. Choose the input in Routing.','Test selected controllers'],
    tr:['Kol titreşimi','Davul ve bas titreşimi','Vuruşları seçili kollara paylaş','Şiddet','MIDI In üzerinden davul ve bas al','Davul kanalı','Bas kanalı','Dönüş MIDI’si seçili kolları kullanır. Girişi Yönlendirme bölümünden seç.','Seçili kolları dene'],
    de:['Controller-Vibration','Schlagzeug und Bass vibrieren','Lokale Schläge mit ausgewählten Controllern teilen','Stärke','Schlagzeug und Bass vom MIDI-Eingang empfangen','Schlagzeugkanal','Basskanal','MIDI-Rückwege verwenden die ausgewählten Controller. Eingang im Routing wählen.','Ausgewählte Controller testen']
  };
  const fxWords = {
    en:['Receive drum and bass from the DAW track','Start the studio and route MIDI to this plug-in on the selected channels. Track input drives only the selected motors.'],
    tr:['Davulu ve bası DAW kanalından al','Stüdyoyu başlat ve MIDI’yi seçilen kanallardan eklentiye gönder. Kanal girişi yalnızca seçili motorları çalıştırır.'],
    de:['Schlagzeug und Bass von der DAW-Spur empfangen','Studio starten und MIDI auf den gewählten Kanälen zum Plug-in routen. Der Spureingang steuert nur die ausgewählten Motoren.']
  };
  const messages={
    en:{none:'Select at least one player.',testing:'Testing…',submitted:'Vibration command sent. The browser returned no confirmation.',sent:'Browser accepted the vibration command.',preempted:'The browser interrupted the test. Try again.',silent:'Intensity is zero. Raise it and test again.',disconnected:'No controller available. Press a button on the controller, then test again.',unsupported:'Controller detected. No supported vibration output is available. Try a USB connection or another browser.',blocked:'The browser blocked vibration. Focus the studio and test again.',failed:'The vibration command failed. Reconnect the controller and test again.'},
    tr:{none:'En az bir oyuncu seç.',testing:'Deneniyor…',submitted:'Titreşim komutu gönderildi. Tarayıcı sonuç bildirmedi.',sent:'Tarayıcı titreşim komutunu kabul etti.',preempted:'Tarayıcı testi yarıda kesti. Yeniden dene.',silent:'Şiddet sıfır. Yükseltip yeniden dene.',disconnected:'Kol algılanmadı. Koldaki bir tuşa basıp yeniden dene.',unsupported:'Kol algılandı. Tarayıcı bu kol için titreşim çıkışı sunmuyor. USB bağlantısını veya başka bir tarayıcıyı dene.',blocked:'Tarayıcı titreşimi engelledi. Stüdyo penceresine dönüp yeniden dene.',failed:'Titreşim komutu başarısız oldu. Kolu yeniden bağlayıp dene.'},
    de:{none:'Wähle mindestens einen Spieler.',testing:'Test läuft…',submitted:'Vibrationsbefehl gesendet. Der Browser hat kein Ergebnis gemeldet.',sent:'Der Browser hat den Vibrationsbefehl angenommen.',preempted:'Der Browser hat den Test unterbrochen. Versuche es erneut.',silent:'Die Stärke ist null. Erhöhe sie und teste erneut.',disconnected:'Kein Controller verfügbar. Drücke eine Controller-Taste und teste erneut.',unsupported:'Controller erkannt. Keine unterstützte Vibrationsausgabe verfügbar. Probiere USB oder einen anderen Browser.',blocked:'Der Browser hat die Vibration blockiert. Aktiviere das Studiofenster und teste erneut.',failed:'Der Vibrationsbefehl ist fehlgeschlagen. Verbinde den Controller erneut.'}
  };
  const output=panel.querySelector('#rumble-result');
  function statusText() {
    const labels=messages[language] || messages.en;
    output.textContent=[...statuses].sort(([a],[b])=>a-b).map(([slot,code])=>
      (slot<0?'':'P'+(slot+1)+' · ')+labels[code]).join('\n');
  }
  function render(lang) {
    language=lang; statusText();
    const labels=[...(words[lang] || words.en)];
    if (window.TihuluFX?.attachRumbleReturn) [labels[4],labels[7]]=fxWords[lang] || fxWords.en;
    panel.querySelectorAll('[data-word]').forEach(el=>{el.textContent=labels[el.dataset.word];});
    for (const el of panel.querySelectorAll('input')) {
      const field=el.name;
      if(field==='slot')el.checked=engine.config.slots[Number(el.value)];
      else if(el.type==='checkbox')el.checked=engine.config[field];
      else el.value=engine.config[field];
    }
  }
  panel.onchange=event=>{
    const el=event.target, config={...engine.config,slots:[...engine.config.slots]};
    if (el.name==='slot')config.slots[Number(el.value)]=el.checked;
    else if (Object.hasOwn(config,el.name)) config[el.name]=el.type==='checkbox'?el.checked:Number(el.value);
    else return;
    engine.update(config); statuses.clear(); statusText();
    try { localStorage.setItem(STORE,JSON.stringify(engine.config)); } catch {}
  };
  panel.querySelector('button').onclick=()=>{
    statuses.clear();
    if (!engine.config.slots.some(Boolean)) statuses.set(-1,'none');
    statusText(); void engine.testSelected();
  };
  window.addEventListener('pagehide',()=>engine.stop());
  return {engine,render};
}
