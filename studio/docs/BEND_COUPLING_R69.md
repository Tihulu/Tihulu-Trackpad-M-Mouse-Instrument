# R69 — bend coupling and usability

R68 exact candidate a4eac64d976c78f3f6f61609fc3df69a5c99653e passed main CI 46228565447 and RAG 46228565450. R69 remains an offline pointer rehearsal improvement, not a new live MIDI path.

- Guitar recommended preset: X slide, Y bend; normalized full bend travel 0.16, dead zone 0.01, +/-2 semitones by default. Other layouts keep their existing recommended mapping. Customized axes and sensitivity are preserved during appearance changes; explicit recommended-gesture button restores the defaults.
- Glide retains the acquired string within a 0.035 normalized margin around its row. Local motion bends; crossing the margin reanchors at zero bend on the new string. Lock never changes held string until release. Large jumps acquire the destination row, not synthetic intermediate strikes.
- Bend response is signed, bounded, with configurable sensitivity and dead zone. Visual deformation and finger marker use the same bend value. Explicit held/aim text, disabled-bend guidance, system Reduce Motion and optional visual movement. Motion preference must not reset gesture values.
- Three regression methods cover both directions, dead zone, range, boundary margin, reanchor and release, invalid settings. Existing R67 and R68 regressions remain.
- UI/UX: prevent stale target indices on layout changes; surface-specific guidance. Musician: local bend plus glide, not a zeroed bend in glide; no pitch carryover. First-time user: guitar preset automatically selects bend when the previous mapping was unedited.

Open: hardware click evidence, physical touch-down origin, multi-contact per-note ownership, MIDI/MPE bend-range negotiation and safe release, persistence, mobile/controller/camera parity, native and physical performance. This does not claim the full instrument is finished. No stable release or merge.
