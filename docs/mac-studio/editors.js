// SPDX-License-Identifier: AGPL-3.0-or-later
import {mapping, setup, touchbarSlot} from './settings.js';
const $=id=>document.getElementById(id);
const field=(id,v)=>{$(id).value=String(v);};
const bool=(id,v)=>{$(id).checked=v;};
const on=(id,type,fn)=>$(id).addEventListener(type,fn);
const showField=(id,show)=>{$(id).closest('label').hidden=!show;};
const optionText=(id,val)=>Array.from($(id).options).find(o=>o.value===val)?.textContent||val;
export function mountEditors({getSetup,replaceSetup,source,role,lang,save,perform,stopSource,panic,notify,sendLabels,latestAngle,neutralizeLid,requestSetupFile,allowFunctionKeys}) {
  const txt=(en,tr)=>lang()==='tr'?tr:en;
  let editing=-1;
  const mapKey=()=>role()==='helper'?'helperMappings':'instrumentMappings';
  const maps=()=>getSetup()[source()][mapKey()];
  const slotIndex=()=>Number($('touchbar-slot').value);
  const releaseLid=()=>{perform.releaseLid('hardware');perform.releaseLid('preview');};
  function renderMaps(){
    const list=$('assignment-list');list.replaceChildren();
    maps().forEach((m,index)=>{
      const row=document.createElement('div'),edit=document.createElement('button'),del=document.createElement('button');
      row.className='mapping-row';edit.type=del.type='button';
      const label=optionText('assignment-source',m.source)+' → '+(m.target==='cc'?'CC '+m.cc:optionText('assignment-target',m.target));
      edit.textContent=label+' · '+m.min+'–'+m.max;edit.title=txt('Edit mapping','Atamayı düzenle');
      edit.setAttribute('aria-pressed',String(index===editing));
      edit.onclick=()=>{
        editing=index;for(const [k,v] of Object.entries(m))field('assignment-'+k,k==='reference'?v*100:v);
        renderMaps();$('assignment-source').focus();
      };
      del.textContent='×';del.setAttribute('aria-label',txt('Remove ','Sil · ')+label);
      del.onclick=()=>{stopSource(source());maps().splice(index,1);editing=-1;save();renderMaps();};
      row.append(edit,del);list.append(row);
    });
    showField('assignment-cc',$('assignment-target').value==='cc');
    for(const id of ['reference','gain','smoothing'])showField('assignment-'+id,$('assignment-response').value==='relative');
    if(editing>=0){
      const add=document.createElement('button');add.type='button';add.textContent=txt('New mapping','Yeni atama');
      add.onclick=()=>{editing=-1;renderMaps();};list.append(add);
    }
  }
  function renderProfile(){editing=-1;field('hardware-role',getSetup()[source()].role);renderMaps();}
  on('assignment-response','change',renderMaps);
  on('assignment-target','change',()=>showField('assignment-cc',$('assignment-target').value==='cc'));
  on('hardware-role','change',()=>{
    stopSource(source());getSetup()[source()].role=$('hardware-role').value;save();
  });
  on('assignment-add','click',()=>{
    const rows=maps();
    if(editing<0 && rows.length>=32){notify(txt('32 mappings per role.','Görev başına 32 atama kullanılabilir.'));return;}
    const m=mapping({source:$('assignment-source').value,target:$('assignment-target').value,
      response:$('assignment-response').value,reference:$('assignment-reference').valueAsNumber/100,gain:$('assignment-gain').valueAsNumber,smoothing:$('assignment-smoothing').valueAsNumber,
      cc:$('assignment-cc').valueAsNumber,min:$('assignment-min').valueAsNumber,max:$('assignment-max').valueAsNumber});
    if(!m)return;
    stopSource(source());
    if(editing<0)rows.push(m);else rows[editing]=m;
    editing=-1;save();renderMaps();notify(txt('Mapping saved.','Atama kaydedildi.'));
  });
  function renderLid(){
    const cfg=getSetup().lid;
    for(const id of ['low','high','target','mode','behavior','threshold','cc','curve','smoothing'])field('lid-'+id,cfg[id]);
    bool('lid-invert',cfg.invert);
    showField('lid-cc',cfg.target==='cc');
    for(const id of ['lid-threshold','lid-behavior'])showField(id,cfg.mode==='switch');
  }
  function changeLid(key,value) {
    const cfg=getSetup().lid,candidate={...cfg,[key]:value};
    if(!Number.isFinite(candidate.low)||!Number.isFinite(candidate.high)||candidate.low<5||candidate.high>175||candidate.high-candidate.low<5){
      notify(txt('Choose angles from 5° to 175°, at least 5° apart.','5° ile 175° arasında en az 5° aralıklı iki açı seç.'));renderLid();return;
    }
    releaseLid();getSetup().lid=setup({lid:candidate}).lid;save();renderLid();
  }
  for(const k of ['low','high','threshold','cc'])on('lid-'+k,'change',e=>changeLid(k,e.target.valueAsNumber));
  for(const k of ['target','behavior','mode','curve'])on('lid-'+k,'change',e=>changeLid(k,e.target.value));
  on('lid-smoothing','change',e=>changeLid('smoothing',Number(e.target.value)));
  on('lid-wah','click',()=>{releaseLid();Object.assign(getSetup().lid,{low:70,high:120,target:'wah',mode:'continuous',curve:'linear',invert:false});save();renderLid();});
  on('lid-neutral','click',()=>{neutralizeLid();notify(txt('Pedal returned to neutral.','Pedal nötre döndü.'));});
  on('lid-invert','change',e=>changeLid('invert',e.target.checked));
  for(const k of ['low','high'])on('lid-learn-'+k,'click',()=>changeLid(k,Math.round(latestAngle())));
  on('lid-preview','input',e=>{perform.lid(e.target.valueAsNumber,'preview');});
  function slotFields(){
    const a=$('touchbar-action').value, sustain=a==='sustain';
    const release=$('touchbar-release'), slide=release.querySelector('[value="slide"]');
    slide.disabled=slide.hidden=!sustain;
    if (!sustain && release.value==='slide') release.value='spring';
    release.querySelector('[value="spring"]').textContent=sustain?txt('Hold while pressed','Basılı tut'):txt('Spring back','Merkeze dön');
    release.querySelector('[value="keep"]').textContent=sustain?txt('Tap to latch','Dokunarak kilitle'):txt('Keep value','Değeri koru');
    showField('touchbar-value',['note','cc','drum'].includes(a));
    $('touchbar-value').max=a==='cc'?119:127;
    showField('touchbar-release',['cc','sustain','pitch'].includes(a));
    showField('touchbar-preview',['cc','pitch'].includes(getSetup().slots[slotIndex()].action));
  }
  function renderSelectedSlot(){
    const slot=getSetup().slots[slotIndex()];
    for(const [key,v] of Object.entries(slot))field('touchbar-'+key,v);
    slotFields();
  }
  const strip=$('touchbar-strip'), fnToggle=$('touchbar-fn-enabled');
  const heldFunctions=new Set(), cancelTouches=[];
  function releaseFunctionKey(index,cancelled) {
    if (heldFunctions.delete(index)) perform.slot(index,false,undefined,'function-key',index,cancelled);
  }
  function releaseFunctionKeys() {
    for (const index of heldFunctions) releaseFunctionKey(index,true);
  }
  function functionKeysEnabled() {
    return allowFunctionKeys && fnToggle.checked && !$('panel-touchbar').hidden && !$('tb-custom-slots').hidden;
  }
  function syncFunctionKeys() {
    if (!functionKeysEnabled()) releaseFunctionKeys();
  }
  function handleFunctionKey(e) {
    const name=e.key==='Unidentified' || !e.key ? e.code : e.key;
    if (!/^F[1-8]$/.test(name)) return;
    const index=Number(name.slice(1))-1;
    if (e.type==='keyup') {
      if (!heldFunctions.has(index)) return;
      releaseFunctionKey(index,false);
    } else {
      if (!functionKeysEnabled() || document.hidden || e.defaultPrevented || e.isComposing ||
          e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (e.target!==strip && !e.target.closest('.touchbar-key')) return;
      if (e.repeat && !heldFunctions.has(index)) return;
      if (!e.repeat && !heldFunctions.has(index)) {
        heldFunctions.add(index);
        perform.slot(index,true,1,'function-key',index);
      }
    }
    if (e.cancelable) e.preventDefault();
  }
  if (allowFunctionKeys) {
    $('touchbar-fn-options').hidden=false;
    fnToggle.checked=false;
    fnToggle.addEventListener('change',()=>{
      syncFunctionKeys();
      renderBar();
      if (fnToggle.checked) strip.focus({preventScroll:true});
    });
    strip.addEventListener('keydown',handleFunctionKey);
    window.addEventListener('keyup',handleFunctionKey,true);
    strip.addEventListener('focusout',e=>{if (!strip.contains(e.relatedTarget)) releaseFunctionKeys();});
  }
  function releaseSlotInputs() {
    releaseFunctionKeys();
    for (const cancel of cancelTouches) cancel();
  }
  function bindBar(button,i) {
    const active=new Set();
    function position(e) {
      const box=button.getBoundingClientRect();
      return {x:(e.clientX-box.left)/box.width,y:(e.clientY-box.top)/box.height,width:box.width};
    }
    function begin(id,value,point) {
      active.add(id);
      perform.slot(i,true,value,'screen',id,false,point);
    }
    function end(id,value,cancelled=false,point) {
      if (active.delete(id)) perform.slot(i,false,value,'screen',id,cancelled,point);
    }
    cancelTouches[i]=()=>{for (const id of active) end(id,undefined,true);};
    button.addEventListener('pointerdown',e=>{
      if (e.button!==0) return;
      e.preventDefault();
      if (functionKeysEnabled() && !strip.contains(document.activeElement)) strip.focus({preventScroll:true});
      try { button.setPointerCapture(e.pointerId); } catch {}
      const at=position(e);begin(e.pointerId,at.x,at);
    });
    button.addEventListener('pointermove',e=>{
      if (!active.has(e.pointerId)) return;
      // Panic or reassignment can invalidate a press while the pointer is captured.
      if (!perform.slots.get(i)?.fingers.has('screen:'+e.pointerId)) {active.delete(e.pointerId);return;}
      const at=position(e);
      perform.slot(i,true,at.x,'screen',e.pointerId,false,at);
    });
    button.addEventListener('pointerup',e=>{const at=position(e);end(e.pointerId,at.x,false,at);});
    for (const event of ['lostpointercapture','pointercancel']) button.addEventListener(event,e=>end(e.pointerId,undefined,true));
    button.addEventListener('blur',cancelTouches[i]);
    button.onkeydown=e=>{
      if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
      const cfg=getSetup().slots[i];
      if (e.key.toLowerCase()==='l' && cfg.action==='sustain' && cfg.release==='slide') {
        e.preventDefault();
        if (!e.repeat) perform.toggleSlotLock(i);
      } else if ([' ','Enter'].includes(e.key)) {e.preventDefault();if (!e.repeat) begin(e.key,.5);}
    };
    button.onkeyup=e=>{
      if ([' ','Enter'].includes(e.key)) {e.preventDefault();end(e.key);}
    };
    button.onclick=e=>{if (e.detail===0 && !active.size) {begin('activate',.5);end('activate');}};
  }
  function paintSlot(i,active,locked=false) {
    const button=strip.children[i];
    if (!button) return;
    button.classList.toggle('active',active || locked);
    const status=button.querySelector('.touchbar-sustain-state');
    if (!status) return;
    button.dataset.state=locked?'locked':active?'held':'idle';
    button.setAttribute('aria-pressed',String(active || locked));
    status.textContent=locked?txt('Locked','Kilitli'):active?txt('Held','Basılı'):
      button.dataset.sustain==='slide'?txt('Lock →','Kilitle →'):button.dataset.sustain==='keep'?txt('Tap','Dokun'):txt('Hold','Basılı tut');
  }
  function renderBar() {
    const showKeys=allowFunctionKeys && fnToggle.checked;
    if (showKeys) strip.tabIndex=0;
    else strip.removeAttribute('tabindex');
    getSetup().slots.forEach((slot,i)=>{
      let button=strip.children[i];
      if (!button) {
        button=document.createElement('button');
        button.type='button';button.className='touchbar-key';button.dataset.slot=i;
        bindBar(button,i);strip.append(button);
      }
      button.textContent=slot.label;
      const shortcuts=[];
      if (showKeys) {
        const shortcut=document.createElement('kbd');
        shortcut.className='touchbar-fkey';shortcut.textContent='F'+(i+1);
        button.prepend(shortcut);
        shortcuts.push(shortcut.textContent);
      }
      if (slot.action==='sustain') {
        button.dataset.sustain=slot.release;
        const status=document.createElement('span');status.className='touchbar-sustain-state';button.append(status);
        if (slot.release==='slide') {shortcuts.push('L');button.setAttribute('aria-describedby','touchbar-sustain-hint');}
        else button.removeAttribute('aria-describedby');
      } else {
        delete button.dataset.sustain;delete button.dataset.state;
        button.removeAttribute('aria-pressed');button.removeAttribute('aria-describedby');
      }
      if (shortcuts.length) button.setAttribute('aria-keyshortcuts',shortcuts.join(' '));
      else button.removeAttribute('aria-keyshortcuts');
      const state=perform.slotState(i);
      paintSlot(i,state.active,state.locked);
      button.title=(i+1)+' · '+optionText('touchbar-action',slot.action);
    });
    $('touchbar-sustain-hint').hidden=!getSetup().slots.some(s=>s.action==='sustain' && s.release==='slide');
    renderSelectedSlot();sendLabels();
  }
  on('touchbar-slot','change',renderSelectedSlot);on('touchbar-action','change',()=>{
    if ($('touchbar-action').value==='sustain') $('touchbar-release').value='slide';
    slotFields();
  });
  on('touchbar-apply','click',()=>{
    const i=slotIndex();
    releaseFunctionKey(i,true);cancelTouches[i]?.();
    perform.clearSlot(i);
    getSetup().slots[i]=touchbarSlot({label:$('touchbar-label').value,action:$('touchbar-action').value,
      value:$('touchbar-value').valueAsNumber,release:$('touchbar-release').value},i);
    save();renderBar();notify(txt('Touch Bar slot saved.','Touch Bar düğmesi kaydedildi.'));
  });
  const preview=$('touchbar-preview');
  let previewSlot=null;
  preview.oninput=()=>{previewSlot=slotIndex();perform.slot(previewSlot,true,preview.valueAsNumber/127,'slider');};
  function releasePreview(){if(previewSlot!==null){perform.slot(previewSlot,false,0,'slider');previewSlot=null;}}
  for(const ev of ['change','pointerup','pointercancel','blur','keyup'])preview.addEventListener(ev,releasePreview);
  const libraryKey='tihulu.mac-studio.sets.v1';
  let sets=[];
  try { const stored=JSON.parse(localStorage.getItem(libraryKey));if(Array.isArray(stored))sets=stored.filter(s=>s && typeof s.name==='string'&&s.setup?.version===1).slice(0,100); }catch{}
  function renderSets(chosen=$('set-select').value) {
    $('set-select').replaceChildren(...sets.map(s=>new Option(s.name,s.name)));
    if(sets.some(s=>s.name===chosen))field('set-select',chosen);
    $('set-load').disabled=!sets.length;
  }
  on('set-save','click',()=>{
    const name=$('set-name').value.trim().slice(0,48);
    if(!name){$('set-name').focus();return;}
    const next=[{name,setup:setup(getSetup())},...sets.filter(s=>s.name!==name)].slice(0,100);
    try{localStorage.setItem(libraryKey,JSON.stringify(next));sets=next;renderSets(name);notify(txt('Setup saved.','Set kaydedildi.'));}
    catch{notify(txt('Storage unavailable. Export the setup to keep it.','Depolama kullanılamıyor. Seti saklamak için dışa aktar.'));}
  });
  on('set-load','click',()=>{const s=sets.find(it=>it.name===$('set-select').value);if(s){replaceSetup(setup(s.setup));field('set-name',s.name);}});
  const limit=256000;
  const invalidSetup=()=>notify(txt('Choose an exported Tihulu Mac Studio setup JSON file.','Tihulu Mac Studio’dan alınmış bir set JSON dosyası seç.'));
  function importSetup(text) {
    try {
      if(typeof text!=='string'||text.length>limit||new TextEncoder().encode(text).length>limit)throw Error();
      const data=JSON.parse(text);
      if(data?.application!=='Tihulu Mac Studio'||data.version!==1||data.setup?.version!==1||
         !data.setup.trackpad||typeof data.setup.trackpad!=='object'||Array.isArray(data.setup.trackpad)||!Array.isArray(data.setup.slots))throw Error();
      replaceSetup(setup(data.setup));field('set-name',typeof data.name==='string'?data.name.slice(0,48):'');
      notify(txt('Setup imported.','Set içe aktarıldı.'));
    }catch{invalidSetup();}
  }
  function nativeFileResult(message) {
    if(message.result==='imported')importSetup(message.json);
    else if(message.result==='saved')notify(txt('Setup exported.','Set dışa aktarıldı.'));
    else if(message.result==='invalid')invalidSetup();
    else if(message.result==='writeFailed')notify(txt('Could not save the setup file.','Set dosyası kaydedilemedi.'));
  }
  on('set-export','click',()=>{
    const file={application:'Tihulu Mac Studio',version:1,name:$('set-name').value.slice(0,48),setup:getSetup()};
    const json=JSON.stringify(file,null,2);
    if(requestSetupFile){requestSetupFile({type:'saveSetupFile',json});return;}
    const url=URL.createObjectURL(new Blob([json],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='tihulu-mac-studio.json';a.click();
    setTimeout(()=>URL.revokeObjectURL(url),10000);
  });
  if(requestSetupFile)on('set-import','click',e=>{e.preventDefault();requestSetupFile({type:'openSetupFile'});});
  on('set-import','change',async e=>{
    const file=e.target.files[0];if(!file)return;
    try{if(file.size>limit)invalidSetup();else importSetup(await file.text());}
    catch{invalidSetup();}
    finally{e.target.value='';}
  });
  return {renderProfile,renderLid,renderBar,renderSets,nativeFileResult,paintSlot,releaseSlotInputs,syncFunctionKeys};
}
