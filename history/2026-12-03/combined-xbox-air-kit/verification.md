# Combined playable Preview verification

3 December 2026. Each head passed all four required jobs. Both experimental mobile jobs were skipped on each. These are Mac Previews, including the host setup UI and its served browser. Their build does not provide new native phone or tablet binaries.

| | Candidate #530 | Fallback #529 |
| --- | --- | --- |
| Source SHA | `cb54af7ac03f90b660d493d6fd7f8551d1524e05` | `f6434901b55e23795752db82725a470208d67b0c` |
| Tree | `0847ecaa966fedb165cb0a63fffd9c1cd9c205e2` | `0bb9df7f804b424be773d427532991f465d4e5ee` |
| Product | [47076916647](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47076916647) | [47076539708](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47076539708) |
| Retrieval | [47076916345](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47076916345) | [47076539882](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47076539882) |
| Mac artifact | [15704688476](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47076916647/artifacts/15704688476) | [15705486210](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47076539708/artifacts/15705486210) |
| Outer ZIP bytes | 10038470 | 10038406 |
| Outer SHA-256 | `0c494ed8248f176306df80c3e723a2d478a1706eb414a854ccd473dc96cbc985` | `685eb60fd3582af70c84f7e25ee8bf762932b0405d202b4c5117bd70bc1c690f` |
| Inner DMG bytes | 10179244 | 10179288 |
| Inner SHA-256 | `337cc3d5ed361d6ce25f365ef169f324a6da839ae7ed55c77ee529b6a2f8c759` | `339df781523672a97d5fb101743fdcaf80c3ff18eb42d160f2cba02b204d8b72` |

For each head, a fresh download passed the published installer's exact-source selection, ZIP integrity, payload list, inner checksum and provenance checks. The checkout and Git tree were confirmed independently, and both disk-image trailers matched. The cloud verification ends before mounting or installing on a player’s Mac.

Candidate one-line installer, requiring authenticated GitHub CLI and Python 3 on macOS:

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/cb54af7ac03f90b660d493d6fd7f8551d1524e05/install-preview.sh | TIHULU_PREVIEW_REF=cb54af7ac03f90b660d493d6fd7f8551d1524e05 sh
```

Fallback:

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/f6434901b55e23795752db82725a470208d67b0c/install-preview.sh | TIHULU_PREVIEW_REF=f6434901b55e23795752db82725a470208d67b0c sh
```

Both exact heads passed the four-source patch regression in shared core and macOS. On #530 there were 1,556 Swift Testing and 133 XCTest cases in shared core, and 1,661 Swift Testing and 162 XCTest cases on macOS. The native window audit reported 48 scenarios and zero failures. These counts do not establish native panel usability with actual devices. Both local lexical matrices returned 9/10 at eight results. No physical input, audible tuning, player latency or thermal measurement was collected. The known Helper/fretless freeze remains on the existing local rehearsal queue. The earlier #519/#517 overnight receipt remains linked [here](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7363231334).
