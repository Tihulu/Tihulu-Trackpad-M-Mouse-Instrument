# Paired first-note Preview verification

4 December 2026, Europe/Berlin. [Design and source decisions](session.md) · [draft #571](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/571). Final source `039f60d9b80c27603822dfc60d84033b8bf29a4b` on `ac5de9defca478cd9e6ed821d59a4c5e7dfb41cb`, stacked on [#570](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/570) `887103fad0a40c259384f8a416e42ee32e4b4f57`.

[Product workflow](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47344026607) and [retrieval workflow](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47344026674) passed all four required checks. Both optional native mobile jobs skipped. Linux 1,577/1,577 Swift tests, macOS 1,682/1,682 Swift tests, 296/296 hosted browser and layout tests. The new remote-input regression passed. The native MIDI observer passed. The [downloaded native window receipt](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47344026607/artifacts/15847367276) recorded 48 scenarios and zero failures. #570 remains the rehearsal baseline with both native mobile jobs run; #571 is the verified Mac first-note candidate. This change uses the existing capture, voice, MIDI output and scoped release implementations.

The same Git blobs ran locally: browser lifecycle 292/292, Chromium layout 4/4. The workspace Chromium launcher lacked its executable and the headless shell required a DevTools DOM readout; rerunning the untouched fixtures with a fresh debugging endpoint per launch passed. The extra three-note keyboard, CC1, sustain, camera-loss and independent second-player fixture also passed. Synthetic events and real layout rendering supply cloud evidence. No physical, listening or depth result was obtained.

| Checked download | Source checkout / tree | ZIP SHA-256 | DMG SHA-256 / size |
|---|---|---|---|
| [#571 Preview](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47344026607/artifacts/15846089537) | 039f60d9b80c27603822dfc60d84033b8bf29a4b / f3c1d3ed49f73397bec35c36e5777d6e6efb1846 | 50f37932cba15ae9c22e33bb72548b42b3207662870e40aec33499832c6c62ed | b6d68ecf94c995cc638de2be4c2551b2400ee0bfab40ad7f4489b337c89f89b2 / 10285119 bytes |
| [#570 verified fallback](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47334818211/artifacts/15842275720) | 887103fad0a40c259384f8a416e42ee32e4b4f57 / 8d486c1635086eca00e23b459f7da94c3b3151bf | e47b0e7968198fd5bea4e8763a3eeb8f8bf31b77951f6db17f407b598bf9664e | 54ab0cae54cd134ade7674bdce27834ea5ed4d305b06a75406b8e2a68969d72f / 10281836 bytes |

Each pinned installer selected its successful product run and current artifact. Downloaded ZIP length, SHA-256, CRC, exact inner names, DMG SHA-256, source/run metadata, built and requested Git trees and disk-image trailer matched. The hosted Mac packaged the Preview. Local hardware install and listening remain open.

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/039f60d9b80c27603822dfc60d84033b8bf29a4b/install-preview.sh | TIHULU_PREVIEW_REF=039f60d9b80c27603822dfc60d84033b8bf29a4b sh
```

Cloud next: inspect how the Mac reports a peer that is paired but has not enabled a playable Notes or Helper control. Verify what the existing peer diagnostics can substantiate before making a claim or edit. Existing rehearsal owner: use the standing two-player, camera and physical keyboard/Logic assignment. Overall 17/44 (38.64% complete, 61.36% remaining), physical/DAW/first sound 0/12 (0%, 100%), independent UX 0/53 (0%, 100%); deltas all 0 pp. Two local scope items completed. Retrieval embedding matrix NOT_RUN. No stable merge or release.
