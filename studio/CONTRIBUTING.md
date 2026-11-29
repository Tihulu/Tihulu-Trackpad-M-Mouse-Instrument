# Contributing

TIHULU Instrument (NoSpeaker Studio) is an AGPL-3.0-only downstream project based on the MIT-licensed `os6/nospeaker` by Cody Collier. See [LICENSING.md](LICENSING.md). New contributions to downstream code are under AGPL-3.0-only unless explicitly agreed otherwise; submit only material you have authority to contribute.

## Rules

1. Keep all repository content and user-facing application text in English.
2. Preserve `LICENSE`, `LICENSE-MIT`, `LICENSING.md`, `NOTICE` and `ATTRIBUTION.md`.
3. Do not remove or obscure upstream credit.
4. Never raise the haptic motor level above the upstream normal maximum.
5. Keep **PANIC STOP** functional across every playback source.
6. Do not claim a Mac model or macOS version is supported without hardware evidence.
7. Treat `MultitouchSupport` as private, undocumented and breakable.
8. Prefer shared `NoSpeakerCore` transformations so Voice, MIDI, files and Speaker Mode use consistent safety behavior.

Run `./scripts/verify.sh` before opening a pull request.
