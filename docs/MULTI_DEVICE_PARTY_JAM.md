# TIHULU Multi-device Party Jam

## Pair and bind controllers in Builder

1. Pair the controllers in macOS Bluetooth settings. The ready-made Party Jam arrangement uses two gamepads. A custom Builder patch can map up to four distinct controllers.
2. With the patch stopped and physical input selected, open **Bind paired gamepads** and choose **Refresh connected controllers**. Select a different connected controller for every mapped slot.
3. Release the buttons and triggers and center both sticks before playing. If a controller disconnects, its slot releases. Stop the patch and select the replacement before restarting.

The Mac reads changes from compatible extended-profile controllers through native callbacks. A 20 ms watchdog also checks for disconnects and samples the controls. Drums, Lead and Helper mappings can use A/B/X/Y, bumpers, D-pad and stick clicks. Select the MIDI output for your patch. Buttons report presses and lifts. Triggers and stick axes report position. Rapid physical taps and latency still need a rehearsal with the paired controllers.

## Capacity and combinations

The Builder router has 16 sessions. Five are reserved for local sources. Each mapped gamepad uses one more.

| Mapped gamepads | 0 | 1 | 2 | 3 | 4 |
|---|---:|---:|---:|---:|---:|
| Sessions available for mobile streams | 11 | 10 | 9 | 8 | 7 |

At most four authenticated remote peers, subject to reserved stream costs. A phone with all streams costs seven sessions, not one. Current multiple phones of the same source kind share routes, not independent player mappings. Phone/tablet roles are independently routed. No protocol change or larger limit without measured stress evidence.

| Combination | Assignment |
| --- | --- |
| Solo keyboard helper | RT sustain, LT wah, stick bend/modulation; external keyboard direct to DAW; use separate input filtering; no note or gain defaults |
| Duo controller jam | Controller 1 lead ch 4, controller 2 drums ch 10 |
| Mobile groove | Phone drum pads ch 10, tablet piano ch 2, gamepad lead ch 4 |
| Hybrid studio | Phone XY/motion, gamepad effects, Trackpad note/bass, Magic Mouse sustain, lid wah, Touch Bar ribbon |
| Party band | Two gamepads + up to four phones subject to actual session cost, local surface/camera controls; explicit host assignments |

## Next stages
1. Per-peer player identity/role mapping for multiple phones with different instruments; bounded host-chosen player slots, atomic role edits only while idle, source-scoped consent and metadata. Never let clients claim another player's role.
2. Mobile custom surface editor using existing XY, piano, drum and pedal transports: sliders, knobs, XY/trackpad, ribbon, pads, hold/toggle controls, layout presets and label editing. Additional simultaneous independent XY surfaces need a versioned stream protocol and budget accounting. No arbitrary client MIDI messages.
3. Rehearse rapid taps and rolls, simultaneous controller input and disconnect/rebind. Record any missed edges and measured latency on the actual controllers. The [native callback and watchdog notes](GAMEPAD_FAST_PERFORMANCE.md) and [four-slot mapping guide](FOUR_GAMEPAD_SLOTS.md) describe the implemented Mac paths.
4. Party coordinator: named player slots, roles, channel conflict warnings, per-player mute/revoke, explicit shared pedal policy, global Panic, common tempo, per-player take export. Keep external MIDI keyboard and Helper channels separate where needed. Avoid MIDI feedback and CC7/11 jumps; do not assign two independent volume/bend owners accidentally.
5. Stress tests for 4 phones/2 controllers/local inputs, admission denial, overload, neutral rearm, shared note/pedal and transport failure. No promise that every instrument can run full capability concurrently.

## Ready-made Party Jam template
The Builder now offers a nine-source route template with phone drums + XY, tablet piano, two controllers, Trackpad bass, Mouse sustain, lid wah, Touch Bar modulation and camera modulation. Four peers (two per existing role) reserve six remote sessions in this particular patch. Actual concurrent physical performance is not yet measured. The second controller deliberately shares the tablet piano pedal, preserving other owners on disconnect; no gain defaults.
