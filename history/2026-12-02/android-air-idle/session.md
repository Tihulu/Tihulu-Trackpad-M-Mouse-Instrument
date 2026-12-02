# Idle monitoring on the Android Air stage

## 2 December 2026, Europe/Berlin

The player wants phones and tablets to stay responsive and avoid unnecessary load while the webcam, beam, or rear depth instrument is idle. This checkpoint builds on the split-keyboard work in [#497](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/497). It changes the foreground monitor in the Android diagnostic and paired builds.

The old screen posted a callback every 50 ms from Resume through Pause even when no session or sensor existed. That cadence corresponds to 1,200 scheduled callbacks per minute while stopped if the UI thread runs on time. The new stage requests a callback only while some instrument work needs one.

| Screen and owners | Monitor behavior | Player consequence |
| --- | --- | --- |
| Foreground, no connection or sensor | No timer | Browsing the idle setup page leaves the instrument monitor asleep |
| Connected to a Mac, sensors paused | One callback scheduled every 50 ms | Assignment and disconnect changes remain visible |
| RGB, ARCore, or measured Camera2 XYZ running | One callback scheduled every 50 ms | Lost-hand, stale-frame and release checks stay active when frames stop arriving |
| Sensor closing | Poll until the owner reports stopped | A new camera run waits for the previous worker to retire |
| App leaves foreground | Cancel the pending callback and release the session | An inactive app does not keep its foreground monitor alive |

For a first-time user the Start and Stop controls keep their existing behavior. For a musician the paired Mac remains monitored during a sensor pause. In the UI review the timer is tied to actual device and connection ownership, so opening the setup screen or repeatedly changing a setting cannot create more timers. Real-device energy use, thermal behavior, camera-to-MIDI timing and tactile feedback are still unmeasured.

## Regression and delivery

The first draft [#498](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/498) did not match the repository branch convention for mobile CI. Its two skipped mobile jobs were excluded from evidence. The active [draft #499](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/499) uses the mobile-enabled branch, with a third case exercising a still-paired Mac during sensor retirement. Its source is `786d949bc9a9944a1b587db0d46e6fe8cac7c154`, tree `da77177ad629996d0abea3012f3e2ff8483e5af2`.

The Kotlin fixture uses the same scheduler as the Activity with a deterministic clock. It advances 1,200 idle intervals, exercises a full second of polls for each independent live owner, then checks cancellation, cleanup, reconnection, and exactly one outstanding callback across repeated updates. The Activity still uses a real Android main-thread Handler when installed.
