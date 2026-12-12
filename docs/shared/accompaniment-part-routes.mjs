// SPDX-License-Identifier: AGPL-3.0-or-later
// Independent backing-instrument routes. A route is stored with its owner;
// voice releases always use the destination captured at the original note-on.
export const ACCOMPANIMENT_PARTS=Object.freeze(['arp','bass','drums']);
const modes=new Set(['follow','internal','midi','both']);
const base=Object.freeze({
  arp:Object.freeze({mode:'follow',port:'',channel:3,voice:'synth'}),
  bass:Object.freeze({mode:'follow',port:'',channel:4,voice:'bass'}),
  drums:Object.freeze({mode:'follow',port:'',channel:10,voice:'studio'})
});
const isChannel=n=>Number.isInteger(Number(n))&&Number(n)>=1&&Number(n)<=16;
export function normalizePartRoutes(raw,defaults={}){
  const result={};
  for(const key of ACCOMPANIMENT_PARTS){
    const value=raw?.[key],source=base[key];
    const channel=isChannel(value?.channel)?Number(value.channel):source.channel;
    result[key]={
      mode:modes.has(value?.mode)?value.mode:source.mode,
      port:typeof value?.port==='string'?value.port.slice(0,200):'',
      channel:key==='drums'?10:(channel===10?source.channel:channel),
      voice:typeof value?.voice==='string'&&value.voice.length<=70?value.voice:(defaults[key]??source.voice),
    };
  }
  return result;
}
// Returns a single target snapshot; never route a note-off through this function.
export function resolvePartRoute(raw,part,defaults){
  const source=defaults||{mode:'follow',port:'',channel:1,voice:'synth'};
  const route=normalizePartRoutes(raw)[part];
  if(!route||route.mode==='follow')return {...source};
  return {
    mode:route.mode,port:route.port,channel:route.channel,voice:route.voice,
    internal:route.mode==='internal'||route.mode==='both',
    midi:(route.mode==='midi'||route.mode==='both')&&Boolean(route.port),
  };
}
export function mountPartRouting({element,routes,ports=[],voices=[],drumVoices=[],lang='en',defaults={},onChange,onConnect}){
  let current=normalizePartRoutes(routes,defaults);
  const tr=(en,other)=>lang==='tr'?other:en;
  const section=document.createElement('details');
  section.className='accompaniment-part-routing';
  section.dataset.accompanimentRouting='true';
  const heading=document.createElement('summary');heading.textContent=tr('Independent instrument & MIDI routing','Bağımsız enstrüman ve MIDI yönlendirme');
  section.append(heading);
  const groups=document.createElement('div');groups.className='accompaniment-part-routing-grid';section.append(groups);
  const label=(title,field)=>{
    const l=document.createElement('label');l.style.display='grid';l.style.gap='.25rem';
    const name=document.createElement('span');name.textContent=title;l.append(name,field);return l;
  };
  const select=(options,value,change)=>{
    const field=document.createElement('select');
    for(const [id,title] of options){const option=document.createElement('option');option.value=String(id);option.textContent=String(title);field.add(option);}
    if(value&&!options.some(([id])=>id===value))field.add(new Option(tr('Missing: ','Bağlı değil: ')+value,value));
    field.value=value;
    field.addEventListener('change',()=>change(field.value));
    return field;
  };
  const update=(key,patch)=>{
    current=normalizePartRoutes({...current,[key]:{...current[key],...patch}},defaults);
    onChange?.(structuredClone(current));
    render();
  };
  function render(){
    groups.replaceChildren();
    for(const key of ACCOMPANIMENT_PARTS){
      const route=current[key];
      const row=document.createElement('fieldset');
      row.style.cssText='min-width:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:.5rem;padding:.65rem;margin:.5rem 0;border:1px solid currentColor;border-radius:.65rem';
      row.dataset.part=key;
      const legend=document.createElement('legend');legend.textContent={arp:tr('Arpeggio','Arpej'),bass:'Bass',drums:tr('Drum sequence','Davul sekansı')}[key];row.append(legend);
      row.append(label(tr('Output','Çıkış'),select([
        ['follow',tr('Follow main output','Ana çıkışı izle')],['internal',tr('Built-in','Dahili ses')],
        ['midi','MIDI'],['both',tr('Built-in + MIDI','Dahili + MIDI')]
      ],route.mode,value=>update(key,{mode:value}))));
      if(route.mode==='internal'||route.mode==='both'||route.mode==='follow'){
        const bank=key==='drums'?drumVoices:voices;
        if(bank.length)row.append(label(tr(key==='drums'?'Drum kit':'Built-in instrument',key==='drums'?'Davul seti':'Dahili enstrüman'),
          select(bank,route.voice,value=>update(key,{voice:value}))));
      }
      if(route.mode==='midi'||route.mode==='both'){
        row.append(label(tr('MIDI destination','MIDI çıkış portu'),select([
          ['',tr('Choose a destination','Çıkış seç')],...ports.map(p=>[p.id,p.name])
        ],route.port,value=>update(key,{port:value}))));
        if(key!=='drums')row.append(label(tr('MIDI channel','MIDI kanalı'),
          select(Array.from({length:16},(_,i)=>[String(i+1),String(i+1)]).filter(([id])=>id!=='10'),
            String(route.channel),value=>update(key,{channel:Number(value)}))));
        else {const text=document.createElement('p');text.textContent=tr('GM drums · channel 10','GM davul · kanal 10');row.append(text);}
      }
      groups.append(row);
    }
    const help=document.createElement('p');
    help.style.cssText='font-size:.8rem;opacity:.8;margin:.5rem 0';
    help.textContent=tr('Each part follows the same rhythm clock, but its own sound, port and channel. Changing a route releases the old destination first. Select a connected MIDI port to send notes.',
      'Tüm parçalar aynı ritim saatini izler; her birinin sesi, portu ve kanalı ayrıdır. Çıkış değişince eski notalar bırakılır. MIDI için bağlı port seç.');
    groups.append(help);
    if(onConnect){const button=document.createElement('button');button.type='button';button.textContent=tr('Connect / refresh MIDI','MIDI bağla / yenile');button.onclick=onConnect;groups.append(button);}
  }
  render();
  element.querySelector('[data-accompaniment-routing]')?.remove();
  element.append(section);
  return {get value(){return structuredClone(current);},set(value){current=normalizePartRoutes(value,defaults);render();},refresh(nextPorts,language){ports=nextPorts;lang=language;render();},destroy(){section.remove();}};
}
