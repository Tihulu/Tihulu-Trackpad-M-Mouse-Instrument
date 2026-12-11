// SPDX-License-Identifier: AGPL-3.0-or-later
// Scanned links are parsed locally and never followed. Only a fresh one-scan
// ticket can start the encrypted reply path in the mixer.
import {pairingLink,readPairingCode,drawPairingQR,decodeQRImage} from './pairing-qr.js';
import {readAutoTicket} from './pairing-auto.js';
import {internetLink,readInternetTicket} from './pairing-internet.js';

const words={
  en:{scan:'Scan QR',image:'Read QR image',stop:'Stop camera',manual:'Use a code instead',reply:'Create reply QR',
    quick:'Connect phone',backup:'Two QR codes or manual pairing',offlineOffer:'Create offline invite QR',
    guide:'Choose where to play, then scan one QR with your phone.',
    bank:'Play through this computer’s sound bank',bankHint:'Follow the phone’s instruments, drums and controls. No MIDI port required.',
    monitor:'Also play on this phone',bankLive:'Playing through this computer',bankPhone:'Connected to the computer’s sound bank. Play an instrument or change its sound.',
    bankFailed:'Could not start audio. Enable sound on this computer and try again.',
    bankBoth:'Computer sound bank and MIDI are on',bankWaiting:'Waiting for the first instrument',
    usbNetwork:'iPhone USB tethering · Experimental',usbPair:'Try local QR over USB tethering',
    usbGuide:'Use a data cable, trust the Mac and enable Personal Hotspot. Confirm iPhone USB in Mac Network settings. Turn off Wi-Fi on the Mac before pairing to test the cable. This uses local WebRTC and cannot verify the route or force USB. Safari cannot act as a USB MIDI device. One-scan setup needs internet and may use mobile data.',
    local:'Same Wi-Fi',online:'Different networks',internet:'Internet QR · Beta',onlineOffer:'Scan to pair over the internet',
    onlineWaiting:'Waiting for your phone over the internet',onlineConnecting:'Connecting over the internet…',
    onlineFailed:'The internet connection ended or the relay is unavailable. Create a new Internet QR or use the same Wi-Fi.',
    onlineInfo:'Encrypted notes, sounds and controls travel via the public EMQX test service. Latency can vary. No audio is sent.',
    privacy:'Only the encrypted pairing reply uses ntfy.sh. Playing stays on your local network.',
    autoOffer:'Scan with your phone',autoHelp:'Open the link to pair automatically. The invite expires in 2 minutes.',
    startingAuto:'Preparing a one-time invitation…',sending:'Connecting to the computer…',delivered:'Waiting for the MIDI connection…',
    expired:'This invitation expired. Create a new QR on the computer.',
    offline:'Automatic pairing is unavailable. Scan the invite below, then scan the phone’s reply on this computer.',
    returnQR:'The computer did not connect automatically. Scan this reply in the original computer window.',
    occupied:'A connection is already active. Disconnect before joining a new invitation.',
    offlineHelp:'Scan the invite with your phone. Create a reply QR, then scan it in this same computer window.',
    waitingAuto:'Waiting for your phone',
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
    quick:'Telefon bağla',backup:'İki QR veya kodla eşleştir',offlineOffer:'Çevrimdışı davet QR’ı oluştur',
    guide:'Sesin nereden çıkacağını seç, ardından telefonunla tek QR kodunu tara.',
    bank:'Bu bilgisayarın ses bankasından çal',bankHint:'Telefonda seçtiğin enstrüman, davul ve kontrolleri izler. MIDI portu gerekmez.',
    monitor:'Telefonda da ses çal',bankLive:'Bu bilgisayarın ses bankası bağlı',bankPhone:'Bilgisayarın ses bankasına bağlandın. Bir enstrüman çal veya sesini değiştir.',
    bankFailed:'Ses başlatılamadı. Bu bilgisayarda sesi açıp tekrar dene.',
    bankBoth:'Bilgisayarın ses bankası ve MIDI açık',bankWaiting:'İlk enstrüman bekleniyor',
    usbNetwork:'iPhone USB internet paylaşımı · Deneysel',usbPair:'USB ağıyla yerel QR dene',
    usbGuide:'Veri kablosunu bağla, Mac’e güven ve Kişisel Erişim Noktası’nı aç. Mac’in Ağ ayarlarında iPhone USB bağlantısını kontrol et. Kabloyu denemek için eşleştirmeden önce Mac’te Wi-Fi’ı kapat. Yerel WebRTC kullanılır. Tarayıcı USB yolunu zorlayamaz veya doğrulayamaz. Safari, USB MIDI cihazı olarak çalışamaz. Tek QR internet gerektirir ve mobil veri kullanabilir.',
    local:'Aynı Wi-Fi',online:'Farklı ağlar',internet:'İnternet QR · Beta',onlineOffer:'İnternet üzerinden eşleşmek için tara',
    onlineWaiting:'İnternet üzerinden telefon bekleniyor',onlineConnecting:'İnternet üzerinden bağlanılıyor…',
    onlineFailed:'İnternet bağlantısı koptu veya sunucuya ulaşılamadı. Yeni İnternet QR kodu oluştur ya da aynı Wi-Fi ağını kullan.',
    onlineInfo:'Şifreli nota, enstrüman seçimi ve kontroller EMQX’in herkese açık test sunucusundan geçer. Gecikme değişebilir. Ses kaydı gönderilmez.',
    privacy:'Sadece şifreli eşleşme yanıtı ntfy.sh üzerinden gider. Çalarken yerel ağ kullanılır.',
    autoOffer:'Telefonunla tara',autoHelp:'Otomatik eşleşmek için bağlantıyı aç. Davet 2 dakika geçerli.',
    startingAuto:'Tek kullanımlık davet hazırlanıyor…',sending:'Bilgisayara bağlanılıyor…',delivered:'MIDI bağlantısı bekleniyor…',
    expired:'Davetin süresi doldu. Bilgisayarda yeni bir QR oluştur.',
    offline:'Otomatik eşleşme kullanılamıyor. Aşağıdaki daveti telefonla tara, sonra telefondaki yanıtı bu bilgisayarla tara.',
    returnQR:'Bilgisayar otomatik bağlanamadı. Bu yanıtı daveti oluşturan bilgisayar penceresinde tara.',
    occupied:'Etkin bir bağlantı var. Yeni davete katılmak için önce bağlantıyı kes.',
    offlineHelp:'Daveti telefonunla tara. Yanıt QR’ı oluşturup bilgisayardaki bu pencerede tara.',
    waitingAuto:'Telefon bekleniyor',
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
    quick:'Telefon verbinden',backup:'Zwei QR-Codes oder manuelle Kopplung',offlineOffer:'Offline-Einladungs-QR erstellen',
    guide:'Wähle den Ausgang und scanne einen QR-Code mit dem Telefon.',
    bank:'Klangbank dieses Computers nutzen',bankHint:'Folgt Instrumenten, Drums und Reglern des Telefons. Kein MIDI-Anschluss nötig.',
    monitor:'Auch auf dem Telefon spielen',bankLive:'Klangbank dieses Computers verbunden',bankPhone:'Klangbank des Computers verbunden. Spiele oder ändere den Klang am Telefon.',
    bankFailed:'Audio konnte nicht starten. Aktiviere den Ton und versuche es erneut.',
    bankBoth:'Klangbank und MIDI aktiv',bankWaiting:'Warte auf das erste Instrument',
    usbNetwork:'iPhone USB-Tethering · Experimentell',usbPair:'Lokalen QR-Code über USB-Netz testen',
    usbGuide:'Datenkabel anschließen, dem Mac vertrauen und persönlichen Hotspot aktivieren. iPhone USB in den Mac-Netzwerkeinstellungen prüfen. Zum Test WLAN am Mac vor dem Koppeln ausschalten. WebRTC kann USB weder erzwingen noch bestätigen. Safari kann kein USB-MIDI-Gerät emulieren. Ein QR-Code erfordert Internet und kann mobile Daten nutzen.',
    local:'Gleiches WLAN',online:'Verschiedene Netze',internet:'Internet-QR · Beta',onlineOffer:'Zum Koppeln über das Internet scannen',
    onlineWaiting:'Warte über das Internet auf das Telefon',onlineConnecting:'Internetverbindung wird hergestellt…',
    onlineFailed:'Internetverbindung getrennt oder Dienst nicht erreichbar. Neuen Internet-QR erstellen oder gleiches WLAN verwenden.',
    onlineInfo:'Verschlüsselte Noten, Klangwahl und Regler laufen über den öffentlichen EMQX-Testserver. Latenz kann variieren. Kein Audiostream.',
    privacy:'Nur die verschlüsselte Antwort läuft über ntfy.sh. Beim Spielen bleibt alles im lokalen Netz.',
    autoOffer:'Mit dem Telefon scannen',autoHelp:'Öffne den Link zum automatischen Koppeln. Die Einladung gilt 2 Minuten.',
    startingAuto:'Einmalige Einladung wird vorbereitet…',sending:'Verbindung zum Computer wird hergestellt…',delivered:'Warte auf die MIDI-Verbindung…',
    expired:'Diese Einladung ist abgelaufen. Erstelle am Computer einen neuen QR-Code.',
    offline:'Automatische Kopplung nicht verfügbar. Scanne die Einladung mit dem Telefon und die Antwort dann an diesem Computer.',
    returnQR:'Keine automatische Verbindung. Scanne diese Antwort im ursprünglichen Computerfenster.',
    occupied:'Eine Verbindung ist bereits aktiv. Trenne sie, bevor du eine neue Einladung öffnest.',
    offlineHelp:'Einladung mit dem Telefon scannen, Antwort-QR erstellen und in diesem Computerfenster scannen.',
    waitingAuto:'Warte auf das Telefon',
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

export function mountPairingPanel(root,{language=()=> 'en',onRead,onReply,onOpen=()=>{},onTooLarge=()=>{}}) {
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
  const backup=document.getElementById('peer-backup');
  const get=id=>root.querySelector('#'+id) || backup?.querySelector('#'+id);
  if(backup)backup.querySelector('#peer-scan-slot').append(root.querySelector('.pair-qr-actions'));
  const t=key=>(words[document.documentElement.dataset.desktopLanguage || language()] || words.en)[key];
  const manual=document.getElementById('peer-manual');
  let code='',link='',role='',ticket='',pendingInvite=false,busy=false,state='',message='',quickStatus='';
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
    for(const node of (root.closest('#pair-panel')||root).querySelectorAll('[data-qr-t]'))node.textContent=t(node.dataset.qrT);
    const quick=document.getElementById('peer-quick-status');
    if(quick)quick.textContent=quickStatus?t(quickStatus):'';
    if(manual)manual.querySelector('summary').textContent=t('manual');
    get('peer-qr').setAttribute('aria-label',t('qrLabel'));
    video.setAttribute('aria-label',t('scanLabel'));
    const online=code.startsWith('TI1.');
    get('peer-qr-caption').textContent=t(online?'onlineOffer':ticket?'autoOffer':role==='A'?'answer':'offer');
    get('peer-qr-help').textContent=t(online || ticket?'autoHelp':role==='A'?'answerHelp':'offerHelp');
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
      const internet=readInternetTicket(text);
      const signal=internet || await readPairingCode(text);
      const token=readAutoTicket(text);
      if(token && !signal.startsWith('TM1.O.'))throw new Error('invalid-code');
      if(disposed || generation!==importGeneration)return false;
      stopCamera(false,false);notice('');onOpen();
      await onRead(signal,{automatic,ticket:token,internet});
      return true;
    }catch(error) {
      if(!disposed && generation===importGeneration)notice(error?.message==='expired'?'expired':'invalid');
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
  async function showCode(next,nextTicket) {
    if(next===code && nextTicket===ticket)return;
    code=next;role=next.split('.')[1] || '';link='';ticket=nextTicket;pendingInvite=false;
    const generation=++paintGeneration;
    get('peer-qr-card').hidden=true;get('peer-link-value').hidden=true;get('peer-link-value').value='';
    get('peer-qr').width=1;
    refresh();
    if(!code){notice('');return;}
    notice('preparing');
    try {
      const online=next.startsWith('TI1.');
      const nextLink=online?internetLink(next):await pairingLink(next)+(nextTicket?'&auto='+nextTicket:'');
      if(disposed || generation!==paintGeneration)return;
      // Draw off-screen: an obsolete asynchronous render must never replace a new QR.
      const canvas=document.createElement('canvas'),geometry=await drawPairingQR(canvas,nextLink);
      if(disposed || generation!==paintGeneration)return;
      const target=get('peer-qr');target.width=canvas.width;target.height=canvas.height;
      target.getContext('2d').drawImage(canvas,0,0);
      gridModules=geometry.modules+8;
      link=nextLink;get('peer-qr-card').hidden=false;fitQR();notice('');refresh();
      if(nextTicket || online)get('peer-qr-card').scrollIntoView({block:'nearest'});
    }catch(error) {
      if(disposed || generation!==paintGeneration)return;
      if(nextTicket){onTooLarge();return;}
      if(backup)backup.open=true;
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
  const localeObserver=new MutationObserver(refresh);
  localeObserver.observe(document.documentElement,{attributes:true,attributeFilter:['data-desktop-language']});
  refresh();
  return {
    read,refresh,stopCamera,
    setInvite(value){pendingInvite=Boolean(value);refresh();},
    update({code:next,busy:working,state:nextState,ticket:token='',status=''}) {
      busy=working;state=nextState;quickStatus=status;
      if(state==='connected') {
        stopCamera();pendingInvite=false;get('peer-qr-card').hidden=true;++paintGeneration;
        code='';ticket='';link='';get('peer-link-value').value='';get('peer-qr').width=1;notice('');refresh();return;
      }
      void showCode(next || '',token);refresh();
    },
    dispose(){disposed=true;hideCamera();++paintGeneration;resize?.disconnect();localeObserver.disconnect();
      dialog?.removeEventListener('close',hideCamera);pairing?.removeEventListener('toggle',toggle);
      document.removeEventListener('visibilitychange',visibility);window.removeEventListener('pagehide',hideCamera);}
  };
}
