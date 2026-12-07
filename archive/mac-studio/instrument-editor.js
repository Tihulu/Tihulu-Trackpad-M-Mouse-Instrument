// SPDX-License-Identifier: AGPL-3.0-or-later
import {assignedDrums,chordAt,DRUM_NOTES,instrumentSettings,isString,responses,tunings} from './instrument-modes.js';

const modeNames={chords:['Chord pads','Akor pedleri'],guitar:['Guitar','Gitar'],strings:['Fretless strings','Perdesiz teller'],piano:['Scale keyboard','Dizi klavyesi']};
export function mountInstrumentEditor({settings,source,hardwareMode,lang,change}) {
  const host=document.querySelector('#panel-performance'),modes=host.querySelector('.mode-switch');
  const block=document.createElement('details');block.id='instrument-options';
  const heading=document.createElement('summary'),body=document.createElement('div');
  body.className='field-grid';block.append(heading,body);host.append(block);
  const buttons=new Map(), slots={chords:0,drums:0};
  for(const id of Object.keys(modeNames)){
    const b=document.createElement('button');b.type='button';b.dataset.mode=id;b.setAttribute('aria-pressed','false');
    modes.append(b);buttons.set(id,b);
  }
  function render(){
    const tr=(en,other)=>lang()==='tr'?other:en;
    const cfg=settings()[source()],prefs={...instrumentSettings(cfg),...cfg};
    for(const [id,b] of buttons)b.textContent=tr(...modeNames[id]);
    heading.textContent=tr('Instrument settings','Enstrüman ayarları');
    body.replaceChildren();
    function field(id,title,el) {
      const label=document.createElement('label'),name=document.createElement('span');el.id='inst-'+id;name.textContent=title;
      label.append(name,el);body.append(label);return el;
    }
    function menu(id,title,rows,current=prefs[id],update=v=>change({[id]:v})) {
      const s=field(id,title,document.createElement('select'));
      s.replaceChildren(...rows.map(([k,en,turkish])=>new Option(tr(en,turkish??en),String(k))));
      s.value=String(current);s.onchange=()=>update(s.value);return s;
    }
    function number(id,title,min,max,step=1) {
      const el=field(id,title,document.createElement('input'));el.type='number';el.min=min;el.max=max;el.step=step;el.value=prefs[id];
      el.onchange=()=>{if(el.reportValidity()&&Number.isFinite(el.valueAsNumber))change({[id]:el.valueAsNumber});};
    }
    function toggle(id,title){
      const el=field(id,title,document.createElement('input'));el.type='checkbox';el.checked=Boolean(prefs[id]);el.onchange=()=>change({[id]:el.checked});
    }
    function text(id,title,initial,save) {
      const el=field(id,title,document.createElement('input'));el.type='text';el.maxLength=700;el.value=initial;el.oninput=()=>el.setCustomValidity('');
      el.onchange=()=>{if(!save(el.value.trim())){el.setCustomValidity(tr('Check the values and range.','Değerleri ve aralığı kontrol et.'));el.reportValidity();}};
    }
    const csv=s=>s?s.split(/[\s,]+/).map(Number):[];
    if(source()==='mouse')menu('orientation',tr('Mouse orientation','Fare yönü'),[['horizontal','Horizontal','Yatay'],['vertical','Vertical','Dikey']]);
    number('maxContacts',tr('Simultaneous contacts (1 = mono)','Eşzamanlı temas (1 = mono)'),1,24);
    menu('surfaceChannel',tr('MIDI note channel','MIDI nota kanalı'),[[0,'Follow output and tuning','Çıkış ve akordu izle'],...Array.from({length:16},(_,i)=>[i+1,tr('Fixed channel ','Sabit kanal ')+(i+1)])],prefs.surfaceChannel,v=>change({surfaceChannel:Number(v)}));
    if(prefs.surfaceChannel)toggle('separateSustain',tr('Independent DAW pedal on this fixed channel','Bu sabit kanala özel DAW pedalı'));
    menu('trigger',tr('Play on','Ses tetikleyici'),[['touch','Contact','Temas'],['click','Physical click','Fiziksel tıklama'],['size','Contact-size threshold','Temas boyutu eşiği'],['pressure','Measured pressure threshold','Ölçülen basınç eşiği']]);
    if(['size','pressure'].includes(prefs.trigger))number('threshold',tr('Trigger threshold (0–1)','Tetikleme eşiği (0–1)'),0,1,.01);
    menu('velocityMode',tr('Attack velocity','Vuruş şiddeti'),[['auto','Available dynamics','Mevcut dinamik veri'],['fixed','Fixed','Sabit'],['size','Contact size','Temas boyutu'],['pressure','Measured pressure','Ölçülen basınç']]);
    number('fixedVelocity',tr('Fixed / fallback velocity','Sabit / yedek şiddet'),1,127);
    toggle('sizeSustain',tr('Sustain from contact size','Temas boyutuyla sustain'));
    if(prefs.sizeSustain)number('sustainThreshold',tr('Sustain threshold','Sustain eşiği'),0,1,.01);
    if(hardwareMode){
      menu('surfaceRoute',tr('Surface output','Yüzey çıkışı'),[['sound','Selected sound / MIDI output','Seçilen ses / MIDI çıkışı'],['motor','Force Touch motor only','Yalnızca Force Touch motoru'],['both','Sound / MIDI and motor','Ses / MIDI ve motor']]);
      if(prefs.surfaceRoute!=='sound')number('motorGain',tr('Motor level (0–1)','Motor seviyesi (0–1)'),0,1,.01);
    }
    if(['fretted','fretless','piano'].includes(prefs.mode)){
      number('span',tr('Pitch span (semitones)','Ses aralığı (yarım ses)'),1,96);
      if(prefs.mode==='fretted')number('zoneWidth',tr('Fret width (×)','Perde genişliği (×)'),.45,2.5,.05);
    }
    if(isString(prefs.mode)){
      menu('tuning',tr('String tuning','Tel düzeni'),[['standard','Guitar · standard','Gitar · standart'],['dropD','Drop D'],['openG','Open G','Açık Sol'],['bass','Bass','Bas']],prefs.tuning,v=>change({tuning:v,openNotes:null}));
      number('frets',tr('String span (semitones)','Tel aralığı (yarım ses)'),4,24);
      text('openNotes',tr('Open notes, top to bottom (3–8 MIDI notes)','Boş teller, üstten alta (3–8 MIDI notası)'),(prefs.openNotes??tunings[prefs.tuning]).join(', '),s=>{
        const openNotes=csv(s);if(s && !instrumentSettings({...prefs,openNotes}).openNotes)return false;change({openNotes:s?openNotes:null});return true;
      });
      if(prefs.mode==='guitar'){
        menu('division',tr('Frets per octave','Oktav başına perde'),[12,24,53].map(n=>[n,n+'-EDO']),prefs.division,v=>change({division:Number(v),fretCents:null}));
        text('fretCents',tr('Custom fret cents (start at 0)','Özel perde sentleri (0 ile başlar)'),prefs.fretCents?.join(', ')??'',s=>{
          const fretCents=csv(s);if(s&&!instrumentSettings({...prefs,fretCents}).fretCents)return false;change({fretCents:s?fretCents:null});return true;
        });
      }
      toggle('stringBend',tr('Bend from initial Y','Başlangıç Y konumuna göre bend'));
      if(prefs.stringBend){
        toggle('stringGlide',tr('Change strings across boundary','Sınırı aşınca tel değiştir'));
        const selected=Object.entries(responses).find(([,r])=>r.every((v,i)=>v===[prefs.bendRange,prefs.bendTravel,prefs.bendDead,prefs.glideMargin][i]))?.[0]??'custom';
        menu('response',tr('Bend response','Bend tepkisi'),[['standard','Standard','Standart'],['sensitive','Sensitive','Hassas'],['controlled','Controlled','Kontrollü'],['custom','Custom','Özel']],selected,id=>{if(responses[id]){const [bendRange,bendTravel,bendDead,glideMargin]=responses[id];change({bendRange,bendTravel,bendDead,glideMargin});}});
        number('bendRange',tr('Maximum bend (semitones)','En yüksek bend (yarım ses)'),.5,12,.5);
        number('bendTravel',tr('Full bend travel (string spacings)','Tam bend mesafesi (tel aralığı)'),.25,2,.05);
        number('bendDead',tr('Bend dead zone','Bend ölü bölgesi'),0,.2,.01);
        number('glideMargin',tr('String crossing margin','Tel geçiş payı'),0,.45,.01);
      }
    }
    if(prefs.mode==='drums')menu('padLayout',tr('Pad layout','Ped düzeni'),['grid8','grid12','grid16','strip8','strip12','strip16'].map(id=>[id,(id.startsWith('grid')?tr('Grid','Izgara'):tr('Strip','Şerit'))+' · '+id.match(/\d+/)[0]]));
    if(['drums','chords'].includes(prefs.mode)){
      const drums=prefs.mode==='drums',bank=drums?assignedDrums(prefs):Array.from({length:8},(_,i)=>chordAt(prefs,i));
      const index=slots[prefs.mode]=Math.min(slots[prefs.mode],bank.length-1),pad=bank[index];
      menu('selectedPad',tr('Edit pad','Ped düzenle'),bank.map((_,i)=>[i,String(i+1)]),index,v=>{slots[prefs.mode]=Number(v);render();});
      const update=patch=>{const field=drums?'drumSlots':'chordSlots',copy=[...prefs[field]];copy[index]=patch?{...pad,...patch}:null;change({[field]:copy});return true;};
      text('padName',tr('Pad name','Ped adı'),pad.name,s=>update({name:s.slice(0,32)}));
      if(drums){
        menu('drumVoice',tr('Built-in voice','Dahili ses'),Object.keys(DRUM_NOTES).map(v=>[v,v]),pad.voice,v=>update({voice:v}));
        text('drumNote',tr('MIDI note (0–127)','MIDI notası (0–127)'),String(pad.note),s=>s!==''&&Number.isInteger(+s)&&+s>=0&&+s<=127&&update({note:+s}));
      } else text('chordNotes',tr('Chord notes (MIDI, decimals retain cents)','Akor notaları (MIDI, ondalıklar sentleri korur)'),pad.notes.join(', '),s=>{
        const notes=csv(s);return notes.length>0 && notes.length<=8 && notes.every(v=>Number.isFinite(v)&&v>=0&&v<=127) && update({notes});
      });
      const reset=document.createElement('button');reset.type='button';reset.className='secondary';reset.textContent=tr('Restore this pad','Bu pedi sıfırla');reset.onclick=()=>update(null);body.append(reset);
    }
  }
  return {render};
}
