# CHIMERA bilingual vocal rehearsal

On 2 December 2026 the pinned CHIMERA synthesizer produced all four reference WAVs. The offline TIHULU engine converted both spoken phrases and both songs into bounded haptic event plans. These measurements cover synthesis and analysis. Physical output and listener acceptance are open. [Product draft #485](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/485)

## What stopped the earlier rehearsal

The previous rehearsal built both programs and stopped on the first English speech clip. The runner captured the child process's error stream and omitted its diagnostic from the failure log. The clip has 24,976 samples and lasts 1.561 seconds. The rehearsal serializes it into 521,711 bytes of normalized PCM JSON. Both voice commands had inherited the 262,144-byte project archive limit. [Original failed run](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46823600306)

The two offline voice readers now allow up to 2 MiB of JSON and retain the five-second audio limit. Regression cases exercise 80,000 samples, 80,001 samples, an oversized file, and the original limit on a different CLI command. The rehearsal now preserves child diagnostics. The first corrected run produced all four WAVs. [Repair commit](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/c8bb4aaa54a2f63ea50dad389eda780ff866ca7c) · [First successful bilingual run](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46854973220)

## What the two languages produced

| Render | Duration | Prepared samples | Haptic events in the matching profile |
|---|---:|---:|---:|
| English speech | 1.561 s | 24,976 | 117 |
| Turkish speech | 2.831 s | 45,297 | 191 |
| English song | 3.700 s | 59,200 | 289 |
| Turkish song | 3.700 s | 59,200 | 282 |

Both scores use three pitches. The Singing Voice estimator produced a voiced estimate on all 45 measured hops for each note. The independent measurement used the original mono 48 kHz WAVs. The middle note is one step of 53 equal divisions of the octave above A3.

| Language | Score (Hz) | Singing Voice median (Hz) | Difference (cents) | Independent dry WAV (Hz) |
|---|---:|---:|---:|---:|
| English | 220.000 | 220.485 | +3.82 | 220.509 |
| English | 222.896 | 222.867 | −0.23 | 222.881 |
| English | 440.000 | 440.116 | +0.46 | 440.148 |
| Turkish | 220.000 | 220.438 | +3.44 | 220.511 |
| Turkish | 222.896 | 222.897 | +0.01 | 222.880 |
| Turkish | 440.000 | 440.072 | +0.28 | 440.134 |

The intended step is 22.64 cents. The dry recordings rose by 18.52 cents in English and 18.50 cents in Turkish. The TIHULU estimator measured 18.60 and 19.21 cents respectively. Both renders distinguish the notes. The dry rise falls about four cents short of the score in these fixtures.

For the independent check, remove the mean and apply a Hann window to 0.65–1.10 s, 1.65–2.10 s and 2.65–3.10 s of each dry song. Use a 131,072-point real FFT. Identify peaks between 70 and 5,000 Hz with height at least 5.5% and prominence at least 3.5% of the strongest spectral peak, separated by at least 45 Hz. The lowest candidate in each window had peaks at its second and third harmonics within 1%. A three-bin parabolic fit to log magnitude gives the dry frequency in the table.

## Regression coverage and replay

The workflow checks each of the six note medians against the score within 15 cents, with at least 23 of 45 voiced hops. It also checks the rise between the first two notes within half a 53-EDO step. This catches a single pitch midway between the two targets that could otherwise pass both individual tests. Four focused test cases cover the intended score, flattened tuning, an octave error, and sparse or missing voicing. The legacy speech estimator remains in the archived report for comparison. [Regression commit](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/1ccc9f47274b57384eed5a0ebd63add310fd2445)

| Revision | Vocal rehearsal | Product checks | Repository checks |
|---|---|---|---|
| H3/H4 `40d540e8` | — | [Passed](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46823590676) | [Passed](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46823590621) |
| Original H5 `dcb37d25` | [Failed](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46823600306) | [Passed](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46823600271) | [Passed](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46823600300) |
| PCM repair `c8bb4aaa` | [Passed](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46854973220) | [Passed](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46854973329) | [Passed](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46854973170) |
| Singing regression `1ccc9f47` | [Passed](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46855933077) | [Passed on retry](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46855932774/attempts/2) | [Passed](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46855932810) |

At 11:07 Berlin the final revision had passed the shared-core job, including the 1,502-test Swift Testing suite, 133 XCTest cases and the CLI smoke checks. Its hosted macOS job was queued. The preceding PCM repair passed the full product workflow, including macOS. The table links both exact runs.

The first hosted macOS job was abandoned before the build started. The gate recorded `CORE_RESULT=success` and `MAC_RESULT=abandoned`. Retrying the macOS job on the same commit passed unit tests, isolated native MIDI playback, the Studio build, the app bundle, and preview DMG packaging. The required product gate then passed. Both experimental mobile jobs were skipped. All three workflows passed on the singing regression revision. [First gate log](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46855932774/job/143381162757) · [Retried macOS build](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46855932774/job/143381964301) · [Required gate](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46855932774/job/143388750906)

The verified final ZIP contains 17 members. The 16 WAV, score and haptic-plan files match the first successful run byte for byte. The remaining file is the report with the new score checks. Its SHA-256 is `000c43cca940136f1e4ee643b202fffbc13431dae1cc34e76a2271b320809b5f`. The ZIP SHA-256 is `72a5bbdc17e387ae3da875701698a46f8f698512fe1ab6c14051f7da3c4c03e9`. The retained report includes both source revisions and the original WAV hashes. [Report](h5-bilingual-report.json) · [CI audio and event plans](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46855933077/artifacts/15591102919)

## Conversation and design record

The owner asked to continue the Logic Tools conversation and keep its design examples with the project. Both archived plans match their original Git blobs. The [gallery](ui-gallery.html#performance) now opens the pitch example at the values displayed in that conversation. A 24-cent tuning offset and 46-cent bend give a 70-cent center. Vibrato at ±12 cents gives 58–82 cents. The prior gallery revision remains available in Git. Offline JavaScript and DOM checks exercised the pitch example, the six Jam rows, one or two phone sticks, drum selection, package selection and the audio-mode control.

The owner also received a private Git archive containing the eight visible Turkish exchanges and 42 static copies of the rendered design panels, charts and tables. The public record holds the [technical conversation](conversation.md), [V1](logic-tools-v1.md), [V2](logic-tools-v2.md) and [six editable routing diagrams](diagrams.md).

## Open product acceptance

Actual Force Touch acoustics, Turkish and English intelligibility, live Logic capture isolation and latency, track-specific Haptic Send, haptic-only routing, and choir or shared-device Jam performance still require development or physical observation. The last published acceptance ledger recorded 17 of 44 product criteria. This offline rehearsal adds zero newly accepted product criteria. [Last audited ledger](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7337215671)
