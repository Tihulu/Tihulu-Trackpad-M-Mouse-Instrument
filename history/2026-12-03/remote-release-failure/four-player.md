# One failed off during four-player unison

3 December 2026, Europe/Berlin. New portable receiver evidence for [#537](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/537). Phone, tablet, gamepad and trackpad played MIDI note 60 simultaneously on four independent Standard MIDI groups. The replay rejects one remote group's off and the immediate cleanup send, then delivers all later commands. It checks which group's note each successful off addresses and when.

| Axis | Cases |
| --- | --- |
| Failed player | Phone or tablet |
| Order in which the other three players lift | All six permutations |
| Outstanding off retry | Before or after the other three lifts |

On #536 `d4f52e3ce79af5bf86dfadee3ce896c1b8b50591`, 0/24 cases met the full receiver contract. Every case sent a success ACK and retained the failed peer. On #537 `81679a43680f7c6ab2f7e9e3f9964f2bc182fe4e`, 24/24 cases passed (+100 percentage points). For each case, the four attacks addressed four distinct groups, the two rejected off attempts addressed only the failed group, and four successful offs followed in exactly the chosen order. A second retry emitted nothing. This sink models a host-reported MIDI send failure. It cannot establish what a physical receiver heard.

**Reproduction.** Copy [FourPlayerReleaseReplay.swift](FourPlayerReleaseReplay.swift) into a temporary copy of `studio/Tests/NoSpeakerCoreTests` and run `cd studio && swift test --filter fourPlayersReleaseTheSamePitch`. The A/B replay used the production core and Swift 6.2.1 on Linux. An initial harness run omitted `allowSurfaces`; the engine rejected the four-source profile before playing. The saved harness explicitly selects the trackpad and remote adapters. No product admission rule was changed for this replay.

**Preview scope.** Mobile Instrument Groups use `StudioController.groupRemoteStartEnabled`, conditioned on `TIHULU_GROUP_REMOTE_LIVE`. The standard Preview packaging script builds without that switch. Its ordinary Builder **Phone & Tablet Connection** panel uses `RemoteHostBridge` and a separate delivery path in `finishBuilderRemoteBatch`. The shared browser's reconnect UI is covered by the [rendered replay](reproduction.md). The four-source group result describes the experimental receiver. It does not establish a four-device jam in the packaged app, USB keyboard operation, timing, physical receiver acceptance or audible sound.

[Group start gate](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/81679a43680f7c6ab2f7e9e3f9964f2bc182fe4e/studio/Sources/NoSpeakerStudio/StudioController.swift) · [normal Preview build command](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/81679a43680f7c6ab2f7e9e3f9964f2bc182fe4e/studio/scripts/build-app.sh) · [existing device rehearsal coordination](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172).
