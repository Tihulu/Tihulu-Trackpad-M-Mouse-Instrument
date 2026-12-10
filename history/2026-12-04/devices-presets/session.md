# Devices and presets in Play Setup

4 December 2026, Europe/Berlin. Cloud development, [claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7400064024), [checkpoint](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7400090624), [draft #554](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/554). Parent #553 `e4af48176e5c2ccc0ec9a6b41ab16b5603427c18`, tested head `2b3eddbe79f001fa6b12c7e8395fb9f8e2a9cc5c`. The shared chooser had no direct path to the saved patch and its template list started collapsed. Gamepad already scrolled to the device panel while changing the selected device. The new general device shortcut scrolls without making that selection.

## Navigation

```mermaid
flowchart TD
 M["Devices & Presets"] --> D["Connect a device"]
 M --> S["Saved instrument"]
 M --> T["Instrument templates"]
 T --> E["Expand existing list"]
 S --> R{"Player selects Revert?"}
 R -->|Yes, draft differs| C["Existing confirmation"]
 R -->|No| K["Keep draft"]
```

[Editable reconstruction](chooser.html). First-time player: one chooser leads to connection, the saved instrument or templates. Working musician: browsing leaves the active patch and current device intact. Save, Revert and choosing a template retain their existing guards. UI designer: the existing grid adapts around one additional menu. The saved instrument is one local patch; named workspace management remains separate. These entries are shared by Basic and Pro.

## Verification

Run the [source regression](check.cjs) from the product root. Parent 0/4, fetched draft 4/4. It checks unique anchors, navigation-only actions, disclosure binding, the existing dirty-draft guard and the native audit marker. [Product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47259251310) and [retrieval CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47259251371). Retrieval passed and Mac build was pending at this checkpoint. The previous #553 fallback package was independently downloaded and its pinned installer selection, ZIP and inner DMG hash, checkout and tree checked again.

[Independent two-finger browser rehearsal](individual.py). From the exact product root run with Playwright for Python and CHROME_BIN pointing to Chromium. At 390×844, 768×1024 and 1024×768 the rendered piano received two CDP touch contacts. Holding keys 0 and 4, lifting only the first finger and cancelling the last yielded masks 1 → 17 → 16 → 0. Reversing the key order yielded 16 → 17 → 1 → 0. Six cases passed. The initial fixture attempted to express a lift through a touchMove omitting the first finger. Chromium retained that contact. Explicit touchEnd for that contact exercised the actual release path. Browser events and rendered hit tests are real; the Mac acknowledgements are simulated. No hardware or Logic acceptance was measured.

17/44 overall, 0/12 physical/DAW/first sound and 0/53 independent UX, all unchanged. Cloud owner checks the exact package before promoting #554. Physical owner follows the existing rehearsal order.