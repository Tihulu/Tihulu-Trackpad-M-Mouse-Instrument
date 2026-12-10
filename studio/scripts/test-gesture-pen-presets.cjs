// Rehearse musician-facing kit edits against the real DOM, audio and MIDI route.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {localPage,launchChrome,installMeasurements}=require('./test-gesture-pen-camera.cjs');

test('Air Drums kit history, per-piece controls and portable presets preserve the playing setup', {timeout:30000},async t=>{
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'tihulu-pen-presets-'));
  const local=process.env.PEN_STUDIO_URL?null:await localPage();
  const {chrome,call}=launchChrome(directory);
  const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  try {
    const {targetId}=await call('Target.createTarget',{url:'about:blank'});
    const {sessionId}=await call('Target.attachToTarget',{targetId,flatten:true});
    const send=(method,params={})=>call(method,params,sessionId);
    await send('Page.enable');
    await send('Page.addScriptToEvaluateOnNewDocument',{source:'('+installMeasurements.toString()+')()'});
    await send('Page.navigate',{url:process.env.PEN_STUDIO_URL||local.url});
    const read=async expression=>{
      const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});
      if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description??result.exceptionDetails.text);
      return result.result.value;
    };
    const element=id=>'document.getElementById('+JSON.stringify(id)+')';
    const click=id=>read(element(id)+'.click()');
    const select=(id,value)=>read(`{const el=${element(id)};el.value=${JSON.stringify(value)};el.dispatchEvent(new Event('change',{bubbles:true}));}`);
    const record=()=>read("JSON.parse(localStorage.getItem('tihulu.airDrums.penKit.v1'))");
    const piece=(kit,id)=>kit.zones.find(zone=>zone.id===id);
    const geometry=zone=>[zone.x,zone.y,zone.width,zone.height];
    async function until(expression,message=expression) {
      for(let attempt=0;attempt<80;attempt++){if(await read(expression))return;await pause(40);}
      assert.fail(message+' · '+JSON.stringify(await read('window.penEvidence?.errors')));
    }
    async function importKit(value) {
      await read(`{const data=new DataTransfer();data.items.add(new File([${JSON.stringify(JSON.stringify(value))}],'kit.json',{type:'application/json'}));
        const el=${element('importPenKit')};el.files=data.files;el.dispatchEvent(new Event('change',{bubbles:true}));}`);
      await until(element('importPenKit')+".value==='' && "+element('penPresetStatus')+".textContent!==''");
      // File.text resolves asynchronously; the expected state is checked by the caller.
    }
    await until(element('penZones')+'?.children.length>0 && '+element('undoKit')+'!==null');
    assert.ok(await read(element('penKitSound')+'.options.length>=20'));
    assert.ok(await read(element('zoneSound')+'.options.length>=80'));
    await select('penKitSound','darbuka');
    assert.deepEqual(await read("Array.from(document.querySelectorAll('#penZones [data-zone]'),el=>el.dataset.sound)"),
      ['darbukaKa','darbukaTek','darbukaDum','bendirDum']);
    await click('penEdit');
    await read(`(()=>{const field=document.querySelector('[data-lane="1"]');field.value='davulCubuk';field.dispatchEvent(new Event('change',{bubbles:true}));})()`);
    await select('penKitSound','brushes');
    assert.equal(await read("document.querySelector('[data-zone=lane-1]').dataset.sound"),'brushTap');
    await click('undoKit');
    assert.equal(await read("document.querySelector('[data-zone=lane-1]').dataset.sound"),'davulCubuk');
    assert.equal(await read("document.querySelector('#pads .pad').dataset.sound"),'darbukaDum');
    await click('redoKit');
    assert.equal(await read("document.querySelector('#pads .pad').dataset.sound"),'jazzKick');
    await select('penKitSound','studio');
    await select('penSurface','kit');await click('penEdit');await select('zoneChoice','snare');
    const original=await record(),originalSnare=piece(original,'snare');
    const cameraSettings=await read("localStorage.getItem('tihulu.handStudio.penCamera.v1')");
    await select('zoneSound','cowbell');await select('zoneLevel','40');await click('zoneMute');
    await select('zoneX','31');await select('zoneY','48');
    const edited=await record();
    assert.equal(piece(edited,'snare').sound,'cowbell');
    assert.deepEqual(edited.mixer.snare,{gain:.4,muted:true});
    await select('swapZone','kick');await click('swapPositions');
    const swapped=await record();
    assert.deepEqual(geometry(piece(swapped,'snare')),geometry(piece(edited,'kick')));
    assert.deepEqual(geometry(piece(swapped,'kick')),geometry(piece(edited,'snare')));
    assert.equal(piece(swapped,'snare').sound,'cowbell');
    assert.deepEqual(swapped.mixer.snare,edited.mixer.snare);
    await click('resetZone');
    const reset=await record();
    assert.deepEqual(geometry(piece(reset,'snare')),geometry(originalSnare));
    assert.equal(piece(reset,'snare').sound,'cowbell');
    assert.deepEqual(reset.mixer.snare,edited.mixer.snare);
    await click('undoKit');assert.deepEqual(await record(),swapped);
    await click('redoKit');assert.deepEqual(await record(),reset);

    // A canceled pointer capture rolls the visible preview back without adding
    // a history entry or persisting a partial move.
    const pointer=await read(`(()=>{const box=document.querySelector('[data-zone="snare"]').getBoundingClientRect();return {x:box.x+box.width*.4,y:box.y+box.height*.4};})()`);
    await send('Input.dispatchMouseEvent',{type:'mousePressed',...pointer,button:'left',buttons:1,clickCount:1});
    await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:pointer.x+28,y:pointer.y-15,button:'left',buttons:1});
    await read("document.querySelector('[data-zone=snare]').dispatchEvent(new PointerEvent('pointercancel',{bubbles:true,pointerId:1,button:0}))");
    await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:pointer.x+28,y:pointer.y-15,button:'left',buttons:0,clickCount:1});
    assert.deepEqual(await record(),reset);
    assert.deepEqual(await read("(()=>{const el=document.querySelector('[data-zone=snare]');return [parseFloat(el.style.left),parseFloat(el.style.top)];})()"),
      [originalSnare.x*100,originalSnare.y*100]);

    // Settings changes belong to history too: redo cannot overwrite a newer
    // voicing/mirror/surface selection after an undo.
    await select('zoneX','33');await click('undoKit');
    assert.equal(await read(element('redoKit')+'.disabled'),false);
    await select('penKitSound','house');
    assert.equal(await read(element('redoKit')+'.disabled'),true,'New voicing must invalidate redo');
    await click('undoKit');assert.equal(await read(element('penKitSound')+'.value'),'studio');
    await click('redoKit');assert.equal(await read(element('penKitSound')+'.value'),'house');
    const beforeMirror=await record();await click('penMirror');
    await click('undoKit');assert.deepEqual(await record(),beforeMirror);
    const beforeSurface=await record();await select('penSurface','lanes');
    await click('undoKit');assert.deepEqual(await record(),beforeSurface);
    await select('penKitSound','studio');

    await read(element('penKitName')+".value='Quiet snare setup'");await click('savePenKit');
    const saved=await record();
    await select('zoneX','51');await click('zoneMute');
    await click('enableSound');await select('drumOutput','both');await click('scanDrumMIDI');
    await until(element('drumPort')+".value==='verified-kit-out'");
    await read('penEvidence.messages.length=0');
    await click('loadPenKit');
    assert.equal(await read(element('penEdit')+".getAttribute('aria-pressed')"),'true');
    assert.deepEqual(await record(),saved);
    assert.deepEqual(await read('penEvidence.noteOns()'),[],'Loading a kit must stay silent');
    await click('penPlay');
    await read("document.querySelector('[data-zone=snare]').click()");
    assert.deepEqual(await read('penEvidence.noteOns()'),[],'Muted pointer/keyboard activation must not send MIDI');
    await click('penEdit');await select('zoneChoice','snare');await click('zoneMute');await click('penPlay');
    await read("document.querySelector('[data-zone=snare]').click()");
    assert.deepEqual(await read('penEvidence.noteOns().map(message=>message.bytes)'),[[153,56,43]],'Piece level must reach the actual MIDI velocity '+JSON.stringify(await read("({kit:JSON.parse(localStorage.getItem('tihulu.airDrums.penKit.v1')),sound:soundStatus.textContent,midi:drumMidiStatus.textContent,edit:penEdit.getAttribute('aria-pressed'),errors:penEvidence.errors})")));
    await select('drumCurve','fixed');await select('drumFixedVelocity','100');
    await read('penEvidence.messages.length=0');
    await read("document.querySelector('[data-zone=snare]').click()");
    assert.deepEqual(await read('penEvidence.noteOns().map(message=>message.bytes)'),[[153,56,40]],'A fixed velocity must still respect each piece level');
    await click('penEdit');await click('zoneMute');await click('penPlay');
    await read('penEvidence.messages.length=0');
    await read("document.querySelector('[data-zone=snare]').click()");
    assert.deepEqual(await read('penEvidence.noteOns()'),[],'Fixed velocity must never unmute a piece');
    await select('drumCurve','natural');

    const beforeImport=await record();
    await importKit({format:'tihulu-air-drums',version:1,kit:{...beforeImport,zones:[beforeImport.zones[0],beforeImport.zones[0]]}});
    await until(element('penPresetStatus')+".textContent.includes('invalid')");
    assert.deepEqual(await record(),beforeImport,'A malformed preset must not partially replace the kit');
    const imported={format:'tihulu-air-drums',version:1,name:'Travel kit',kit:{...saved,
      zones:saved.zones.map(zone=>zone.id==='snare'?{...zone,x:.12,y:.42}:zone),
      camera:{permission:'granted'},midi:{destination:'untrusted-file-port'}}};
    await read('penEvidence.messages.length=0');await importKit(imported);
    await until(element('penPresetStatus')+".textContent.includes('Kit imported')");
    const loaded=await record();
    assert.equal(piece(loaded,'snare').x,.12);
    assert.deepEqual(loaded.mixer.snare,{gain:.4,muted:true});
    assert.equal(await read(element('penEdit')+".getAttribute('aria-pressed')"),'true');
    assert.deepEqual(await read('penEvidence.noteOns()'),[]);
    assert.equal(await read("localStorage.getItem('tihulu.handStudio.penCamera.v1')"),cameraSettings,'Import must not alter camera calibration');
    assert.equal(await read(element('drumPort')+'.value'),'verified-kit-out');
    assert.equal(loaded.camera,undefined);assert.equal(loaded.midi,undefined);
    await click('savePenKit');
    await read("window.lastKitExport=null;const create=URL.createObjectURL.bind(URL);URL.createObjectURL=blob=>{window.lastKitExport=blob;return create(blob)}");
    await click('exportPenKit');
    const exported=await read('lastKitExport.text().then(JSON.parse)');
    assert.equal(exported.format,'tihulu-air-drums');assert.equal(exported.name,'Travel kit');
    assert.deepEqual(exported.kit,loaded);
    await send('Page.reload');
    await until(element('savedPenKit')+'?.options.length===3 && '+element('penZones')+'?.children.length>0');
    assert.deepEqual(await record(),loaded,'Portable imported kit must survive reload');
    assert.equal(await read("localStorage.getItem('tihulu.handStudio.penCamera.v1')"),cameraSettings);
    assert.deepEqual(await read('penEvidence.errors'),[]);
    t.diagnostic('Verified geometry history, canceled pointer drag, sound/mixer preservation, MIDI mute/gain, saved-kit load, validated import/export and reload.');
  } finally {
    if(chrome.exitCode===null&&!chrome.signalCode){
      const exited=new Promise(resolve=>chrome.once('exit',resolve));
      await call('Browser.close').catch(()=>chrome.kill());await Promise.race([exited,pause(1200)]);
    }
    if(local)await new Promise(resolve=>local.server.close(resolve));
    fs.rmSync(directory,{recursive:true,force:true,maxRetries:3,retryDelay:50});
  }
});
