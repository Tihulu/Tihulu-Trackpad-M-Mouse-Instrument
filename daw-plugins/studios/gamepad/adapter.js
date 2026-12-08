// SPDX-License-Identifier: AGPL-3.0-or-later
// Loaded only by the plug-in edition. The studio owns its mappings, MIDI tuning,
// controller polling, preset storage, and the user's explicit Start/Stop gesture.
window.TihuluGamepadFX = Object.freeze({
  defaultRoute: Object.freeze({output: 'midi', midiOutput: window.TihuluFX.outputId}),
  connect(midi) {
    // The virtual Web MIDI port belongs to this plug-in instance. Opening it does
    // not arm any controller or start the sequencer.
    return midi.connect();
  },
});
