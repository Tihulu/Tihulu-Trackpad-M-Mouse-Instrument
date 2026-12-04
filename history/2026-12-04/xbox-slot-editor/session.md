# Select the Xbox player before editing assignments

4 December 2026, Europe/Berlin. Cloud development, [claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7402396880), [checkpoint](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7402422674), [draft #556](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/556). Parent #555 `9a9a21ec0eafbc2c9c86262f41b0679219e0b276`, tested head `7cf2de13f2e4d496f0f7115431ef9bf75395640a`. The Builder role picker kept its own gamepad source. The control inspector initialized an independent slot and the navigation actions only scrolled. With two mapped players, the displayed assignment and subsequent edit could refer to a different player from the one selected above. This was confirmed in source; physical cross-player editing was not reproduced in this run.

Both callers were found by checking all 57 Studio Swift sources. Builder now owns one selection shared by its role picker and the inspector. Multi-slot Customize assignments names each mapped player. A one-slot setup opens that player directly. The separate group sheet owns its own selection. The initial selection uses gamepad slot order rather than route array order, falling back to player 1 for an empty map. The copy destination is repaired on initial display as well as on slot changes. Existing scoped edit and runtime binding engines are reused.

```mermaid
flowchart TD
    A["Customize assignments"] --> B{"Multiple mapped players?"}
    B -->|Yes| C["Choose player"]
    B -->|No| D["Use mapped or current slot"]
    C --> E["Inspect selected player"]
    D --> E
    F["Builder role picker"] --> E
```

[Editable reconstruction](chooser.html). First-time player: the menu names mapped players. Working musician: inspect or change player 4's A assignment while player 2 retains its own note. UI designer: the selection stays consistent between the two controls; the group sheet remains separately scoped.

[Source regression](check.cjs) on the parent 0/4, fetched draft 4/4. The new Swift regression checks the empty-map default, unordered two-player initial selection, and displayed notes and channels after changing player 4. [Product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47274149171) and [retrieval CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47274149162). Mac build pending at checkpoint. #555 fallback independently matched both hashes and installer provenance.

[Independent Chromium re-arm rehearsal](rearm.py). After Release All during a two-finger chord, the player explicitly re-enabled the piano before either old finger lifted, pressed a fresh key, then lifted both stale contacts while the fresh note continued. All six cases passed across 390×844, 768×1024 and 1024×768: masks 1 → 17 → 0 → 16 → 0 and 16 → 17 → 0 → 1 → 0. Real browser input and geometry; Mac acknowledgements simulated. No physical Xbox, audio, or DAW receipt was observed.

Ledger 17/44 overall, 0/12 physical/DAW/first sound, 0/53 independent UX, all unchanged. Cloud owner to inspect the Swift test and independently verify the new Preview. Physical owner follows the existing rehearsal sequence.