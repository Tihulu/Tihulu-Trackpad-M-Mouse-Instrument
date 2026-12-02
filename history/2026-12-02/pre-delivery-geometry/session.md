# 20:00 Preview staging and recovered browser geometry measurement

2 December 2026, Europe/Berlin. [Staging record with both pinned installer commands](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7354686851). The separate delivery owns the announcement. #502 and #503 are separate workstreams. #504 is the test-only descendant of #501 and had zero product or retrieval workflow runs listed on its current head. #501 remains the verified integrated Preview.

| Role | Head and source tree | Verified artifact | Bytes and inner SHA-256 |
|---|---|---|---|
| Primary #501 | `a4d8b6f5fcad2c74b86276ca569f8133b5a2c12c` / `3e0cb762386d8e2420b621a2d819ee9c66c60243` | [15618767148](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46904211256/artifacts/15618767148), [product](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46904211256), [retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46904211542) | 9,950,917 / `5c397c7357a7e6fb32415b34364599652faf350145ff94b5a570af2b4f1c7b81` |
| Fallback #500 | `5561967d6d8704f5ecb12ac2d7f8f9640642a089` / `db555d3b8287194b8ecb40367f12a78a07d538c2` | [15610289390](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46890959568/artifacts/15610289390), [product](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46890959568), [retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46890959655) | 9,950,949 / `12f5764e68f2c27fb53690f2df4849d1bf5864c32b6b0bff38b929ac552803d7` |

Both fresh ZIPs matched the Actions artifact digest. Both inner DMGs matched the published checksum. Each embedded checkout, head, tree, run and attempt matched independently retrieved Git and Actions metadata. Four required jobs and two experimental mobile jobs passed at each exact revision. No experimental jobs skipped. Mac installation and live audio were not run here.

## Release control after resize

The previous cloud attempt on [#504](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/504) could not start the installed Chromium launcher. On the same draft head `340ecdc2810cee6b99d7e307e7daa1e1e774b7ac`, an offscreen Qt 5.15.2 WebEngine rendered the Swift-embedded HTML/CSS and executed the original measurement and assertions. The layout source and test are byte-identical between #504 and #501. Qt lacked the outer test reporter’s zero-argument `document.body.replaceChildren()`. The adapter substitutes clearing the outer body's text **after** measurements, then returns the DOM to the original Node assertions. The helper does not change the page under test. The test removes the shipped control script and configures a connected state in the DOM. These are geometry measurements, not browser compatibility certification or real device input.

| Viewport in CSS px | Sticky bar height | Layout of touch and drum panels |
|---|---:|---|
| 320 × 568 | 97 px | Stacked |
| 390 × 844 | 97 px | Stacked |
| 667 × 375 | 53 px | Stacked |
| 768 × 1024 | 53 px | Side by side |
| 1024 × 768 | 53 px | Side by side |
| 390 × 844 after tablet | 97 px | Stacked |

Six of six resize steps passed. After scrolling, all navigation, release and disconnect targets were at least 44 × 44 CSS px and within the viewport. The center of Release hit the intended button in each case, the piano retained its full panel width, and no horizontal overflow appeared. The 166 browser lifecycle tests plus one geometry test passed (167/167, up from 166/167 on the same head). To reproduce on a host with this Slicer distribution, set `CHROME_BIN` to the absolute path of the executable `qt-dom` in this archive folder and run `node --test studio/scripts/test-remote-browser.cjs studio/scripts/test-remote-layout.cjs` from the exact product checkout. UI copy and mappings were unchanged.

First-time player: Release stays reachable after scrolling on the smallest tested screen. Working musician: rotation back to portrait restores the stacked layout without hiding Release. Designer: the toolbar consumes 97 CSS px in compact portrait and 53 px in landscape and tablet layouts. Actual finger reach and screen-reader navigation remain open.

Cloud pickup owns #504 product/retrieval CI and the four Swift host release/rejoin cases (0/4 verified). Local mobile and Mac/Logic testers retain the pinned physical rehearsals. No new MIDI, audible, physical or device-load measurements. Product acceptance 17/44; physical/DAW/first sound 0/12; independent UX closure 0/53. Each delta is zero percentage points.
