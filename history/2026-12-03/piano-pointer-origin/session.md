# Browser piano capture origin

Parent: #520 `1db6c39ac476972cbbeb87598e6d2acb82aa58bb`. The isolated candidate scopes each pointer owner to the button that received pointerdown. A delayed release, cancellation, capture-loss or movement on a different earlier button cannot touch the new owner with a reused pointer ID. Captured strip gliding keeps its original owner while changing its mapped pitch. Current-contact cancellation still fails closed, and keyboard ownership is unchanged.

Focused differential replay: parent 0/19, candidate 19/19. Cases cover piano and note strips; note-to-note, sustain-to-note and note-to-sustain transitions; stale pointerup, pointercancel and lostpointercapture; stale movement. The candidate must emit the new held mask and release to zero only on its own lift.

The shipped browser script and existing test functions were executed through an adapted V8 harness (not Node's actual VM/test runner). Parent 197/198; candidate 216/217; the same pre-existing adapted-harness failure: unpaired browser local camera uses no microphone and hardware zoom. Native Node suite, product/retrieval CI, hardware/browser timing and physical acceptance remain unverified until separately recorded. No changes to #519/#517 delivery pins. Acceptance remains 17/44.

Reproduce with `node --test studio/scripts/test-remote-browser.cjs` from the repository root. Portable/native checks and separate retrieval workflow remain required. Semantic and hybrid matrix: NOT_RUN.
