// SPDX-License-Identifier: AGPL-3.0-or-later
// One markup source is used by Pocket, Hand, Gamepad and Scale Piano.
export function midiPanelMarkup() {
  return [
    '<summary data-panel-label="title">MIDI panel</summary>',
    '<div class="panel-top"><label><span data-panel-label="target">Instrument</span><select id="panel-part"></select></label>',
    '<label><span data-panel-label="group">Controls</span><select id="panel-group"></select></label>',
    '<label><span data-panel-label="pitchMode">Pitch bend behaviour</span><select id="panel-pitch-mode"></select></label>',
    '<span id="panel-route"></span></div>',
    '<p id="panel-profile-status" class="panel-note" role="status" hidden></p>',
    '<div class="panel-range" id="panel-range" hidden>',
    '<label><span data-panel-label="lowest">Lowest note</span><select id="panel-lowest"></select></label>',
    '<label><span data-panel-label="highest">Highest note</span><select id="panel-highest"></select></label>',
    '<button type="button" class="panel-reset" id="panel-reset-range" data-panel-label="resetRange">Reset note range</button>',
    '<span class="panel-note" id="panel-range-status" role="status"></span></div>',
    '<div class="panel-apply" id="panel-apply" hidden><button type="button" id="panel-apply-all" data-panel-label="applyAll">Apply to all instruments</button>',
    '<span class="panel-note" id="panel-apply-status" role="status" aria-live="polite"></span></div>',
    '<details class="panel-presets"><summary data-panel-label="presets">Panel presets</summary>',
    '<div class="panel-preset-fields"><label><span data-panel-label="preset">Preset</span><select id="panel-presets"></select></label>',
    '<label><span data-panel-label="presetName">Name</span><input id="panel-preset-name" type="text" maxlength="64" autocomplete="off"></label></div>',
    '<div class="panel-preset-actions"><button type="button" id="panel-preset-save" data-panel-label="saveNew">Save new</button>',
    '<button type="button" id="panel-preset-load" data-panel-label="loadPreset">Load</button>',
    '<button type="button" id="panel-preset-update" data-panel-label="updatePreset">Update</button>',
    '<button type="button" id="panel-preset-rename" data-panel-label="renamePreset">Rename</button>',
    '<button type="button" id="panel-preset-delete" data-panel-label="deletePreset">Delete</button>',
    '<button type="button" id="panel-preset-export" data-panel-label="exportPresets">Export</button>',
    '<button type="button" id="panel-preset-import" data-panel-label="importPresets">Import</button>',
    '<input type="file" id="panel-preset-file" accept=".json,application/json" hidden></div>',
    '<p class="panel-note" id="panel-preset-status" role="status" aria-live="polite"></p>',
    '<p class="panel-note" data-panel-label="presetGuide"></p></details>',
    '<div class="panel-controls" id="panel-controls"></div><p class="panel-note" id="panel-wire-note" hidden></p>',
    '<div class="panel-pedal"><button type="button" id="panel-sustain" aria-describedby="panel-guide"><span data-panel-label="pedal">Sustain pedal</span><output id="panel-state"></output></button>',
    '<button type="button" id="panel-lock" aria-pressed="false">Lock sustain</button><button type="button" id="panel-reset-sustain" class="panel-reset"></button></div>',
    '<p id="panel-guide" class="panel-note" data-panel-label="guide"></p>'
  ].join('');
}

export function createMidiPanel() {
  const root=document.createElement('details');
  root.id='pocket-midi-panel';root.className='pocket-midi-panel';
  root.innerHTML=midiPanelMarkup();
  return root;
}
