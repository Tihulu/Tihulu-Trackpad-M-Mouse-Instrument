# Licensing and upstream attribution

TIHULU Instrument is distributed as a combined downstream work under the GNU
Affero General Public License, version 3 only (SPDX: AGPL-3.0-only), except for
material subject to preserved upstream or third-party license terms. See
[LICENSE](LICENSE) for the complete AGPL text.

## Original nospeaker material (MIT)

The original nospeaker project by Cody Collier (os6) is available at
https://github.com/os6/nospeaker/tree/64c5fbf493fab0a79382c8e101de8d80083b0d5c
(v1.0 compatibility baseline). Its MIT copyright and permission notice is
preserved verbatim in [LICENSE-MIT](LICENSE-MIT).

At the time of this transition, the following repository-root files are byte-for-byte
identical to that upstream revision and remain MIT-licensed:

- `nospeaker.swift`
- `build.sh`
- `play.sh`
- `.gitignore`

Original upstream portions of modified files, documentation and derived
implementations retain their original MIT permissions and attribution.
The downstream additions are not attributed to or endorsed by the upstream
author. The MIT exception is not a blanket MIT license for new TIHULU code.

## Downstream work and earlier versions

TIHULU-owned downstream additions are licensed under AGPL-3.0-only in
revisions adopting this policy. Where independently licensed third-party
materials are present, their original terms and required notices remain
applicable. This policy does not assert ownership of third-party contributions
or override rights the project does not hold. Prior MIT grants for earlier
revisions remain intact; this transition is not retroactive.

Contributions to AGPL-covered downstream code are accepted under
AGPL-3.0-only unless explicitly agreed otherwise. Contributors must have
authority to submit their work and preserve applicable third-party notices.
No copyright assignment or alternative commercial license is established here.

## Song data exception

The bundled `kimseye-score.mjs` and `kimseye-arrangement.mjs` contain separately
licensed musical data and adaptations. They follow CC BY-NC-SA 4.0, including
its attribution, noncommercial and share-alike terms. See the
[song data attribution and license](Resources/gesture-player/SONG_DATA_LICENSE.md).
These data terms do not change the software licenses described above.

## Corresponding Source

The public source repository is https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument.
Distributors of covered binaries must provide Corresponding Source as required
by the AGPL, including applicable build and installation material. Match source
to the exact distributed revision; do not substitute the latest branch for a
different binary. Official release packaging is designed to accompany the DMG
with a matching source archive and checksums.

Modified network-interactive versions must offer their remote users access to
Corresponding Source under AGPL section 13. Before distributing or operating
such a version, verify that its remote UI exposes a prominent working source
offer for that version. A generic repository link is not proof of compliance.

Third-party runtimes, model files, plugins, media, SDKs and dependencies retain
their respective terms. The project license does not relicense them.
