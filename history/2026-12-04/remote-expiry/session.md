# Shared remote piano ownership on expiry · 4 December 2026, Europe/Berlin

The [#560 handoff](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7406375440) called for a receiver-side check of note/pedal ownership and release debt. [Draft #561](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/561) `873931b5222203c208256089135e2fe9a9ff9353`, parent #560 `91de2f0958bcb8855e557ef1514cd80454f1b25d`. [Claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7407303477), [CI checkpoint](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7407340432).

**Source finding.** Both the Builder host bridge's normal event/expiry pass and its timestamped explicit revoke pass called `runtime.remotePeerIDs.contains` once per remaining binding. The computed property constructs a new Set from every admitted peer's keys. Builder polls remote input and checks again after delivering commands. At four live bindings each membership pass expressed four snapshots of four IDs. The new internal membership query reads the existing peer dictionary. The public snapshot and the sorted revoke actions keep their existing contracts. No new cache or secondary identity store.

**Actual ownership path.** PhysicalPatchRuntime expires stale sessions as a batch. SensorRouter reconciles the surviving contributions and emits the final owner's neutral commands. StudioController uses the patch output ledger when delivering MIDI. The ledger records a target before attempting output and removes it only after successful neutral submission. A delivery failure can stop Builder; the ledger retains unresolved targets for cleanup. The focused Swift regression joins the real bridge, runtime and ledger with a synthetic sink. It checks that expiry of the first shared owner issues only that connection's revoke, that the last owner emits note-off and pedal-off, and that a failed pedal-off alone remains for retry.

```mermaid
flowchart TD
  A[Remote lease expires] --> B{Another owner holds target?}
  B -->|Yes| C[Keep note and sustain]
  B -->|No| D[Submit neutral]
  D -->|Succeeded| E[Clear ledger entry]
  D -->|Failed| F[Retain target for cleanup retry]
```

**Independent full-budget rehearsal.** [Replayable source check and policy model](model.cjs): three source checks failed on the parent and passed on #561. Enumerated 2,128 connection order and liveness combinations for 0–4 bindings with live, expired and disconnected players. Ordered revoke lists agreed in every case. The reference model constructed 5,534 sets, visiting 8,175 live IDs; the new model performed the same 5,534 membership checks with zero temporary peer sets. These are operation counts in a model. Native timing, idle CPU, device latency and audible note duration were not measured.

**Three reviews.** First-time player: an expired peer should not silence another player's first held note. Working musician: another player's sustained C survives the loss, and the final failed pedal-off stays eligible for retry. UI designer: the existing disconnect and cleanup states are distinct; receiver submission cannot prove audible silence. [Editable reconstructed ownership example](ownership.html) illustrates the expected state transitions and is not an app screenshot.

Exact [product](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47306572651) and [retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47306572690) results are tracked in #172. The previous #560 installer again selected artifact 15823676673 and its downloaded DMG matched `5430caeceb89d79baa7ec31bd68be4f0d292e31d9500d7f225ddadf5dcf46458`. Physical owner retains existing #172 Mac/Logic rehearsals including the Helper/fretless GUI freeze. No acceptance count changed: 17/44 overall, 0/12 physical/DAW/first sound, 0/53 independent UX.
