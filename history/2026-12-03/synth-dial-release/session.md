# Global release retires synth dial captures

Parent: #521 `f3b5134f22708f13244b6e5d3c194374434b8ae4`. All six exact-head CI jobs passed. The native Node browser/layout runner passed 219/219, including the camera enumeration case that fails only in the adapted V8 harness. The CI Mac mounted and verified the preview's signature and DMG checksum; independent archive/installer selection verification was not performed this session.

## Defect and repair

`releaseMyControls` cleared held pedal owners and queued frames but did not clear `dialDrags`, unlike the scoped pedal release. A stale dial move or lift could alter a reactivated continuous lane, or prevent a new finger from taking control until the previous gesture ended. Clear the dial map when initiating the existing global release. Preserve current pedal levels, ACK handling, output ordering, safety deadlines, and explicit reactivation.

## Evidence

18 focused regressions (three continuous pedal lanes, pending versus acknowledged activation, stale move, stale lift, or fresh contact before stale lift). Parent 0/18; candidate 18/18. The regression checks the new activation mask and level, correct fresh drag, and final neutral ACK without closing. Entire shipped browser test script with added cases, executed through adapted V8 harness: parent 216/235, candidate 234/235, one shared camera enumeration scheduling discrepancy. Not the real Node runner. Product CI and retrieval CI must verify the exact new head. No physical device or DAW acceptance added; general 17/44, physical 0/12, UX 0/53 unchanged. Existing #519/#517 verified pins remain unchanged.

Run `node --test scripts/test-remote-browser.cjs scripts/test-remote-layout.cjs` from studio. Semantic/hybrid matrix NOT_RUN locally.
