// SPDX-License-Identifier: AGPL-3.0-or-later
import {PAD_COUNT} from './pad-library.js';
import {pitchName,validPad,soundOptions,soundName} from './pad-bank.js';

export function makePadEditor({settings,t,getPad,getCount=()=>PAD_COUNT,onSave,onReset}) {
  const $=id=>document.getElementById(id), dialog=$('pad-editor'), rows=$('voice-rows');
  const recipes={single:[0],major:[0,4,7],minor:[0,3,7],dim:[0,3,6],power:[0,7],sus4:[0,5,7],major7:[0,4,7,11],minor7:[0,3,7,10]};
  function inputPitch(row) {
    const note=Number(row.querySelector('select').value), cents=Number(row.querySelector('input').value);
    const original=Number(row.dataset.pitch);
    // Show two decimals on a narrow screen; an unchanged offset keeps the exact catalog tuning.
    const originalCents=(original-Math.round(original))*100;
    return note+(cents===Number(originalCents.toFixed(2))?originalCents:cents)/100;
  }
  function inspect() {
    const notes=[...rows.children].map(inputPitch);
    const valid=validPad({notes});
    const error=!valid||!dialog.querySelector('form').checkValidity()||valid.notes.length!==notes.length;
    $('voice-add').disabled=notes.length>=8;
    for(const b of rows.querySelectorAll('button'))b.disabled=notes.length<=1;
    $('pad-save').disabled=Boolean(error);
    $('pad-error').textContent=error?t('invalidVoicing'):'';
  }
  function voice(pitch) {
    const line=document.createElement('div');line.className='voice-row';line.dataset.pitch=pitch;
    const note=document.createElement('select'),cents=document.createElement('input'),del=document.createElement('button');
    for(let i=0;i<128;i++)note.add(new Option(pitchName(i,settings.lang,true)+' · '+i,i));
    note.value=Math.round(pitch);
    cents.type='number';cents.min='-50';cents.max='50';cents.step='any';cents.required=true;
    cents.value=String(+((pitch-Math.round(pitch))*100).toFixed(2));
    note.setAttribute('aria-label',t('note'));cents.setAttribute('aria-label',t('cents'));
    del.type='button';del.textContent='×';del.setAttribute('aria-label',t('removeVoice'));
    del.onclick=()=>{line.remove();inspect();};
    note.onchange=inspect;cents.oninput=inspect;line.append(note,cents,del);rows.append(line);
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
