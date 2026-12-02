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
