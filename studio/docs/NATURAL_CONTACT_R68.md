# Natural contact — R68

No manual string number is necessary. The shared offline contact model
chooses the nearest string using equal row centers matching existing live
StringSurfaceLayout's physical Y-up rows (preview Y-down). Lock is the default:
hold the original string while moving; positive Y displacement bends upward,
negative downward when Bend is mapped. Glide changes to the newly aimed
string and resets the relative gesture origin. Lift/release clears held state.
Click mode aims silently, then activates on pointer-down; Touch preview uses
hover as a simulation, not hardware touch. All six preview layouts share the
trigger and aim/held state. Piano black-key overlap wins.

R68 deliberately does not route new live notes. Native Touch already selects
a row by physical coordinates; its existing Press uses contact size, not
physical click evidence. The live trigger picker is now visible without
Advanced disclosure and is labeled Contact Pressure rather than Click.
Real click gating requires source-specific, fresh observed click edges,
association with a contact or explicit whole-surface policy, receipt ordering,
and clean note/pedal/bend retirement on button-up, lift, cancellation, mode
change, disconnect or panic. Do not treat pressure, pointer hover or stale
clicks as evidence. Touch-only phones/tablets need a supported alternative
(e.g. separate deliberate gate), not a fake physical click. Gamepad/camera
must label the actual activation affordance.

Live String Lock / Glide, per-contact bend origin, hysteresis at string
boundaries, actual click capture and multi-finger ownership remain open.
In Glide, release the old owner before acquiring a new note unless shared
note ledger requires preserving a common tone; no old pitch bend leakage.
Per-note MPE range and receiver configuration must match. No global panic
for an ordinary lift. Existing stable and physical acceptance remain HOLD.

Review: UI/UX — aimed versus held states, no string number picker, release
feedback, visual-only motion toggle. Musician — independent slide/bend,
direction, rearticulation, no accidental adjacent-string strike in Lock.
Vanilla — visible trigger and plain explanation of real vs simulated click.
