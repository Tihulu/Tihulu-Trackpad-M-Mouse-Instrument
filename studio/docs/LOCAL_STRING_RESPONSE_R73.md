# R73 — configurable live local string response

R72 exact head 242fec9cab4ffa9012332103812a0c0a09968f62 passed main CI
46236392060 and RAG 46236392068. R71 native build repair is accepted by CI,
not by physical hardware testing.

R73 retains opt-in local-haptic-only Lock/Glide. Standard retains R70/R71
response; Sensitive and Controlled are explicit alternatives. Advanced
settings: range 0.5–12 semitones, full travel 0.25–2 string spacings,
dead zone 0–0.2, glide margin 0–0.45. Bounds and finite checks precede
admission. Old archives default to Standard. Invalid saved response
disables expressive bend admission (normal string mapping remains) and
the UI offers recovery through a valid profile. The admitted range is
carried into the display snapshot; Reduce Motion affects geometry only.
No changes to MIDI or Both routes; no claim the haptic motor reproduces
all requested frequencies. Fine-tuning is disabled while the instrument
runs via the existing editor freeze.

UI/UX: three clear profiles, progressive disclosure and range-consistent
feedback. Musician: controllable travel, dead zone and transition margin.
First-time user: Standard remains unchanged, profiles have visible selection.
Four portable regression methods cover defaults, bounds, profiles, geometry
and persistence. Native compilation and physical response remain unverified.

Open: real click gating, per-contact MIDI/MPE bend, expressive piano and
other devices, physical latency/sustain and motor bandwidth, release.
No merge or stable release.
