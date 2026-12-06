// SPDX-License-Identifier: AGPL-3.0-or-later
// Physical Xbox layout calibration. Musical assignments are separate and stay with their logical controls.
import { BUTTONS } from './core.js';
import { buttonLabel, buttonName } from './instrument-labels.js';
import { standardInputProfile, sanitizeInputProfile, translateRawFrame } from './input-map.js';

const stickNames = {
  lx: ['Left stick →', 'Sol çubuk →'], ly: ['Left stick ↓', 'Sol çubuk ↓'],
  rx: ['Right stick →', 'Sağ çubuk →'], ry: ['Right stick ↓', 'Sağ çubuk ↓'],
};
const steps = [...BUTTONS.map(button => String(button.index)), ...Object.keys(stickNames)];
const group = step => step in stickNames ? 'axes' : 'buttons';
const isTrigger = step => step === '6' || step === '7';
const isDpad = step => ['12', '13', '14', '15'].includes(step);
const nameOf = (step, lang) => stickNames[step]?.[lang === 'tr' ? 1 : 0] || (Number(step) >= 12 ? buttonName(Number(step),lang) : buttonLabel(Number(step),lang));
const direction = n => Math.sign(n);
const clone = value => structuredClone(value);
const numeric = v => typeof v === 'number' && Number.isFinite(v) ? v : 0;
const bound = v => Math.max(0, Math.min(1, v));
const frameOf = frame => ({
  buttons: Array.from(frame?.buttons || [], b => bound(numeric(typeof b === 'number' ? b : b?.value ?? Number(b?.pressed)))),
  axes: Array.from(frame?.axes || [], numeric),
});
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const textBinding = (b, lang) => {
  if (!b) return lang === 'tr' ? 'Eşlenmedi' : 'Unmapped';
  if (b.kind === 'button') return `B${b.index}`;
  return `${b.kind === 'hat' ? (lang === 'tr' ? 'Yön ekseni' : 'Hat') : (lang === 'tr' ? 'Eksen' : 'Axis')} ${b.index} (${Number(b.rest ?? 0).toFixed(2)} → ${Number(b.end ?? 1).toFixed(2)})`;
};

function rawEquivalent(a, b) {
  if (!a || !b || a.kind !== b.kind || a.index !== b.index) return false;
  if (a.kind === 'button') return true;
  if (a.kind === 'hat') return Math.abs((a.end ?? 1) - (b.end ?? 1)) < .08;
  return direction((a.end ?? 1) - (a.rest ?? 0)) === direction((b.end ?? 1) - (b.rest ?? 0));
}
function setBinding(profile, step, binding) {
  const bindings = profile[group(step)];
  if (binding) bindings[step] = clone(binding);
  else delete bindings[step];
  if (isTrigger(step)) {
    const axis = step === '6' ? 'lt' : 'rt';
    if (binding) profile.axes[axis] = clone(binding);
    else delete profile.axes[axis];
  }
}

// A common eight-position hat reports directions -1, -5/7, ... , 1. Use adjacent
// positions for diagonals only when all four observed cardinals establish that exact layout.
function completeHat(profile) {
  const compass = ['12', '15', '13', '14']; // Clockwise, starting at up.
  const routes = compass.map(key => profile.buttons[key]);
  if (routes.some(b => b?.kind !== 'hat')) return;
  const reference = routes[0];
  if (routes.some(b => b.index !== reference.index || Math.abs(b.rest - reference.rest) > .06)) return;
  const positions = routes.map(b => Math.round((b.end + 1) * 3.5));
  if (routes.some((b, i) => Math.abs(b.end - (positions[i] * 2 / 7 - 1)) > .05)) return;
  const stride = (positions[1] - positions[0] + 8) % 8;
  if (![2, 6].includes(stride) || positions.some((v,i) => v !== (positions[0] + i * stride) % 8)) return;
  routes.forEach((b, i) => {
    b.values = [b.end, ...[-1, 1].map(offset => ((positions[i] + offset + 8) % 8) * 2 / 7 - 1)];
  });
}

/** Swap two clear conflicts in the same control family. Shared split trigger/D-pad axes stay independent. */
export function assignPhysical(profile, step, binding) {
  const next = clone(profile);
  const old = next[group(step)][step];
  const collisions = steps.filter(other => {
    if (other === step || group(step) !== group(other)) return false;
    const existing = next[group(other)][other];
    // A whole stick axis has one role even when its learned direction is inverted.
    return group(step) === 'axes' && existing?.kind === 'axis' && binding.kind === 'axis'
      ? existing.index === binding.index : rawEquivalent(existing, binding);
  });
  if (collisions.length > 1) return { profile, conflicts: collisions };
  const swapped = collisions[0];
  if (swapped) setBinding(next, swapped, old);
  setBinding(next, step, binding);
  // On a misreported standard layout an analog trigger may occupy a default stick's
  // raw axis. A whole stick axis cannot share that signal with trigger or D-pad travel.
  const removed = [];
  if (binding.kind !== 'button') for (const other of steps) {
    if (group(other) === group(step)) continue;
    const competing = next[group(other)][other];
    if (competing && competing.kind !== 'button' && competing.index === binding.index) {
      setBinding(next, other, null); removed.push(other);
    }
  }
  if (isDpad(step)) completeHat(next);
  return { profile: next, swapped, removed };
}

/** Record a moved physical control on its return to the captured rest position. */
export class GestureCapture {
  constructor(step, initial) {
    this.step = String(step);
    this.base = initial ? frameOf(initial) : null;
    this.waitButtons = this.base?.buttons.some(v => v > .28) || false;
    this.pending = null;
    this.conflict = false;
  }
  feed(input) {
    const frame = frameOf(input);
    if (!this.base) {
      this.base = frame;
      this.waitButtons = frame.buttons.some(v => v > .28);
      return { state: this.waitButtons ? 'release' : 'ready' };
    }
    if (this.waitButtons) {
      if (frame.buttons.some(v => v > .24)) return { state: 'release' };
      this.base = frame; this.waitButtons = false;
      return { state: 'ready' };
    }
    const step = this.step, stick = group(step) === 'axes', trigger = isTrigger(step), dpad = isDpad(step);
    const axes = frame.axes.map((value, index) => ({ kind: 'axis', index, rest: this.base.axes[index] ?? value, end: value }));
    const delta = a => Math.abs(a.end - a.rest);
    // A stick held during entry returning to center is a release, even if the original excursion was large.
    if (stick) for (const a of axes) {
      if (Math.abs(a.rest) > .35 && Math.abs(a.end) < .18) {
        if (this.pending?.kind === 'axis' && this.pending.index === a.index) this.pending = null;
        this.base.axes[a.index] = a.end;
        a.rest = a.end;
      }
    }
    const moving = axes.filter(a => delta(a) >= (dpad ? .15 : .48)).sort((a, b) => delta(b) - delta(a));
    const buttons = frame.buttons.map((value, index) => ({ kind: 'button', index, rest: 0, end: value })).filter(b => b.end >= .52);
    if (this.conflict) {
      if (frame.buttons.some(v => v > .24) || (stick || trigger || dpad) && axes.some(a => delta(a) > .12)) return { state: 'ambiguous' };
      this.conflict = false; this.pending = null; this.base = frame;
      return { state: 'ready' };
    }
    const eligibleAxes = stick || trigger || dpad;
    const relevant = stick || trigger && moving.length ? moving : buttons.length ? buttons : eligibleAxes ? moving : [];
    if ((relevant.length > 1 && (relevant[0].kind === 'button' || delta(relevant[1]) > delta(relevant[0]) * .75)) ||
        (this.pending && relevant[0] && relevant[0].kind === this.pending.kind && relevant[0].index !== this.pending.index)) {
      this.conflict = true; this.pending = null;
      return { state: 'ambiguous' };
    }
    const candidate = relevant[0];
    if (!this.pending && candidate) this.pending = { ...candidate };
    // Some drivers expose a digital LT/RT and an analog axis. Prefer the analog travel.
    if (trigger && this.pending?.kind === 'button' && candidate?.kind === 'axis') this.pending = { ...candidate };
    if (!this.pending) return { state: 'ready' };
    const p = this.pending;
    const current = p.kind === 'button' ? frame.buttons[p.index] || 0 : frame.axes[p.index] ?? p.rest;
    if (Math.abs(current - p.rest) > delta(p)) p.end = current;
    const released = Math.abs(current - p.rest) < (p.kind === 'button' ? .2 : dpad ? .07 : .15);
    if (!released || frame.buttons.some(v => v > .28)) return { state: 'return', raw: p };
    this.pending = null;
    this.base = frame;
    if (p.kind === 'axis' && dpad && !(Math.abs(p.rest) < .1 && Math.abs(p.end) >= .85)) p.kind = 'hat';
    if (p.kind === 'axis' && stick) p.negativeEnd = p.end >= p.rest ? -1 : 1;
    // Only triggers need compressed or inverted analog button ranges. All other button mappings are digital.
    const binding = p.kind === 'button' ? { kind: 'button', index: p.index } : p;
    return { state: 'captured', binding };
  }
}

/** Validate a persisted wizard checkpoint before offering to resume. */
export function sanitizeCalibrationDraft(raw) {
  if (!raw || raw.version !== 1 || !['quick', 'full'].includes(raw.mode) || !['choose','capture'].includes(raw.phase)) return null;
  const limit = raw.mode === 'full' ? steps.length : 1;
  if (!Number.isInteger(raw.cursor) || raw.cursor < 0 || raw.cursor > limit || !steps.includes(raw.step)) return null;
  if (raw.phase === 'capture' && (raw.cursor === limit || (raw.mode === 'full' && raw.step !== steps[raw.cursor]))) return null;
  const isMap = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  if (!isMap(raw.profile?.buttons) || !isMap(raw.profile?.axes)) return null;
  const result = sanitizeInputProfile(raw.profile);
  if (!result) return null;
  const history = (Array.isArray(raw.history) ? raw.history.slice(-steps.length) : []).flatMap(record => {
    if (!steps.includes(record?.step) || !isMap(record.profile?.buttons) || !isMap(record.profile?.axes)) return [];
    const profile = sanitizeInputProfile(record.profile);
    return profile ? [{profile, step: record.step}] : [];
  });
  return { version:1, mode:raw.mode, cursor:raw.cursor, step:raw.step, phase:raw.phase, profile:result, history };
}

/** Native modal; the caller suspends the selected gamepad's musical input for the duration. */
export function openCalibration({ slot = 0, device = null, frame = null, lang = 'en', profile = null, draft: storedDraft = null, onDraftChange = () => {}, onSave = () => {}, onReset = () => {}, onClose = () => {} } = {}) {
  const t = (en, tr) => lang === 'tr' ? tr : en;
  const standard = device?.mapping === 'standard';
  const original = sanitizeInputProfile(profile || (standard ? standardInputProfile() : { buttons: {}, axes: {} }));
  let draft = clone(original), previewProfile = sanitizeInputProfile(draft), latest = frame || (device?.buttons && device?.axes ? device : null);
  let online = Boolean(device), selected = '0', queue = [], cursor = 0, capture = null, notice = '', lastCaptureState = '', closed = false;
  let checkpoint = sanitizeCalibrationDraft(storedDraft);
  let mode = 'quick', view = checkpoint ? 'resume' : 'choose', lastActive = '—', draftDurable = true;
  const history = [];
  const dialog = document.createElement('dialog');
  dialog.className = 'calibration-dialog';
  dialog.lang = lang;
  dialog.setAttribute('aria-labelledby', 'cal-heading');
  document.body.append(dialog);
  const title = t('Controller calibration', 'Kol kalibrasyonu');
  const label = step => nameOf(step, lang);
  const dirty = () => JSON.stringify(draft) !== JSON.stringify(original);
  const btn = (key, contents, { primary = false, disabled = false } = {}) => `<button type="button" class="button ${primary ? 'primary' : 'subtle'}" data-cal="${key}" ${disabled ? 'disabled' : ''}>${contents}</button>`;
  function bindingFor(step) { return draft[group(step)][step]; }
  function current() { return queue[cursor]; }
  function screenReady() { return online && Boolean(latest); }
  function writeCheckpoint(phase) {
    const limit = mode === 'full' ? steps.length : 1;
    checkpoint = { version:1, mode, cursor:Math.min(cursor,limit), step:selected, phase,
      profile:clone(draft), history:history.slice(-steps.length).map(item=>({profile:clone(item.draft),step:item.step})) };
    try { draftDurable = onDraftChange(checkpoint) !== false; } catch { draftDurable = false; }
  }
  function clearCheckpoint() {
    checkpoint = null;
    try { onDraftChange(null); } catch { draftDurable = false; }
  }
  function resume() {
    if (!checkpoint || !screenReady()) return;
    mode=checkpoint.mode; cursor=checkpoint.cursor; selected=checkpoint.step;
    draft=clone(checkpoint.profile); previewProfile=sanitizeInputProfile(draft);
    history.splice(0,history.length,...checkpoint.history.map(record=>({draft:clone(record.profile),step:record.step})));
    queue=mode === 'full' ? [...steps] : [selected];
    notice='';
    if (checkpoint.phase === 'capture') return startStep();
    view='choose'; writeCheckpoint('choose'); render();
  }
  function discard() {
    clearCheckpoint(); capture=null; history.length=0; draft=clone(original); previewProfile=sanitizeInputProfile(draft);
    mode='quick'; queue=[]; cursor=0; selected='0'; view='choose';
    notice=t('Draft discarded.','Taslak silindi.'); render();
  }
  function commit(automatic) {
    const result = sanitizeInputProfile(draft);
    if (!online || !steps.some(step=>result?.[group(step)]?.[step])) return;
    try { onSave(result,{mode,automatic}); }
    catch { view='choose'; capture=null; writeCheckpoint('choose'); notice=t('Could not apply the mapping. Your draft is ready to retry.','Eşleme uygulanamadı. Taslakla yeniden deneyebilirsin.'); render(); return; }
    clearCheckpoint(); finish();
  }
  function liveText(frame) {
    const f = frameOf(frame);
    const buttons = f.buttons.map((n, i) => n > .05 ? `B${i} ${Math.round(n * 100)}%` : '').filter(Boolean);
    const axes = f.axes.map((n, i) => `A${i} ${n.toFixed(2)}`);
    return [buttons.join(' · ') || t('No buttons pressed', 'Basılı tuş yok'), axes.join(' · ')].filter(Boolean).join('  |  ');
  }
  function namesFromFrame(raw) {
    const values = translateRawFrame(frameOf(raw), previewProfile);
    const pressed = steps.filter(key => group(key) === 'axes' ? Math.abs(values.axes[key] || 0) > .40 : (values.buttons[Number(key)] || 0) > .48);
    return pressed.map(key => group(key) === 'axes' && values.axes[key] < 0 ? label(key).replace('→','←').replace('↓','↑') : label(key)).join(' · ');
  }
  function updateLive() {
    if (!latest || !online) return;
    const raw = dialog.querySelector('[data-cal-raw]');
    if (raw) raw.textContent = liveText(latest);
    const test = dialog.querySelector('[data-cal-test]');
    if (test) {
      const active = namesFromFrame(latest);
      if (active) lastActive = active;
      test.textContent = active || `${t('Released', 'Bırakıldı')} · ${lastActive}`;
    }
  }
  function chooseBody() {
    return `<p>${t('Choose the name printed on your controller. Release all controls, start learning, then press and release only the requested control.','Kolunun üzerindeki fiziksel kontrolü seç. Tüm kontrolleri bırak, öğrenmeyi başlat ve yalnızca istenen kontrolü hareket ettirip bırak.')}</p>
      <label for="cal-control">${t('Physical control', 'Fiziksel kontrol')}</label>
      <select id="cal-control" data-cal-select>${steps.map(step => `<option value="${step}" ${selected === step ? 'selected' : ''}>${esc(label(step))} · ${esc(textBinding(bindingFor(step), lang))}</option>`).join('')}</select>
      <div class="cal-actions">${btn('one', t('Learn this control','Bu kontrolü öğren'), {primary:true,disabled:!screenReady()})}${btn('all',t('Learn full layout','Tüm kolu eşle'),{disabled:!screenReady()})}</div>
      <p>${t('A full walkthrough saves automatically after its last step. Use Save mapping after a single-control repair.','Tam kalibrasyon son adımda otomatik kaydedilir. Tek kontrol düzeltmesinde Eşlemeyi kaydet’e bas.')}</p>`;
  }
  function captureBody() {
    const step = current();
    const clickPrompts = {
      '10': t('Press the left thumbstick straight down until it clicks, then release. Keep it centered.','Sol analog çubuğu ortada tut. Düğme gibi dikine bastır, tıklayınca bırak.'),
      '11': t('Press the right thumbstick straight down until it clicks, then release. Keep it centered.','Sağ analog çubuğu ortada tut. Düğme gibi dikine bastır, tıklayınca bırak.')
    };
    const prompt = clickPrompts[step] || (group(step) === 'axes' ? t('Push the stick fully in the shown direction, then release.','Çubuğu gösterilen yönde sonuna kadar it ve bırak.') : isTrigger(step) ? t('Squeeze this trigger fully, then release. Leave the other trigger at rest.','Bu tetiği sonuna kadar sıkıp bırak. Diğer tetiğe dokunma.') : t('Press and release this physical control.','Kol üzerindeki bu kontrole basıp bırak.'));
    return `<div class="cal-prompt"><span>${queue.length > 1 ? `${cursor + 1} / ${queue.length} · ` : ''}${t('Waiting for','Beklenen kontrol')}</span><h3>${esc(label(step))}</h3><p>${prompt}</p><p data-cal-state role="status"></p></div>
      <div class="cal-actions">${btn('retry',t('Retry','Yeniden dene'))}${queue.length > 1 ? btn('skip',t('Skip','Atla')) : ''}${btn('pause', t('Pause and close','Duraklat ve kapat'))}</div>`;
  }
  function resumeBody() {
    const pending = checkpoint.phase === 'capture';
    let detail = pending ? `${t('Next control','Sıradaki kontrol')}: ${label(checkpoint.step)}` : t('The draft is ready to test and save.','Taslağı deneyip kaydedebilirsin.');
    if (pending && checkpoint.mode === 'full') detail += ` · ${checkpoint.cursor + 1}/20`;
    return `<section class="cal-prompt"><h3>${t('Continue calibration?','Kalibrasyona devam edilsin mi?')}</h3><p>${esc(detail)}</p><div class="cal-actions">${btn('resume',t('Resume','Devam et'),{primary:true,disabled:!screenReady()})}${btn('discard',t('Discard draft','Taslağı sil'),{disabled:!online})}</div></section>`;
  }
  function render() {
    if (closed) return;
    const count = steps.filter(step => bindingFor(step)).length;
    const deviceName = device?.id || t('No controller connected', 'Kol bağlı değil');
    const offline = !online ? `<p class="cal-notice">${t('Connect the controller through USB or Bluetooth. Return to the studio, press a button on the controller, then reopen calibration for that player.','Kolu USB veya Bluetooth ile bağla. Stüdyoya dön, kolda bir tuşa bas ve o oyuncu için kalibrasyonu tekrar aç.')}</p>` : '';
    const gated = ['reset','resume','discard'].includes(view);
    let options;
    if (view === 'resume') options=resumeBody();
    else if (view === 'discard') options=`<p>${t('Discard the unfinished changes and return to your active layout?','Yarım kalan değişiklikleri silip etkin düzene dönmek istiyor musun?')}</p><div class="cal-actions">${btn('discard-yes',t('Discard draft','Taslağı sil'))}${btn('discard-no',t('Keep draft','Taslağı koru'))}</div>`;
    else if (view === 'reset') options=`<p>${standard ? t('Remove the saved calibration and draft and use the browser’s standard Xbox layout?','Kayıtlı kalibrasyon ve taslak silinsin, tarayıcının standart Xbox düzeni kullanılsın mı?') : t('Remove this saved layout and its draft? A nonstandard controller will need calibration to play again.','Kayıtlı düzen ve taslağı silinsin mi? Standart dışı bir kolu tekrar çalmak için kalibrasyon gerekir.')}</p><div class="cal-actions">${btn('reset-yes',t('Remove calibration','Kalibrasyonu sil'))}${btn('reset-no',t('Go back','Geri dön'))}</div>`;
    else options=view === 'capture' ? captureBody() : chooseBody();
    const progress = checkpoint && !gated ? `<p class="cal-progress">${draftDurable ? t('Progress saved. You can close and resume later.','İlerlemen kaydedildi. Kapatıp daha sonra devam edebilirsin.') : t('Progress is available in this tab only.','İlerlemen yalnızca bu sekmede kullanılabilir.')}</p>` : '';
    dialog.innerHTML = `<div class="cal-head"><div><p>${t('Player','Oyuncu')} ${slot + 1}</p><h2 id="cal-heading">${title}</h2></div>${btn('close',t('Close','Kapat'))}</div><div class="cal-content"><p class="cal-device">${esc(deviceName)}</p>${offline}
      ${online && !latest ? `<p>${t('Waiting for this controller’s input…','Bu koldan veri bekleniyor…')}</p>` : ''}
      ${options}${progress}<div class="cal-notice" role="status">${esc(notice)}</div>
      <section class="cal-preview"><h3>${t('Test your mapping','Eşlemeyi dene')}</h3><p>${t('Move a control to see its Xbox label. The test is silent.','Xbox adını görmek için bir kontrolü hareket ettir. Bu deneme sessizdir.')}</p><output data-cal-test>—</output><details><summary>${t('Raw buttons and axes','Ham tuş ve eksen değerleri')}</summary><div data-cal-raw>—</div></details></section>
      </div><div class="cal-foot"><span>${count}/20 ${t('controls mapped','kontrol eşlendi')}</span><div class="cal-actions">${!gated && checkpoint ? btn('discard',t('Discard draft','Taslağı sil')) : ''}${btn('undo',t('Undo','Geri al'),{disabled:!history.length||gated||!online})}${btn('reset',t('Reset layout','Düzeni sıfırla'),{disabled:!profile||!online||gated})}${btn('save',t('Save mapping','Eşlemeyi kaydet'),{primary:true,disabled:!online||(!dirty()&&!history.length)||view!=='choose'})}</div></div>`;
    updateLive();
    if (capture) status(lastCaptureState || 'ready');
  }
  function status(state, raw) {
    lastCaptureState = state;
    const output = dialog.querySelector('[data-cal-state]');
    if (!output) return;
    const lines = {
      ready: t('Ready for a new movement.','Yeni bir hareket bekleniyor.'),
      release: t('Release held buttons before starting.','Başlamak için basılı tuşları bırak.'),
      ambiguous: t('More than one control moved. Release everything, then try one control.','Birden fazla kontrol hareket etti. Tümünü bırak ve yalnızca birini dene.'),
      return: `${t('Detected','Algılandı')} ${raw ? textBinding(raw,lang) : ''} · ${t('Return to rest to confirm.','Onaylamak için kontrolü bırak.')}`,
    };
    const message = lines[state] || '';
    if (output.textContent !== message) output.textContent = message;
  }
  function startStep(persist = true) {
    if (cursor >= queue.length) {
      view = 'choose'; capture = null;
      if (mode === 'full' && history.length && steps.some(step => bindingFor(step))) {
        commit(true); return;
      }
      if (mode === 'full' && !history.length) {
        notice = t('No controls learned in this walkthrough.','Bu turda hiçbir kontrol öğrenilmedi.');
        if (!dirty()) clearCheckpoint(); else writeCheckpoint('choose');
      } else if (persist) writeCheckpoint('choose');
      render(); return;
    }
    view = 'capture'; selected = current();
    capture = new GestureCapture(selected, latest);
    lastCaptureState = capture.waitButtons ? 'release' : 'ready';
    if (persist) writeCheckpoint('capture');
    render();
  }
  function listen(all) {
    if (!screenReady()) return;
    if (all) history.length = 0;
    mode = all ? 'full' : 'quick';
    queue = all ? [...steps] : [selected]; cursor = 0; notice = ''; startStep();
  }
  function feed(next) {
    if (!next || !online || closed || (Number.isInteger(next.slot) && next.slot !== slot) ||
        (Number.isInteger(device?.index) && Number.isInteger(next.index) && device.index !== next.index) ||
        (device?.id && next.id && next.id !== device.id)) return;
    const first = !latest; latest = next;
    if (first) render();
    if (capture) {
      const result = capture.feed(next);
      if (result.state === 'captured') {
        const step = current(), assigned = assignPhysical(draft, step, result.binding);
        if (assigned.conflicts) {
          notice = t('This signal is used more than once. Remove the old calibration or retry with a different control.','Bu sinyal birden fazla kontrole atanmış. Eski kalibrasyonu kaldır veya farklı bir kontrolle tekrar dene.');
          startStep(); return;
        }
        history.push({ draft, step });
        if (history.length > steps.length) history.shift();
        draft = assigned.profile; previewProfile = sanitizeInputProfile(draft);
        notice = `${label(step)} ← ${textBinding(result.binding,lang)}${assigned.swapped ? ` · ${t('Updated','Güncellendi')} ${label(assigned.swapped)} ← ${textBinding(bindingFor(assigned.swapped),lang)}` : ''}`;
        if (assigned.removed.length) notice += ` · ${t('Same raw axis. Learn separately','Aynı ham eksen. Ayrı olarak eşle')}: ${assigned.removed.map(label).join(', ')}`;
        cursor++; startStep(); return;
      }
      status(result.state, result.raw);
    }
    updateLive();
  }
  function finish() {
    if (closed) return;
    closed = true;
    if (dialog.open) dialog.close();
    dialog.remove(); onClose();
  }
  dialog.addEventListener('change', e => { if (e.target.matches('[data-cal-select]')) selected = e.target.value; });
  dialog.addEventListener('click', e => {
    const action = e.target.closest('[data-cal]')?.dataset.cal;
    if (!action) return;
    if (action === 'close' || action === 'pause') return finish();
    if (action === 'resume') return resume();
    if (action === 'discard') { capture=null; view='discard'; notice=''; return render(); }
    if (action === 'discard-yes') return discard();
    if (action === 'discard-no') { view=checkpoint?'resume':'choose'; return render(); }
    if (action === 'one' || action === 'all') return listen(action === 'all');
    if (action === 'retry') { notice=''; return startStep(false); }
    if (action === 'skip') { cursor++; notice=''; return startStep(); }
    if (action === 'undo' && history.length) {
      const previous = history.pop(); draft = previous.draft; previewProfile = sanitizeInputProfile(draft); selected = previous.step;
      notice=t('Last change undone.','Son değişiklik geri alındı.');
      if (mode === 'full') { cursor = steps.indexOf(previous.step); return startStep(); }
      capture=null; view='choose'; cursor=0; queue=[selected];
      if (!dirty() && !history.length) clearCheckpoint(); else writeCheckpoint('choose');
      return render();
    }
    if (action === 'reset') { capture=null; view='reset'; notice=''; return render(); }
    if (action === 'reset-no') { view=checkpoint?'resume':'choose'; return render(); }
    if (action === 'reset-yes' && online) { onReset(); clearCheckpoint(); finish(); return; }
    if (action === 'save' && online && view==='choose' && (dirty() || history.length)) return commit(false);
  });
  dialog.addEventListener('cancel', e => { e.preventDefault(); finish(); });
  dialog.addEventListener('close', finish);
  for (const eventName of ['keydown','keyup']) dialog.addEventListener(eventName,e => e.stopPropagation());
  render(); dialog.showModal();
  return { feed, close:finish, disconnect() {
    if (closed) return;
    online=false; latest=null; capture=null; view=checkpoint?'resume':'choose';
    notice=checkpoint ? t('Controller disconnected. Reconnect it to resume.','Kolun bağlantısı kesildi. Devam etmek için tekrar bağla.') : t('Controller disconnected.','Kolun bağlantısı kesildi.');
    render();
  } };
}
