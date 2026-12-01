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

### Independent keyboard scale sources in the draft Preview

In **Scales & Tuning**, choose **Classical**, **Jazz** or **World** in the visible family selector. **Chord bank** uses the saved chord-pad scale. Each musical family remembers its own selection and tonic. The shared keyboard setup in **Play Setup** uses the same controls. Chord editing and manual exceptions are under **Chord pad scales & key exceptions**.

Choose the keyboard playing mode before starting. **Free** passes the original MIDI pitches, **Highlight scale** shows scale membership while passing all keys, and **Scale lock** plays the selected collection. Use **Find MIDI inputs**, choose the keyboard, confirm the keys and pedal are up, then choose **Start keyboard**. The session keeps its selection until Stop. The piano stays visible below Start and in the running keyboard session beside Stop, including when you return to Scales & Tuning or Play Setup. It shows the mapping frozen at Start. Free shows an unmarked keyboard, Highlight marks scale members, and Scale lock also marks muted keys and manual unlocks. In **Scale lock**, select a key on the piano and choose **Lock** or **Unlock**. **Piano octave** selects the range. Choose **Lock All Octaves** or **Unlock All Octaves** from **All Octaves** to replace the matching keys’ permissions for this scale and tonic. Change one key afterward to create an exception. **Remove custom setting** restores the inherited scale or enabled workspace rule for that key. Edits belong to the exact MIDI note, scale family, preset and tonic. They apply at the next Start. If saved edits cannot be read, the setup offers a reset for that scale and tonic and keeps a copy of the damaged entry. For a repeating World tuning, unlocking an outside key plays its original pitch on its own centered MPE member channel. Other mapped keys retain their tuned pitches. **MIDI channel & key mapping** holds the channel and workspace unlock option. Jazz practice and favorites are available in the Jazz family.

For a locked World tuning, choose **Show World MIDI port in DAW** to publish the port before playing. Prepare a lower-zone MPE instrument with member
bend sensitivity ±2 semitones, select **Tihulu World Keyboard MPE Out** on
all channels, and confirm the receiver settings. The input monitor cannot
inspect the receiving instrument's bend range. Each sounding key owns a
member channel, up to 15 including pedal-held voices. The range, octave
layout and pitch derive from the reference in cents. Tunings with distinct
nearest keys use those physical keys. Dense tunings use successive keys
starting at the tonic. Finite reference fragments remain available to browse.
Free, Highlight, Classical and Jazz use **Tihulu Keyboard Scale Out** on the
chosen channel. Route a single keyboard output to each intended DAW track.

### Per-key cents and polyphonic World playback

In **World → Scale lock**, each playable piano key shows its signed offset from its sounding MIDI note. Dense tunings also name the sounding note when it differs from the physical key. A dash marks a silent key. While stopped, select a playable key, enter an offset and choose **Apply cents**. To tune an outside key, unlock it first. **Restore preset cents** restores the original interval for this key. **Hear applied key** plays the saved offset through Mac audio. **Hear preset scale** plays the catalog reference. The editable range is ±200 cents, bounded by MIDI notes 0 and 127. Offsets belong to individual MIDI keys within the current preset and tonic. Choose **Apply to All Octaves** to copy the entered cents to matching keys within their editable ranges. A locked key keeps its lock and uses the copied offset if unlocked later. In dense World layouts, both all-octave actions follow the same tuning degree. The running piano shows the offsets frozen at Start.

Each held or pedal-sustained note uses its own MPE member. When all 15 members are occupied, a new strike can replace the note whose key was lifted earliest while the pedal was down. Tihulu sends its Note Off before bending the member for the new note. Physically held keys retain their members, and new attacks are refused when all 15 keys are still down. Following Note Off, the allocator prefers an unused member, then a free member already at the required bend, then the oldest free member. A synth with a long release can still be sounding when all 15 members have been used. Sustain uses CC64 values 64–127 for down and 0–63 for up. Stop releases the session’s notes and recentres its outstanding bends.

In Logic, choose **Tihulu World Keyboard MPE Out** as the track’s **MIDI Input**. Select **All** for both **MIDI In Channel** and **MIDI Out Channel**. Selecting the physical keyboard as the input bypasses Tihulu. For an MPE instrument such as Sampler or Retro Synth, open the extended parameters and set **MIDI Mono Mode** to **On (common base channel 1)** and **Mono Mode Bend Range** to **2**. A receiver applying one global bend can move an already held note when a different note starts. [Apple’s MPE guide](https://support.apple.com/guide/logicpro/use-mpe-with-software-instruments-lgcp8f599497/mac)
