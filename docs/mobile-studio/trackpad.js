// SPDX-License-Identifier: AGPL-3.0-or-later
import {degreePitch, getScale} from '../shared/world-scales.js';
import {pitchName} from './pad-bank.js';

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const colors = ['#c3ffde', '#ffc693', '#a7d9ff', '#dfbaff', '#ffe093', '#ffb1ca'];
const keyboardOwner = 'trackpad:keyboard';

export function trackpadLayout({scale, root = 0, octave = 4, mode = 'fretted'}) {
  const preset = (typeof scale === 'string' ? getScale(scale) : scale) || getScale('major');
  const tonic = clamp(12 * (octave + 1) + root, 0, 127);
  const top = Math.min(tonic + 12, 127);
  const count = preset.steps.length + (preset.octavePeriodic ? 1 : 0);
  const pitches = [];
  for (let degree = 0; degree < count; degree++) {
    const pitch = degreePitch(preset, degree, tonic);
    if (pitch !== null && pitch <= top) pitches.push(pitch);
  }
  return {tonic, top, pitches, mode};
}

export function pitchAtX(layout, position) {
  const x = clamp(position, 0, 1);
  if (layout.mode === 'fretless') return layout.tonic + x * (layout.top - layout.tonic);
  return layout.pitches[Math.min(layout.pitches.length - 1, Math.floor(x * layout.pitches.length))];
}

function labelPitch(pitch, lang) {
  const note = Math.round(pitch);
  const cents = Math.round((pitch - note) * 10000) / 100;
  return pitchName(note, lang, true) + (cents ? ' ' + (cents > 0 ? '+' : '−') + Math.abs(cents) + '¢' : '');
}

function positionOfDegree(layout, index) {
  if (layout.mode === 'fretted') return (index + .5) / layout.pitches.length;
  return (layout.pitches[index] - layout.tonic) / (layout.top - layout.tonic || 1);
}

export function createTrackpad(surface, {onStart, onMove, onEnd, onReadout}) {
  const contacts = new Map();
  const doc = surface.ownerDocument;
  const guides = doc.createElement('div');
  const cursor = doc.createElement('div');
  guides.className = 'trackpad-guides';
  cursor.className = 'trackpad-key-cursor';
  guides.setAttribute('aria-hidden', 'true');
  cursor.setAttribute('aria-hidden', 'true');
  surface.classList.add('trackpad-surface');
  surface.tabIndex = 0;
  surface.setAttribute('role', 'slider');
  surface.append(guides, cursor);

  let layout, lang, keyboardX = 0;
  function showCursor() {
    const pitch = pitchAtX(layout, keyboardX);
    surface.setAttribute('aria-valuenow', String(Number(pitch.toFixed(4))));
    surface.setAttribute('aria-valuetext', labelPitch(pitch, lang));
    cursor.style.left = keyboardX * 100 + '%';
  }
  function refresh() {
    if (!layout) return;
    const width = surface.clientWidth;
    const positions = layout.pitches.map((_, i) => positionOfDegree(layout, i));
    const last = positions.length - 1;
    // Keep labels separated when narrow screens display dense scales such as 53-EDO.
    const labels = layout.pitches.map((pitch, i) => pitchName(pitch, lang, i === 0 || i === last));
    const halfWidths = labels.map(name => name.length * 4.2 + 2);
    const labelX = positions.map((x, i) => {
      const inset = Math.min(halfWidths[i] + 6, width / 2);
      return clamp(x * width, inset, width - inset);
    });
    const lastLabelLeft = labelX[last] - halfWidths[last];
    let previousRight = -Infinity;
    const marks = positions.map((x, i) => {
      const mark = doc.createElement('div');
      mark.className = 'trackpad-guide';
      mark.style.left = x * 100 + '%';
      if (layout.mode === 'fretted') mark.style.width = 100 / positions.length + '%';
      const left = labelX[i] - halfWidths[i], right = labelX[i] + halfWidths[i];
      const show = i === 0 || i === last || (left >= previousRight + 4 && right <= lastLabelLeft - 4);
      if (show) {
        const name = doc.createElement('span');
        name.className = 'trackpad-degree';
        name.textContent = labels[i];
        name.style.setProperty('--label-offset', labelX[i] - x * width + 'px');
        mark.append(name);
        previousRight = right;
      }
      return mark;
    });
    guides.replaceChildren(...marks);
  }
  function readout() {
    const names = [...contacts.values()].map(contact => labelPitch(contact.pitch, lang));
    onReadout(names.length ? names.join(' · ') : '—');
  }
  function place(dot, x, y) {
    dot.style.left = x * 100 + '%';
    dot.style.top = y * 100 + '%';
  }
  function start(owner, x, y, velocity) {
    if (contacts.has(owner)) return;
    const pitch = pitchAtX(layout, x);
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
    contacts.set(owner, {pitch, dot, slot});
    onStart(owner, pitch, velocity);
    readout();
  }
  function move(owner, x, y) {
    const contact = contacts.get(owner);
    if (!contact) return;
    place(contact.dot, x, y);
    const pitch = pitchAtX(layout, x);
    if (contact.pitch === pitch) return;
    contact.pitch = pitch;
    onMove(owner, pitch);
    readout();
  }
  function end(owner) {
    const contact = contacts.get(owner);
    if (!contact) return;
    contacts.delete(owner);
    contact.dot.remove();
    onEnd(owner);
    readout();
  }
  function release() {
    for (const owner of contacts.keys()) end(owner);
  }

  function pointerPosition(e) {
    const rect = surface.getBoundingClientRect();
    return [clamp((e.clientX - rect.left) / (rect.width || 1), 0, 1),
      clamp((e.clientY - rect.top) / (rect.height || 1), 0, 1)];
  }
  const pointerOwner = e => 'trackpad:p' + e.pointerId;
  surface.addEventListener('pointerdown', e => {
    if (!layout || e.button !== 0) return;
    e.preventDefault();
    surface.focus({preventScroll:true});
    try { surface.setPointerCapture(e.pointerId); } catch {}
    const velocity = e.pressure > 0 ? Math.round(64 + 63 * clamp(e.pressure, 0, 1)) : 96;
    start(pointerOwner(e), ...pointerPosition(e), velocity);
  });
  doc.addEventListener('pointermove', e => {
    const owner = pointerOwner(e);
    if (!contacts.has(owner)) return;
    if (e.pointerType === 'mouse' && !e.buttons) { end(owner); return; }
    move(owner, ...pointerPosition(e));
  }, true);
  for (const name of ['pointerup', 'pointercancel']) doc.addEventListener(name, e => end(pointerOwner(e)), true);
  surface.addEventListener('lostpointercapture', e => end(pointerOwner(e)));
  surface.addEventListener('contextmenu', e => e.preventDefault());

  let heldKey = null;
  surface.addEventListener('keydown', e => {
    if (!layout || e.ctrlKey || e.altKey || e.metaKey) return;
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
    move(keyboardOwner, keyboardX, .53);
    showCursor();
  });
  surface.addEventListener('keyup', e => {
    if (e.key === heldKey) { e.preventDefault(); end(keyboardOwner); heldKey = null; }
  });
  surface.addEventListener('blur', () => { end(keyboardOwner); heldKey = null; });
  const observer = new ResizeObserver(refresh);
  observer.observe(surface);
  function configure(config) {
    release();
    layout = trackpadLayout(config);
    lang = config.lang === 'tr' ? 'tr' : 'en';
    surface.dataset.mode = layout.mode;
    surface.setAttribute('aria-valuemin', String(layout.tonic));
    surface.setAttribute('aria-valuemax', String(layout.mode === 'fretted' ? layout.pitches.at(-1) : layout.top));
    keyboardX = positionOfDegree(layout, 0);
    refresh();
    showCursor();
    readout();
  }
  return {configure, release, refresh};
}
