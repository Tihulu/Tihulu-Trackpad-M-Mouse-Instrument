# Playable chord assignments on phone and tablet

3 December 2026, Europe/Berlin. Cloud development checkpoint [#534](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/534), branch `agents/remote-chord-admission`, revision `088ec9f72406e43f13b3b18104f36ba442796816`, parent [#533](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/533) `c230c88abc9ac45652885ed8838a56b036d27048`. [Claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7378318286) and [tested commit and runner pickup](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7378358708). This entry records the source change, browser tests and a separate receiver rehearsal.

With only logical keys 1 and 5 mapped, the player could select Chord pads through either the instrument list or the Piano shortcut. The mobile browser started its normal mode-switch release and offered four disabled pads. Each pad already checked its complete shape before accepting a press. Mode selection checked only whether the instrument had any note. Both callers now consult the existing complete-shape predicate before mode switching. The instrument list explains the assignment requirement. Arpeggiator and Sequencer still accept individual mapped keys.

| Perspective | Decision and check |
| --- | --- |
| First-time player | A sparse assignment opens a playable Piano. The unavailable Chord pads option gives the reason. |
| Working musician | Attempting the unavailable transition preserves a held key. Each of the four playable shapes still needs explicit enable and a press. |
| UI/UX designer | The picker and toolbar use the same rule as the pads. The receptive keyboard and sparse-note modes stay available. See the [editable reconstruction](example.html). |

```mermaid
flowchart TD
  A["Mapped piano keys"] --> B{"Complete pad shape?"}
  B -->|Yes| C["Offer Chord pads"]
  B -->|No| D["Explain missing assignment"]
  C --> E["Enable and press"]
  D --> F["Keep current piano session"]
```

- Focused cases rose from 1/3 on the parent to 3/3 on the candidate. Both sparse-entry regressions failed on the parent. The positive control covers four shapes, each with a matching release.
- The shipped browser controller and Chromium layout suite passed 263/263. The first local Chromium executable timed out during the layout harness's DOM dump. The compatible Chrome for Testing headless shell completed the same suite. Tracked executable modes passed 9/9. Local lexical retrieval matched 10/10 expected files. Semantic and hybrid were not run because no trusted embedding model was selected.
- An independent Chromium rehearsal used the production page with a simulated paired host. At 390×844, 768×1024 and 1024×768, a sparse keyboard sent masks 1 then 0, and a complete chord sent 145 then 0. Six of six cases passed. Reproduce using Python Playwright, `python viewport.py <exact-checkout> <chromium-executable>`.
- Separate [World receiver rehearsal claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7378388568). [Replay](receiver.cjs) the shipped World Scripter with three notes at the same input pitch, three tunings, master wheel, modulation and sustain. Fifteen starting members × six release permutations × four reset positions gave 360/360 cases. All 1,080 attacks had matching releases, 540 through Reset. Each control reached all 15 members once, repeated values were suppressed and a second Reset and late lifts emitted nothing. This measures JavaScript receiver events with an injected host. It does not measure a DAW port or sound. Run `node receiver.cjs <checkout>/studio/logic/Tihulu-World-Live.js`.
- Hosted [product](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47106187998) and [retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47106188007). The independently downloaded #533 fallback matched its [last staged checksum](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7377082401). Candidate packaging needs a completed exact-head Mac run before staging.
- New physical device, sound, physical MIDI-wire and real latency/thermal measurements: none. Existing Mac/Logic rehearsal owns the observed Helper/fretless freeze, receiver and hardware checks. Product 17/44, physical/DAW/first sound 0/12, independent UX 0/53. All three are unchanged.
