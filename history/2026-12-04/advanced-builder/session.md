# Advanced Builder from Play Setup

4 December 2026, Europe/Berlin. Cloud development, [claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7401287495), [tested checkpoint](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7401308307), [draft #555](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/555). Parent #554 `2b3eddbe79f001fa6b12c7e8395fb9f8e2a9cc5c`, tested head `9a9a21ec0eafbc2c9c86262f41b0679219e0b276`. The existing chooser had no direct route to the route list or the collapsed diagnostics at the end of the command monitor. The session already had a scroll proxy, route anchor, manual timing report and scoped Stop bar. Both actions now use that same navigation mechanism. Only the diagnostics disclosure needed new view state. Its manual refresh and reset actions remain separate.

```mermaid
flowchart TD
 M["Advanced Builder"] --> R["Edit routes"]
 M --> D["Performance diagnostics"]
 R --> E["Existing route editor"]
 D --> O["Open manual timing panel"]
 O --> F["Refresh timing"]
 O --> T["Reset timing"]
```

[Editable reconstruction](chooser.html). First-time player: advanced actions are grouped in one optional menu. Working musician: inspect timing in the same session and choose when to sample or reset. UI designer: the entry uses the adaptive chooser and the existing bottom Stop bar. Browsing does not arm a device, edit a route or start a polling timer.

[Regression](check.cjs), run with Node from the product root. Parent 0/4, fetched draft 4/4. The checks cover unique anchors, navigation-only button bodies, disclosure binding, manual refresh, the session bar and the native audit marker. [Product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47267068021) and [retrieval CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47267067942). Mac build pending at checkpoint. #554 fallback re-downloaded and matched installer selection, ZIP and DMG digests, checkout and Git tree.

[Independent Release All rehearsal](release.py). From the exact product root use Playwright for Python with CHROME_BIN pointing to Chromium. Two held piano notes followed by on-screen Release All, late finger lifts, explicit re-enable and a fresh note. Phone portrait 390×844, tablet portrait 768×1024 and tablet landscape 1024×768. Both orders passed in each viewport: masks 1 → 17 → 0 → 16 → 0 and 16 → 17 → 0 → 1 → 0. Real rendered targets, CDP touch dispatch and a browser click on Release All. Simulated paired Mac acknowledgements. No physical hardware, receiver or audio observation.

Cloud owner checks the hosted window report and exact package before promotion. Physical owner follows the existing rehearsal order. Ledgers 17/44, 0/12, 0/53, all unchanged.