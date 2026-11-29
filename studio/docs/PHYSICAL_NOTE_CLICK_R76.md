# Click note policy and trigger clarity (R76)

The baseline is R75 `5462614d2e9a46bf1cd948252c08865a815f6466`, with
product CI 46239334474 and RAG 46239334484 successful. R76 adds an offline
policy and corrects the live threshold control's wording and accessibility.

## Review

- UI/UX: **Contact Size** names the measured quantity. The slider exposes
  its own accessibility label and percentage. The existing Touch and Press
  persisted values and trigger behavior are unchanged.
- Musician: a fresh press can acquire exactly one uniquely observed contact.
  Lift, replacement, ambiguity, missing input, timeout and release retire
  that contact. Moving to a different contact during the same press cannot
  retrigger. Tests include equal contact IDs on different surfaces.
- First-time player: **Play on Touch** remains the default. Contact Size
  explains what the threshold changes without implying Force Touch pressure
  or a physical click. Live trigger descriptions match in both READMEs.

## Live acceptance still open

The macOS primary-button stream supplies no device identity. A single fresh
touch contact can coincide with a click from another pointer. Before exposing
a live trigger, validate how the app can obtain device-specific evidence or
review an explicit opt-in association that discloses this limitation.

The adapter must prove complete contact evidence and registration identity,
use a common acquisition clock, deliver ordered note transitions through the
existing scoped MIDI and haptic owners, and keep note gating independent of
click sustain. Verify lost edges, stationary holds, combined outputs, rapid
retrigger, independent MPE bend, disconnect and Panic on physical devices.

## Progress accounting

R76 tracks six items: baseline verification, offline policy, trigger UI,
automated checkpoint verification, native adapter, and physical acceptance.
The [release checklist](ROADMAP.md) counts source, branding and acceptance
items and provides a separate whole-project reporting baseline. The broader
[master plan](UNIVERSAL_INSTRUMENT_MASTER_PLAN.md) includes unestimated
features and is not represented by that checklist percentage.
