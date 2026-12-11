// SPDX-License-Identifier: AGPL-3.0-or-later
import {barSteps,denominators,maxNumerator,meterKey,normalizeMeter,validGroups,validSignature} from './meter.822067bf4232ca15c3ae8db55d08f075679520fe.mjs';

const banks=[
  [['Simple & compound','Basit ve bileşik','Einfach und zusammengesetzt'],
    ['4/4','2/4','3/4','2/2','3/8','6/8','9/8:3+3+3','12/8']],
  [['Asymmetric','Aksak','Asymmetrisch'],
    ['5/8','5/8:3+2','7/8','7/8:2+3+2','7/8:3+2+2','9/8','9/8:2+2+3+2','9/8:2+3+2+2','9/8:3+2+2+2','10/8','10/8:2+3+2+3']],
  [['Progressive','Progresif','Progressiv'],
    ['5/4','5/4:2+3','7/4','7/4:4+3','7/4:3+4','9/4','11/8','11/8:3+3+3+2','13/8','15/8','7/16','15/16']],
];
function preset(key){
  const [signature,groups]=key.split(':');
  const value=normalizeMeter(signature);
  if(groups)value.groups=groups.split('+').map(Number);
  return value;
}
const keys=banks.flatMap(([,items])=>items);
const byMeter=new Map(keys.map(key=>[meterKey(preset(key)),key]));

export function mountMeter(host,{value,lang='en',onChange,shared=false}){
  let active=normalizeMeter(value),locked=false;
  host.classList.add('studio-meter');
  const t=(en,tr,de)=>lang==='tr'?tr:lang==='de'?de:en;
  const find=s=>host.querySelector(s);
  function lock(busy){
    locked=busy;
    find('fieldset').disabled=busy;
    find('.meter-lock').hidden=!busy;
  }
  function display(){
    const key=byMeter.get(meterKey(active));
    const custom=find('#meter-preset option[value="custom"]');
    custom.textContent=(key?'':active.numerator+'/'+active.denominator+' · ')+t('Custom…','Özel…','Eigene…');
    find('#meter-preset').value=key||'custom';
    const n=barSteps(active);
    find('.meter-steps').textContent=n+' '+t(n===1?'step':'steps','adım','Schritte');
    const bars=find('.meter-groups');
    bars.replaceChildren(...active.groups.map(size=>{
      const segment=document.createElement('i');
      segment.style.flexGrow=size;
      segment.textContent=size;
      return segment;
    }));
    bars.setAttribute('aria-label',active.groups.join('+'));
    edit(false);fill();
  }
  function fill(){
    find('#meter-numerator').value=active.numerator;
    find('#meter-denominator').value=active.denominator;
    find('#meter-groups').value=active.groups.join('+');
    validate();
  }
  function validate(){
    const numerator=find('#meter-numerator').valueAsNumber;
    const denominator=Number(find('#meter-denominator').value);
    const entry=find('#meter-groups'),text=entry.value.trim();
    const groups=text?text.split('+').map(Number):undefined;
    const valid=validSignature(numerator,denominator);
    const ok=!text||(/^[0-9]+(?:\s*\+\s*[0-9]+)*$/.test(text)&&validGroups(groups,numerator));
    const max=Math.min(maxNumerator,128*denominator/16);
    find('#meter-numerator').max=max;
    entry.placeholder=valid?normalizeMeter({numerator,denominator}).groups.join('+'):'';
    entry.setAttribute('aria-invalid',String(valid&&!ok));
    const message=find('.meter-error');
    message.textContent=!valid?t('Choose a whole number from 1 to '+max+'.','1 ile '+max+' arasında bir tam sayı seç.','Ganze Zahl von 1 bis '+max+' eingeben.'):
      !ok?t('Use positive groups adding up to '+numerator+'.','Pozitif grupların toplamı '+numerator+' olmalı.','Positive Gruppen mit Summe '+numerator+' eingeben.'):'';
    find('.meter-apply').disabled=!valid||!ok;
    return valid&&ok?normalizeMeter({numerator,denominator,groups}):null;
  }
  function apply(next){
    if(!next||locked)return;
    if(meterKey(next)!==meterKey(active)&&onChange(next)!==false)active=next;
    display();
  }
  function edit(open){
    find('.meter-custom').hidden=!open;
    const toggle=find('.meter-edit');
    toggle.setAttribute('aria-expanded',String(open));
    toggle.textContent=open?t('Cancel','Vazgeç','Abbrechen'):t('Edit','Düzenle','Bearbeiten');
    if(open){
      fill();find('#meter-preset').value='custom';
    }else find('#meter-preset').value=byMeter.get(meterKey(active))||'custom';
  }
  function render(){
    host.innerHTML=`<fieldset>
      <legend>${t('Time signature','Ölçü','Taktart')}</legend>
      <div class="meter-pick">
        <select id="meter-preset" aria-label="${t('Time signature','Ölçü','Taktart')}"></select>
        <button class="meter-edit" type="button" aria-controls="meter-custom">${t('Edit','Düzenle','Bearbeiten')}</button>
      </div>
      <div class="meter-info"><span class="meter-groups" role="img"></span><span class="meter-steps"></span></div>
      <div id="meter-custom" class="meter-custom" hidden>
        <div class="meter-pair">
          <label>${t('Beats','Pay','Zähler')}<input type="number" step="1" min="1" inputmode="numeric" id="meter-numerator"></label>
          <span>/</span>
          <label>${t('Unit','Payda','Nenner')}<select id="meter-denominator"></select></label>
        </div>
        <label>${t('Grouping','Vurgu grupları','Gruppierung')}<input id="meter-groups" type="text" maxlength="80" autocomplete="off" spellcheck="false"></label>
        <small>${t('Leave blank for automatic grouping. BPM counts quarter notes.','Otomatik gruplama için boş bırak. BPM dörtlük notayı sayar.','Leer lassen für automatische Gruppen. BPM zählt Viertelnoten.')}</small>
        <small class="meter-error" role="status"></small>
        <button type="button" class="meter-apply">${t('Apply meter','Ölçüyü uygula','Takt übernehmen')}</button>
      </div>
    </fieldset>
    ${shared?'<small>'+t('All players share this meter.','Ölçü tüm oyuncular için geçerli.','Die Taktart gilt für alle Spieler.')+'</small>':''}
    <small class="meter-lock">${t('Stop the loop to change meter.','Ölçüyü değiştirmek için döngüyü durdur.','Zum Ändern der Taktart Loop stoppen.')}</small>`;
    const select=find('#meter-preset');
    for(const [name,items] of banks){
      const group=document.createElement('optgroup');group.label=t(...name);
      for(const key of items){
        const m=preset(key);
        const name=key.split(':')[0]+(m.groups.every(n=>n===1)?'':' · '+m.groups.join('+'));
        group.append(new Option(name,key));
      }
      select.append(group);
    }
    select.add(new Option(t('Custom…','Özel…','Eigene…'),'custom'));
    for(const d of denominators)find('#meter-denominator').add(new Option(d,d));
    select.onchange=()=>select.value==='custom'?edit(true):apply(preset(select.value));
    find('.meter-edit').onclick=()=>edit(find('.meter-custom').hidden);
    find('.meter-custom').oninput=e=>{
      if(['meter-numerator','meter-denominator'].includes(e.target.id))find('#meter-groups').value='';
      validate();
    };
    find('.meter-apply').onclick=()=>apply(validate());
    display();lock(locked);
  }
  render();
  return {lock,set(next,language=lang){
    if(language===lang&&meterKey(next)===meterKey(active))return;
    lang=language;active=normalizeMeter(next);render();
  }};
}
