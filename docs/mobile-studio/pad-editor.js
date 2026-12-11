// SPDX-License-Identifier: AGPL-3.0-or-later
import {PAD_COUNT} from './pad-library.js';
import {pitchName,validPad,soundOptions,soundName} from './pad-bank.js';
import {COMMA_CENTS} from './scale-tuning.js';

export function makePadEditor({settings,t,getPad,getCount=()=>PAD_COUNT,onSave,onReset,preview}) {
  const $=id=>document.getElementById(id), dialog=$('pad-editor'), rows=$('voice-rows');
  const recipes={single:[0],major:[0,4,7],minor:[0,3,7],dim:[0,3,6],power:[0,7],sus4:[0,5,7],major7:[0,4,7,11],minor7:[0,3,7,10]};
  const local=(en,tr)=>settings.lang==='tr'?tr:en;
  let nextVoice=0;
  function inputPitch(row) {
    const note=Number(row.querySelector('select').value), cents=row.querySelector('input').valueAsNumber;
    const original=Number(row.dataset.pitch);
    // Keep full precision across repeated steps, even though cents show two decimals.
    const originalCents=(original-Math.round(original))*100;
    return cents===Number(originalCents.toFixed(2))?original+(note-Math.round(original)):note+cents/100;
  }
  function inspect() {
    const notes=[...rows.children].map(inputPitch);
    const valid=validPad({notes});
    const error=!valid||!dialog.querySelector('form').checkValidity()||valid.notes.length!==notes.length;
    $('voice-add').disabled=notes.length>=8;
    [...rows.children].forEach((row,i)=>{
      row.querySelector('.voice-remove').disabled=notes.length<=1;
      row.querySelector('.voice-tune').setAttribute('aria-label',local('Tune voice ','Akort · Ses ')+(i+1));
      const pitch=notes[i], playable=pitch>=0 && pitch<=127 && row.querySelector('input').validity.valid;
      for(const b of row.querySelectorAll('[data-cent-step]')) {
        const target=pitch+Number(b.dataset.centStep)/100;
        b.disabled=!playable || target<0 || target>127;
      }
      row.querySelector('.voice-listen').disabled=!playable;
    });
    $('pad-save').disabled=Boolean(error);
    $('pad-error').textContent=error?t('invalidVoicing'):'';
  }
  function voice(pitch) {
    const line=document.createElement('div');line.className='voice-row';
    const note=document.createElement('select'),cents=document.createElement('input'),del=document.createElement('button');
    for(let i=0;i<128;i++)note.add(new Option(pitchName(i,settings.lang,true)+' · '+i,i));
    cents.type='number';cents.min='-50';cents.max='50';cents.step='any';cents.required=true;
    function setPitch(value) {
      if(!Number.isFinite(value)||value<0||value>127)return;
      const semitone=Math.round(value);
      line.dataset.pitch=value;
      note.value=semitone;
      cents.value=String(+((value-semitone)*100).toFixed(2));
    }
    setPitch(pitch);
    note.setAttribute('aria-label',t('note'));cents.setAttribute('aria-label',t('cents'));
    del.type='button';del.className='voice-remove';del.textContent='×';del.setAttribute('aria-label',t('removeVoice'));
    del.onclick=()=>{line.remove();inspect();};
    const button=(label,action)=>{
      const el=document.createElement('button');
      el.type='button';el.textContent=label;el.onclick=action;
      return el;
    };
    const tools=document.createElement('div');
    tools.className='voice-tools';tools.id='voice-tools-'+(++nextVoice);tools.hidden=true;
    const tune=button(local('Tune','Akort'),()=>{
      const open=tools.hidden;
      for(const other of rows.querySelectorAll('.voice-tools:not([hidden])')){
        other.hidden=true;
        other.parentElement.querySelector('.voice-tune').setAttribute('aria-expanded','false');
      }
      tools.hidden=!open;
      tune.setAttribute('aria-expanded',String(open));
      if(open)tools.scrollIntoView({block:'nearest'});
    });
    tune.className='voice-tune';
    tune.setAttribute('aria-controls',tools.id);tune.setAttribute('aria-expanded','false');
    const apply=value=>{setPitch(value);inspect();};
    for(const step of [-COMMA_CENTS,-1,1,COMMA_CENTS]) {
      const unit=Math.abs(step)===1?'¢':local(' comma',' koma');
      const adjust=button((step<0?'−':'+')+'1'+unit,()=>apply(inputPitch(line)+step/100));
      adjust.dataset.centStep=step;
      tools.append(adjust);
    }
    const listen=button(local('▷ Listen','▷ Dinle'),()=>preview?.(inputPitch(line),$('pad-sound').value||settings.sound));
    listen.className='voice-listen';listen.hidden=!preview;
    const info=document.createElement('small');
    info.textContent=local('1 comma ≈ 22.64¢','1 koma ≈ 22,64¢')+' · 53-EDO';
    tools.append(button('0¢',()=>apply(Number(note.value))),
      button(local('Restore','Geri al'),()=>apply(pitch)),listen,info);
    note.onchange=inspect;cents.oninput=inspect;
    line.append(note,cents,tune,del,tools);rows.append(line);
  }
  function replace(notes) {rows.replaceChildren();for(const n of notes)voice(n);inspect();}
  function load(i) {
    const pad=getPad(i);
    $('pad-slot').value=i;$('pad-name').value=pad.customName??'';
    soundOptions($('pad-sound'),pad.sound||'',settings.lang,t('bankSound')+' · '+soundName(settings.sound,settings.lang));
    $('pad-recipe').value='';replace(pad.notes.length?pad.notes:[60+settings.root]);
  }
  $('pad-edit').onclick=()=>{
    const slot=$('pad-slot'),select=$('pad-recipe');slot.replaceChildren();select.replaceChildren(new Option(t('chooseShape'),''));
    for(let i=0;i<getCount();i++)slot.add(new Option((i+1)+' · '+getPad(i).name,i));
    for(const v of Object.keys(recipes))select.add(new Option(t(v),v));
    $('pad-editor-close').setAttribute('aria-label',t('close'));
    load(0);dialog.showModal();
  };
  $('pad-slot').onchange=e=>load(Number(e.target.value));
  $('pad-recipe').onchange=e=>{
    const steps=recipes[e.target.value];if(!steps)return;
    const base=inputPitch(rows.firstElementChild);
    if(!Number.isFinite(base)||steps.some(s=>base+s>127||base+s<0)){
      $('pad-error').textContent=t('rangeError');return;
    }
    replace(steps.map(s=>base+s));e.target.value='';
  };
  $('voice-add').onclick=()=>{
    const notes=[...rows.children].map(inputPitch);
    const last=Math.round(notes.at(-1)||0);
    for(let offset=1;offset<=128;offset++) {
      const n=(last+offset)%128;if(!notes.includes(n)){voice(n);break;}
    }
    inspect();
  };
  $('pad-reset').onclick=()=>{onReset(Number($('pad-slot').value));dialog.close();};
  $('pad-editor-close').onclick=()=>dialog.close();
  dialog.querySelector('form').onsubmit=e=>{
    e.preventDefault();inspect();if($('pad-save').disabled)return;
    const pad=validPad({name:$('pad-name').value,notes:[...rows.children].map(inputPitch),sound:$('pad-sound').value});
    if(pad){onSave(Number($('pad-slot').value),pad);dialog.close();}
  };
}
