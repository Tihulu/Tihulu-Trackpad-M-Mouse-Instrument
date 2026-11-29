# Physical MIDI keyboard scale lock — staged integration

The standard 12-TET lock retains the original note number and velocity.
Screen workspace pitch-class and individual-key exceptions can be previewed
with an explicit opt-in when the tonic and scale intervals match. The offline
physical keyboard preview covers MIDI 0–127 and marks unavailable keys.
Retuned layouts and EDO remain offline previews, not live MPE playback.

## Ingress seam

PhysicalKeyboardIngress accepts already decoded complete MIDI 1.0 UMP
channel words only from the bound source ID, generation, group and input
channel. Output channel is separately frozen in PhysicalKeyboardScaleLock.
Only note on/off and CC64 reach the injected sink; unrelated messages and
late generations do not. Velocity-zero note on is note off. Start requires
explicit released-state confirmation and an idle, non-retired filter.
Stop retains failed scoped note and sustain cleanup for retry.

## Native host acceptance gates (not implemented by this seam)

- Explicit source selection, distinguish duplicate names, reject own outputs.
- Native endpoint identity, non-reusable generation, bounded callback admission
  and ordered complete UMP decoding; no automatic reconnection.
- Isolated output endpoint/ownership, no loop or double route through Logic.
- User confirmation that keys and pedal are released; do not claim hardware
  can report held keys at subscription time.
- Dispose on source loss, stop/panic, mapping change, overflow and output
  failure; retain cleanup debt and block restart until resolved.
- Test note/velocity, wrong source/channel/group, exact exceptions, sustain,
  unplug, late callbacks, malformed/unsupported UMP and receiver recovery.

No USB subscription, CoreMIDI port, actual DAW feedback or microtonal
hardware routing is added by the transport-neutral ingress seam.

## Simple piano UI

Screen scale permissions, jazz practice and offline physical mapping share a flat one-octave piano component: seven full-height natural keys and five shorter accidentals overlaying their correct boundaries. Green is membership, amber is a manual unlock, neutral keys remain free or carry a lock marker, and unavailable MIDI keys are crossed out. The physical preview can explicitly adopt the chord-bank tonic. The final partial octave displays unavailable keys without permitting interaction. This component is an offline permission/inspection view, not a playing surface; native mobile logical touch zones and existing live Touch Bar pads retain their original hit testing until a coordinated geometry and input-ownership change is accepted.

R57 extends the flat design to the on-screen Touch Bar note strip, preserving its configured contiguous note range and existing per-key drag ownership. Black-key view rectangles overlay white keys; the pure range geometry also supplies black-first point lookup for future mobile adapters. The live screen still uses SwiftUI gesture hit testing, not the pure point lookup, and physical overlap/drag cancellation must be verified on macOS. Gesture cancellation and epoch changes clear pressed state; the existing epoch gate prevents stale release output. Mobile logical pads, native USB input and physical Touch Bar remain unchanged.

R58 adds a local-only chromatic C-to-C mobile piano preview on iOS and Android: the same rectangles determine rendering and X/Y hit testing, black first. It is selected only for the default 13-slot mask with no live callback; all paired and sparse logical zones preserve their existing mapping. No actual pitch metadata or sound is inferred from logical slots. Missing or invalid Y is rejected for this preview; owner/lease and cancellation checks are retained. Physical mobile acceptance is still required.

## R63 bounded callback boundary

PhysicalKeyboardInbox copies at most 256 already decoded MIDI1 words for one frozen source binding, preserves arrival order, and retires on overflow, non-monotonic receipt, future or >=100 ms queued receipt age. Wrong generations are ignored. The separate native bounded reader limits each callback to 64 packets and 256 raw UMP words, discards an entire truncated/oversized batch, and skips complete unsupported message types. These are staging components, not a connected USB host: the future host must serialize drain/delivery/stop, retire on callback decode failure and source loss, and retain failed cleanup. No measured latency or live output claim. Offline preview defaults to ordinary scale lock and derives inspected text from the same output disposition as the key color, not the assigned pitch before permission filtering.

## R64 explicit key permission editor

The standard USB offline map and screen scale workspace share the same effective permission projection and piano/chip editor. Green/check = scale member, amber/open lock = manual permission, grey/closed lock = muted, neutral/circle = free outside scale, cross = unavailable. Click a valid key or chip to inspect; this never toggles permission or emits notes. Single MIDI key is the default edit scope; all-octave unlock/lock are separate explicit actions and replace exact exceptions in that pitch class. The displayed key always reflects effective exact-over-class admission, independent of edit scope. Turning Scale Lock off leaves stored exceptions inactive. USB edits are view-local, not persistent and never change screen practice settings. The existing opt-in workspace preview is read-only. Retuned and EDO layouts remain inspection only. Native live USB input remains unimplemented.
