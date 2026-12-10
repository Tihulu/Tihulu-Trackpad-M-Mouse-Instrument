# Concurrent mobile playing and camera controls

**3 December 2026, Europe/Berlin.** These rehearsals ran on [the integrated #518 source](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/31233ada08b38f6ce81ac9d3c80e8ba5431a9b11). Each performer used a separate headless Chromium process with the served instrument page, genuine browser touchscreen taps and a simulated paired host returning acknowledgements after 13 ms. The two processes played concurrently. Opening the instrument and leaving it idle for 1.5 seconds sent no attack.

| Scene | Taps | Outgoing press and release frames | Touch handler to outgoing attack, median / 95th percentile | Browser long tasks observed | Connection closes | Final pressed mask |
| --- | ---: | ---: | --- | ---: | ---: | ---: |
| 390×844 phone, three alternating drum pads | 1,024 | 2,048 | 0.6 / 0.9 ms | 0 | 0 | 0 |
| 1024×768 tablet, three alternating piano keys | 1,024 | 2,048 | 0.6 / 0.9 ms | 0 | 0 | 0 |

All 4,096 frames matched their expected attack or release in order. A shorter independent run of 128 taps per device produced 512/512 expected frames. The timestamps begin in the browser's event handler and end at its transport send. Network, macOS routing, physical touch acquisition, device thermals and audible latency require separate measurements.

On the [combined mapped-label successor](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/7a69175950aa8fa547804fe0d8870fa190ff0642), another two-process run matched all 4,096 expected frames. Both streams ended at zero with no disconnect or browser long task. The measured 95th percentile from touch handler to outgoing attack was 0.8 ms in each process. Across three viewports and two piano layouts, a remapped MIDI note 62 displayed D4 and tapping it generated the expected press and release in all six cases. The successor passed 176/176 browser tests.

## Camera and MIDI

- The native iOS rear-depth connection rehearsal passed 18/18 combinations. The volume and loss replay passed 147 cases, decoded 735 snapshots and paired 294 active states with 294 releases. In 48 two-device receiver cases, the lead and tablet produced 384 and 96 commands on their scoped routes. The [Swift and pairing fixtures](../../2026-12-02/xyz-pairing-recovery/session.md) use synthetic depth samples.
- The [browser RGB camera scenes](../../2026-12-02/overnight-keyboard-camera/session.md) used 512 synthetic input frames. The integrated browser emitted the same 196 control frames as the earlier reference, SHA-256 `7cefad73b2b941ef853bb3fa28a9ab1301d671d4a7274c28d86517823aca3724`. Two scenes allocated four analysis buffers at startup and zero per-frame luminance or difference arrays.
- The shared World keyboard and JavaScript receiver produced 2,096 onsets and 2,096 releases across all 16 input channels under hardware-style wheel/CC1, Helper and pedal input. The maximum tuning reconstruction error was 0.01038 cents. Stop left zero active notes and the receiver emitted zero warnings. Sixteen Xbox channel choices kept 144 camera messages separate.
- The Studio Touch Bar route completed 48/48 combinations. The 98,304 unchanged vibrato samples generated zero duplicate sends. All 11 synthetic direct-contact lift cases passed.
- The [dispatch backlog replay](../../2026-12-02/helper-preview-cadence/session.md) passed 36/36 expected outcomes. Seventeen delivered in order, 11 expired, and eight overflowed. Both a delayed and an overloaded queue remained observable. The owner's intermittent physical GUI freeze is still open.

## Reproduction

Run the [browser performer fixture](paired-browser-playing.py) with Python Playwright, a local Chromium executable in `CHROME_BIN` and a checkout containing the product commit.

```sh
python3 paired-browser-playing.py /path/to/instrument 31233ada08b38f6ce81ac9d3c80e8ba5431a9b11 --taps 1024
```

Project acceptance remains 17/44 (38.6%), leaving 27/44 (61.4%). The independent physical/DAW/first-sound receipts remain 0/12. The UX inventory remains 0/53 closed. Changes in these underlying counts are zero.
