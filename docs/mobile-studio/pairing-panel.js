// SPDX-License-Identifier: AGPL-3.0-or-later
// The QR is an alternative way to exchange the existing local WebRTC signals.
// It never navigates a scanned URL or sends a signal to a third-party service.
import {pairingLink,readPairingCode,drawPairingQR,decodeQRImage} from './pairing-qr.js';

const words={
  en:{scan:'Scan QR',image:'Read QR image',stop:'Stop camera',manual:'Use a code instead',reply:'Create reply QR',
    received:'Invite received. Create a reply, then scan the reply QR in the same receiving computer window.',
    offer:'1 · Scan this invite with your phone',answer:'2 · Scan this reply on the receiving computer',
    offerHelp:'Open the link on your phone and choose Create reply QR. Keep this computer window open.',
    answerHelp:'On the computer, choose Scan QR and show it this code. Keep both windows open until connected.',
    link:'Copy pairing link',copied:'Pairing link copied.',copy:'Select and copy the pairing link below.',
    preparing:'Preparing QR…',large:'This connection is too large for one QR. Use the code below.',
    renderError:'The QR could not be prepared. You can still use the code below.',
    ready:'Point the camera at the other device’s invite or reply QR.',starting:'Opening camera…',
    noCamera:'Camera scanning is unavailable here. Read a QR image or use the code instead.',
    permission:'Camera access was declined. Allow camera access, read a QR image, or use the code instead.',
    busy:'The camera is busy. Stop the other camera view, or read a QR image instead.',
    noQR:'No readable QR was found. Use a clear, uncropped image of the whole code.',
    invalid:'This is not a valid Tihulu pairing QR or code.',badImage:'This image could not be read. Use a PNG, JPEG or WebP screenshot.',
    stopped:'Camera stopped.',reading:'Reading QR…',scanLabel:'Camera preview for pairing QR',qrLabel:'Tihulu MIDI pairing QR',
    stale:'Pairing ended. Create a new invite to connect again.'},
  tr:{scan:'QR tara',image:'QR görseli oku',stop:'Kamerayı durdur',manual:'Kodla eşleştir',reply:'Yanıt QR’ı oluştur',
    received:'Davet alındı. Yanıt oluştur, ardından yanıt QR’ını alıcı bilgisayardaki aynı pencerede tara.',
    offer:'1 · Bu daveti telefonunla tara',answer:'2 · Bu yanıtı alıcı bilgisayarda tara',
    offerHelp:'Telefonda bağlantıyı açıp Yanıt QR’ı oluştur’a dokun. Bilgisayardaki bu pencereyi açık tut.',
    answerHelp:'Bilgisayarda QR tara’ya bas ve bu kodu kameraya göster. Bağlanana kadar iki pencereyi de açık tut.',
    link:'Eşleşme bağlantısını kopyala',copied:'Eşleşme bağlantısı kopyalandı.',copy:'Aşağıdaki eşleşme bağlantısını seçip kopyala.',
    preparing:'QR hazırlanıyor…',large:'Bu bağlantı tek bir QR’a sığmıyor. Aşağıdaki kodu kullan.',
    renderError:'QR hazırlanamadı. Aşağıdaki kodla eşleşebilirsin.',
    ready:'Kamerayı diğer cihazdaki davet veya yanıt QR’ına tut.',starting:'Kamera açılıyor…',
    noCamera:'Burada kamerayla tarama kullanılamıyor. QR görseli oku veya kodla eşleştir.',
    permission:'Kamera izni verilmedi. Kamera erişimine izin ver, QR görseli oku veya kodla eşleştir.',
    busy:'Kamera meşgul. Diğer kamera görünümünü durdur veya QR görseli oku.',
    noQR:'Okunabilir QR bulunamadı. Kodun tamamının göründüğü net bir görsel kullan.',
    invalid:'Bu, geçerli bir Tihulu eşleşme QR’ı veya kodu değil.',badImage:'Görsel okunamadı. PNG, JPEG veya WebP ekran görüntüsü kullan.',
    stopped:'Kamera durduruldu.',reading:'QR okunuyor…',scanLabel:'Eşleşme QR’ı için kamera görüntüsü',qrLabel:'Tihulu MIDI eşleşme QR’ı',
    stale:'Eşleşme sonlandı. Yeniden bağlanmak için yeni davet oluştur.'},
  de:{scan:'QR scannen',image:'QR-Bild lesen',stop:'Kamera stoppen',manual:'Stattdessen einen Code verwenden',reply:'Antwort-QR erstellen',
    received:'Einladung empfangen. Eine Antwort erstellen und deren QR im selben Fenster des empfangenden Computers scannen.',
    offer:'1 · Diese Einladung mit dem Telefon scannen',answer:'2 · Diese Antwort am empfangenden Computer scannen',
    offerHelp:'Den Link am Telefon öffnen und Antwort-QR erstellen wählen. Dieses Computerfenster geöffnet lassen.',
    answerHelp:'Am Computer QR scannen wählen und diesen Code in die Kamera halten. Beide Fenster bis zur Verbindung geöffnet lassen.',
    link:'Kopplungslink kopieren',copied:'Kopplungslink kopiert.',copy:'Den Kopplungslink unten markieren und kopieren.',
    preparing:'QR wird vorbereitet …',large:'Diese Verbindung ist zu groß für einen QR. Den Code unten verwenden.',
    renderError:'Der QR konnte nicht erstellt werden. Der Code unten kann weiterhin verwendet werden.',
    ready:'Die Kamera auf den Einladungs- oder Antwort-QR des anderen Geräts richten.',starting:'Kamera wird geöffnet …',
    noCamera:'Kamerascannen ist hier nicht verfügbar. Ein QR-Bild lesen oder den Code verwenden.',
    permission:'Kamerazugriff abgelehnt. Zugriff erlauben, ein QR-Bild lesen oder den Code verwenden.',
    busy:'Die Kamera wird bereits verwendet. Die andere Kameraansicht stoppen oder ein QR-Bild lesen.',
    noQR:'Kein lesbarer QR gefunden. Ein scharfes Bild des vollständigen Codes verwenden.',
    invalid:'Dies ist kein gültiger Tihulu-Kopplungs-QR oder -Code.',badImage:'Das Bild konnte nicht gelesen werden. Einen PNG-, JPEG- oder WebP-Screenshot verwenden.',
    stopped:'Kamera gestoppt.',reading:'QR wird gelesen …',scanLabel:'Kameravorschau für Kopplungs-QR',qrLabel:'Tihulu-MIDI-Kopplungs-QR',
    stale:'Kopplung beendet. Für eine neue Verbindung eine neue Einladung erstellen.'}
};

export function mountPairingPanel(root,{language=()=> 'en',onRead,onReply,onOpen=()=>{}}) {
  root.innerHTML=`<div class="pair-actions pair-qr-actions">
    <button type="button" class="outline" id="peer-scan" data-qr-t="scan"></button>
    <button type="button" class="outline" id="peer-image" data-qr-t="image"></button>
    <input id="peer-image-file" type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden>
  </div>
  <div id="peer-invite" class="pair-invite" hidden><p data-qr-t="received"></p><button type="button" class="outline" id="peer-reply" data-qr-t="reply"></button></div>
  <div id="peer-scanner" class="pair-scanner" hidden>
    <video id="peer-video" autoplay muted playsinline></video>
    <button type="button" class="outline" id="peer-scan-stop" data-qr-t="stop"></button>
  </div>
  <p id="peer-qr-status" class="pair-help" role="status" aria-live="polite"></p>
  <figure id="peer-qr-card" class="pair-qr-card" hidden>
    <figcaption id="peer-qr-caption"></figcaption><canvas id="peer-qr" role="img"></canvas>
    <p id="peer-qr-help" class="pair-help"></p>
    <button type="button" class="outline" id="peer-link" data-qr-t="link"></button>
    <textarea id="peer-link-value" class="pair-code" readonly spellcheck="false" hidden></textarea>
  </figure>`;
  const get=id=>root.querySelector('#'+id);
  const t=key=>(words[document.documentElement.dataset.desktopLanguage || language()] || words.en)[key];
  const manual=document.getElementById('peer-manual');
  let code='',link='',role='',pendingInvite=false,busy=false,state='',message='';
  let paintGeneration=0,scanGeneration=0,stream=null,timer=null,scanning=false;
  let importGeneration=0,disposed=false;
  let gridModules=0;
  const video=get('peer-video');
  function fitQR() {
    const card=get('peer-qr-card');
    if(card.hidden || !gridModules)return;
    const style=getComputedStyle(card), available=Math.min(420,card.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight));
    const ratio=Math.max(1,window.devicePixelRatio || 1);
    const cell=Math.floor(available*ratio/gridModules);
    // Integer physical pixels per module avoid blurring finder patterns when
    // a narrow phone or an embedded window shrinks the QR.
    if(cell>0)get('peer-qr').style.width=(cell*gridModules/ratio)+'px';
  }
  const resize=typeof ResizeObserver==='function'?new ResizeObserver(fitQR):null;
  resize?.observe(get('peer-qr-card'));
  function notice(key) {message=key;get('peer-qr-status').textContent=key?t(key):'';}
  function refresh() {
    for(const node of root.querySelectorAll('[data-qr-t]'))node.textContent=t(node.dataset.qrT);
    if(manual)manual.querySelector('summary').textContent=t('manual');
    get('peer-qr').setAttribute('aria-label',t('qrLabel'));
    video.setAttribute('aria-label',t('scanLabel'));
    get('peer-qr-caption').textContent=t(role==='A'?'answer':'offer');
    get('peer-qr-help').textContent=t(role==='A'?'answerHelp':'offerHelp');
    get('peer-invite').hidden=!pendingInvite;
    get('peer-reply').disabled=busy;
    get('peer-scan').disabled=busy || scanning;
    get('peer-image').disabled=busy;
    notice(message);
  }
  function stopCamera(showMessage=false,cancelImport=true) {
    if(cancelImport)++importGeneration;
    ++scanGeneration;clearTimeout(timer);timer=null;
    if(stream)for(const track of stream.getTracks())track.stop();
    stream=null;video.srcObject=null;scanning=false;
    get('peer-scanner').hidden=true;
    if(showMessage)notice('stopped');
    refresh();
  }
  async function read(text,{automatic=false}={}) {
    const generation=++importGeneration;
    try {
      const signal=await readPairingCode(text);
      if(disposed || generation!==importGeneration)return false;
      stopCamera(false,false);notice('');onOpen();
      await onRead(signal,{automatic});
      return true;
    }catch {
      if(!disposed && generation===importGeneration)notice('invalid');
      return false;
    }
  }
  async function startCamera() {
    if(busy || scanning || disposed)return;
    stopCamera();
    if(!navigator.mediaDevices?.getUserMedia || globalThis.isSecureContext===false) {
      notice('noCamera');return;
    }
    const generation=scanGeneration;
    scanning=true;get('peer-scanner').hidden=false;notice('starting');refresh();
    try {
      const acquired=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}},audio:false});
      if(disposed || generation!==scanGeneration){acquired.getTracks().forEach(track=>track.stop());return;}
      stream=acquired;video.srcObject=stream;await video.play();
      if(disposed || generation!==scanGeneration)return;
      notice('ready');
      const frame=document.createElement('canvas'),context=frame.getContext('2d',{willReadFrequently:true});
      async function tick() {
        if(disposed || generation!==scanGeneration)return;
        try {
          if(video.readyState>=2 && video.videoWidth) {
            const scale=Math.min(1,960/video.videoWidth);
            frame.width=Math.max(1,Math.round(video.videoWidth*scale));
            frame.height=Math.max(1,Math.round(video.videoHeight*scale));
            context.drawImage(video,0,0,frame.width,frame.height);
            const found=await decodeQRImage(frame);
            if(disposed || generation!==scanGeneration)return;
            if(found && await read(found,{automatic:true}))return;
          }
        }catch { /* A camera frame may disappear during visibility changes. */ }
        if(generation===scanGeneration)timer=setTimeout(tick,180);
      }
      void tick();
    }catch(error) {
      if(disposed || generation!==scanGeneration)return;
      stopCamera();notice(error?.name==='NotAllowedError'?'permission':error?.name==='NotReadableError'?'busy':'noCamera');
    }
  }
  get('peer-scan').onclick=startCamera;
  get('peer-scan-stop').onclick=()=>stopCamera(true);
  get('peer-image').onclick=()=>get('peer-image-file').click();
  get('peer-image-file').onchange=async()=>{
    const file=get('peer-image-file').files?.[0];get('peer-image-file').value='';
    if(!file || disposed)return;
    stopCamera();
    const generation=++importGeneration;
    if(file.size>15*1024*1024 || !/^image\/(png|jpeg|webp|gif)$/.test(file.type)){notice('badImage');return;}
    notice('reading');
    const url=URL.createObjectURL(file);
    try {
      const source=new Image();source.src=url;await source.decode();
      if(disposed || generation!==importGeneration)return;
      if(source.naturalWidth*source.naturalHeight>32000000)throw new Error('large-image');
      const found=await decodeQRImage(source);
      if(disposed || generation!==importGeneration)return;
      if(found)await read(found,{automatic:true});else notice('noQR');
    }catch {if(!disposed && generation===importGeneration)notice('badImage');}
    finally {URL.revokeObjectURL(url);}
  };
  get('peer-reply').onclick=()=>onReply();
  get('peer-link').onclick=async()=>{
    if(!link)return;
    try {await navigator.clipboard.writeText(link);notice('copied');}
    catch {const field=get('peer-link-value');field.hidden=false;field.value=link;field.focus();field.select();notice('copy');}
  };
  async function showCode(next) {
    if(next===code)return;
    code=next;role=next.split('.')[1] || '';link='';pendingInvite=false;
    const generation=++paintGeneration;
    get('peer-qr-card').hidden=true;get('peer-link-value').hidden=true;
    refresh();
    if(!code){notice('');return;}
    notice('preparing');
    try {
      const nextLink=await pairingLink(next);
      if(disposed || generation!==paintGeneration)return;
      // Draw off-screen: an obsolete asynchronous render must never replace a new QR.
      const canvas=document.createElement('canvas'),geometry=await drawPairingQR(canvas,nextLink);
      if(disposed || generation!==paintGeneration)return;
      const target=get('peer-qr');target.width=canvas.width;target.height=canvas.height;
      target.getContext('2d').drawImage(canvas,0,0);
      gridModules=geometry.modules+8;
      link=nextLink;get('peer-qr-card').hidden=false;fitQR();notice('');refresh();
    }catch(error) {
      if(disposed || generation!==paintGeneration)return;
      if(manual)manual.open=true;
      notice(/large|capacity|length|overflow/i.test(error?.message || '')?'large':'renderError');
    }
  }
  function hideCamera(){stopCamera();++importGeneration;}
  function visibility(){if(document.hidden)hideCamera();}
  function toggle(){if(!document.getElementById('pairing')?.open)hideCamera();}
  const dialog=document.getElementById('mixer'),pairing=document.getElementById('pairing');
  dialog?.addEventListener('close',hideCamera);pairing?.addEventListener('toggle',toggle);
  document.addEventListener('visibilitychange',visibility);window.addEventListener('pagehide',hideCamera);
  refresh();
  return {
    read,refresh,stopCamera,
    setInvite(value){pendingInvite=Boolean(value);refresh();},
    update({code:next,busy:working,state:nextState}) {
      busy=working;state=nextState;
      if(state==='connected') {
        stopCamera();pendingInvite=false;get('peer-qr-card').hidden=true;++paintGeneration;
        code=next || '';notice('');refresh();return;
      }
      void showCode(next || '');refresh();
    },
    dispose(){disposed=true;hideCamera();++paintGeneration;resize?.disconnect();
      dialog?.removeEventListener('close',hideCamera);pairing?.removeEventListener('toggle',toggle);
      document.removeEventListener('visibilitychange',visibility);window.removeEventListener('pagehide',hideCamera);}
  };
}
