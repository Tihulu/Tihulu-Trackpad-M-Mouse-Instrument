# Decode accepted mobile frames once · 4 December 2026, Europe/Berlin

During the [peer expiry trace](../remote-expiry/session.md), an independent cost appeared in the live Builder host bridge. [Claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7407386100), [#562](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/562) `9fa2f3cddb4b3af0b3f789a38e22e88903e25556`, parent #561 `873931b5222203c208256089135e2fe9a9ff9353`, [checkpoint](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7407398276).

The physical runtime decodes a bounded wire frame after peer and receipt checks. The host then decoded the very same bytes again solely to choose a performance acknowledgement, capabilities response, mapping page or label page. All accepted piano, pedal and other performance messages incurred the second parse. The change uses a frame-event-local lazy value and a synchronous decoder closure. Bad transport receipts and unknown or expired runtime peers still exit before parsing. Existing byte API callers use the same validated parser. No frame or metadata reply is retained across events.

```mermaid
flowchart TD
  A[Remote frame] --> B{Live peer and fresh receipt?}
  B -->|No| C[Reject and reconcile]
  B -->|Yes| D[Decode and validate once]
  D -->|Rejected| C
  D -->|Accepted performance| E[Dispatch commands and acknowledge]
  D -->|Accepted metadata| F[Return requested metadata]
```

[Repeatable source check](check.cjs): 0/3 on the parent and 3/3 on #562. The added Swift test instruments decoder invocation for an unknown peer, fresh note and stale receipt with an active note. Existing bridge tests cover metadata rejection and reply fencing after delivery. [Product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47306954682) and [retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47306954623).

First-time user: the capability handshake still determines which controls can play. Working musician: accepted piano frames use one parse per frame in the host path. UI designer: metadata replies still derive from the same accepted frame and current peer mapping. [Editable example](reply.html). Native CPU, player-perceived latency, physical release tails and GUI freeze remain open. No UI copy or wire schema was changed.

The #560 fallback was checked earlier in this run. Cloud owner verifies both exact-head packages and installer selection after the jobs complete. The physical owner retains the existing #172 rehearsal sequence. 17/44 overall, 0/12 physical/DAW/first sound, 0/53 independent UX, all unchanged.
