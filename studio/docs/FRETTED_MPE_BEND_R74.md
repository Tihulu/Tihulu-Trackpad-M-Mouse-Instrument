# R74 — fretted expressive MIDI candidate

The MIDI-only expressive opt-in is independent of local haptic bend.
Admission is restricted to selected 12-TET fretted guitar, valid layout
and response, MIDI-only route, and explicit MPE mode. Other MIDI routes
with this opt-in are rejected at start; turn off the opt-in to use them.
Standard MIDI must not silently share bend among contacts.

Native contact mapping reuses the held-row Lock/Glide model and admitted
response from R73. The existing per-contact MPE allocator, continuous
owner ledger, receiver bend-range setup, note-on admission, release and
sustain retirement remain the delivery path. X fret motion rearticulates
at the new note anchor; Y applies member-channel pitch bend. Integer RPN
range rounds upward for fractional requested range; the pitch value is
scaled against the actual integer range. Missing/invalid expressive
snapshot retires the existing contact rather than guessing a pitch.
No new channel allocator or direct unowned MIDI send is introduced.

UI/UX: explicit opt-in, compatibility warning, clear receiver guidance.
Musician: independent per-contact bend and fret rearticulation, configurable
response; no promise of receiver-confirmed tuning or legato.
First-time user: defaults unchanged, unsupported configurations explain
how to recover. Existing local haptic route is unchanged.

Four portable and one macOS configuration regression methods are added.
CI, receiver RPN acceptance, simultaneous physical contacts, sustain and
rapid fret transitions, real click, fretless/microtonal expressive bend,
Both output, and other-device parity remain open. No release or merge.
