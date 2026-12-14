// SPDX-License-Identifier: AGPL-3.0-or-later
import {BUTTONS, sanitizePlayer} from './core.js?v=drum-kits-1';
import {normalizeBank} from './world-bank.js?v=xbox-tuning-1';
import {getScale, scaleLabel, groupLabel} from '../shared/world-scales.js';
import {SONG_REPERTOIRE, songTempoLabel} from '../camera/song-repertoire.mjs?v=song-tempos-1';
import {adaptSongKey, normalizeSongKey} from '../camera/song-key.mjs';
import {mountSongKey, songKeyCaption} from '../camera/song-key-control.mjs';
import {songPage,readOrder,legacyArrangement} from '../camera/song-sets.mjs';
import {songRhythm} from '../camera/song-rhythm.mjs';
import {drumStyleLabel} from './drum-pattern.mjs?v=drum-kits-1';
import {matchesSongSearch} from '../shared/song-search.mjs';
import {mountSongImport, readImportedSongs} from '../shared/song-import.mjs';

const keyPrefix = 'tihulu-gamepad-song-v1:';
const validId = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
const roles = ['pads', 'drums', 'helper'];
const cleanName = value => typeof value === 'string' ? value.trim().slice(0, 72) : '';

function musicalSettings(player) {
  const {role, customMode, kit, noteSound, chordSound, transpose, velocity, buttons, axes, padPreset, sequence, worldBank, accompaniment, chordPadLatch, transition, songId, songPage, songKey, songEdits} =
    sanitizePlayer(player, player.id);
  const {scale, tonic, voicing} = normalizeBank(worldBank, player.id);
  return {
    role, ...(customMode?{customMode:true}:{}), kit, noteSound, chordSound, transpose, velocity, buttons, axes, padPreset, scale, tonic, voicing,
    ...(songId ? {songId, songPage} : {}),
    ...(songKey ? {songKey} : {}),
    ...(songEdits ? {songEdits} : {}),
    ...(chordPadLatch ? {chordPadLatch:true} : {}),
    ...(transition ? {transition} : {}),
    ...(accompaniment ? {accompaniment:{...accompaniment,source:accompaniment.source===player.id?'self':accompaniment.source}} : {}),
    ...(sequence ? {sequence: {...sequence, source: sequence.source === player.id ? 'self' : sequence.source}} : {})
  };
}

// Port, bend channels, input calibration, player name and mix belong to the destination.
export function applyPersonal(player, record) {
  if(player.customMode){
    // A personal preset may contain other players' routing and drum gestures.
    // Custom only imports pitches into its four directional chord buttons.
    const incoming=record.settings?.buttons||{};
    const directions=[12,13,14,15],isPitched=b=>b?.type==='chord'||b?.type==='note';
    const original=directions.map(i=>incoming[i]);
    const pool=original.every(isPitched) ? original :
      SONG_BUTTONS.map(i=>incoming[i]).filter(isPitched).slice(0,4);
    if(!pool.length)return null;
    const buttons={...player.buttons};
    for(let i=0;i<Math.min(directions.length,pool.length);i++){
      const index=directions[i],previous=buttons[index]||{},source=pool[i];
      buttons[index]={...source,mode:previous.mode||source.mode||'hold'};
      if(previous.sound)buttons[index].sound=previous.sound;
      else delete buttons[index].sound;
    }
    const songId=typeof record.settings?.songId==='string'?record.settings.songId:undefined;
    return restoreSongButtons(sanitizePlayer({...player,buttons,padPreset:'custom',customMode:true,
      songId,songPage:0,songEdits:undefined,songKey:record.settings?.songKey},player.id));
  }
  const {scale, tonic, voicing, role, kit, transpose, velocity, buttons, axes, padPreset, sequence, accompaniment} = record.settings;
  const worldBank = normalizeBank({...normalizeBank(player.worldBank, player.id), scale, tonic, voicing}, player.id);
  return restoreSongButtons(sanitizePlayer({
    ...player, role, customMode:record.settings.customMode===true, kit, transpose, velocity, buttons, axes, padPreset, worldBank, chordPadLatch:record.settings.chordPadLatch===true,
    transition:record.settings.transition,
    songId:record.settings.songId, songPage:record.settings.songPage, songKey:record.settings.songKey, songEdits:record.settings.songEdits,
    noteSound:record.settings.noteSound ?? player.noteSound, chordSound:record.settings.chordSound ?? player.chordSound,
    accompaniment:accompaniment && {...accompaniment,source:accompaniment.source==='self'?player.id:accompaniment.source},
    sequence: sequence && {...sequence, source: sequence.source === 'self' ? player.id : sequence.source}
  }, player.id));
}

// Keep View, Menu and the stick switches independent of the song. User-assigned
// controls such as a sustain pedal also stay put across changes of set.
export const SONG_BUTTONS = Object.freeze([0,1,2,3,4,5,6,7,12,13,14,15]);
export const CUSTOM_CHORD_BUTTONS=Object.freeze([12,13,14,15]);
export const songSlots = player => player?.customMode ? [...CUSTOM_CHORD_BUTTONS] :
  SONG_BUTTONS.filter(i => player.buttons[i]?.type !== 'control');
export const songScope = player => 'gamepad-' + player.id;

export function playerSong(player, storage) {
  if (!player.songId) return null;
  const songs = player.songId.startsWith('imported-') ? readImportedSongs(storage) : SONG_REPERTOIRE;
  const song = songs.find(song => song.id === player.songId);
  return song ? adaptSongKey(song, player.songKey) : null;
}

function chordButton(chord) {
  const pitches = chord.notes.map(({midi, cents}) => midi + cents / 100);
  const label = chord.label.slice(0,32);
  return pitches.length === 1
    ? {type:'note', note:pitches[0], label}
    : {type:'chord', notes:pitches, label};
}
const fingerprint = button => JSON.stringify([button.label, button.notes ?? button.note]);

// Older sessions cached each physical button. Only replace a complete
// factory page, never an unknown manual assignment or imported score.
function matchesOldPage(player,song,slots) {
  if (!slots.length || song.origin==='imported') return false;
  const {steps,palette}=legacyArrangement(song);
  const start=player.songPage*slots.length;
  return start<steps.length && slots.every((id,i)=>{
    const chord=palette[steps[(start+i)%steps.length][0]];
    const original=fingerprint(chordButton(chord)), edit=player.songEdits?.[start+i];
    return fingerprint(player.buttons[id])===(edit?.base===original ? fingerprint(edit.button) : original);
  });
}

// Edited pages need their original indices, even for a pencil edit on a
// different page. A saved arrangement has priority in the common reader.
export function retainSongLayout(player,song) {
  return Boolean(player.songEdits) && matchesOldPage(player,song,songSlots(player));
}

export function restoreSongButtons(player) {
  if (!player.songId || player.songEdits || player.songId.startsWith('imported-')) return player;
  const song=playerSong(player), slots=songSlots(player), size=slots.length;
  if (!song || !matchesOldPage(player,song,slots)) return player;
  const {rows}=readOrder(song,size,songScope(player));
  const page=player.songPage*size<rows.length ? player.songPage : 0;
  const chords=songPage(song,size,page,songScope(player));
  return {...player,songPage:page,buttons:songButtons(player,slots,chords,page)};
}

// A pencil edit belongs to one step. Changing the chord at that step in
// Arrange takes precedence. Sound and duration stay with the physical pad.
export function rememberSongEdits(player, indices, storage, activeChords) {
  const song = playerSong(player,storage);
  if (!song) return;
  const slots = songSlots(player);
  if (!slots.length) return;
  const chords = activeChords || songPage(song, slots.length, player.songPage, songScope(player),{retainLayout:retainSongLayout(player,song)});
  const edits = player.songEdits || {};
  for (const index of indices) {
    const position = slots.indexOf(index), button = player.buttons[index];
    if (position < 0 || !['note','chord'].includes(button.type)) continue;
    const step = player.songPage * slots.length + position;
    const base = fingerprint(chordButton(chords[position]));
    if (base === fingerprint(button)) delete edits[step];
    else edits[step] = {base, button:{...button}};
  }
  if (Object.keys(edits).length) player.songEdits = edits;
  else delete player.songEdits;
}

export function songButtons(player, slots, chords, page = 0, resetDuration = false) {
  const buttons = {...player.buttons};
  for (const [position, chord] of chords.entries()) {
    const index = slots[position];
    const base = chordButton(chord), edit = !resetDuration && player.songEdits?.[page * slots.length + position];
    const mapping = edit && edit.base === fingerprint(base) ? edit.button : base;
    const mode = resetDuration ? 'hold' : player.buttons[index]?.mode || 'hold';
    buttons[index] = {...mapping, mode};
    delete buttons[index].sound;
    if (player.buttons[index]?.sound) buttons[index].sound = player.buttons[index].sound;
  }
  return buttons;
}

export function applyRepertoire(player, song) {
  const slots = songSlots(player);
  if (!slots.length) return null;
  const buttons = songButtons(player, slots, songPage(song, slots.length, 0, songScope(player)), 0, true);
  const worldBank=player.customMode ? player.worldBank : normalizeBank({
    ...normalizeBank(player.worldBank,player.id),scale:song.scaleId,tonic:song.tonicMidi
  },player.id);
  return sanitizePlayer({...player,role:'pads',padPreset:'custom',songId:song.id,songPage:0,
    songKey:normalizeSongKey(song,song.songKey),songEdits:undefined,
    // Preserve all other Custom-mode parameters, including current tuning.
    ...(player.customMode?{}:{transpose:0,worldBank}),buttons},player.id);
}

function readRecord(storage, key) {
  if (!key?.startsWith(keyPrefix) || !validId.test(key.slice(keyPrefix.length))) return null;
  try {
    const record = JSON.parse(storage.getItem(key));
    if (record?.version === 1 && key === keyPrefix + record.id && cleanName(record.name) &&
        roles.includes(record.settings?.role) && record.settings.buttons && record.settings.axes) return record;
  } catch { /* A damaged entry must not hide other saved songs. */ }
  return null;
}

export function personalSongs(storage) {
  const rows = [];
  if (storage) {
    for (let i = 0; i < storage.length; i++) {
      const item = readRecord(storage, storage.key(i));
      if (item) rows.push(item);
    }
  }
  return rows.sort((a,b) => a.name.localeCompare(b.name));
}

function makeId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  // The LAN player can run over HTTP, where randomUUID is unavailable.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2,'0')).join('');
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
}

export function saveSong(storage, name, player, replaceId) {
  name = cleanName(name);
  if (!name) throw Error('name');
  if (!storage) throw Error('storage');
  if (replaceId && !readRecord(storage, keyPrefix + replaceId)) throw Error('gone');
  if (personalSongs(storage).some(song => song.id !== replaceId && song.name.toLowerCase() === name.toLowerCase())) {
    throw Error('duplicate');
  }
  const id = replaceId || makeId();
  const record = {version:1, id, name, settings:musicalSettings(player)};
  storage.setItem(keyPrefix + id, JSON.stringify(record));
  return record;
}

export function openSongPresets({player, lang, storage, showModal, escapeHTML, options, mappingName, apply}) {
  const say = (en, tr) => lang === 'tr' ? tr : en;
  const factory = new Map();
  let personal = personalSongs(storage);
  let selected = '';
  const slot = player.id + 1;
  const saveLabel = say('Save current setup', 'Mevcut düzeni kaydet');
  const title = say('Song presets', 'Şarkı presetleri');
  const collectionOf = song => ['turkish','world'].includes(song.category) ? 'world' : song.category;
  const traditionOf = song => song.country || song.tradition || getScale(song.scaleId)?.group;
  const localizedTitle = song => lang==='tr' && song.titleTR ? song.titleTR : song.title;
  const regionNames = {Scotland:'İskoçya', England:'İngiltere', Mexico:'Meksika', Japan:'Japonya', Korea:'Kore', Indonesia:'Endonezya', Thailand:'Tayland', Bolivia:'Bolivya', Brazil:'Brezilya'};
  const traditionName = group => lang==='tr' ? (regionNames[group] || groupLabel(group,lang)) : group;
  const group = (label, items) => items.length
    ? '<optgroup label="' + escapeHTML(label) + '">' + options(items, selected) + '</optgroup>' : '';
  const $ = selector => document.querySelector(selector);
  const body = `<label class="field" for="song-search">${say('Search songs','Şarkı ara')}
    <input id="song-search" type="search" autocomplete="off" placeholder="${say('Title, artist or makam','Eser, sanatçı veya makam')}"></label>
    <div id="song-import"></div><div class="world-fields song-filters">
    <label>${say('Collection','Koleksiyon')}<select id="song-collection"></select></label>
    <label id="song-tradition-row" hidden>${say('Country or tradition','Ülke veya gelenek')}<select id="song-tradition"></select></label>
    <label id="song-jazz-row" hidden>${say('Jazz style','Caz türü')}<select id="song-jazz"></select></label>
    <label id="song-scale-row" hidden>${say('Scale / makam','Dizi / makam')}<select id="song-scale"></select></label>
    </div><div class="field" id="song-choice-row" hidden><label for="song-choice">${say('Preset','Preset')}</label>
    <select id="song-choice"></select></div><p id="song-results" class="field-help" role="status" aria-live="polite"></p><div id="song-key-controls"></div><div id="song-preview"></div>
    <div class="song-actions song-delete" hidden><button class="button ghost small" type="button" id="song-delete">${say('Delete selected preset','Seçili preseti sil')}</button>
      <button class="button subtle small" type="button" id="song-delete-confirm" hidden>${say('Confirm deletion','Silmeyi onayla')}</button></div>
    <details class="world-bank song-save"><summary>${saveLabel}</summary>
      <form id="song-save-form"><label class="field" for="song-name">${say('Preset name','Preset adı')}
        <input id="song-name" type="text" maxlength="72" required autocomplete="off"></label>
        <div class="song-actions"><button class="button subtle" type="submit">${say('Save new','Yeni kaydet')}</button>
        <button class="button subtle" type="button" id="song-replace" hidden>${say('Update selected preset','Seçili preseti güncelle')}</button></div></form>
    </details><p id="song-status" class="field-help" role="status" aria-live="polite"></p>`;
  const footer = `<button class="button ghost" data-close-modal>${say('Close','Kapat')}</button>
    <button class="button primary" id="song-load" disabled>${say('Load for Player','Oyuncuya yükle ·')} ${slot}</button>`;
  showModal(title, say('Player ','Oyuncu ') + slot + ' · ' + player.name, body, footer);
  const choice = $('#song-choice'), preview = $('#song-preview'), name = $('#song-name');
  const status = $('#song-status'), replace = $('#song-replace'), load = $('#song-load');
  const collection = $('#song-collection'), tradition = $('#song-tradition'), scale = $('#song-scale');
  let keySongId = '';
  const keyControl = mountSongKey($('#song-key-controls'),{language:()=>lang,onChange:()=>update()});
  let family = personal.length ? 'mine' : '', region = '', scaleId = '', jazzStyle = '';
  function populate() {
    const catalog=[...SONG_REPERTOIRE,...readImportedSongs(storage)];
    factory.clear();for(const song of catalog)factory.set(song.id,song);
    const familyOptions = [['',say('Choose a collection','Koleksiyon seç')],['all',say('All songs','Tüm eserler')],['mine',say('My presets','Presetlerim')],['imported',say('Imported songs','İçe aktarılan eserler')],['world',say('World','Dünya')],['jazz',say('Jazz','Caz')],['popular',say('Rock / synth / electronic','Rock / synth / elektronik')]];
    if (SONG_REPERTOIRE.some(song=>song.category==='experimental')) familyOptions.push(['experimental',say('Experimental','Deneysel')]);
    collection.innerHTML = options(familyOptions,family);
    const query=$('#song-search').value.trim();
    const candidates = catalog.filter(song=>family==='all' || (!family && query) || (family==='imported'?song.origin==='imported':collectionOf(song)===family));
    const world = family==='world';
    const traditions = [...new Set(candidates.map(traditionOf))];
    tradition.innerHTML = options([['',say('All traditions','Tüm gelenekler')],...traditions.map(id=>[id,traditionName(id)])],region);
    $('#song-tradition-row').hidden = !world;
    const jazz = family==='jazz' && candidates.some(song=>song.style==='microtonal-jazz');
    $('#song-jazz-row').hidden = !jazz;
    $('#song-jazz').innerHTML = options([['',say('All jazz','Tüm caz')],['standards',say('Jazz standards','Caz standartları')],['microtonal-jazz',say('Microtonal jazz','Mikrotonal caz')]],jazzStyle);
    let regional = world && region ? candidates.filter(song=>traditionOf(song)===region) : candidates;
    if (jazz && jazzStyle) regional = regional.filter(song=>(song.style || 'standards')===jazzStyle);
    const scales = [...new Set(regional.map(song=>song.scaleId))];
    scale.innerHTML = options([['',say('All scales','Tüm diziler')],...scales.map(id=>[id,scaleLabel(getScale(id),lang)])],scaleId);
    $('#song-scale-row').hidden = scales.length<2;
    const songs = regional.filter(song=>(!scaleId || song.scaleId===scaleId) && matchesSongSearch(song,query));
    const savedSongs = personal.filter(song=>matchesSongSearch(song,query));
    const songOptions = list=>list.map(song=>[song.id,localizedTitle(song)]);
    choice.innerHTML = options([['',family==='mine' && !personal.length ? say('No saved presets','Kayıtlı preset yok') : say('Choose a preset','Preset seç')]], selected) +
      (family==='mine' ? options(savedSongs.map(s=>[s.id,s.name]),selected) :
        group(say('Songs','Eserler'),songOptions(songs.filter(s=>!s.kind || s.kind==='song'))) +
        group(say('Song arrangements','Eser düzenlemeleri'),songOptions(songs.filter(s=>s.kind==='arrangement'))) +
        group(say('Practice studies','Çalım etütleri'),songOptions(songs.filter(s=>s.kind==='study'))));
    $('#song-choice-row').hidden = !family && !query;
    const count=family==='mine'?savedSongs.length:songs.length;
    $('#song-results').textContent=count ? count+' '+say('results','sonuç') : !family && !query ? '' : say('No matching presets.','Eşleşen preset bulunamadı.');
    choice.value = selected;
  }
  collection.addEventListener('change',()=>{ family=collection.value;region='';jazzStyle='';scaleId='';selected='';populate();update(); });
  tradition.addEventListener('change',()=>{ region=tradition.value;scaleId='';selected='';populate();update(); });
  $('#song-jazz').addEventListener('change',()=>{ jazzStyle=$('#song-jazz').value;scaleId='';selected='';populate();update(); });
  scale.addEventListener('change',()=>{ scaleId=scale.value;selected='';populate();update(); });
  $('#song-search').addEventListener('input',()=>{selected='';populate();update();});
  const importer=mountSongImport($('#song-import'),{language:()=>lang,onImported(song){
    family='imported';region='';scaleId='';jazzStyle='';selected=song.id;
    $('#song-search').value='';populate();update();
  }});
  const importedChanged=()=>{populate();if(family!=='mine'&&!factory.has(selected)){selected='';choice.value='';}update();};
  window.addEventListener('tihulu-song-import-changed',importedChanged);
  $('#song-import').closest('dialog').addEventListener('close',()=>{
    window.removeEventListener('tihulu-song-import-changed',importedChanged);importer.destroy();keyControl.destroy();
  },{once:true});
  function update() {
    selected = choice.value;
    const original = factory.get(selected), saved = personal.find(s => s.id === selected);
    keyControl.setSong(original || null,original?.id===keySongId ? keyControl.key : undefined);
    keySongId=original?.id || '';
    const song = keyControl.song;
    const mapped = song ? applyRepertoire(player, song) : saved ? applyPersonal(player, saved) : null;
    replace.hidden = !saved;
    $('.song-delete').hidden = !saved;
    $('#song-delete').hidden = false;
    $('#song-delete-confirm').hidden = true;
    load.disabled = !mapped;
    name.value = saved?.name ?? '';
    status.textContent = '';
    preview.innerHTML = '';
    if (!mapped) {
      if (song) status.textContent = say('Assign at least one musical pad before loading a song.', 'Şarkıyı yüklemeden önce en az bir müzik padi ata.');
      return;
    }
    const rhythm=song && songRhythm(song);
    const signature=rhythm?.meter && rhythm.meter.numerator+'/'+rhythm.meter.denominator;
    const meter=signature && !song.meter?.includes(signature)?signature:song?.meter;
    const groove=rhythm && say('Drums · ','Davul · ')+drumStyleLabel(rhythm.style,lang);
    const sourceSong = song || playerSong(mapped, storage);
    const originalKey=song && song.scaleId===original.scaleId && song.tonicMidi===original.tonicMidi;
    const info = song ? [songKeyCaption(song,lang), meter, songTempoLabel(song,lang), groove,
      originalKey && (song.description?.[lang] || song.description?.en)].filter(Boolean).join(' · ') :
      [sourceSong && songKeyCaption(sourceSong,lang),say('Saved assignments, controller gestures and playing settings.', 'Kayıtlı tuş atamaları, kol hareketleri ve çalım ayarları.')].filter(Boolean).join(' · ');
    const slots = sourceSong ? songSlots(mapped) : mapped.customMode ? CUSTOM_CHORD_BUTTONS : SONG_BUTTONS.slice(0,8);
    const labels = slots.map((i, position) =>
      '<li><kbd>' + (sourceSong ? (position+1) + ' · ' : '') + BUTTONS[i].label + '</kbd><span>' + escapeHTML(mappingName(mapped.buttons[i])) + '</span></li>');
    preview.innerHTML = '<p class="field-help">' + escapeHTML(info) + '</p><ul class="song-grid">' + labels.join('') + '</ul>';
    const microtonal = Object.values(mapped.buttons).some(button => {
      const pitches = button.type === 'chord' ? button.notes : button.type === 'note' ? [button.note] : [];
      return pitches.some(n => !Number.isInteger(n));
    });
    if (microtonal && mapped.output !== 'internal' && mapped.worldBank.midi === 'nearest') {
      const hint = document.createElement('p');
      hint.className = 'field-help';
      hint.textContent = say(
        'For the same tuning in your DAW, select Per-note pitch bend under Scales, makams & pad assignments → External MIDI tuning.',
        'DAW’da aynı akortla çalmak için Diziler, makamlar ve pad atamaları → Harici MIDI akordu bölümünde Nota başına perde bükme’yi seç.'
      );
      preview.append(hint);
    }
    for (const [info,label] of [[sourceSong?.source,say('Source · ', 'Kaynak · ')],[sourceSong?.tempoSource,say('Tempo source · ','Tempo kaynağı · ')]]) if (info?.url) {
      const source = document.createElement('a');
      source.href = info.url;
      source.target = '_blank'; source.rel = 'noopener noreferrer'; source.className = 'field-help';
      source.textContent = label + info.label;
      source.style.display='block';
      preview.append(source);
    }
  }
  function store(replaceId) {
    try {
      const saved = saveSong(storage, name.value, player, replaceId);
      personal = personalSongs(storage);
      family = 'mine'; region = ''; scaleId = ''; selected = saved.id;
      populate();
      update();
      status.textContent = say('Saved on this device.', 'Bu cihaza kaydedildi.');
    } catch (error) {
      const errors = {
        name:say('Enter a preset name.', 'Preset için bir ad gir.'),
        duplicate:say('This name is in use. Choose another name or update the saved preset.', 'Bu ad kullanımda. Başka bir ad seç veya kayıtlı preseti güncelle.'),
        gone:say('Reopen the library to see the latest presets.', 'Güncel presetler için kütüphaneyi yeniden aç.')
      };
      status.textContent = errors[error.message] || say('Could not save on this device. Check browser storage.', 'Bu cihaza kaydedilemedi. Tarayıcı depolama ayarlarını kontrol et.');
    }
  }
  $('#song-delete').addEventListener('click', () => {
    const saved = personal.find(s => s.id === selected);
    if (!saved) return;
    $('#song-delete').hidden = true;
    $('#song-delete-confirm').hidden = false;
    status.textContent = say('Delete “', '“') + saved.name + say('” from My presets?', '” presetlerimden silinsin mi?');
    $('#song-delete-confirm').focus();
  });
  $('#song-delete-confirm').addEventListener('click', () => {
    if (!personal.some(s => s.id === selected)) return;
    try {
      storage.removeItem(keyPrefix + selected);
      selected = '';
      personal = personalSongs(storage);
      populate(); update();
      status.textContent = say('Preset deleted.', 'Preset silindi.');
      choice.focus();
    } catch {status.textContent = say('Could not delete this preset.', 'Bu preset silinemedi.');}
  });
  choice.addEventListener('change', update);
  $('#song-save-form').addEventListener('submit', event => { event.preventDefault(); store(); });
  replace.addEventListener('click', () => store(selected));
  load.addEventListener('click', () => {
    const song = factory.has(selected) ? keyControl.song : null;
    const saved = readRecord(storage, keyPrefix + selected);
    if (song) apply(applyRepertoire(player, song), localizedTitle(song), songRhythm(song));
    else if (saved) apply(applyPersonal(player, saved), saved.name);
    else {personal = personalSongs(storage); selected = ''; populate(); update();}
  });
  populate(); update();
}
