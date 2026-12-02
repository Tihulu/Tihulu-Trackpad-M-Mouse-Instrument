# Playing a split keyboard with a microtonal scale

## 2 December 2026, Europe/Berlin

This cloud session continues the phone, tablet and camera checkpoint in [#496](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/496). The player reported losing the keyboard's own wheel and MIDI Helper after changing the DAW input. The immediate rehearsal is a two-zone USB keyboard playing a World scale while a surface and a gamepad add expression. Public records contain technical decisions and repeatable fixtures.

## What changed

The callback previously queued every complete MIDI 1.0 word before the main thread decided which channel and controls this session used. A busy second zone could fill the 256-word inbox and stop the first zone, including note and pedal releases. The callback and delivery now use one decoder. The inbox reserves its storage when the keyboard starts. Only eligible events enter its FIFO and wake the main thread. A structural transport error or genuine overload still retires the session and requests its scoped cleanup. The input's age limit is 100 ms.

| Keyboard route | Selected input sent for delivery | Receiver |
| --- | --- | --- |
| Standard | Notes, CC64, pitch wheel, CC1/4/7/11/74 | Keyboard port, selected channel |
| World with Logic Scripter | Same input controls, with note-specific tuning | Dedicated World Logic port, all channels |
| World with native MPE performance | Same input controls, with locally owned sustain | Dedicated World MPE port, lower-zone instrument |
| Original World route | Notes and pedal | Original World port and its existing tuning behavior |

## Basic and Pro

Choose **Play Setup → MIDI keyboard**, select a scale and choose **Find MIDI inputs**. Select the input and the transmit channel of the zone you want. For a World scale, choose **Scale lock** and the matching receiver. Confirm the receiving track and release the keys and pedal. Select **Start keyboard**. In the running session, **Open MIDI Helper** opens its setup. Select **Use active World keyboard** or **Use active Standard keyboard** if offered. The Helper now shows that choice and the selected DAW input above **Start MIDI Helper**. Opening the page leaves the keyboard running.

The first-time player can see the channel before starting. The working musician can attach a second controller without changing the DAW input again. The earlier helper hint lived inside an input-failure branch where the active route was unavailable. The UI review moved the hint to the running session and added the direct button. The following editable diagram describes the implemented controls.

```mermaid
flowchart TD
    source["Choose input and transmit channel"] --> setup["Confirm receiver and release keys"]
    setup --> live["Start keyboard"]
    live --> notes["Play the selected zone"]
    live --> helper["Open MIDI Helper"]
    helper --> attach["Use active keyboard and start Helper"]
```

## Regression history

- [Regression-only CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46886581398/job/143479253385) reproduced the queue failure on the old implementation.
- [Shared core after the routing fix](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46887078703/job/143480940064) passed the three keyboard queue tests. The split-zone case interleaves 1,792 irrelevant events with eight selected events, checks the complete drain and finishes with released notes, wheel and pedal. Companion checks cover the four route policies, the capacity boundary, malformed structure, real overload and age.
- [First macOS receiver rehearsal](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46887078703/job/143480940049) timed out. The fixture retained at most 16 observations for a sequence of 17. The rehearsal now reserves 32 trace entries and reports the originating line if a receiver wait expires.
- The [editable downstream replay](receiver-replay.cjs) reads the 17-word expectation from the native fixture and feeds it to the shipped World Logic script in a test host. It checks attack velocity, +25.003 and −25.000 cents, the lower note held while the higher one releases, all nine pedal/wheel/modulation transitions on each of 15 channels (135 control deliveries), no remaining key and a silent reset. Run `node receiver-replay.cjs /path/to/Instrument-source-at-this-checkpoint` from this archive folder.
- Independently downloaded the exact-source [Android diagnostic APK](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46889136339/artifacts/15607474509) and [paired experimental APK](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46889136339/artifacts/15608694082). Both archive digests, APK digests and source manifests matched. The compiled phone layout contains one scroll region, the larger layout two. Start and Stop have a 48 dp minimum height and sit outside those regions. These are packaged layout resources. Android on-screen and physical feedback remain open.

## Outstanding physical rehearsal

The [integrated candidate](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/497) is `0d61c1f321faf6f05e18f12e528a201a17f2e0a6`, tree `e769facd16c5a027018e187487cc4282b6c586e2`. The [product workflow](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46889136339) runs the new macOS receiver assertion and window probes. [The retrieval workflow](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46889136268) passed. The previously verified [#496 distribution receipt](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7345985382) remains available.

Use the player's USB keyboard with two transmit zones, a polyphonic Logic instrument with the matching receiver, and an attached Helper or Xbox controller. Hold two keys with different cent offsets, move the hardware wheel and modulation control, overlap pedal owners, then release them separately. Verify tuning, modulation, half-pedal acceptance by that instrument, release tails and absence of stuck notes by ear. Repeat while the other zone is busy. Physical Touch Bar feel, mobile rear-sensor distance, camera reacquisition, end-to-end delay and thermal load also remain open.

Formal scope remains 17 of 44 accepted (38.6%), with 27 remaining (61.4%). The independent physical/DAW/first-sound and UX inventories remain open. No new physical sign-off was recorded in this session.

## Verified integrated Preview

On 2 December the integrated [#500 head](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/500) included this keyboard change and [Android idle monitoring](../android-air-idle/session.md). All six checks passed on `5561967d6d8704f5ecb12ac2d7f8f9640642a089`, tree `db555d3b8287194b8ecb40367f12a78a07d538c2`. [Product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46890959568) · [Retrieval CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46890959655).

- The [isolated macOS CoreMIDI receiver](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46890959568/job/143494618983) passed in 1.130 s. Four groups of competing events contributed 128 unrelated words. The selected CH 6 keyboard and its two attached owners emitted exactly 17 words on the World Logic port. The Standard and original World traces received no extra output.
- The signed app bundle contains `Contents/Resources/Tihulu-World-Live.js`, Git blob `1148fbbe69df784951c44929f512829fc6aa6a68`. All 7,709 receiver bytes also matched inside the downloaded DMG. Replaying the 17 words through the bundled script yielded +25.003 and −25.000 cents, 135 control deliveries, and zero remaining keys. The [existing 15-voice stress replay](../world-live-jam-replay.cjs) was rerun on this exact script. It matched 18,688 attacks with 18,688 releases across 768 rounds, including different offsets on a shared MIDI pitch.
- [Native Mac geometry](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46890959568/artifacts/15609762923) passed all 48 original window cases. Both new keyboard setup order probes passed. Basic source/channel/Start centers were 254/200/167 pt and Pro 166/112/79 pt, measured upward from the window bottom. The [iOS simulator records](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46890959568/artifacts/15612135201) passed all eight phone/tablet, orientation and text-size combinations. Start and Stop were at least 58 pt tall in every measured frame.
- Independently matched the 9,950,949-byte DMG to its embedded checksum, archive checksum, source tree, checkout and build attempt. The [distribution receipt and pinned installer](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7347612443) and [full package measurements](../rear-camera-depth-reader/session.md#verified-500-preview-and-host-measurement) identify the exact download and fallback.
