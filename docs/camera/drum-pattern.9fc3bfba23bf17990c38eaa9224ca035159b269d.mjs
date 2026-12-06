// SPDX-License-Identifier: AGPL-3.0-or-later
const tracks = [
  {id:'kick', note:36, en:'Kick', tr:'Bas davul', beats:[0,8]},
  {id:'snare', note:38, en:'Snare', tr:'Trampet', beats:[4,12]},
  {id:'hat', note:42, en:'Hi-hat', tr:'Hi-hat', beats:[0,2,4,6,8,10,12,14]},
  {id:'lowTom', note:45, en:'Low tom', tr:'Kalın tom', beats:[]},
];
export function normalizeDrumPattern(raw) {
  const rows = {};
  for (const {id,beats} of tracks) {
    const row = raw?.rows?.[id];
    rows[id] = Array.from({length:16}, (_,i) => Array.isArray(row) ? row[i] === true : beats.includes(i));
  }
  return {enabled:raw?.enabled === true, rows};
}
export function drumsAtStep(pattern, step) {
  if (!pattern?.enabled || !Number.isInteger(step) || step < 0 || step >= 16) return [];
  return tracks.filter(t => pattern.rows[t.id][step]).map(({id,note}) => ({id, note, velocity:step % 4 === 0 ? 112 : 88}));
}
export function mountDrumPattern(element, {pattern,lang='en',onChange=()=>{}}={}) {
  let state = normalizeDrumPattern(pattern), language = lang, current = -1;
  const enable = document.createElement('input');
  enable.type = 'checkbox';
  const caption = document.createElement('span'), label = document.createElement('label');
  label.className = 'drum-enable'; label.append(enable,caption);
  const grid = document.createElement('div');
  grid.className = 'drum-pattern-grid';
  element.replaceChildren(label,grid);
  const rows = tracks.map(track => {
    const name = document.createElement('span'), row = document.createElement('div');
    row.className = 'drum-pattern-row';
    const cells = Array.from({length:16}, (_,i) => {
      const button = document.createElement('button');
      button.type = 'button'; button.textContent = String(i+1);
      button.addEventListener('click', () => {
        state.rows[track.id][i] = !state.rows[track.id][i];
        paint(); onChange(normalizeDrumPattern(state));
      });
      row.append(button); return button;
    });
    grid.append(name,row); return {track,name,cells};
  });
  function paint() {
    const tr = language === 'tr';
    caption.textContent = tr ? 'Davul sekansörü' : 'Drum sequencer'; enable.checked = state.enabled;
    for (const {track,name,cells} of rows) {
      name.textContent = tr ? track.tr : track.en;
      cells.forEach((button,i) => {
        button.setAttribute('aria-label', name.textContent + (tr ? ', adım ' : ', step ') + (i+1));
        button.setAttribute('aria-pressed', String(state.rows[track.id][i]));
        button.classList.toggle('drum-current', state.enabled && i === current);
      });
    }
  }
  enable.addEventListener('change', () => {state.enabled = enable.checked; paint(); onChange(normalizeDrumPattern(state));});
  paint();
  return {
    set(next, nextLang=language) {state = normalizeDrumPattern(next); language = nextLang; paint();},
    step(index) {
      if (index === current) return;
      for (const {cells} of rows) {
        cells[current]?.classList.remove('drum-current');
        if (state.enabled) cells[index]?.classList.add('drum-current');
      }
      current = index;
    },
  };
}

const patternLabels = {
  off:['Off','Kapalı'], up:['Ascending','Çıkıcı'], down:['Descending','İnici'], updown:['Up and down','Çıkıcı ve inici'],
  pulse:['Chord pulses','Akor vuruşları'],house:['House','House'],synthwave:['Synthwave','Synthwave'],
  root:['Root','Kök'],octave:['Octaves','Oktavlar'],groove:['Groove','Groove'],arp:['Arpeggio','Arpej'],disco:['Disco','Disko'],dub:['Dub','Dub'],
};
export function normalizeParts(raw, patterns, slot=0) {
  return {
    source:Number.isInteger(raw?.source) && raw.source>=0 && raw.source<4 ? raw.source : slot,
    dry:raw?.dry !== false,
    arp:patterns.synth.includes(raw?.arp) ? raw.arp : 'off',
    bass:patterns.bass.includes(raw?.bass) ? raw.bass : 'off',
    drums:normalizeDrumPattern(raw?.drums),
  };
}
export function mountPartControls(element,{value,patterns,lang,players,onChange}) {
  let config = normalizeParts(value,patterns);
  const ix = lang === 'tr' ? 1 : 0;
  const form = document.createElement('div');
  form.className='accomp-fields'; element.replaceChildren(form);
  const save = patch => { config = {...config,...patch}; onChange(config); };
  function select(key,title,options) {
    const label=document.createElement('label'), input=document.createElement('select');
    label.textContent=title[ix]; input.setAttribute('aria-label',title[ix]);
    for (const [value,text] of options) input.append(new Option(text,value));
    input.value=String(config[key]);
    input.addEventListener('change',()=>save({[key]:key==='source' ? Number(input.value) : input.value}));
    label.append(input); form.append(label);
  }
  if(players) select('source',['Chord source','Akor kaynağı'],players.map(p=>[p.id,(ix?'Oyuncu ':'Player ')+(p.id+1)+' · '+p.name]));
  for (const [key,part,title] of [['arp','synth',['Arpeggiator','Arpejatör']],['bass','bass',['Bass','Bas']]])
    select(key,title,['off',...patterns[part]].map(id=>[id,patternLabels[id][ix]]));
  const label=document.createElement('label'), dry=document.createElement('input');
  dry.type='checkbox'; dry.checked=config.dry; label.className='drum-enable';
  dry.addEventListener('change',()=>save({dry:dry.checked}));
  label.append(dry,ix?'Akoru da seslendir':'Sound the played chord'); element.append(label);
  const drums=document.createElement('div'); element.append(drums);
  return mountDrumPattern(drums,{lang,pattern:config.drums,onChange:drums=>save({drums})});
}
