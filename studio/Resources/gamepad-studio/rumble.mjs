// SPDX-License-Identifier: AGPL-3.0-or-later
const STORE = 'tihulu.gamepad.rumble.v1';
const MIN_HIT_LEVEL = .20;
export function settings(raw = {}) {
  const ch = (value, fallback) => Number.isInteger(value) && value >= 1 && value <= 16 ? value : fallback;
  return { enabled:raw.enabled === true, shared:raw.shared === true,
    slots:[0,1,2,3].map(i => raw.slots ? raw.slots[i] === true : i === 0),
    gain:Number.isFinite(raw.gain) ? Math.min(1,Math.max(0,raw.gain)) : .8,
    listen:raw.listen === true, drum:ch(raw.drum,10), bass:ch(raw.bass,2) };
}

export function effect(part, note, velocity, gain) {
  if (!['drum','bass'].includes(part) || !Number.isFinite(velocity) || velocity <= 0) return null;
  const normalizedVelocity = Math.min(127,velocity) / 127;
  return motorPulse(part,note,MIN_HIT_LEVEL + (1 - MIN_HIT_LEVEL) * normalizedVelocity,gain);
}

function motorPulse(part,note,velocityLevel,gain) {
  if (!Number.isFinite(gain) || gain <= 0) return null;
  const intensity = Math.min(1,gain);
  const boost = Math.max(0,(intensity - .5) * 2);
  const level = intensity * velocityLevel;
  const deep = part === 'bass' || [35,36,41,43,45].includes(note);
  const duration = part === 'bass' ? 100 : deep ? 76 : 42;
  return { duration:Math.round(duration * (1 + .4 * boost)),
    strongMagnitude:level * (deep ? 1 : .24 + .36 * boost),
    weakMagnitude:level * (deep ? .28 + .32 * boost : 1) };
}

export class ControllerRumble {
  constructor(getPad, config = {}, timers = globalThis) {
    this.getPad=getPad; this.config=settings(config); this.timers=timers;
    this.pending=new Map(); this.motors=new Map(); this.timer=null;
  }
  update(raw) { this.stop(); this.config=settings(raw); }
  disconnect(slot) {
    this.pending.delete(slot);
    const motor = this.motors.get(slot);
    this.motors.delete(slot);
    try { Promise.resolve(motor?.reset?.()).catch(()=>{}); } catch { /* detached */ }
  }
  stop() {
    this.timers.clearTimeout(this.timer); this.timer=null; this.pending.clear();
    for (const actuator of this.motors.values()) {
      try { Promise.resolve(actuator.reset?.()).catch(()=>{}); } catch { /* detached */ }
    }
    this.motors.clear();
  }
  hit(part,note,velocity,slot) {
    this.queue(effect(part,note,velocity,this.config.gain),slot);
  }
  testSelected() {
    this.queue(motorPulse('drum',36,100 / 127,this.config.gain),null);
  }
  queue(pulse,slot) {
    if (!this.config.enabled || !pulse) return;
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
  flush() {
    this.timer=null;
    for (const [slot,pulse] of this.pending) {
      try {
        const pad=this.getPad(slot);
        if (!pad || pad.connected === false) continue;
        const motor=pad.vibrationActuator ?? pad.hapticActuators?.[0];
        if (!motor) continue;
        this.motors.set(slot,motor);
        const result=motor.playEffect ? motor.playEffect('dual-rumble',pulse)
          : motor.pulse?.(Math.max(pulse.strongMagnitude,pulse.weakMagnitude),pulse.duration);
        Promise.resolve(result).catch(()=>{});
      } catch { /* Unsupported controllers keep producing MIDI and audio. */ }
    }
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
  const engine=new ControllerRumble(getPad,saved);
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
  function render(lang) {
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
    engine.update(config);
    try { localStorage.setItem(STORE,JSON.stringify(engine.config)); } catch {}
  };
  panel.querySelector('button').onclick=()=>engine.testSelected();
  window.addEventListener('pagehide',()=>engine.stop());
  return {engine,render};
}
