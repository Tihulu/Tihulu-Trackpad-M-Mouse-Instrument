# First verified Webcam Music Mac Preview

4 December 2026, Europe/Berlin. #568 adds local and paired Webcam Music. #567 is the earlier combined Mac/mobile fallback. Both packages were independently downloaded here.

| Commit | Product run | Mac install package | DMG bytes | DMG SHA-256 |
|---|---|---|---:|---|
| [1651e903e](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/1651e903e44cd0064cfca37be6fbbd75e9f3010f) | [47328881083](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47328881083) | [15838657669](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47328881083/artifacts/15838657669) | 10272446 | `4e28e02d7464c8a248358da0fc85c40ef72041bc35c3c95aab6b1f7827c29a85` |
| [557a7f67c](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/557a7f67c354eecaadc7d7cca3cd12d3c47c91c0) | [47325849789](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47325849789) | [15838101026](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47325849789/artifacts/15838101026) | 10253101 | `138425b70b44079c454b81ec13367b40159ddd86fa802a7a244259f1027f5230` |

The revision-pinned installer selected both artifacts using the latest successful required checks and a successful matching product PR run. Download size, outer SHA-256, three archive entries, ZIP CRC, inner DMG SHA-256, source commit, checkout, Git tree and image trailer matched. The hosted Mac mounted and checked its app bundle. #568 ZIP `b699f494b5604dd0bf26e0d109166a22ca2884f93ba6b5b1d4fc139066bb3659` (10118088 bytes), source and built tree `37e898d8338bd0a3d24bab5fad15ce7d0f448a67`. #567 ZIP `a35f6e9f957adf174bfac1c854de46ecb6ae881faed37081a90ba8e9c3a7ebc2` (10098187 bytes), tree `7fe5ad16af4b4fdd4b25c0c6764d1f665b7caa66`.

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/1651e903e44cd0064cfca37be6fbbd75e9f3010f/install-preview.sh | TIHULU_PREVIEW_REF=1651e903e44cd0064cfca37be6fbbd75e9f3010f sh
```

#568 passed 4/4 required jobs including [retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47328881384); both experimental native mobile jobs skipped. Linux Swift Testing 1,574, macOS Swift Testing 1,679 and browser event/layout tests 294 passed. See the [actual player, UI sizes and measured digital audio](session.md). Its standard Jam route exposes both parts on one Builder MIDI input, separated by channel. The [#569 follow-up](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/569) adds selectable named DAW inputs and will have its own download receipt. No new physical or acoustic acceptance was recorded.
