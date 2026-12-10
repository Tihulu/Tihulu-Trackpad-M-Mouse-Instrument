# Native Air transport and remaining rehearsal evidence

2 December 2026, 12:35 Europe/Berlin. Public engineering digest from the cloud Air transport session, the current source, and the linked CI records. The inherited [12:18 Preview](../berlin-playable-preview.md) is the baseline. This entry adds the phone/tablet transport review and the expanded-scope crosswalk below.

## Player-facing decision

On the iOS Air home screen in [#494](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/494), panel selection used only a 700-by-440-point viewport threshold. Both transport actions stayed in a single row even at the largest text size. The native entry point is [TihuluAirPreviewApp](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/a448016fe36bf13e31c7202d2c47d3900497afa5/studio/mobile-ios/TihuluAirPreviewApp.swift). The view already owns a scrolling setup, performance stage and bottom safe-area transport. The local touch piano and measured XYZ stage have their own presentation and release behavior.

[Draft #495](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/495) keeps the existing Start and Stop handlers. At accessibility sizes the setup and stage now share one scrolling column. The bottom actions stack when vertical space permits. Compact-height landscape phones use a row to leave room for the instrument. Each label gets a 44-point minimum height. A permanently stacked footer would consume more of a shallow playing surface.

- **First-time player.** A larger label gets the width of the row in portrait. The same two labels remain present before a camera or Mac becomes available. Authorization, actual hardware and assignment still determine whether Start is available.
- **Working musician.** Stop stays pinned during setup scrolling. The transport audit measures its frame. Playing a held chord through a size change still needs a receiver trace and actual release evidence.
- **UI/UX designer.** Regular text retains the existing compact row. The UI test inspects both accessibility elements after rotation, checks their size, bounds and ordering, and records the native frames. Screen-reader order, truncation inside other controls and individual piano-key access remain separate reviews.

[Editable layout reconstruction](transport.svg). The drawing illustrates design intent. The simulator frame records, when present, are measurements.

```mermaid
flowchart TD
    A["Air screen"] --> B{"Accessibility text size?"}
    B -->|No| C["Existing panel width threshold and transport row"]
    B -->|Yes| D["One scrolling column"]
    D --> E{"Compact vertical size class?"}
    E -->|Yes| F["Start and Stop in a row"]
    E -->|No| G["Stack Start above Stop"]
```

## Initial failure and recovery

The [cloud claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7343969815) uses integrated #494 as the parent. On intermediate revision `c6ada5e08fc9e0b3e1fe789df1ba94ac618fc1f3` the [iOS test build](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46872327780/job/143429459406) failed before any screen measurement. SwiftPM produced an arm64 simulator module, then Xcode tried to import it in an x86_64 app slice. The simulator audit now builds for the architecture of its runner. The device build remains a separate CI step. [Repair revision](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/e01f300f2109a1068a6b0e607f3b627e1fde1010).

The previously staged #494 DMG was independently downloaded again during this run. Its 9,939,048 bytes matched the manifest, SHA-256 `a8a7f289b6069fcc4575a0b2ad1174824a585ecf60c37aac54b4d8560fde2568`. The outer ZIP matched GitHub, and its embedded head, checkout, tree, run and attempt matched the [staging record](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7343735687).

## Open requirements and owners

The rows link the expanded December scope to the frozen [44-criterion register](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/a448016fe36bf13e31c7202d2c47d3900497afa5/docs/PRODUCT_ACCEPTANCE.md) and [53-finding register](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/a448016fe36bf13e31c7202d2c47d3900497afa5/docs/MUSIC_UX_FINDINGS.md). These are test obligations within existing inventories. None earns a new completion point.

| Scenario | Relevant inventory | Next observable result and owner |
| --- | --- | --- |
| Native tablet sizing and held rotation | B3, I2, UX-035. The compact piano has a separate UX-002 gate. | Local iOS tester: activate the assigned piano, hold a key, rotate, enter Split View and Stage Manager, then verify release and deliberate rearm. Repeat at larger text and record the viewport, focus and receiver note-off. |
| First sound and accessible control | B3, B4, UX-013, UX-014, UX-017 | Local musician and accessibility reviewer: use manual touch pairing with camera access denied. Record first note and release for local and DAW routes, VoiceOver order, and whether the receiver confirms release when the peer is lost. |
| Camera and rear depth instrument | H2, H4, D3, UX-046, UX-050 | Hardware tester: record camera direction, measured vs estimated depth, range, thermal state, frame delivery and loss-to-release latency. Cover reacquisition and a non-LiDAR handset separately. |
| Wheel, CC1 and pedal under a held chord | E3, F4, D4 | Logic musician: log port, member/master channel, wheel, CC1, sustain, restrikes and release tails per receiver. Measure audible cents separately from MIDI events. Preserve the staged receiver script and earlier replay results. |
| Independent players and failed sends | C4, E2, I3, I4; UX-019 and UX-052 cover parts of scoped ownership | Mac tester: pair keyboard, controller, phone and tablet, then drop one source while another holds a chord. Record missing/duplicate note-offs, cleanup retry, idle/playing input backlog and surviving voices. |
| Touch Bar and Android | H3, I2, UX-015, UX-036, UX-037, UX-053 | Device testers: check Touch Bar slide, lift and latch with another player. On Android check TalkBack and 200% font, compact/expanded geometry and focus loss while held. |

The rehearsals remain assigned through the existing [#172 staging note](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7343735687).

Inventory at this checkpoint: overall 17/44, physical/DAW/first sound 0/12, independent UX closures 0/53. The current review supplies no new physical, MIDI wire, audible-cents or profiling measurement.

## 13:02 Berlin verification and Preview receipt

Both exact-revision workflows completed on `e01f300f2109a1068a6b0e607f3b627e1fde1010`, Git tree `4f779cba7892a81dd7c4ce09a6722cfa1a4f99e1`, attempt 1. The [product workflow](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46872640861) passed the Linux core suite, native macOS build and required summary gate (3/3), plus the two requested experimental mobile jobs (2/2 executed, 0 skipped). [Retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46872640981) passed 1/1. Lexical hits were 4/4 engine, 3/3 app and 3/3 docs. Semantic and hybrid were unmeasured. The main portable runs reported 1,524 Swift Testing and 131 XCTest cases passing. The downloaded [Mac window report](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46872640861/artifacts/15600340838) recorded 48/48 Basic/Pro scenarios passing.

The [iOS 26.5 UI tests](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46872640861/job/143430545494) launched the native companion on an iPhone 17 Pro simulator and an iPad Pro 13-inch (M5) simulator. The [downloaded frame reports and unsigned companion](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46872640861/artifacts/15601028356) matched the published ZIP digest. Independent inspection verified both orientations in the packaged Info.plist, the native payload checksum, and 16 button frames across eight distinct scenarios. Each frame was contained in the window, at least 44 points on both axes, and placed in the expected order. Both buttons were measured on the initial screen.

| Simulator | Orientation and logical window (pt) | Regular text: geometry of each button (pt) | Largest accessibility text: geometry of each button (pt) |
| --- | --- | --- | --- |
| iPhone 17 Pro | Portrait, 402 × 874 | Row, 181 × 58 | Stack, 370 × 77.3 |
| iPhone 17 Pro | Landscape, 874 × 402 | Row, 300 × 58 | Row, 300 × 139.3 |
| iPad Pro 13-inch | Portrait, 1032 × 1376 | Row, 300 × 58 | Stack, 608 × 77.5 |
| iPad Pro 13-inch | Landscape, 1376 × 1032 | Row, 300 × 58 | Stack, 608 × 77.5 |

On the landscape phone the largest-text buttons occupy about 139 of 402 vertical points. This warrants a held-play reach check on a physical phone. Label legibility, VoiceOver order and first sound remain open. No new physical, MIDI wire, audible or thermal result was recorded.

The [downloaded Mac artifact](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46872640861/artifacts/15599407802) ZIP SHA-256 was `552eb5774d1db9de5e5e411b15b23d631fa95afca19badef1015e9f4e0e11c35`. Its DMG was 9,939,045 bytes, SHA-256 `1d0c3851cb544c6d23be9f5a9956ee8f549b97c63b0181e2169a48b02fd1cdcb`. The external ZIP digest, enclosed DMG manifest, exact source and checkout, Git tree, run and attempt all matched. The two Android APKs separately passed their embedded checksums and commit/tree check; only the paired APK declared network permission.

Install the verified Mac Preview with Python 3 and an authenticated GitHub CLI:

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/e01f300f2109a1068a6b0e607f3b627e1fde1010/install-preview.sh | TIHULU_PREVIEW_REF=e01f300f2109a1068a6b0e607f3b627e1fde1010 sh
```

[Verified #494 fallback and previous installer](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7343735687). The native iOS companion is a separate unsigned device build. All six candidate checks passed (6/6, 100%, 0 remaining, 0 pp versus #494). Native Air simulator geometry was measured for the first time (8/8, 100%, 0 remaining; prior comparable delta unavailable). Formal inventories remain 17/44, 0/12 and 0/53 (0 pp each).
