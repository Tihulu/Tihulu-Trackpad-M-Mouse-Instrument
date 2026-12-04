# External keyboard + MIDI Helper recovery

Observed source-level cause: the same pedal contact entered bend, modulation and contact-size expression aggregation; releasing the contact reset expression to 127, audibly boosting held/sustained external notes. This is a controller change, not a Note On velocity rewrite. Default pedal-assigned surfaces are now excluded from expressive aggregation; an explicit advanced toggle permits sharing. Keyboard Sustain Only configures CC64 without expressive assignments. Use separate surfaces for independent effects. On ordinary lift CC7/11 retain their last intentional values; other momentary effects return to neutral. The Stop behavior depends on where Helper sends its controls.

| Output in use | What happens to volume (CC7) and expression (CC11) |
|---|---|
| Direct MIDI Helper output, with the keyboard routed separately to the DAW | Lifting a persistent gain control or stopping Helper leaves its last value at the receiver unless another active owner takes over. If a gain send failed, check the volume and expression on the receiving track before playing again. |
| Helper attached to an isolated Standard or World keyboard output | On Stop, the keyboard output attempts to restore touched, outstanding gain controls to 127 on its own channel. A failed reset stays pending for retry on that output. |

See the [external keyboard and MIDI Helper routing guide](KEYBOARD_HELPER_DAW_SAFETY.md) for the direct-output setup.

 Custom CCs use target-based neutral rather than assignment-based 127. MIDI input monitoring is not a note-thru path. Existing DAW keyboard input remains separate. Actual DAW acceptance requires checking CC64-only output, held chords, repeated taps, independent expression, and disconnect/reconnect. No stable release modification.
