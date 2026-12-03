# Reproducing the rejected final lift

3 December 2026, Europe/Berlin. Follow-up to the [source review](session.md). The same Swift regression was run on the prior production code and the candidate. Both used Swift 6.2.1, Linux x86_64, the real core sources and a synthetic MIDI sink. To reproduce, add the test file from [#537](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/81679a43680f7c6ab2f7e9e3f9964f2bc182fe4e/studio/Tests/NoSpeakerCoreTests/PerformanceGroupRemoteBridgeTests.swift) to a temporary checkout of #536 at `d4f52e3ce79af5bf86dfadee3ce896c1b8b50591`, then run `cd studio && swift test --filter failedRemoteFinalReleaseRejectsOnlyItsPlayerAndRetainsScopedRetry`. Run the same command in an unmodified #537 checkout at `81679a43680f7c6ab2f7e9e3f9964f2bc182fe4e`. The actual A/B run used an isolated SwiftPM package containing the production NoSpeakerCore target and that test file, changing only PerformanceGroupGamepadSession.swift between runs.

| Final phone off rejected | #536 | #537 |
| --- | --- | --- |
| Immediate cleanup accepts off | Phone receives positive ACK and stays connected | Phone rejected, tablet remains connected, zero manual retry sends |
| Immediate cleanup also rejects off | Phone receives positive ACK and stays connected | Phone rejected, tablet releases normally, one later retry sends the outstanding off |

The parent failed three assertions in each case. Both cases passed on the candidate. Its full local `studio/scripts/verify.sh` then passed (main Swift Testing run 1,560 tests, 26 suites). The hosted [shared core job](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47137900583/job/144364961775) logged the named regression passing and its main Swift Testing run passing 1,559 tests. The hosted [retrieval job](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47137900629/job/144364961881) passed exact revision, portable and lexical checks.

### Reconnecting on phone and tablet

[Chromium replay](reconnect.cjs). Run `CHROME_BIN=/path/to/chromium node reconnect.cjs /path/to/537-checkout` with Playwright available. This serves the committed HTML and JavaScript into headless Chromium and substitutes a synthetic paired WebSocket. At 320×568, 390×844, 768×1024 and 1024×768 the page entered Play, then host closure returned it to Connection. The invitation field cleared, the live status offered a new invitation, and the enabled Connect button could be scrolled into view and hit-tested. This is a layout and status check on the shipped browser client. A real device, screen reader announcement, network and audible MIDI response still need their own evidence. The [separate camera permission replay](camera-permission.cjs) covers late permission grant and denial.
