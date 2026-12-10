# Camera permission recovery during iOS pairing

3 December 2026, Europe/Berlin. Cloud first-sound session. [Claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7391195185) · [draft #547](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/547) · [test checkpoint](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7391227966). Head `cd606ff97aadb62e9eae15c8f56d2cd01fdf2201`, parent #546 `498566e3847db1f5286e0f786016460820b60df8`, tree `1d2bf7524011e2f4fbb78fcd42257f99d64f3702`. This records the source available in this session.

Scan Mac address QR and camera-family Connect both call the permission helper. Manual Touch piano Connect bypasses it. In the parent, a preexisting denial on the touch route said to enable Air in Settings. A new denial only said permission was denied. A grant required another deliberate action, but did not identify which one. The new messages use the active family for refusal and the initiating button for permission grants. Selecting a different family clears the previous status. Explicit retry keeps the camera and socket idle through the permission dialog.

```mermaid
flowchart TD
    A["Scan QR or connect Air"] --> B{"Permission result"}
    B -->|Granted on request| C["Name original button to retry"]
    B -->|Denied| D{"Selected family"}
    D -->|Touch piano| E["Enter Mac address and invitation"]
    D -->|Air| F["Settings or switch to touch"]
    E --> G["Connect to Mac explicitly"]
```

[Editable reconstruction](manual-route.svg). The source check compared both heads across eight entries: touch scan denial, Air scan denial, Air Connect denial, scan grant retry, Connect grant retry, manual touch bypass, explicit retry after prompting and clearing old family status. Parent 2/8, draft 8/8. This compares text and wiring. The shipped AVFoundation permission API remains responsible for authorization. The new XCUITest resets the simulator camera grant, chooses Paired Mac / Touch piano, exercises denial and retry, checks manual input availability, checks stopped transport and switches family. Simulator execution is pending.

- First-time player: the prompt tells them which two values to copy from the Mac.
- Working musician: manual touch pairing stays usable without camera access; granting permission alone cannot start a camera or a socket.
- UI/UX designer: recovery text names the same controls the player sees and clears when the relevant mode changes.

**Verification and next owner.** [Retrieval 47195883375](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47195883375) passed. [Product 47195883557](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47195883557) is running. Inspect the [iOS job 144573729225](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47195883557/job/144573729225) for the new regression and the [Mac job 144573729353](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47195883557/job/144573729353) for packaging. No local Swift toolchain was available in this checkout. The previous #545 second Mac allocation and #546 initial Apple allocations ended with zero steps. Both finished workflows were retried: [#545 Mac 144572919426](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47184596419/job/144572919426), [#546 Mac 144572896718](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47185286184/job/144572896718), [#546 iOS 144572897543](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47185286184/job/144572897543). Use the newest fully successful integrated source after checking the installer, ZIP/DMG, provenance and mobile evidence.

**Verified rehearsal pair.** Re-executed both pinned installers' three Python blocks, selected the exact product runs and unexpired artifacts, downloaded both archives and verified their size, outer digest, CRC, inner DMG checksum, trailer, checkout and Git tree. #544 artifact 15764273996, DMG 10,191,620 bytes, SHA-256 `ad52973be870f66a39e2ec8bd869269f4708d5ac08d31a9742bb4ef897332448`. #543 fallback artifact 15765086716, DMG 10,191,802 bytes, SHA-256 `f7408536de70c93f5ae61f20bf89e189cbeddd3d16cf7adb7f7c3e6ce9380082`. [Full receipt and installers](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7389925085). The pinned 03:00 and 20:00 receipts and real device queue remain valid. Physical permission behavior, real LAN playing, the Helper/fretless freeze, receiver listening and measured latency retain their existing owners. Acceptance 17/44, 0/12, 0/53.
