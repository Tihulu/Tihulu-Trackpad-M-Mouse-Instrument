# Show the mapped note on the phone and tablet piano

3 December 2026, Europe/Berlin. Cloud development checkpoint for the paired browser performer. This entry records the inspected draft source and synthetic sessions. The owner requested a player-facing improvement independent of the existing fretless, drum cancellation and initial-viewport work.

## Reproduction and decision

On the exact #516 parent, pair the browser to a host disclosing one piano key routed to MIDI note 62 on channel 3. Choose Piano. The key reads **K1** until the player switches to Note strips, where it reads **D4**. Both layouts already receive the same mapping. The defect was in the shared page's `syncPiano()` caption selection. Pointer handlers capture the logical key index, and the original channel and note are disclosed separately for accessibility.

Reuse the existing note names (60 = C4) in both layouts. Preserve the existing custom-label priority in group and strip views. A chord or withheld address retains its logical identifier where the pitch is unknown. The scale-highlighting control still requires an appropriate chromatic map. No new pitch engine or MIDI transformation is needed.

[Claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7362102810) · [parent #516](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/c464d9ebbfb28635c7d46b6b947784092904cbd6) · [#517 code and tests](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/d9bd95107ede5f66e426720a6e9e5808334c040a) · [editable reconstruction](key-labels.html).

```mermaid
flowchart TD
  A[Render key] --> B{Applicable custom label?}
  B -->|Yes| C[Show custom label]
  B -->|No| D{One disclosed note?}
  D -->|Yes| E[Show note and octave]
  D -->|No| F[Use existing layout fallback]
```

## Replays

| Observation | #516 | #517 |
| --- | ---: | ---: |
| Normal piano caption agrees with disclosed note | 2/256 | 256/256 |
| Note strips caption agrees | 256/256 | 256/256 |
| Accessible MIDI channel and note agree | 512/512 | 512/512 |
| Logical key-down mask and zero on lift | 512/512 | 512/512 |
| Group custom label preserved across pages and layouts | 4/4 | 4/4 |
| D4 visible in Chromium across three viewports and two layouts | 3/6 | 6/6 |
| Chromium touch hit and acknowledged attack/lift frames | 6/6 | 6/6 |

The [matrix](piano-matrix.cjs) tests MIDI notes 0–127 on the first and last logical piano keys, cycling all 16 target channels. The two matches on the parent are the default chromatic notes of those two keys. The focused product regressions also cover two-note chords, withheld addresses, and scale availability. The browser protocol rejects disclosed group MIDI targets. An initial alias fixture attempted that unsupported handshake; the final replay sends the real withheld mapping, host label and group neutral acknowledgement.

The [Chromium replay](render-keys.py) uses the exact page, production event handlers and a synthetic host. After scrolling the instrument into view, it taps the lower white-key area on 390×844, 768×1024 and 1024×768 viewports. On both revisions the white key measured 42×240, 90×240 and 122×230 CSS pixels respectively. The equivalent single enabled strip measured 340×338, 718×340 and 974×307. The initial viewport/scroll handoff has a separate owner. The 175 local browser and layout tests passed, including six existing resize measurements. Retrieval hit all 10 lexical cases across engine/app/docs. Six semantic/hybrid cells require a selected trusted embedding model.

## Three review perspectives and pending evidence

- **First-time player.** A mapped key can be identified on its face without opening mapping details or switching layouts.
- **Working musician.** A remapped key keeps the same target across piano and strips. Releasing it still sends the original logical key's lift. Receiver audio and tuning still require a real instrument.
- **UI/UX designer.** The sighted label and accessible MIDI description agree. A layered key retains its logical label, and host-provided group labels remain legible. The 42-pixel phone white-key width and synthetic touch targets do not establish physical comfort.

No physical Mac, phone, tablet, Logic receiver, audible pitch or device thermals were measured by this checkpoint. The intermittent Helper/fretless GUI stall remains assigned to the existing Mac rehearsal. Inventories remain 17/44 overall, 0/12 physical/DAW/first sound and 0/53 independently closed UX findings.

The [initial shared-core job](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46995652644/job/143874191325) hit the Chromium process deadline during layout measurement. Preserve this failure alongside the successful local geometry replay. [Product run](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46995652644) · [retrieval run](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46995652597).
