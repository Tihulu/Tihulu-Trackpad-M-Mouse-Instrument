# R72 — live feedback build repair

R71 exact head 689744cc3da9d05f34b0bc6c448212337d2bb52b:
Shared core tests PASS; RAG PASS; macOS unit-test build FAIL
(job 141259694451, run 46235235582). Log reports SwiftUI expression
type-check timeout at ContentView.swift:1894:21. Mobile jobs skipped.
Keep failed candidate and logs; do not represent R71 as accepted.

R72 extracts LiveTouchContactMarker and LiveStringBendOverlay into typed
views and moves normalized signed bend geometry into a small Core value.
The visual projection clamps outer rows and X, rejects invalid rows and
nonfinite inputs, and honors Reduce Motion without changing the musical
state. Straight string suppression uses the same validation as the overlay.
Contact markers distinguish untriggered/active opacity and accessibility text.
Two portable regression methods cover direction, reduced motion and bounds.

No MIDI, haptic routing, click ownership or motor changes. UI/UX review:
no invisible straight string on invalid projection, clipped edge feedback,
separate active state. Musician: render from actual admitted bend snapshot,
no changed pitch delivery. First-time user: distinguish physical contact
from a triggered note. Native CI must pass before accepting the repair;
physical Mac, MPE/Both, real click and mobile/controller/camera remain open.
Do not merge or release before acceptance.
