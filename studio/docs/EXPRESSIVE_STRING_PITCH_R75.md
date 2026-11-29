# R75 — unified expressive string pitch candidate

R73 exact main CI and RAG PASS; R74 shared core and RAG PASS, native
CI still running at the last check. This is a stacked candidate, not an
accepted stable release.

The explicit MPE bend setting now admits valid fretted, microtonal and
fretless string instruments on MIDI and Both outputs, provided MPE is
selected. Existing Standard MIDI and non-expressive tuning paths remain
unchanged. The MPE projection uses the acquired string row, not moving
raw Y. Fretted base pitch is the actual fret note or microtonal cents;
fretless X uses the existing continuous string span and stable anchor.
Y adds signed bend to that pitch. Receiver range is fixed for the layout:
ceil(response range) for ordinary frets, ceil(0.5 + response range) for
microtonal frets, and ceil(base continuous range + response range) for
fretless strings, bounded by 24 semitones. MPE member ownership, RPN,
sustain reservations and note retirement remain the existing path.
Both uses the same admitted gesture for haptic pitch and MPE. Physical
output bandwidth, receiver range acceptance and timing are not confirmed.

Motor fault clears haptic-only origins while preserving MPE contacts, so
a retired motor cannot reanchor a playing MIDI bend. Existing global
invalidation still clears all origins. The UI explains MPE admission and
fretted rearticulation versus fretless slide. Five new portable test
methods cover signed endpoints, cents, fixed range, invalid input,
independent rows and pitch agreement across 12/24/53 EDO; prior native
configuration regression updated for explicit Both/microtonal/fretless
admission while Standard MIDI remains rejected.

Review: UI/UX — route-accurate labels and guidance. Musician — keep exact
tuning and independent member pitch; avoid motor fault-induced pitch
jump. First-time user — opt-in and clear unsupported-mode feedback.
No live physical click trigger added: existing global CGEvent edges
are attributed only to a single fresh touching surface for sustain,
not to a particular contact; note gating needs its own bounded
admission/release and collision policy. Do not use pressure as click.
Physical Mac/Logic, sustain/retrigger, receiver setup, other devices,
and stable acceptance remain open. No merge or release.
