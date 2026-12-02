# Combined physical CHIMERA session receipt

On 2 December 2026 the owner requested continued autonomous work inside `tihulu_logic_tools/`, with Turkish and English CHIMERA Haptic Voice prioritized. The previous listening page already played the four verified dry WAVs and exported one physical Studio observation per clip. Keeping four separate evidence files made one bilingual Force Touch pass harder to preserve as a session. [Listening draft #491](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/491)

Draft [#503](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/503) at `c725b0993295321b27050025851d5d7d6ab03907` keeps those individual receipts and adds one combined export. The footer reports the number of complete physical records out of four. **Download physical session / Fiziksel oturumu indir** includes only records that name an output, a Studio profile and at least one actual sound, vibration or Stop observation. An incomplete card is omitted. Each included record carries the clip identifier, exact WAV SHA-256, optional Studio build and both synthesis source revisions.

## Local verification

The generated self-contained page came from the verified H5 artifact. It is 1,581,188 bytes and has SHA-256 `63d9a9f18ffc27314edb4e935eb16f40fdb09fdac0cedcd22a76fcad04ad7a54`.

- Eight Python test methods passed. They cover the four embedded clips, the combined physical controls, matching plans, malformed source artifacts, archive member bounds, WAV checksums and format, cases and source revisions.
- Eight DOM checks executed the generated page. They covered initial disablement, the 2/4 count, combined filename and schema, source/WAV provenance, omission of one incomplete form and preservation of the single-clip receipt.
- All three committed source blobs matched the files used for the tests.
- The earlier #491 browser receipt still covers real media playback, one-sample-at-a-time behavior, transcript reveal, note download and desktop/375/320-pixel layouts. A usable local browser binary was unavailable for this new combined-control delta, so its interaction result is DOM evidence.

Local session-export batch 16/16 (100% complete, 0% remaining), +0 percentage points versus the preceding 8/8 physical-form batch. The formal Instrument ledger remains 17/44 (38.6% complete), leaving 27/44 (61.4%).

## Remaining evidence

No Turkish or English listener report, physical trackpad response, Logic route, audible tuning or Stop observation arrived in this run. This change only makes those observations easier to preserve together. It adds no product acceptance credit. The next physical owner can use the generated page, fill any tested subset of the four cards and return one `chimera-trackpad-session.json`; untested cards should remain blank.


## Source-bound session validator

Draft [#503](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/503) advanced to `3550cc521685f6a21ccf074a4ff734a124bad01d`. The rehearsal directory now includes `validate_session.py`. A returned `chimera-trackpad-session.json` is checked against the same H5 ZIP used to build the page before its contents are reviewed as evidence.

The validator reuses the builder's archive, case, WAV format, member-bound and source-revision checks. It then requires schema version 1 and the physical-session evidence type, matches both source revisions, permits one to four unique known clips, verifies every WAV SHA-256 and rejects unknown fields, duplicates, blank or oversized values, multiline device/profile identifiers and records without a sound, vibration or Stop observation. The input JSON is limited to 64 KiB. PASS establishes provenance and structure. It does not establish that the written observation is true or satisfy physical acceptance by itself.

Seven new validator test methods passed. The entire rehearsal suite passed 15/15. A normal CLI replay against the pinned H5 artifact accepted a one-clip synthetic structure and reported 1/4; a mutated WAV digest failed with the expected diagnostic. Those synthetic values were test input and are not an owner observation.

Local validator batch 9/9 (seven methods and two CLI outcomes), 100% complete and 0% remaining, +0 percentage points versus the preceding 16/16 session-export batch. Formal acceptance remains 17/44 (38.6%), leaving 27/44 (61.4%). The next physical dependency remains one returned session from actual Turkish/English listening and trackpad use.
