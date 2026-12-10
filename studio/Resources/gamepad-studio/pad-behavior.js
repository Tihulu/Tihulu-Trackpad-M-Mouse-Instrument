// SPDX-License-Identifier: AGPL-3.0-or-later
import { sequencePart } from './sequence-settings.js';
export const isPitched = binding => binding?.type === 'note' || binding?.type === 'chord';
// An empty chord choice follows the note sound, even after the player changes instruments.
export const padSoundFor = (player, chord = false, override) =>
  override || (chord && player?.chordSound) || player?.noteSound || 'keys';
export const isPedal = binding => binding?.type === 'control' && ['sustain', 'cc:64'].includes(binding.action);

export function padDuration(player) {
  const modes = new Set(Object.values(player.buttons).filter(isPitched).map(binding => binding.mode || 'hold'));
  if (!modes.size) return '';
  return modes.size === 1 ? [...modes][0] : 'mixed';
}

export function withPadDuration(player, mode) {
  if (!['hold', 'oneshot', 'toggle'].includes(mode)) return player;
  const current = padDuration(player);
  if (!current || current === mode) return player;
  const buttons = Object.fromEntries(Object.entries(player.buttons).map(([index, binding]) =>
    [index, isPitched(binding) ? {...binding, mode} : binding]));
  return {...player, buttons, padPreset:sequencePart(player.padPreset)?player.padPreset:'custom'};
}

export function editorDuration(binding, type) {
  return binding.type === type && ['hold','toggle','oneshot'].includes(binding.mode) ? binding.mode : 'hold';
}
