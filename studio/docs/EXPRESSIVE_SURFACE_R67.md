# Expressive surface behavior — R67

Appearance and gesture behavior must be independent. Every layout (piano,
note strips, fretted/fretless strings, drum pads, chord pads, custom layouts)
offers the same conceptual controls, subject to actual source and output support.

R67 delivers an offline macOS pointer rehearsal only: horizontal and vertical
assignments, fretted/continuous slide, independent slide and bend values,
vibrato depth, expression, modulation, and optional visual movement. One
selected string curves as bend changes. These are normalized preview values,
not MIDI or an LFO. No preferences, live routes or permission changes occur.

## Runtime acceptance — open
- Piano: true hit geometry, held-key ownership, Y vibrato (manual pitch motion
  or receiver-assigned CC1 / configured LFO), X slide or bend without accidental
  retrigger. Separate slide and bend contributions, bounded by receiver range.
- Guitar: X position slide, Y bend from touch-down, independent string ownership;
  fretted bend remains continuous; return-to-center or explicit hold; show only
  owned string bending with no misleading note or pitch state.
- Drums/chords/custom: choose per-pad gesture targets, independent pad ownership;
  percussion pitch/expression depends on receiver; no automatic global CC gain.
- Multitouch: Standard MIDI shares channel bend; require compatible independent
  MPE lanes or explicitly selected monophonic/shared-channel behavior. Never
  silently change the MIDI mode or clamp an out-of-range tuning without warning.
- Trackpad, Magic Mouse, Touch Bar, mobile phone/tablet, camera/LiDAR, Xbox,
  USB MIDI: expose actual capabilities; unsupported axes have clear reasons.
  Keep existing instrument groups, helper routing and relative/absolute modes.
- Release, cancel, disconnect, mode edit, stale input and panic: retire only
  owned notes, pitch and control contributions. No UI animation or redraw in
  real-time delivery path. Motion display can be disabled independently.
- Separate draft from armed snapshot; never route from offline lab. Keep
  prior stable version and physical acceptance HOLD.

## Review gates
UI/UX: readable axis assignments, actual output status, reduced-motion option,
touch-down-relative display, no color-only state, keyboard accessible controls.
Musician: fast slide/bend together, vibrato depth and rate, per-note isolation,
receiver matching, latency, clean release and expressive drum/chord use.
First-time user: ready defaults, clear preview-only wording, no need to know
MPE until the selected live route requires it. No new hardware claims.

R67 does not yet implement real-time physical gesture delivery, persistent
per-layout mappings, multi-finger rendering, animated vibrato, or device parity.
