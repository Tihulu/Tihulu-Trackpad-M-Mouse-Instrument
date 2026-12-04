# Mixed touch and keyboard release in a rendered piano

4 December 2026, Europe/Berlin. Follow-up to the [eight controller-harness cases](session.md). Product head [e4af48176e5c2ccc0ec9a6b41ab16b5603427c18](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/e4af48176e5c2ccc0ec9a6b41ab16b5603427c18).

## Rehearsal

Playwright drove Chromium 158.0.8127.0 using the exact embedded page and controller script. A simulated Mac admitted the page, advertised piano notes, accepted each outgoing frame and replied after 13 ms. The real browser selected Piano, enabled the keyboard, scrolled the key into view, and hit-tested the touch location. Chromium received a touch contact through its input dispatcher and Space through its keyboard input path. While both held C, either the touch was cancelled or the Space key was released. The test required a nonzero mask throughout the remaining hold and a neutral mask after the final lift.

| Viewport | Cancel touch first | Release Space first |
|---|---|---|
| Phone portrait, 390 × 844 | 1 → 0 | 1 → 0 |
| Tablet portrait, 768 × 1024 | 1 → 0 | 1 → 0 |
| Tablet landscape, 1024 × 768 | 1 → 0 | 1 → 0 |

All six passed. Repeated masks are coalesced in the table. [Runnable script](render.py), invoked from the checked-out product root with Playwright for Python and `CHROME_BIN` pointing to Chromium. The prior 3/3 layout suites also passed with a Playwright DOM-dump adapter using the same browser. The environment's system launcher pointed at a missing executable, and the available headless shell lacked the ordinary Chromium CLI DOM-dump behavior. The adapter loads the same fixture, applies the requested viewport, allows its timer to elapse and returns the rendered DOM.

First-time player: the existing select-and-enable path made the target reachable. Working musician: releasing one input preserved the other hold. UI review: all three rendered sizes accepted the contact at the intended key. This checks browser behavior and outgoing masks. A physical phone, hardware keyboard, Mac routing and audible output were outside this rehearsal. Current ledgers stay at 17/44, 0/12 and 0/53.
