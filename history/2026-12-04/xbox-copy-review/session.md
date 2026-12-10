# Review a controller copy before replacing another player's routes

4 December 2026, Europe/Berlin. Cloud development, [claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7403384839), [checkpoint](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7403400734), [draft #557](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/557). Parent #556 `7cf2de13f2e4d496f0f7115431ef9bf75395640a`, tested head `4611fc33ac0e928b662f2d0ceffed53ec838e92f`. The existing confirmation named neither player and omitted both replacement count and channel policy. Play Setup and the independent group controller sheet both use this panel. The existing engine already validated route capacity, distinct endpoints and channel range. The existing patch-equality guard also prevented overwriting changes. This revision binds the reviewed information and proposed result together and keeps those guards.

```mermaid
flowchart TD
    A["Prepare copy"] --> B{"Target occupied?"}
    B -->|No| C["Apply to current draft"]
    B -->|Yes| D["Review players, routes and channels"]
    D -->|Cancel| E["Discard proposal"]
    D -->|Confirm| F{"Same draft?"}
    F -->|Yes| C
    F -->|No| G["Review again"]
```

[Editable example](review.html). First-time player: the confirmation names the source and destination. Working musician: check how many routes would be replaced and whether their MIDI channels would change. UI designer: the destination name appears on the destructive button as well as in the explanation. The choice remains a draft edit; save/start retain their own actions.

[Source regression](check.cjs) on parent 0/4, fetched draft 4/4. The new executable Swift test checks both channel policies, occupied/empty target, stale draft refusal, unchanged source and exact copied channel. Cancel and dismissal clear the pending value; this was checked in source. [Product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47280976427) and [retrieval CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47280976467). Mac build pending at checkpoint. #556 fallback independently matched both hashes and installer provenance.

[Independent Chromium sustain rehearsal](sustain.py). Phone portrait 390×844, tablet portrait 768×1024 and tablet landscape 1024×768. Hold a note and sustain together, use Release All, explicitly enable again with the two old contacts still down, then hold a fresh note or sustain through both stale lifts. Six sequences passed: 1 → 33554433 → 0 → 33554432 → 0 and 33554432 → 33554433 → 0 → 1 → 0 at each size. These are browser output masks; Mac replies were simulated and audible release tails were not measured.

Ledgers 17/44 overall, 0/12 physical/DAW/first sound, 0/53 independent UX, all unchanged. Cloud owner checks the executable tests and package. Physical owner follows the existing rehearsal sequence.