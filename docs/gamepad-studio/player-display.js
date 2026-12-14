// SPDX-License-Identifier: AGPL-3.0-or-later
// Names chosen by a musician belong to the player. Automatic names describe the
// instrument actually selected now, independently of the session's original preset.
const labels = {
  drums:       ['Drum kit', 'Davul seti'],
  studio:      ['Studio drums', 'Stüdyo davulu'],
  electronic:  ['Electronic drums', 'Elektronik davul'],
  lofi:        ['Lo-fi drums', 'Lo-fi davul'],
  pads:        ['Note / Chord pads', 'Nota / akor padleri'],
  notes:       ['Note pads', 'Nota padleri'],
  dj:          ['DJ pads', 'DJ padleri'],
  chords:      ['Chord pads', 'Akor padleri'],
  bass:        ['Bass / Melody pads', 'Bas / melodi padleri'],
  'bass-seq':  ['Bass sequencer', 'Bas sekansörü'],
  'synth-seq': ['Synth sequencer', 'Synth sekansörü'],
  custom:      ['Custom pads', 'Özel padler'],
  hybrid:      ['Custom · Hybrid', 'Custom · Hibrit'],
  helper:      ['MIDI Helper', 'MIDI Helper'],
  player:      ['Player', 'Oyuncu'],
};
const drumKits = ['studio', 'electronic', 'lofi'];
const padPresets = ['notes', 'dj', 'chords', 'bass', 'bass-seq', 'synth-seq', 'custom'];
const generatedPresets = ['jam', 'drums', 'helpers'];
// These labels were written to sessions as ordinary text by the first release.
const legacyJamNames = [
  ['Modern davul', 'Modern drums'],
  ['DJ pad', 'DJ pads'],
  ['Synth helper'],
  ['Akor & melodi', 'Chords & melody'],
];

function isLegacyDefault(name, slot) {
  if (!legacyJamNames[slot]) return false;
  const number = slot + 1;
  return legacyJamNames[slot].includes(name) ||
    [`Davulcu ${number}`, `Drummer ${number}`, `Helper ${number}`, `Player ${number}`].includes(name);
}

function instrumentLabelKeys(player) {
  switch (player.role) {
    case 'drums': {
      // A browser kit describes the built-in sound. A MIDI-only destination chooses its own kit.
      const useKit = player.output !== 'midi' && drumKits.includes(player.kit);
      return { role: 'drums', mode: useKit ? player.kit : 'drums' };
    }
    case 'pads': return player.customMode ? {role:'hybrid',mode:'hybrid'} :
      { role: 'pads', mode: padPresets.includes(player.padPreset) ? player.padPreset : 'pads' };
    case 'helper': return { role: 'helper', mode: 'helper' };
    default: return { role: 'player', mode: 'player' };
  }
}

function cleanName(value) {
  return typeof value === 'string' ? Array.from(value.trim()).slice(0, 32).join('') : '';
}

function nameMode(source) {
  if (!cleanName(source.name)) return 'auto';
  if (source.nameMode === 'custom' || source.nameMode === 'auto') return source.nameMode;
  // In the original release, renaming a player deleted namePreset. A user could
  // deliberately choose “Modern drums” or “Player 1”, so matching text proves nothing.
  return generatedPresets.includes(source.namePreset) ? 'auto' : 'custom';
}

/** Localized display values for cards, headings, routing selectors, and accessible names. */
export function playerDisplay(player = {}, language = 'en') {
  const locale = language === 'tr' ? 1 : 0;
  const keys = instrumentLabelKeys(player);
  const roleTitle = labels[keys.role][locale];
  const modeTitle = labels[keys.mode][locale];
  const provenance = nameMode(player);
  const title = provenance === 'custom' ? cleanName(player.name) : modeTitle;
  const detail = provenance === 'custom' ? modeTitle : roleTitle;
  // Do not render a duplicate subtitle when a generic role already names the mode.
  const subtitle = detail === title ? '' : detail;
  return { title, subtitle, roleTitle, modeTitle, nameMode: provenance };
}

/** Preserve the original record's naming intent when a sanitizer or role preset replaces its fields. */
export function withPlayerDisplay(player, language = 'en', source = player) {
  const origin = source && typeof source === 'object' ? source : {};
  const {namePreset: _legacyMarker, previousName: _previousName, ...result} = player;
  const provenance = nameMode(origin);
  const view = playerDisplay({ ...result, name: origin.name, nameMode: provenance }, language);
  const backup = cleanName(origin.previousName);
  return { ...result, name: view.title, nameMode: view.nameMode, nameVersion: 2,
    ...(view.nameMode === 'auto' && isLegacyDefault(backup, player.id) ? {previousName: backup} : {}) };
}

/** Used only at the boundary where an old saved session or imported file enters the app. */
export function restorePlayerDisplay(player, language, raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const name = cleanName(source.name);
  // Another release saved unmarked names as 'custom', including literal template defaults.
  // Match the original slot, not its current role. Keep the ambiguous name recoverable.
  const ambiguous = source.nameVersion !== 2 && source.nameMode !== 'auto' &&
    !generatedPresets.includes(source.namePreset) && isLegacyDefault(name, player.id);
  if (ambiguous) return withPlayerDisplay(player, language, {nameMode:'auto', previousName:name});
  return withPlayerDisplay(player, language, source);
}

/** Saving an empty name restores automatic naming. Nonempty text is explicitly a custom name. */
export function renamePlayer(player, input, language = 'en') {
  const name = cleanName(input);
  return withPlayerDisplay(player, language, { name, nameMode: name ? 'custom' : 'auto', previousName: player.previousName });
}
