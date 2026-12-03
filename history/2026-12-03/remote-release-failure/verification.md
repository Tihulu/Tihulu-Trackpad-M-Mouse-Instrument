# Paired release Preview verification

3 December 2026, Europe/Berlin. Both pinned installers selected the expected successful product run and unique unexpired Preview artifact. A separate download of each archive matched GitHub's byte count and SHA-256. The installer's member list, CRC, embedded run, head and image digest checks passed. Both extracted images had the DMG trailer and matched the expected build checkout and Git tree. The cloud verification stopped before macOS installation. The Mac job separately built and checked its app bundle, tested native MIDI and window geometry, and packaged the image.

### Primary #537

Head and checkout `81679a43680f7c6ab2f7e9e3f9964f2bc182fe4e`, Git tree `338be535123756636388ac05c32caf29638266ec`. [Product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47137900583) · [retrieval CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47137900629) · [artifact 15745511703](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47137900583/artifacts/15745511703). Downloaded ZIP 10039656 bytes, SHA-256 `69d9ad83691cf6ce6f5a955a59f0b7ead88503df88b06e8526c917dd31757678`. Inner DMG 10179785 bytes, SHA-256 `4821c4d0b994b4d71b325b88f43bbff2b33b934844dc01def7d960bed1ea63eb`.

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/81679a43680f7c6ab2f7e9e3f9964f2bc182fe4e/install-preview.sh | TIHULU_PREVIEW_REF=81679a43680f7c6ab2f7e9e3f9964f2bc182fe4e sh
```

### Fallback #536

Head and checkout `d4f52e3ce79af5bf86dfadee3ce896c1b8b50591`, Git tree `3a501a8ab71ad58af662af0a96cba8df6a940f95`. [Product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47126821643) · [retrieval CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47126822057) · [artifact 15733838707](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47126821643/artifacts/15733838707). Downloaded ZIP 10038332 bytes, SHA-256 `b20724df22e380c2eb6941fc25742941fb7890ddd510b3d482cf883f6fcaf9ed`. Inner DMG 10179504 bytes, SHA-256 `c4dfe1764d23fd1a490bde0abcaf669419eab6215156e8d377c2082b33e56b5e`.

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/d4f52e3ce79af5bf86dfadee3ce896c1b8b50591/install-preview.sh | TIHULU_PREVIEW_REF=d4f52e3ce79af5bf86dfadee3ce896c1b8b50591 sh
```

### What this build covers

[#537](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/537) stacks on #536. The [core job](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47137900583/job/144364961775), [Mac job](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47137900583/job/144364961325), [product gate](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47137900583/job/144378440313) and [retrieval job](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47137900629/job/144364961881) passed. Two optional native mobile companion jobs were skipped. The earlier [#519 and #517 overnight delivery](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7363231334) retains its original pins.

The ordinary Builder **Phone & Tablet Connection** uses its existing host. Its shared browser recovery view was checked in Chromium at four screen sizes. The new failed-off handling is in the separately gated experimental mobile Instrument Groups receiver. [Two-player A/B, local/hosted test totals and screen replay](reproduction.md) · [four-player 0/24 to 24/24 A/B](four-player.md) · [camera permission tests](session.md). A closed client needs a new invitation. The host can retry outstanding release debt for a retired group.

**Open acceptance.** The owner and existing rehearsal operators retain the pinned physical order for Helper/fretless freezing, Logic listening, physical controls and device depth/latency. Cloud development owns a separate review of failure feedback in the ordinary Builder path and comparison to existing coverage before editing. Inventory 17/44 overall, 0/12 physical/DAW/first sound and 0/53 independent UX, all unchanged. No stable merge or release.
