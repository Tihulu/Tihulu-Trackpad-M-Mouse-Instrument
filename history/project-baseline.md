# Project baseline — recovered earlier context

**Coverage:** requirements recovered from earlier project discussion summaries (November–December 2026) and the existing engineering conversation. This is not a full transcript of earlier chats. A prior local Codex report described a larger historical review/export; its private originals are not available in this session. Keep those originals and their inventory unchanged. Central coordination: [#172](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/issues/172).

## Product direction

Turn everyday devices into musical instruments and expressive MIDI controllers; provide a DAW-free path and professional DAW workflows. Preserve a clear Basic interface and detailed Pro interface with the same underlying settings. Review as a first-time user, working musician and UI/UX designer. Use English for project code and public docs, retain localized text/voice data where supported. Maintain source attribution and honor license decisions without treating a requested migration as completed.

## Requirements retained from prior discussions

| Workstream | Retained requirement / intended capability |
|---|---|
| Trackpad | Fretted/fretless, piano and custom pad layouts, microtonal key mapping, guitar string selection, bend animation, click-to-sound option, independent output and sustain. |
| Magic Mouse | Pitch and expression from touch, independent sustain and Helper toggles, orientation control. |
| Touch Bar | Live piano geometry, customizable keys/zones, independent note ownership, helper and sustain handling. |
| Phone/tablet | XY controls, sliders, piano, drum pads/cymbals, motion Air Drums, pedals, arpeggiator and synth controls; explicit pairing and device assignments. |
| Camera/LiDAR and lid | XYZ expressive performance, calibration, tracking reacquisition and safe loss handling, optional lid-pedal/wah; experimental paths must remain explicit. |
| Gamepad | Melody, drums, Helper, hybrid, independent controllers, editable button/stick/trigger maps, hold/toggle, clear MIDI output channels and scoped Stop. |
| MIDI & DAW | CoreMIDI, Logic/GarageBand-compatible routing; physical keyboard duration, pitch wheel, modulation, pedal and Tihulu Helpers; independent master performance and member tuning, scoped cleanup and Panic. |
| Theory | Turkish/Iranian/Levantine maqam systems, world scales, jazz scales, custom named scales/favorites, editable cents, permitted keys with optional outside-scale access, MIDI keyboard guide. |
| Sequencer | Editable note/drum patterns, ready-song sensor interaction, velocity/gate, sustain, scoped Stop, stable note advance and import/export. |
| Voice | Optional voice market and local language fallback, CHIMERA integration, independent choir instances, other supported vocal engines; Turkish speech/singing and microtonal control. |
| Jam | Four to six devices, explicit routing and group ownership, ready-to-play templates with editable maps. |
| Reliability | Low latency, avoid input backlog/freezes, durable checkpoints, no accidental device activation, no stuck notes, exact CI identity and separate physical evidence. |

## UX organization

Keep pads and guitar modes under Trackpad Instrument, scales/key locks/microtonal editing under Scales & Tuning, and phone/tablet/gamepad pairing and mapping under Play Setup. Make MIDI Helper a discoverable tool with direct routing guidance. Use device-shaped or meaningful visual mappings, consistent setup terminology, clear blocker explanations and live-session state. First-use flow is connect a device → choose an output → first sound; do not make a hidden split-channel setting block Start without explanation.

## Acceptance boundaries

Earlier discussions referenced 44 acceptance criteria and 53 UX findings. The exact combined inventory requires a fresh audit before reporting overall percentages. Verified audible/MIDI cases and CI counts must be scoped to their original rehearsal or commit. The user has repeatedly reported GUI clipping, Fretless multi-finger corruption, held-note pitch drift and Helper failures: passing builds alone do not close them.
