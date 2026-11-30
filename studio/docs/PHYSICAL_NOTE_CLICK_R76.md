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

### Device evidence candidate

[Quartz event fields](https://developer.apple.com/documentation/coregraphics/cgeventfield?language=occ)
can pair mouse-down/up using `mouseEventNumber`. That identifier describes
an event pair. The documented fields expose no hardware registration for it.
The existing event tap can continue its separate cursor and pedal roles.

The [IOHID device API](https://developer.apple.com/documentation/iokit/iohiddevice_h_user-space)
and installed macOS SDK headers expose per-device input-value callbacks,
input-element matching, service identity and timestamps. This is a candidate
for observation only. First establish whether the built-in trackpad, external
trackpad and Magic Mouse expose discrete hardware button elements, and whether
those services can be matched one-to-one with the app's touch registrations.
Do not infer that a value is a hardware click from its pressure, display name,
vendor, or proximity to another event.

An opt-in diagnostic should observe just the selected device's button element
without taking exclusive control, report scoped counts instead of identities,
and produce no notes. A matched device must ignore unrelated pointer clicks,
retire its observation on disconnect, and keep button edges distinguishable
from tap-to-click. If evidence is unavailable, show the reason and keep Touch
and Contact Size available. Live routing remains gated on these observations.

R80 adds an earlier read-only step: `tihulu-mac-instrument-native pointer descriptors`.
It lists anonymous HID mouse/touchpad usage rows and whether each descriptor
declares input button 1. It does not open devices, observe live events, request
permissions, or attempt to join HID services with Studio touch registrations.
A declared button can be virtual or inaccessible. An absent or unavailable
descriptor is not proof that a physical surface cannot click. Use the output
as a comparative snapshot before and after connecting a named test device,
then verify actual provenance and release separately.

R91 reads advertised HID usage pairs and primary usage when conformance
queries cannot classify a descriptor. Mouse and Touchpad describe HID
collections. Button evidence still comes from the actual element list.
An unavailable list reports `unavailable` even when a usage is known. This
scan cannot associate a button with Studio's touch registration.

## Progress accounting

R76 tracks six items: baseline verification, offline policy, trigger UI,
automated checkpoint verification, native adapter, and physical acceptance.
The [release checklist](ROADMAP.md) counts source, branding and acceptance
items and provides a separate whole-project reporting baseline. The broader
[master plan](UNIVERSAL_INSTRUMENT_MASTER_PLAN.md) includes unestimated
features and is not represented by that checklist percentage.
