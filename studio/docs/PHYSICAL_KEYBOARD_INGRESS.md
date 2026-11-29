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
