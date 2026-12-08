// SPDX-License-Identifier: AGPL-3.0-only
// Called at the end of the staged Hand editor module, after its controls exist.
(() => {
  'use strict';
  const fx = window.TihuluFX;
  if (!fx) return;
  const get = id => document.getElementById(id);
  const projectKey = 'tihulu.handStudio.dawSetup.v1';
  const controls = ['channel', 'midiTuning', 'helperTarget', 'noteGap',
    'fingerDebounce', 'fingerFrames', 'facing', 'legato', 'mirror'];

  function change(id, value) {
    const el = get(id);
    if (el.type === 'checkbox') {
      if (typeof value !== 'boolean' || el.checked === value) return;
      el.checked = value;
    } else {
      if (typeof value !== 'string' || el.value === value) return;
      if (el.options && !Array.from(el.options).some(option => option.value === value)) return;
      if (el.type === 'number' && (!value.trim() || !Number.isInteger(Number(value))
          || Number(value) < Number(el.min) || Number(value) > Number(el.max))) return;
      el.value = value;
    }
    el.dispatchEvent(new Event('change', {bubbles: true}));
  }

  async function attach({scan, capture, restore}) {
    const current = () => Object.fromEntries(controls.map(id => {
      const el = get(id);
      return [id, el.type === 'checkbox' ? el.checked : el.value];
    }));
    let previous;
    try {
      previous = localStorage.getItem(projectKey);
      const saved = JSON.parse(previous);
      if (saved?.setup) {
        await restore(saved.setup);
        for (const id of controls) change(id, saved.controls?.[id]);
      }
    } catch {
      // An old or incomplete draft must still allow opening saved presets.
    }

    change('output', 'midi');
    await scan();
    change('port', fx.outputId);
    if (get('port').value === fx.outputId) {
      get('logic').hidden = true;
      get('receipt').textContent = '';
    }

    let timer;
    function save() {
      clearTimeout(timer);
      try {
        const value = JSON.stringify({setup: capture(), controls: current()});
        if (value !== previous) {
          localStorage.setItem(projectKey, value);
          previous = value;
        }
      } catch {
        // Preserve the last complete setup while an editable field is invalid.
      }
    }
    function scheduleSave() {
      clearTimeout(timer);
      timer = setTimeout(save, 100);
    }
    for (const event of ['input', 'change', 'click']) document.addEventListener(event, scheduleSave);
    window.addEventListener('pagehide', save, {capture: true});
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) save();
    });
  }

  window.TihuluHandFX = {attach};
  document.addEventListener('DOMContentLoaded', () => {
    if (!get('drumOutput')) return;
    change('drumOutput', 'midi');
    get('scanDrumMIDI').click();
  }, {once: true});
})();
