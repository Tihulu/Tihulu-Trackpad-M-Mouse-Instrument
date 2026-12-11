// SPDX-License-Identifier: AGPL-3.0-or-later
import {degreePitch, getScale} from '../shared/world-scales.js';
import {pitchName} from './pad-bank.js';
import {expandedDrums, placeDrum, gridSize, padKeys as drumKeys} from './pad-library.js';
import {translator} from './language.js';
import {normalizeNoteRange} from './note-range.js';

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const colors = ['#c3ffde', '#ffc693', '#a7d9ff', '#dfbaff', '#ffe093', '#ffb1ca'];
const keyboardOwner = 'trackpad:keyboard';

export function vibratoDepth(startY, y) {
  // Ignore finger jitter. Full depth needs a deliberate upward slide.
  return clamp((startY - y - .02) / (1 / 3 - .02), 0, 1);
}

export function trackpadDefaultRange({root = 0, octave = 4, score} = {}) {
  const low = clamp(12 * (octave + 1) + root, 0, 127);
  // Some finite song references continue above the first octave. Expose the
  // whole fragment without wrapping it, and keep explicit player ranges intact.
  const span = score && !score.scale.octavePeriodic ? Math.max(12, Math.ceil(score.scale.steps.at(-1))) : 12;
  return {low, high:Math.min(low + span, 127)};
}

export function normalizeExtraNotes(value) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter(n => Number.isInteger(n) && n >= 0 && n < 12))].sort((a,b) => a-b);
}

export function cleanExtraCents(notes, edits) {
  const result = {};
  for (const note of normalizeExtraNotes(notes)) {
    const cents = edits?.[note];
    if (Number.isFinite(cents) && cents && Math.abs(cents) <= 50) result[note] = cents;
  }
  return result;
}

export function trackpadLayout({scale, root = 0, octave = 4, mode = 'fretted', noteRange = null, extraNotes = [], extraCents = {}, score}) {
  const preset = (typeof scale === 'string' ? getScale(scale) : scale) || getScale('major');
  const automatic = trackpadDefaultRange({root, octave, score});
  const selected = normalizeNoteRange(noteRange);
  // The automatic octave follows the tuned tonic. Explicit MIDI limits stay put.
  const offset = preset.steps[0];
  const tonic = selected?.low ?? clamp(automatic.low + offset,0,127);
  const top = selected?.high ?? (preset.octavePeriodic ? clamp(automatic.low + 12 + offset,0,127) : automatic.high);
  const count = preset.steps.length + (preset.octavePeriodic ? 1 : 0);
  const pitches = [];
  // An explicit range can span several octaves. Keep the chosen scale/root;
  // never snap microtonal degrees to the nearest MIDI key or repeat a finite
  // fragment outside its documented notes.
  const first = selected && preset.octavePeriodic ? Math.floor((tonic - automatic.low - offset) / 12) * preset.steps.length : 0;
  const end = selected && preset.octavePeriodic ? (Math.floor((top - automatic.low - offset) / 12) + 1) * preset.steps.length : count;
  for (let degree = first; degree < end; degree++) {
    const pitch = degreePitch(preset, degree, automatic.low);
    if (pitch !== null && pitch >= tonic && pitch <= top) pitches.push(pitch);
  }
  // Extras are absolute chromatic notes, e.g. E♭ = 3. Compare exact pitches
  // so a tempered note can coexist with a microtonal degree of the same name.
  const selectedNotes = normalizeExtraNotes(extraNotes);
  const offsets = cleanExtraCents(selectedNotes, extraCents);
  const availableNotes = new Set(), extraPitches = new Set();
  for (let note = Math.floor(tonic); note <= Math.ceil(top); note++) {
    const pc = note % 12, pitch = note + (offsets[pc] ?? 0) / 100;
    if (pitch < tonic || pitch > top || pitches.some(p => Math.abs(p - pitch) < 1e-10)) continue;
    availableNotes.add(pc);
    if (selectedNotes.includes(pc)) extraPitches.add(pitch);
  }
  if (extraPitches.size) {
    pitches.push(...extraPitches);
    pitches.sort((a,b) => a-b);
  }
  return {tonic, top, pitches, mode, availableNotes, extraPitches};
}

export function pitchAtX(layout, position) {
  const x = clamp(position, 0, 1);
  if (layout.mode === 'fretless') return layout.tonic + x * (layout.top - layout.tonic);
  return layout.pitches[Math.min(layout.pitches.length - 1, Math.floor(x * layout.pitches.length))] ?? null;
}

function labelPitch(pitch, lang) {
  const note = Math.round(pitch);
  const cents = Math.round((pitch - note) * 10000) / 100;
  return pitchName(note, lang, true) + (cents ? ' ' + (cents > 0 ? '+' : '−') + Math.abs(cents) + '¢' : '');
}

function positionOfDegree(layout, index) {
  if (!layout.pitches.length) return 0;
  if (layout.mode === 'fretted') return (index + .5) / layout.pitches.length;
  return (layout.pitches[index] - layout.tonic) / (layout.top - layout.tonic || 1);
}

export function createTrackpad(surface, {onStart, onMove, onEnd, onDrum, onReadout}) {
  const contacts = new Map();
  const drumHolds = new Map();
  const doc = surface.ownerDocument;
  const drumGrid = doc.createElement('div');
  drumGrid.className = 'trackpad-drum-grid';
  drumGrid.hidden = true;
  const guides = doc.createElement('div');
  const cursor = doc.createElement('div');
  guides.className = 'trackpad-guides';
  cursor.className = 'trackpad-key-cursor';
  guides.setAttribute('aria-hidden', 'true');
  cursor.setAttribute('aria-hidden', 'true');
  surface.classList.add('trackpad-surface');
  surface.tabIndex = 0;
  surface.setAttribute('role', 'slider');
  surface.append(guides, cursor, drumGrid);

  let layout, lang, useVibrato = true, keyboardX = 0;
  const noNotes = () => lang === 'tr' ? 'Bu aralıkta seçili diziden nota yok.' :
    lang === 'de' ? 'In diesem Bereich liegen keine Töne der gewählten Skala.' : 'No notes from the selected scale in this range.';
  // Focus can survive a tap. Only explicit keyboard navigation selects a
  // visible position, while the slider reports its pitch to screen readers.
  function syncKeyboardPitch(navigating = false) {
    const pitch = pitchAtX(layout, keyboardX);
    cursor.hidden = !navigating || pitch === null || contacts.size > 0;
    if (pitch === null) {
      surface.removeAttribute('aria-valuenow');
      surface.setAttribute('aria-valuetext', noNotes());
      return;
    }
    surface.setAttribute('aria-valuenow', String(Number(pitch.toFixed(4))));
    surface.setAttribute('aria-valuetext', labelPitch(pitch, lang));
    cursor.style.left = keyboardX * 100 + '%';
  }
  function refresh() {
    if (!layout || layout.mode === 'drums') return;
    const width = surface.clientWidth;
    const positions = layout.pitches.map((_, i) => positionOfDegree(layout, i));
    if (!positions.length) {
      guides.replaceChildren();
      if (layout.mode === 'fretted') {
        const message = doc.createElement('p');
        message.className = 'trackpad-empty-range';
        message.textContent = noNotes();
        guides.append(message);
      }
      return;
    }
    const last = positions.length - 1;
    // Keep labels separated when narrow screens display dense scales such as 53-EDO.
    const labels = layout.pitches.map((pitch, i) => pitchName(pitch, lang, i === 0 || i === last));
    const halfWidths = labels.map(name => name.length * 4.2 + 1);
    const labelX = positions.map((x, i) => {
      const inset = Math.min(halfWidths[i] + 6, width / 2);
      return clamp(x * width, inset, width - inset);
    });
    const lastLabelLeft = labelX[last] - halfWidths[last];
    let previousRight = -Infinity, secondRowRight = -Infinity;
    const marks = positions.map((x, i) => {
      const mark = doc.createElement('div');
      mark.className = 'trackpad-guide';
      const extra = layout.extraPitches.has(layout.pitches[i]);
      if (extra) mark.classList.add('extra');
      mark.style.left = x * 100 + '%';
      if (layout.mode === 'fretted') mark.style.width = 100 / positions.length + '%';
      const left = labelX[i] - halfWidths[i], right = labelX[i] + halfWidths[i];
      // A second row keeps names like Re, Mi♭, Mi readable on narrow phones.
      // Reserve it for the passing notes when the scale is very dense.
      const fits = i === 0 || i === last || (left >= previousRight + 3 && right <= lastLabelLeft - 3);
      const stagger = !fits && (extra || (layout.mode === 'fretted' && width >= positions.length * 18))
        && left >= secondRowRight + 3;
      const show = fits || stagger;
      if (show) {
        const name = doc.createElement('span');
        name.className = 'trackpad-degree';
        if (stagger) name.classList.add('stagger');
        name.textContent = labels[i];
        name.style.setProperty('--label-offset', labelX[i] - x * width + 'px');
        mark.append(name);
        if (stagger) secondRowRight = right;
        else previousRight = right;
      }
      return mark;
    });
    guides.replaceChildren(...marks);
  }
  function renderDrums(bank) {
    const t = translator(lang);
    const size = layout.gridSize;
    drumGrid.style.setProperty('--trackpad-columns',size);
    drumGrid.dataset.size = size;
    drumGrid.replaceChildren(...expandedDrums(bank).slice(0,size * size).map((drum, index) => {
      const button = doc.createElement('button');
      button.type = 'button';
      button.className = 'trackpad-drum';
      button.dataset.trackpadDrum = index;
      button.dataset.column = placeDrum(button,index,size,layout.drumLayout);
      const name = drum.name || t(drum.voice);
      button.title = name;
      button.setAttribute('aria-keyshortcuts', drumKeys[index].toUpperCase());
      const label = doc.createElement('strong'), hint = doc.createElement('small');
      label.textContent = name;
      hint.textContent = 'MIDI ' + drum.note;
      button.append(label, hint);
      return button;
    }));
  }
  function readout() {
    const names = layout.mode === 'drums'
      ? [...drumHolds.values()].map(button => button.title)
      : [...contacts.values()].map(({pitch, depth}) => {
        const percent = Math.round(depth * 100);
        return labelPitch(pitch, lang) + (percent ? ' ∿' + percent + '%' : '');
      });
    onReadout(names.length ? names.join(' · ') : '—');
  }
  function strike(owner, pad, velocity) {
    if (!pad || layout?.mode !== 'drums' || drumHolds.has(owner)) return;
    // Resizing removes the previous buttons. A delayed event from an old
    // button must never play the new pad occupying the same position.
    const index = Number(pad.dataset.trackpadDrum);
    if (drumGrid.children[index] !== pad) return;
    drumHolds.set(owner, pad);
    pad.classList.add('active');
    onDrum(index, velocity);
    readout();
  }
  function place(dot, x, y) {
    dot.style.left = x * 100 + '%';
    dot.style.top = y * 100 + '%';
  }
  function start(owner, x, y, velocity) {
    cursor.hidden = true;
    if (contacts.has(owner)) return;
    const pitch = pitchAtX(layout, x);
    if (pitch === null) return;
    let slot = 0;
    const used = new Set([...contacts.values()].map(c => c.slot));
    while (used.has(slot)) slot++;
    const dot = doc.createElement('span');
    dot.className = 'trackpad-contact';
    dot.setAttribute('aria-hidden', 'true');
    dot.style.setProperty('--contact-color', colors[slot % colors.length]);
    dot.textContent = slot + 1;
    place(dot, x, y);
    surface.append(dot);
    dot.dataset.vibrato = '0';
    contacts.set(owner, {pitch, dot, slot, startY:y, y, depth:0});
    onStart(owner, pitch, velocity, 0);
    readout();
  }
  function move(owner, x, y) {
    const contact = contacts.get(owner);
    if (!contact) return;
    place(contact.dot, x, y);
    const pitch = pitchAtX(layout, x);
    if (pitch === null) { end(owner); return; }
    const depth = useVibrato ? vibratoDepth(contact.startY, y) : 0;
    contact.y = y;
    if (contact.pitch === pitch && contact.depth === depth) return;
    contact.pitch = pitch;
    showDepth(contact, depth);
    onMove(owner, pitch, depth);
    readout();
  }
  function showDepth(contact, depth) {
    contact.depth = depth;
    contact.dot.dataset.vibrato = String(Math.round(depth * 100));
    contact.dot.style.setProperty('--vibrato-spread', depth * 15 + 'px');
  }
  function setVibrato(enabled) {
    if (useVibrato === enabled) return;
    useVibrato = enabled;
    for (const [owner, contact] of contacts) {
      // The current finger position becomes neutral again whenever vibrato is enabled.
      contact.startY = contact.y;
      if (!contact.depth) continue;
      showDepth(contact, 0);
      onMove(owner, contact.pitch, 0);
    }
    if (contacts.size) readout();
  }
  function end(owner) {
    if (drumHolds.has(owner)) {
      const pad = drumHolds.get(owner);
      drumHolds.delete(owner);
      if (![...drumHolds.values()].includes(pad)) pad.classList.remove('active');
      readout();
      return;
    }
    const contact = contacts.get(owner);
    if (!contact) return;
    contacts.delete(owner);
    contact.dot.remove();
    onEnd(owner);
    readout();
  }
  function release() {
    cursor.hidden = true;
    heldKey = null;
    for (const owner of contacts.keys()) end(owner);
    for (const owner of drumHolds.keys()) end(owner);
  }

  function pointerPosition(e) {
    const rect = surface.getBoundingClientRect();
    const x = clamp((e.clientX - rect.left) / (rect.width || 1), 0, 1);
    const y = clamp((e.clientY - rect.top) / (rect.height || 1), 0, 1);
    // Undo the clockwise quarter turn on portrait-locked phones. Both
    // initial pressure contacts and subsequent pitch/vibrato slides use it.
    return surface.hasAttribute('data-sideways') ? [y, 1 - x] : [x, y];
  }
  const pointerOwner = e => 'trackpad:p' + e.pointerId;
  surface.addEventListener('pointerdown', e => {
    if (!layout || e.button !== 0) return;
    const drums = layout.mode === 'drums';
    const target = drums ? e.target.closest('.trackpad-drum') : surface;
    if (!target) return;
    e.preventDefault();
    target.focus({preventScroll:true});
    try { target.setPointerCapture(e.pointerId); } catch {}
    const velocity = e.pressure > 0 ? Math.round(64 + 63 * clamp(e.pressure, 0, 1)) : 96;
    if (drums) strike(pointerOwner(e), target, velocity);
    else start(pointerOwner(e), ...pointerPosition(e), velocity);
  });
  doc.addEventListener('pointermove', e => {
    const owner = pointerOwner(e);
    if (!contacts.has(owner) && !drumHolds.has(owner)) return;
    if (e.pointerType === 'mouse' && !e.buttons) { end(owner); return; }
    if (contacts.has(owner)) move(owner, ...pointerPosition(e));
  }, true);
  for (const name of ['pointerup', 'pointercancel']) doc.addEventListener(name, e => end(pointerOwner(e)), true);
  surface.addEventListener('lostpointercapture', e => end(pointerOwner(e)));

  // A screen reader can activate a native button directly without pointer or key events.
  drumGrid.addEventListener('click', e => {
    const pad = e.target.closest('.trackpad-drum');
    if (pad && e.detail === 0) { strike('assist', pad, 96); end('assist'); }
  });
  drumGrid.addEventListener('focusout', e => {
    if (!drumGrid.contains(e.relatedTarget)) {
      for (const owner of drumHolds.keys()) if (owner.startsWith('drum-key:')) end(owner);
    }
  });
  let heldKey = null;
  surface.addEventListener('keydown', e => {
    if (!layout || e.ctrlKey || e.altKey || e.metaKey) return;
    if (layout.mode === 'drums') {
      const key = e.key.toLowerCase();
      const pad = key === ' ' || key === 'enter'
        ? e.target.closest('.trackpad-drum')
        : key.length === 1 ? drumGrid.children[drumKeys.indexOf(key)] : null;
      if (pad) {
        e.preventDefault();
        if (!e.repeat) strike('drum-key:' + key, pad, 96);
      }
      return;
    }
    if (layout.mode === 'fretted' && !layout.pitches.length) return;
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (!e.repeat && !contacts.has(keyboardOwner)) {
        heldKey = e.key;
        start(keyboardOwner, keyboardX, .53, 96);
      }
      return;
    }
    if (!['ArrowLeft','ArrowRight','ArrowDown','ArrowUp','Home','End'].includes(e.key)) return;
    e.preventDefault();
    const direction = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : -1;
    const keyContact = contacts.get(keyboardOwner);
    if (useVibrato && keyContact && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      const y = clamp(keyContact.y - direction / 15, Math.max(0, keyContact.startY - 1 / 3), keyContact.startY);
      move(keyboardOwner, keyboardX, y);
      return;
    }
    if (layout.mode === 'fretted') {
      const last = layout.pitches.length - 1;
      let index = clamp(Math.floor(keyboardX * layout.pitches.length) + direction, 0, last);
      if (e.key === 'Home') index = 0;
      if (e.key === 'End') index = last;
      keyboardX = positionOfDegree(layout, index);
    } else {
      keyboardX = clamp(keyboardX + direction * (e.shiftKey ? .1 : 1) / (layout.top - layout.tonic || 1), 0, 1);
      if (e.key === 'Home') keyboardX = 0;
      if (e.key === 'End') keyboardX = 1;
    }
    move(keyboardOwner, keyboardX, keyContact?.y ?? .53);
    syncKeyboardPitch(true);
  });
  surface.addEventListener('keyup', e => {
    const owner = 'drum-key:' + e.key.toLowerCase();
    if (drumHolds.has(owner)) { e.preventDefault(); end(owner); return; }
    if (e.key === heldKey) { e.preventDefault(); end(keyboardOwner); heldKey = null; }
  });
  surface.addEventListener('blur', () => {
    cursor.hidden = true;
    end(keyboardOwner);
    heldKey = null;
  });
  const observer = new ResizeObserver(refresh);
  observer.observe(surface);
  function setLanguage(next,bank) {
    lang=next;
    if(layout.mode==='drums'){
      const t=translator(lang), drums=expandedDrums(bank);
      for(const button of drumGrid.children){
        const drum=drums[Number(button.dataset.trackpadDrum)];
        button.title=drum.name || t(drum.voice);
        button.querySelector('strong').textContent=button.title;
      }
    }else{
      refresh();
      syncKeyboardPitch();
    }
    readout();
  }
  function configure(config) {
    release();
    const drums = config.mode === 'drums';
    layout = drums ? {mode:'drums',gridSize:gridSize(config.gridSize),drumLayout:config.drumLayout} : trackpadLayout(config);
    lang = ['tr','de'].includes(config.lang) ? config.lang : 'en';
    useVibrato = config.vibrato !== false;
    surface.dataset.mode = layout.mode;
    surface.setAttribute('role', drums ? 'group' : 'slider');
    surface.tabIndex = drums ? -1 : 0;
    surface.setAttribute('aria-disabled', String(!drums && layout.mode === 'fretted' && !layout.pitches.length));
    guides.hidden = drums;
    drumGrid.hidden = !drums;
    if (drums) {
      for (const key of ['min', 'max', 'now', 'text']) surface.removeAttribute('aria-value' + key);
      renderDrums(config.drums);
      readout();
      return;
    }
    surface.setAttribute('aria-valuemin', String(layout.mode === 'fretted' ? layout.pitches[0] ?? layout.tonic : layout.tonic));
    surface.setAttribute('aria-valuemax', String(layout.mode === 'fretted' ? layout.pitches.at(-1) ?? layout.top : layout.top));
    keyboardX = positionOfDegree(layout, 0);
    refresh();
    syncKeyboardPitch();
    readout();
  }
  return {configure, release, refresh, setVibrato, setLanguage,
    get microtonal() { return layout?.pitches?.some(p=>Math.abs(p-Math.round(p))>1e-8) ?? false; },
    get availableNotes() { return layout?.availableNotes; }};
}
