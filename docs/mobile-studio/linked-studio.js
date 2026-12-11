// SPDX-License-Identifier: AGPL-3.0-or-later
import {scoreRoutes} from './score-sender.js';

// Keep the phone's authenticated QR session alive while it is displaying a
// second studio. The child passes only a score and its accompaniment options.
// It has no endpoint for new pairings or arbitrary MIDI bytes.
export function linkedStudio({host,scores,language}){
  const panel=document.createElement('section');
  panel.hidden=true;
  panel.id='paired-studios';
  panel.innerHTML='<strong>Computer Sequencer</strong><p class="pair-help"></p><div class="pair-actions"><button type="button" id="pair-hand" class="outline">Hand Studio</button><button type="button" id="pair-gamepad" class="outline">Gamepad Studio</button></div>';
  host.after(panel);
  const dialog=document.createElement('dialog');
  dialog.id='paired-studio';
  dialog.innerHTML='<div><strong></strong><output role="status"></output><button id="paired-close" type="button" class="outline"></button></div>';
  document.body.append(dialog);
  const field=dialog.querySelector('output');
  const close=dialog.querySelector('button');
  const say=(en,tr,de)=>language()==='tr'?tr:language()==='de'?de:en;
  let active=null,frame=null;

  function draw(){
    const ready=scores.peer.canSequence;
    panel.hidden=!ready;
    if(!ready && !frame)return;
    const routes=scoreRoutes(scores.engine);
    const channels=routes && Object.values(routes).filter(Boolean).join(' · ');
    const busy=scores.sessions.size && !active;
    panel.querySelector('p').textContent=busy?
      say('Stop the current song first.','Önce çalan şarkıyı durdur.','Zuerst den laufenden Song stoppen.'):
      routes?say('Send song and custom set playback to DAW channels '+channels+'. Live gestures and buttons stay local.',
        'Şarkı ve kendi setlerin için DAW kanalları '+channels+'. Canlı el hareketleri ve tuşlar bu cihazda çalar.',
        'Songs und eigene Sets an DAW-Kanäle '+channels+' senden. Gesten und Tasten bleiben lokal.'):
      say('Route backing parts to Paired MIDI receiver in the mixer. Use standard MIDI channels.',
        'Mikserde eşlik kanallarını Eşleşen MIDI alıcısı çıkışına yönlendir. Standart MIDI kanallarını kullan.',
        'Im Mixer Begleitspuren auf den gekoppelten MIDI-Empfänger legen. Standard-MIDI-Kanäle verwenden.');
    for(const button of panel.querySelectorAll('button'))button.disabled=!routes || Boolean(busy);
    if(!frame)return;
    field.textContent=!ready?say('Link lost','Bağlantı kesildi','Getrennt'):
      frame.inert?say('Loading…','Yükleniyor…','Wird geladen…'):
      active && scores.sessions.get(active.group)===active?say('DAW playing','DAW çalıyor','DAW spielt'):
      active?say('Local only','Yalnızca yerel','Nur lokal'):
      say('DAW ready','DAW hazır','DAW bereit');
  }
  function stop(){
    const session=active;
    active=null;
    if(session){
      scores.fallback.delete(session);
      scores.release(session);
    }
    draw();
  }
  function open(kind){
    if(frame || !scores.peer.canSequence || !scoreRoutes(scores.engine) || scores.sessions.size)return;
    const hand=kind==='hand';
    const item=frame=document.createElement('iframe');
    item.id='paired-frame';
    item.inert=true;
    item.title=hand?'Hand Studio':'Gamepad Studio';
    item.allow=hand?'camera; autoplay; midi; fullscreen':'gamepad; autoplay; midi; fullscreen';
    item.src=hand?'../camera/?linked=1':'../gamepad-studio/?linked=1';
    item.tihuluScoreLink={
      start(run,snapshot){
        if(frame!==item)return;
        stop();
        active={linked:run,group:0};
        scores.begin(active,()=>snapshot,step=>step.notes);
        draw();
      },
      sync(){if(frame===item && active)scores.sync();},
      loop(run,loop){
        if(active?.linked!==run || active.single)return;
        active.loop=loop;
        scores.sync();
      },
      stop(run,localOnly){
        if(active?.linked!==run)return;
        if(localOnly)scores.release(active);
        else stop();
      },
    };
    item.addEventListener('load',()=>{
      if(frame!==item)return;
      item.inert=false;
      stop();
      const child=item.contentWindow;
      try{
        child.addEventListener('pagehide',()=>{if(frame===item)stop();},{once:true});
        child.dispatchEvent(new child.CustomEvent('tihulu-performance-language',{detail:language()}));
      }catch{ /* A navigation outside the embedded studio cannot take control. */ }
    });
    dialog.querySelector('strong').textContent=item.title;
    close.textContent=say('Close','Kapat','Schließen');
    dialog.append(item);
    dialog.showModal();
    draw();
  }
  function exit(){
    if(!frame)return;
    stop();
    delete frame.tihuluScoreLink;
    frame.remove();
    frame=null;
    dialog.close();
  }
  close.onclick=exit;
  dialog.oncancel=event=>{event.preventDefault();exit();};
  panel.querySelector('#pair-hand').onclick=()=>open('hand');
  panel.querySelector('#pair-gamepad').onclick=()=>open('gamepad');
  return {draw,exit};
}
