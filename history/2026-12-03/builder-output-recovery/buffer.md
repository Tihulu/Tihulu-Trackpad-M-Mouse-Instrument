# Two-browser send backlog at the existing cutoff

3 December 2026, Europe/Berlin. Supplemental cloud evidence on [#538](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/538). One simulated browser held a drum or piano note while another browser held a drum. The replay sets the first socket's buffered byte count immediately before lift, then checks the other browser's release. This exercises the shipped client script with independent synthetic sockets.

| Buffered bytes | First player's frames after the lift | #537 | #538 |
| --- | --- | --- | --- |
| 255 or 256 | Attack and neutral sent; connected | Correct (4/4) | Correct (4/4) |
| 257 or 512 | Attack only; client closed | Claimed host release (0/4) | Reports release unconfirmed (4/4) |

All eight cases included the other player's successful attack and lift. The A/B result is 4/8 to 8/8 (+50 percentage points). A ninth check exercises closure before admission: the player sees a new invitation instruction without a MIDI release warning. No changes were made to the byte threshold, watchdog or host send path. This tests browser behavior; a remote device, actual network queue or audible receiver was not measured.

Append [buffer-replay.cjs](buffer-replay.cjs) to a temporary sibling of `studio/scripts/test-remote-browser.cjs` and run `node --test --test-name-pattern='two performers:|loss before pairing offers' TEMPORARY_FILE`. The [hosted core job](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47150011613/job/144408543129) separately passed the five committed browser regressions and its main Swift Testing run of 1,559 tests.
