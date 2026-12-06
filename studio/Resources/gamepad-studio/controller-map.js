// SPDX-License-Identifier: AGPL-3.0-or-later
import { controllerSVG } from './controller-view.js?v=map-3';
import { buttonLabel, buttonName, axisName } from './instrument-labels.js';

const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[char]);

export function controllerMap({player, labels, axisLabels, lang='en'}) {
  const t=(en,tr)=>lang==='tr'?tr:en;
  const triggerAxes={};
  const physicalLabels={...labels};
  const extraTriggers=[];
  for(const [id,index] of [['lt',6],['rt',7]]) {
    const analog=player.axes[id]?.action && player.axes[id].action!=='off';
    triggerAxes[id]=Boolean(analog && player.buttons[index]?.type==='off');
    if(triggerAxes[id])physicalLabels[index]=axisLabels[id];
  }

  function row({index, axis, key, qualifier, name, physical}) {
    const code=key??(axis?axis.toUpperCase():buttonLabel(index,lang));
    const description=axis?axisName(axis,lang):buttonName(index,lang);
    const assignment=name??(axis?axisLabels[axis]:labels[index]);
    const hook=axis?`data-edit-axis="${axis}"`:`data-edit-button="${index}"`;
    const physicalHook=physical===undefined?'':` data-controller-button="${physical}"`;
    const meter=axis?`<span class="map-meter" aria-hidden="true"><i data-axis-meter="${axis}"></i></span>`:'';
    return `<button type="button" class="map-row" ${hook}${physicalHook} aria-label="${escape([description,qualifier,assignment].filter(Boolean).join(' · '))}">
      <span class="map-key" aria-hidden="true">${escape(code)}</span><span class="map-row-value">${qualifier?`<small>${escape(qualifier)}</small>`:''}<span>${escape(assignment)}</span></span>${meter}</button>`;
  }
  const buttonRow=(index,key,qualifier)=>row({index,key,qualifier,physical:index});
  const axisRow=(axis,qualifier,key,physical)=>row({axis,qualifier,key,physical});

  function triggerRows(id,index) {
    const code=id.toUpperCase(), travel=t('Travel','Hareket'), press=t('Press','Basma');
    if(triggerAxes[id]) {
      extraTriggers.push(buttonRow(index,code,press));
      return axisRow(id,travel,code,index);
    }
    const analog=player.axes[id]?.action && player.axes[id].action!=='off';
    if(analog)return buttonRow(index,code,press)+axisRow(id,travel,code);
    if(player.role!=='helper')extraTriggers.push(axisRow(id,travel,code));
    return buttonRow(index,code);
  }

  const shoulders=triggerRows('lt',6)+buttonRow(4)+triggerRows('rt',7)+buttonRow(5);
  function stickGroup(side,index) {
    const left=side==='l', click=left?'LS':'RS';
    return `<section class="map-stick-group"><h4>${left?t('Left stick','Sol çubuk'):t('Right stick','Sağ çubuk')}</h4>
      ${axisRow(side+'x')}${axisRow(side+'y')}${buttonRow(index,click)}</section>`;
  }
  const details=[
    buttonRow(12,'↑'),buttonRow(13,'↓'),buttonRow(14,'←'),buttonRow(15,'→'),
    buttonRow(8),buttonRow(9),
  ];
  if(player.role==='helper')details.push(buttonRow(10,'LS'),buttonRow(11,'RS'));
  // Helper's six analog cards already expose the idle trigger axes below the diagram.
  details.push(...extraTriggers);
  return `<div class="controller-map">
    <div class="map-main">
      <div class="map-instrument">${controllerSVG({labels:physicalLabels,lang,triggerAxes})}</div>
      <section class="map-bank map-shoulders"><h3>${t('Shoulders & triggers','Omuzlar ve tetikler')}</h3>${shoulders}</section>
      <section class="map-bank map-face"><h3>${t('Face buttons','Ön tuşlar')}</h3>${[0,1,2,3].map(i=>buttonRow(i)).join('')}</section>
    </div>
    ${player.role==='helper'?'':`<div class="map-sticks">${stickGroup('l',10)}${stickGroup('r',11)}</div>`}
    <details class="map-more"><summary>${t('More controls','Diğer kontroller')}</summary><div class="map-more-grid">${details.join('')}</div></details>
    </div>`;
}

export function bindMapHighlights(map) {
  if(!map)return;
  const axes={lx:10,ly:10,rx:11,ry:11,lt:6,rt:7};
  const targets=[...map.querySelectorAll('[data-controller-button],[data-edit-axis]')];
  const source=element=>element?.dataset.controllerButton??String(axes[element?.dataset.editAxis]??'');
  let pointer='',focus='',active='';
  function paint() {
    const next=pointer||focus;
    if(next===active)return;
    active=next;
    for(const el of targets)el.classList.toggle('map-related',Boolean(next)&&source(el)===next);
  }
  const key=element=>map.contains(element)?source(element?.closest?.('[data-controller-button],[data-edit-axis]')):'';
  map.addEventListener('pointerover',e=>{pointer=key(e.target);paint();});
  map.addEventListener('pointerleave',()=>{pointer='';paint();});
  map.addEventListener('focusin',e=>{focus=key(e.target);paint();});
  map.addEventListener('focusout',e=>{focus=key(e.relatedTarget);paint();});
}
