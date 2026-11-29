# R70 — local string bend integration (candidate)

R70 moves beyond the offline gesture lab with a deliberately narrow live
route: opt-in string lock and relative bend for Trackpad Haptic output only.
Guitar and fretless string modes use their existing X pitch mapping. Each
triggered contact acquires the nearest oriented Y-up string row and origin.
Vertical motion retains that row, dead zone 6% of string spacing, signed
bend bounded to +/-2 semitones over one string spacing. The existing haptic
frequency renderer receives the bend; MIDI/Both routes retain prior behavior.
Missing/up contacts retire their own gesture, sample revision invalidation
clears all gesture origins. Raw helper coordinates are unchanged. Existing
sustain behavior and motor bandwidth limitations remain; physical tests
must verify sustain and rapid retrigger interaction. Saved tuning layouts
decode legacy records with this opt-in absent (off). The live grid highlights
the mapped row, not the nearest moving row. This does not yet deform the
live grid; the offline lab provides deformation.

Three portable tests cover row geometry for 3–8 strings, direction, bounds,
neutral acquisition, invalid samples and persistence. Native integration
test and physical motor/Logic acceptance are outstanding.

UI/UX: distinguish haptic-only experimental switch from MIDI/Both, correct
held-row feedback. Professional musician: string lock, independent contact
origins, continuous bend with fretted slide, no shared MIDI bend. First-time
user: explicit opt-in and route requirement. Remaining: real click gate,
live glide, variable bend range and response, per-contact MIDI/MPE pitch,
live deformation, remote/camera/controller parity, latency and physical
acceptance. No stable or release changes.
