# Native touch piano feedback

3 December 2026, Europe/Berlin. Post-20:00 cloud session. [Claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7389589497) · [#545](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/545) · [checkpoint](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7389652052). Head `b0056125b05ee2c83050026aa331d5b251d0ca62`, parent #544 `6478fe2aeb4f182af583aa08db49028913b5866d`, tree `2a0d61af54dcc552190875b6de1aa8b915cb3a33`.

The local UIKit piano painted pitch-class names but the held-status label always displayed numbered Mac zones. Both its local sheet and its paired socket view issued a status change and a redraw request after every accepted touch snapshot, even when both visual states were identical. The status callback also rewrote button availability. Inspection found the live offer, ownership updates and failed-send retirement run before this visual callback. The repair preserves those operations and compares only the previous and new visible key masks before repainting. The existing MobileTouchKeys mapper now supplies both key-face and status labels. Sparse Mac assignments remain numbered, including a full 13-zone Mac assignment. The local diagnostic piano is silent.

```mermaid
flowchart TD
    A["Fresh contact snapshot"] --> B["Update touch lease"]
    B --> C{"Live offer accepted or local preview?"}
    C -->|No| D["Retire and show stopped state"]
    C -->|Yes| E{"Held keys changed?"}
    E -->|Yes| F["Refresh status and key faces"]
    E -->|No| G["Keep current display"]
```

[Repeatable Swift replay](verify-piano-feedback.py) substitutes normalized contact coordinates and a recording transport for UIKit and the Mac. It compiles the chosen revision's actual publish method and links the built NoSpeakerCore lease. Run `python3 verify-piano-feedback.py REVISION` from the repository root after building the matching Swift package. The 4,101 accepted offers included 4,096 same-zone moves, a second finger on the same key, a split chord, partial release and final release. All offers had the expected mask and strictly increasing observation time on both revisions. Visual requests were 4,101 on the parent and 4 on the draft. The additional rejected same-zone offer retired exactly once on both. These are counts of explicit UI requests, not measured display frames. Two new core regressions cover the label and assignment boundaries. Exact-head verify.sh passed 1,564 Swift tests, standalone consumer, lexical provenance and syntax checks. [Product](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47184596419) · [retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47184596356). Optional semantic/hybrid model quality unmeasured.

- **First-time player.** A held local chord now reads the same names that appear on the keys.
- **Working musician.** Paired logical zones retain their assignments. A second finger can occupy the same zone and every contact still reaches the lease.
- **UI/UX designer.** The status and highlighted keys refresh together. [Reconstructed label example](held-chord.svg), editable from this record.

Real touch feel, VoiceOver use, latency and DAW sound remain with the existing rehearsal owners. Acceptance 17/44, 0/12, 0/53.
