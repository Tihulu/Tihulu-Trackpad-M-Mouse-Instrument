# CHIMERA listening rehearsal

A musician can now compare the Turkish and English speech and singing recordings, write down the words they heard, and reveal the source text afterwards. Both songs include the same small upward pitch step. One self-contained HTML page plays all four original WAVs through the normal speaker or headphone output and keeps the listener's notes on their device. The native trackpad and live Logic paths have their own acceptance checks. [Product instructions in Turkish and English](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/f86889d0a162116cd62b3df13323fdc74db41014/tihulu_logic_tools/instruments/voice/rehearsal/README.md) · [Draft #491](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/491)

## Reproduction and observations

The builder in `tihulu_logic_tools/instruments/voice/rehearsal/` reads the [H5 artifact](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46855933077/artifacts/15591102919) and its report. The generated page is 1,519,440 bytes. Its SHA-256 is `133858aa40de2f71a13b7268fb07453d66489a24794bcdf52e0154039d5af469`. The embedded four 48 kHz mono WAVs match their individual report checksums and the original artifact bytes. Six Python unit tests passed, including altered recordings, malformed input inventory and an unsupported audio format.

A headless Qt WebEngine browser parsed all four embedded WAVs and exercised playback, stopping a previously playing sample, language switching, transcript reveal, and downloading two test observations with their WAV identifiers and distinct source-text reveal states. The observed media durations were 2.831104 and 1.561042 seconds for the Turkish and English spoken phrases, and 3.700 seconds for both songs. With viewport widths set to 940, 375 and 320 CSS pixels, the cards used two columns on desktop and a single column on the two narrower screens, with no horizontal scrolling. These are browser and decoding results. Human hearing, pronunciation and physical vibration remain open.

All five changed paths in #491 were read back from `f86889d0a162116cd62b3df13323fdc74db41014` and matched the tested sources. Its base branch's product workflow triggers on Studio or installer paths, so the five Logic Tools changes scheduled no GitHub Actions run. The separate H5 engine revision passed its product, bilingual, and repository workflows. [Path filters](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/f86889d0a162116cd62b3df13323fdc74db41014/.github/workflows/nospeaker-studio.yml) · [H5 CI results](h5-bilingual-verification.md)

## Local and overall progress

| Scope | Completed | Complete | Remaining | Change from preceding comparable checkpoint |
|---|---:|---:|---:|---:|
| Conversation archive, bilingual synthesis, independent pitch measurement, final macOS record | 4/4 | 100% | 0/4 (0%) | +25 percentage points from 3/4 |
| Listening page, four verified source WAVs, listener-note and browser tests, draft and evidence delivery | 4/4 | 100% | 0/4 (0%) | +25 percentage points from 3/4 |
| Last audited overall product acceptance | 17/44 | 38.6% | 27/44 (61.4%) | 0 percentage points |

The next open observations are a listener's independent Turkish and English transcriptions and the sound and feel of the same fixtures through a physical Force Touch trackpad. Track-specific Logic routing and choir operation also remain open. The owner's ongoing Logic Tools implementation belongs under `tihulu_logic_tools/`; the conversation, decisions and evidence continue in this history directory. [Product acceptance ledger](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7337215671)
