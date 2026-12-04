# Play Setup opens the existing pad surfaces

4 December 2026, Europe/Berlin. Cloud development session for the shared instrument chooser. [Claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7398913865), [draft #553](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/553), [durable tested checkpoint](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7398970772). This entry reconstructs the technical decisions using the draft, its parent and the observations below.

## Problem and decision

Parent #552 `2e6e066f16e4b5dd2a5214e50f414c549e91a2a8` has five chooser entries. The custom pad editor is farther down Play Setup and starts collapsed. The chord strip can be shown by a separate transport button. Neither destination is offered in the chooser. The builder owns its draft and has disappearance cleanup. A second Chord Pads panel would share manual note state and its disappearance could invoke release. The new menu keeps the Builder on screen and shows the single existing shared chord strip. Opening it twice leaves it visible. The custom editor retains its instance, local layout edits and current surface. Only its disclosure binding moves to the Builder. No MIDI engine or mapping edits accompany navigation.

```mermaid
flowchart TD
    A["Pads & Chords"] --> B["Design custom pads"]
    A --> C["Show chord pads"]
    B --> D["Expand and scroll to existing editor"]
    C --> E{"Shared strip visible?"}
    E -->|Yes| F["Keep current strip"]
    E -->|No| G["Show shared strip"]
```

[Editable reconstruction of both choices](chooser.html). First-time player: the menu names two tasks, while the editor identifies its offline draft. Working musician: choosing a destination retains the open session and leaves Arm Output and Release All in the chord panel. UI/UX review: the single menu reuses the adaptive chooser. Its two destinations need one extra click. Native visible geometry is a separate check from selecting the menu, reaching the editor with VoiceOver, or hearing a note.

## Evidence at the saved checkpoint

- Commit `e4af48176e5c2ccc0ec9a6b41ab16b5603427c18`, parent above. All 57 Swift sources in the native Studio target were checked for editor and Builder initializer calls. Each has one caller. All three modified files fetched from the new SHA matched the tested copies.
- Run `python3 check.py studio/Sources/NoSpeakerStudio` from the repository root using the [source checks](check.py). Parent 0/4. Draft 4/4. The five existing instrument destinations passed their previous archived test, 5/5. These checks cover source wiring. The product window audit on this draft additionally requires a visible Pads & Chords frame in each audited mapping window.
- [Product 47251755622](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47251755622) was running at this checkpoint. [Retrieval 47251755611](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47251755611) passed. Two experimental native mobile jobs skipped. Next inspect native build, window audit and gate, then download the package and replay exact installer selection before staging.
- Independently downloaded both currently staged images and replayed the three Python blocks of their pinned installers. ZIP size, SHA-256, CRC, inner manifest, DMG SHA-256 and trailer, product run, checkout and Git tree matched. #552 artifact 15794067095, 10,214,968 DMG bytes, SHA-256 `c18ef89338297c2993082c46c85db452a8436cdd294b73f25a0f9ae0a59fb294`. #551 artifact 15789704647, 10,200,843 DMG bytes, SHA-256 `879701d5a8c17241ac4b64603e59baf1afd872f3e1cfc650689e8705f81b4ecd`. [Pinned installer and full receipt](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7398508987).

## Independent mobile input check

[Coordination](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7398984830). Two independently paired browser harness instances held different keys. On the first piano key both a pointer and a keyboard activation were held. The first release was pointer cancellation, lost capture, key up or blur. In each ordering the intermediate acknowledgement was either prompt or delayed beyond final lift. All 8 combinations preserved the other local activation until its release and the second controller's outgoing note mask until its own lift. Final masks were zero on both clients. This exercises the shipped browser script with simulated clients and acknowledgements. Actual Mac routing, device timing and audible sustain remain separate.

The initial four attempts used a harness that omitted the intermediate acknowledgement. The neutral frame was still queued and the expected zero was premature. Supplying the acknowledgement and explicitly checking the delayed case resolved the harness failure. Shipped application code did not change for this experiment. [Reproducible cases](mixed-owners.cjs): append to a temporary sibling copy of `studio/scripts/test-remote-browser.cjs` and run it with `node --test`. Exact draft: 281/281 including eight new cases. No physical session was performed.

## Pickup

Cloud owner checks the linked product run and downloaded artifact. Mac/Logic owner keeps the existing rehearsal sequence, including the reported actual Helper/fretless freeze, held notes, pedals and wheel/CC1. The source change adds no observed physical acceptance. Audited ledgers carried forward: 17/44 overall, 0/12 physical/DAW/first sound, 0/53 independent UX, all zero percentage-point change.
