# R71 — live local string glide and feedback

Baseline R69 main CI 46230684717 / RAG 46230684711 PASS; R70 main CI
46231221568 / RAG 46231221555 PASS. Physical acceptance remains HOLD.

New opt-in saved Glide setting applies only when local string bend is enabled,
the instrument is a selected valid string surface, the route is Trackpad
Haptic only, local sound is active and the motor gate is healthy. Lock is
the legacy/default choice. Glide keeps the acquired row inside a margin
of 21% of row spacing; on crossing it acquires the destination row and
resets bend origin. Does not synthesize intermediate strums on a large jump.
X continues existing discrete/continuous tuning mapping. Signed +/-2 st
local bend unchanged. Other routes and raw helper samples unchanged.

Live feedback draws acquired row deformation from per-contact bend values,
not pointer hover or MIDI approximation. A unique held row replaces its
straight string with a curve; multiple fingers on one row show separate
markers without pretending there is one physical bend. Reduce Motion
suppresses deflection, not underlying pitch. Accessibility names report
held string and bend. No render work added to native callback.

Review: UI/UX — distinguish Lock and Glide, true held row, no duplicate
straight line; professional musician — neutral reanchor, no accidental
adjacent string from minor motion, preserve independent contact origins;
first-time user — explicit local route and understandable two choices.

Sustain retains the last sounded local pitch under existing sustain semantics;
release removes the gesture origin, not an intentionally sustained voice.
Physical rapid retrigger, sustain, motor bandwidth and same-row polyphony
remain unverified. New portable tests cover geometry and settings; native
configuration test covers route gating, not driver delivery. Actual click,
MPE/Both bend and mobile/controller/camera parity remain open. No merge or
release.
