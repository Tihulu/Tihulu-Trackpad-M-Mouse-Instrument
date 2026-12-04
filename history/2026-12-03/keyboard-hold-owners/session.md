# Last-key release on the paired performer

3 December 2026, Europe/Berlin. Cloud development, following the [staged #519 Preview](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7363231334). The owner asked for an independent improvement while the existing Mac and Logic rehearsals remain assigned. [Claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7363256133) · [saved draft and CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7363289453).

## Reproduce

Pair the web performer in a browser with an external keyboard. Focus a mapped piano key, chord or drum pad, or a momentary pedal. Hold Space and Return together. Lift one while still holding the other. On #519 that first lift sent the neutral mask, prematurely releasing the note, chord or pedal. A keypad Enter shared the same identity. All four event handlers assigned the same owner to every keyboard press on that control. Existing pointer owners were distinct.

[#520](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/520), commit `1db6c39ac476972cbbeb87598e6d2acb82aa58bb`, parent `43cc0feb297ddb798b1cbe9cc29118bb3e9cd329`, uses a shared keyboard binding to distinguish Space, Enter and numeric-keypad Enter. Key repeats do not add owners. Losing focus retires the keyboard owners of that control. The existing note, pad and pedal ownership engines decide which output to retain. The patch also retains the hold/toggle mode check so normal pedal toggles use the existing click handler.

```mermaid
stateDiagram-v2
    Idle --> Held: first activation key down
    Held --> Shared: second activation key down
    Shared --> Held: one key lifts
    Shared --> Idle: focus leaves the button
    Held --> Idle: last key lifts or focus leaves
```

[Editable illustration](holds.html). This diagram shows keyboard ownership on one control. Any still-active pointer retains its own lifetime.

## Results and review

| Measurement | #519 | #520 |
| --- | ---: | ---: |
| Four surfaces, three first-lift choices, explicit last lift or blur | 0/24 | 24/24 |
| Chromium held-key check across three viewports and two piano layouts | 0/6 | 6/6 |

The [Chromium replay](keyboard-replay.py) uses production page handlers and an acknowledged simulated host. It checks the pressed state while keypad Enter is still down and records the logical masks. Steady held masks can repeat while the host acknowledges the active stream. All cases ended at zero. The full browser and layout suite passed 200/200. The exact-head retrieval matrix found all ten expected lexical results; six optional semantic/hybrid cells have no approved embedding model for this run.

- First-time player: either activation key still works alone; when both are held, the control remains visibly pressed until its final release.
- Working musician: lifting an extra key no longer cuts a chord or drops the momentary pedal mid-phrase.
- UI/UX designer: the four controls share the same press, release and focus-loss behavior; display and output follow the same held state.

## Independent four-owner pedal replay

The [portable Swift replay](four-pedals.swift) sends keyboard CC64 and pedal values from Helper, Touch Bar and gamepad through the shipping keyboard ingress. It plays two notes and exercises all 24 release orders on every input channel. Each of Standard, World Logic and native MPE passed 384/384 cases: no early note-off or pedal-up during partial owner release, both destination notes matched their releases, and Stop succeeded. This is the first measurement of this matrix. On a debug build link the source against NoSpeakerCore's module and object files.

[Product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47003978211) · [retrieval CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47003978215). This branch changes the Mac-hosted web controller. Its optional iOS and Android jobs are skipped by the existing workflow branch selector. #519 remains the staged combined Mac/mobile Preview with #517 fallback. The #519 Mac image was independently redownloaded this run: 10,009,453 bytes, SHA-256 `8943530f581611dcdaa05e23ed71803e4462f6a12fe777ddb161c5bfa1cb473c`. Head, checkout, tree and run matched.

No physical or listening measurement was added. The existing Mac owner retains the Helper/fretless stall and Logic wheel/CC1/chord/pedal rehearsal. Real device depth, temperature, latency and independent UX closure remain open. Audited totals remain 17/44, 0/12 and 0/53.
