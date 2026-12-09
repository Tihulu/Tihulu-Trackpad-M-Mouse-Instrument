# Shared instrument MIDI panel

Pocket, Controller / Gamepad, Hand and Scale Piano use the same panel wherever their web editors are embedded. Native Play Setup rooms use a fenced view of their existing instrument session. Scale Piano AU/VST3 has a native editor for the controls its synthesizer implements.

## Playing

Pitch bend uses **Spring** by default. Pointer release or cancellation, keyboard release and the end of a wheel gesture return its panel contribution to centre. **Keep** leaves the chosen bend in place. A target or route change retires the old target's panel contribution without discarding microtonal member tuning or another physical control owner.

Every knob has a separate reset. The reset restores the panel's documented starting value. It does not claim to read a third-party instrument's original patch value. On external MIDI destinations, use MIDI Learn to assign family controls such as bow pressure, breath, tape wow or oscillator mix.

Hold the sustain pedal for momentary sustain. Slide right or scroll to lock, or use the Lock button. Press again to release. Panel sustain and a physical keyboard pedal remain independent owners.

## Note limits

Lowest note and Highest note constrain musical pitches before MIDI anchor rounding. The Pocket Trackpad surface expands or contracts to the chosen span while retaining scale and microtonal steps. Other pitched instruments reject new attacks outside their range and still deliver the original note-offs. A range edit retires old held notes; Reset note range restores the instrument's automatic limits. Drum mappings keep their assigned MIDI notes.

Native input-room range edits re-arm the same frozen mapping. Native Scale preserves each sounding member's tuning when a panel bend is added or removed.

## Apply to all instruments

Pocket and Controller / Gamepad show **Apply to all instruments** when their panel has more than one target. The button copies the selected instrument's explicitly edited controls from every bank, pitch-bend behaviour and supported note range to every available target. Controller applies the snapshot to all four players. The selected instrument and control-bank view stay in place.

The operation releases panel sustain and centres a transient spring bend. An explicit Keep bend is copied. Each destination retains its own output, MIDI channel and other routing; a hardware pedal or another control owner is preserved. Old destination controls that are absent from the source snapshot lose only their panel contribution.

Unavailable outputs, unsupported controls and drum note ranges are skipped and reported. A drum source without note-range controls does not erase the bounds of pitched instruments. The status shows how many targets were reached and whether anything was skipped.

If audio activation defers delivery, a newer edit, replacement application, routing change, window closure or teardown cancels stale work. Single-instrument panels do not show the all-target button. To use a saved preset everywhere, load it on the selected instrument and then press Apply to all instruments.

## Presets

Save new stores a named panel snapshot. Load, Update, Rename and Delete manage up to 50 entries. Export and Import use the version 1 `tihulu-midi-panel` JSON format with a 256 KiB maximum. Imports create copies instead of replacing existing IDs. Names, controller bytes, pitch range and note bounds are validated before use.

A preset contains the selected control group, explicitly edited panel values, bend behaviour and note bounds. Spring presets recall centred bend. Loading releases the panel sustain and preserves other pedal owners. Routes and active notes belong to the live instrument. Unsupported controls are reported and skipped according to the destination's capabilities.

Preset libraries persist in browser/desktop storage. Native WK panels mirror their scoped keys through StudioWebPreferences, so changing the local listener port or reopening a window does not lose them. AU/VST3 web editor storage remains instance-isolated in the host project. The native Scale plugin stores its panel parameters in project state and its named JSON bank in the user's application-data folder.

## Shared sources and packaging

The common implementation is `Resources/mobile-studio/midi-panel.js`, with markup, preset validation and styles beside it. `scripts/sync-midi-panel.py --check` verifies the identical dependencies copied into the paired/offline Hand resource set. Packaging and verification run this check. The local resource router explicitly lists each panel asset.

MIDI writes are limited to the active native session and its selected channels. Panel teardown releases only its own control claims. Failed releases retain cleanup debt for the original destination. The built-in native Scale tone supports pitch, volume, expression, pan and sustain; its other family controls require external MIDI. The separate JUCE Scale synthesizer additionally implements filter, resonance, envelope and vibrato controls.
