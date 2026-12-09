// SPDX-License-Identifier: AGPL-3.0-or-later
// No second audio engine: this adapter edits the instrument already owned by Swift.
import {mountMidiPanel} from './midi-panel.js';
import {createMidiPanel} from './panel-template.js';
import {MidiManager} from './midi.js';
import {controlCC,canonicalPanelAction} from './panel-controls.js';
import {normalizeNoteRange} from './note-range.js';
import {profilesFromHost,selectInstrumentProfile} from './instrument-profiles.js';

async function openNativePanel() {
  const host=globalThis.webkit?.messageHandlers?.nativePanel;
  if(!host)throw new Error('Open this MIDI panel from its instrument.');
  let state=await host.postMessage('snapshot'), closed=false, reading=false, releasing=false, withdrew=null;
  const midi=new MidiManager(), pendingRanges=new Map(), claims=new Map();
  const root=createMidiPanel(), status=document.getElementById('native-status');
  root.open=true;document.getElementById('native-panel').append(root);
  const report=error=>{if(!closed)status.textContent=error?.message??String(error);};
  const request=body=>host.postMessage(body).then(result=>{
    if(result===false&&body.type!=='export')report(new Error(state.language==='tr'?'Bu kontrol şu anda kullanılamıyor.':'This control is unavailable in the current instrument.'));
    return result;
  }).catch(error=>{report(error);throw error;});
  const destination=(channel,action)=>{
    action=canonicalPanelAction(action);
    const cc=action==='sustain'?64:controlCC[action]??Number(/^cc:(\d+)$/.exec(action)?.[1]);
    return (channel-1)+'/'+(action==='pitch'?'pitch':'cc:'+cc);
  };
  midi.setPeerOutput(bytes=>{
    const target=(bytes[0]&15)+'/'+((bytes[0]&240)===224?'pitch':'cc:'+bytes[1]);
    // Older presets can contain both a named control and its custom-CC alias.
    // Only the last local owner withdraws the native claim on that destination.
    const withdraw=releasing&&![...claims.values()].includes(target);
    if(withdraw)withdrew=target;
    void request({type:'control',bytes:Array.from(bytes),release:withdraw}).catch(()=>{});
  });
  const routes={};
  const routeInfo=part=>state.routes.find(route=>route.id===part);
  function synchronize(next) {
    state=next;
    document.documentElement.lang=state.language??'en';
    for(const key of Object.keys(routes))if(!routeInfo(key))delete routes[key];
    for(const route of state.routes) {
      const current={mode:route.mode,output:'peer-midi',channel:route.channel,
        available:route.available,actions:route.actions??[],label:route.label};
      if(JSON.stringify(routes[route.id])!==JSON.stringify(current))routes[route.id]=current;
    }
  }
  synchronize(state);
  const engine={
    routes,
    ports:()=>({outputs:state.routes.some(route=>route.available&&route.mode!=='internal')
      ?[{id:'peer-midi',name:state.port??'MIDI output'}]:[]}),
    control:(part,action,value,owner)=>{
      const route=routeInfo(part);if(!route?.available)return;
      const id=part+'/'+owner;claims.set(id,destination(route.channel,action));
      if(!midi.control('peer-midi',route.channel,action,value,id))claims.delete(id);
    },
    releaseControl:(part,owner)=>{
      const id=part+'/'+owner,target=claims.get(id);claims.delete(id);
      releasing=true;withdrew=null;try{midi.releaseOwner(id);}finally{releasing=false;}
      // MIDI byte deduplication can omit an unchanged neutral value; ownership
      // still has to be withdrawn so a physical controller may take over.
      if(target&&withdrew!==target&&![...claims.values()].includes(target)) {
        const [channel,kind]=target.split('/'),bytes=kind==='pitch'?[224+Number(channel),0,64]
          :[176+Number(channel),Number(kind.slice(3)),0];
        void request({type:'control',bytes,release:true}).catch(()=>{});
      }
    },
    getNoteRange:part=>pendingRanges.has(part)?pendingRanges.get(part).range:routeInfo(part)?.range??null,
    defaultNoteRange:part=>routeInfo(part)?.defaultRange??{low:0,high:127},
    setNoteRange:(part,value)=>{
      const range=normalizeNoteRange(value),route=routeInfo(part);
      if(range===undefined||!route?.available||!route.rangeAvailable)return false;
      const token={range};pendingRanges.set(part,token);
      void request({type:'range',part,range}).then(accepted=>{
        if(accepted!==false)for(const item of state.routes)item.range=range;
      }).catch(()=>{}).finally(()=>{
        if(pendingRanges.get(part)===token)pendingRanges.delete(part);
        if(!closed)panel.refresh();
      });
      return true;
    }
  };
  const panel=mountMidiPanel(root,{engine,perform:fn=>fn(),language:()=>state.language??'en',
    currentPart:()=>state.routes[0]?.id,targetLabels:part=>routeInfo(part)?.label??part,
    storageKey:state.storageKey,
    getProfile:route=>selectInstrumentProfile(profilesFromHost(state.profile),route.channel),
    canControl:(part,spec)=>{
      const route=routeInfo(part);
      return Boolean(route?.available&&(route.mode!=='internal'||route.actions?.includes(spec.action)));
    },
    canSetNoteRange:part=>Boolean(routeInfo(part)?.available&&routeInfo(part)?.rangeAvailable),
    exportFile:(filename,text)=>request({type:'export',filename,text})
  });
  if(state.routes.length===1)root.querySelector('#panel-part').closest('label').hidden=true;
  async function refresh() {
    if(reading||closed)return;reading=true;
    try {const next=await host.postMessage('snapshot');if(!closed){synchronize(next);panel.refresh();}}
    catch(error){report(error);}
    finally{reading=false;}
  }
  const timer=setInterval(refresh,750);
  window.addEventListener('pagehide',()=>{
    if(closed)return;closed=true;clearInterval(timer);panel.destroy();
    void host.postMessage({type:'release'}).catch(()=>{});
  },{once:true});
}
openNativePanel().catch(error=>{document.getElementById('native-status').textContent=error.message;});
