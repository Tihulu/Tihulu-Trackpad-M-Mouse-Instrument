# Android native Air transport geometry

2 December 2026, Europe/Berlin, cloud native Android UI session. The [#172 claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7348512755) follows the [verified #500 package](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7347612443). Earlier checks established that both APKs packaged the layouts. The remaining question was what Android actually displayed after applying rotation and font scaling.

Both compact and large resource layouts include the same horizontal transport, with equal-weight buttons. Prior source inspection established that even a narrow portrait screen at 200% text allocated only half the available row to each label. [Draft #501](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/501) gives each button its own row for compact portrait at font scale 1.5 or greater. Normal-size and landscape arrangements preserve space for the stage. The transport stays outside scrolling setup panels. The existing Start and Stop/release handlers still own all input transitions.

[Editable layout reconstruction](layout.svg). The drawing illustrates design intent. The geometry test reads the measured Android views in the packaged Activity. Its matrix uses an API 35 emulator configured for phone and tablet viewports, regular/200% font, and portrait/landscape. It checks full button visibility and label lines, a 48 dp minimum, separation and ordering, and the expected layout resource.

```mermaid
flowchart TD
    A["Air Activity configuration"] --> B{"Compact portrait and enlarged text?"}
    B -->|Yes| C["Full-width Start and Stop rows"]
    B -->|No| D["Side-by-side transport"]
    C --> E["Existing sensor and release handlers"]
    D --> E
```

## Diagnostic and paired entry points

The diagnostic and paired manifests launch the same library Activity. The diagnostic manifest removes INTERNET. The paired package declares INTERNET and a pairing capability marker. Only the diagnostic package is launched in this geometry test, without enabling camera capture or opening a socket. The shared source also sets the paired Start playing label. Checking that text during a connected session, TalkBack focus travel and active release still belongs to UX-015, UX-017 and UX-036.

- First-time player: Start sensors and Stop / release remain in one predictable area below setup.
- Working musician: landscape retains playing room. Confirm actual finger reach, held rotation and scoped receiver release on a device.
- UI/UX designer: the local test measures native button rectangles and actual label layout at 100% and 200% text. Maps of spoken focus, switch access and OEM font behavior remain open.

The fallback #500 DMG was independently downloaded again; its 9,950,949 bytes matched the manifest and original SHA-256. No new physical, MIDI wire, audible or device performance evidence was available when the draft was opened.

## Android emulator observations

The [first attempt](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46902537494/job/143535762972) at `73deb9023b5fa47efa481961d931a36c96675997` compiled both APKs, then timed out waiting for an ADB device. It supplied no screen measurements. The log did not establish the underlying emulator startup cause. The recovery uses an explicit AVD directory, a bounded 2 GB data partition, software rendering, an explicit port, starts ADB first and reports emulator logs on failure.

At `a4d8b6f5fcad2c74b86276ca569f8133b5a2c12c` the [Android job](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46904211256/job/143541807355) passed all eight scenarios. The [downloaded geometry report](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46904211256/artifacts/15617736791) matched GitHub's archive digest and recorded the expected commit, tree and API 35. The host independently checked all 16 button bounds. The device instrumentation also checked every line of the displayed labels for truncation and the selected single/two-pane layout.

| Measured logical viewport (dp) | Text | Each action (dp) | Arrangement |
| --- | --- | --- | --- |
| Phone 360 × 800 | 100% / 200% | 172 × 48 / 344 × 55 | Row / stack |
| Phone 800 × 360 | 100% / 200% | 392 × 48 / 392 × 55 | Row / row |
| Tablet 800 × 960 | 100% / 200% | 392 × 48 / 392 × 55 | Row / row |
| Tablet 960 × 800 | 100% / 200% | 472 × 48 / 472 × 55 | Row / row |

Pixel density was 2.0. The host requested a 1600 × 2400 tablet override; the actual portrait app window measured 1600 × 1920 pixels. Results use the measured window. One emulator supplied both form factors. Initial-screen geometry establishes no physical held-note, TalkBack or audible result. The separate paired and diagnostic APK downloads also matched source, tree, run, checksums and their distinct network permissions.
