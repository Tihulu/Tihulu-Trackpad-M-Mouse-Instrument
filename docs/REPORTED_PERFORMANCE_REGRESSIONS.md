# Reported performance regressions — acceptance ledger

Audit 25 November 2026; candidate base #161 c35bb0556c00cae8be943c5adf5d474f0a6c04be. User-reported symptoms are not closed merely because a unit test passes. Linux run 45588262542 executed 459 successful core tests before the English-source gate failed. Native/physical acceptance is separate.

| Reported symptom | Source / automated evidence | Required physical acceptance |
| --- | --- | --- |
| Global Capture shortcut matches but cursor is not captured (22 event-tap timeouts, eight matches) | #20/#22; current StudioController capture generation fence, 500 ms health check, fail-open, Capture Now, Escape. Static review only this round. | Arm with permissions, custom modifier orders, app switching, all modes, repeated timeouts, verify cursor release without stopping MIDI/haptics. |
| Logic audio/MIDI dropout when phone microphone / Continuity changes | #22 persistent CoreMIDI client, #139 CI 45524857930 success; current start/stop keeps endpoints across soft stop. No reproduction of audio route transition. | Real Logic session with sustained notes, microphone/Continuity route changes and fast playing; capture audio device state and MIDI monitor separately. |
| Helper sustain-only with external MIDI keyboard raises velocity/volume | Current handleMIDIHelperStates gate returns before expressive controls; existing helper gain release and no-effects tests passed in 459-test run. New combined production-policy regression authored. | Hold keyboard notes at fixed velocity/CC7/CC11; toggle helper sustain; inspect MIDI monitor for CC64 only and compare audible gain. |
| Magic Mouse Tap Toggle contact-size sensitivity and Trackpad click-pressure | #133 exact CI 45519664560 success; threshold invalid-value tests passed. | Tap below/above threshold, drag, lift, repeat; both Touch Instrument and Helper; Hold/Click behavior. |
| Touch/Helper independent sustain and changing effects | #148 exact CI 45531550444 success; same-channel owners, split-channel sustain and rearm tests passed. | Different channels, overlapping pedals, remap effects with pedal held, release one owner at a time. |
| Trackpad/Magic Mouse multi-touch and fretless | #137 CI 45522523555 success; explicit Standard/MPE distinction. | Both surfaces, simultaneous fingers, MPE independent bends and note-offs, haptic-only behavior. |
| Drum multitouch in Trackpad mode; melody starved by drums | #146 CI 45528950198 success; simultaneous drum/mixed melody core tests passed on #161. | Rapid multi-finger strikes and simultaneous melody; physical vibration/latency, six-tone limit. |
| Fast playing / missing short attacks | #139/#140/#144/#159; ordered inbox 10,000 edges, held-priority and attack buffer tests passed in #161 core run. | Physical rapid taps, chords, high-load DAW, measure note on/off and actual sound timing. |
| Lid sensor unavailable, Touch Bar/Magic Mouse/Lid cannot control pitch/wah while playing | #55, current exclusive live-performance guards remain; lid normalization test passed. | Real supported lid hardware, Touch Bar availability, each source note/helper mapping, simultaneous combinations. Cross-engine group routing still open. |
| Xbox pedals, XY, multiple controllers and haptic combinations | #157-160 exact CI success verified previously; three-source mixer and pedal ownership tests passed in #161 core run. | Four devices, disconnect/reconnect, scoped stop, both MIDI/haptic, Logic effects and sustain. |
| Phone/tablet touch, gyro, LAN, camera and party jam | Core tests for remote timeout, admission, orientation, drum/piano, ownership and stale events passed in #161. | Multiple physical devices, latency/loss, permissions and camera tracking; native companions and group ports remain open. |
| Turkish voice choices and responsive synthesis | #149-151, cancellation and bounds tests passed on #161. | Installed voices/models, male/female availability and physical speech quality; no unsupported voice promises. |

## Acceptance rules
- Log exact commit, test and hardware/DAW version. PASS for automated evidence is not physical PASS.
- Keep legacy bugs in this ledger until physical reproduction and verification; add a negative regression for new findings where feasible.
- Separate MIDI event delivery, audio-device changes, physical haptic output, UI preview, and input permissions.
- Do not install over stable, merge, or release. Do not change safety deadlines, physical polyphony, or CI checks merely to obtain green.
- New group routing/assistant: test fixed port identity on rename, cross-group CC ownership, note/Helper layer, MPE independent ports, no-send setup, cleanup debt and safe panic. Do not imply GarageBand parity.

## Air Drums numbered tips leave the pens (9 December 2026)

The owner reports that Air Drums is still poor after the `e85cb240` update and
specifically identifies numbered tips 1 and 2 detaching or moving elsewhere.
Keep this physical-camera acceptance issue open. Earlier idealized pixel and
browser tests did not cover the demonstrated failure cases below.

Reproductions against that baseline show a missing colored pen's number moving
to an unchanged same-ink shaft in the room after one to three frames, including
the previously saved color and shape modes. Another fixture shows a native
detail crop overriding an accurate measured colored endpoint and placing the
number up to about twelve sensor pixels down the barrel. Covering more of the
grip drops thin colored pens even when their free tips remain visible. A partial
shaft suggestion could also bypass the dotted overlay's normal travel bound.
The saved shape mode also discarded the continuously visible, calibrated second
pen when the first pen returned. Alternating room-wide exposure changes could
make an unchanged lookalike satisfy the marked/automatic arrival check.

Candidate changes retain established identities, require arrival evidence before
relocation, constrain conflicting colored crop refinements, allow a bounded
visible-tip measurement with a shorter grip, and bound partial-shaft overlays.
Calibrated resting pens are protected from automatic scene recovery; arrival
evidence subtracts the median whole-frame brightness change. A real canvas
camera regression checks decoded frames against the actual numbered-tip DOM in
both saved classic modes, including more than 400 ms of loss and both identities
after return. Both modes fail the original baseline and pass the candidate.
Negative regressions cover unchanged room objects, complete removal, covered
tips, stale observations and unintended strikes; positive cases cover the real
pen returning during continued flicker, holding still, moving between drums and
existing rapid rolls. Publication can update the Air Drums dependency graph
independently, retaining the already-published Hand Studio MIDI-panel graph and
recording both immutable source revisions in the camera manifest.
These are controlled pixel/browser observations. Real pens, lighting, camera
exposure, grip changes and the actual user's saved setup still require a replay
on the user's device before the reported symptom can be closed.

## Mac touch backlog and multiple helpers

The R109 rehearsal recorded two touch stops. A Time Profiler take included a
772 ms main-thread hang and six microhangs. The older alert combined queue
overflow, expired receipt and loss of admission during dispatch. The trace
did not identify which branch fired in either screenshot. The 64-snapshot
queue and 150 ms deadline can trip with one device. Shared MIDI assignments
can affect which values a receiver gets; they are not an input to those tests.

The Mac draft discards accumulated display-only frames at the first live
Start. Starting a second consumer preserves the original consumer's queue
and release edges. The incoming-note meter samples the native note ledger
only while visible. A fault names the stopped sessions, keeps its reason
in Diagnostics and leaves other controls accessible. Real stalls still
stop affected sessions and require explicit restart.

In Play Setup, Shared device routing shows devices assigned to the same
destination in a Builder patch. Notes and pedals release after the last
owner. For continuous controls, the first active route by priority and
mapping ID wins and releasing it restores the next owner. Independent
group ports remain separate. A DAW track listening to multiple ports can
combine them again. Compare one physical source with the combined setup
at the same tempo and destination, capture the receiver on each port, and
record the exact dispatch reason if a stop recurs.

Choose **Play Setup → Instrument Groups → Add a helper to this instrument**
to add one controller to an existing channel and group port. The menu can add
expression from Trackpad or phone, sustain from Magic Mouse or Xbox player 1,
filter from tablet or a compatible lid sensor, and modulation from Touch Bar.
Save the layout before explicitly starting the group. The Mac still needs
the selected devices, and mobile group playback needs its enabled transport
and pairing. Choosing the menu item alone publishes no MIDI and opens no device.

## Current World, Helper and window acceptance (2 December 2026)

The owner reports pitch drift on a held low note while changing other notes, physical keyboard wheels and Helper controls lost when selecting a dedicated World input in Logic, repeated GUI corruption/apparent crashes, and multi-finger Fretless sound distortion. Keep these runtime failures open. The dedicated Logic receiver carries member tuning metadata independently from master performance controls. The standard keyboard path now passes a bounded set of named physical CCs and wheel, with scoped stop debt. The native MPE legacy route does not forward master performance controls. Hybrid Helper explicitly enables sharing and reports blocked routing; the helper panel no longer forces a fixed side-by-side width. Gamepad quick setup consolidates role, distinct controller binding, output selection and explicit Start. None of these changes proves that the underlying GUI hang, acoustic pitch drift or native sensor failure is resolved. Verify with a physical Mac, original installed revision, clean Logic project, both permission states, repeated Start/Stop, multiple contacts and two/four controllers; collect sample/diagnostic data if the GUI becomes unusable. No physical acceptance claimed.

### Follow-up: explicit controller recovery and frozen World Helper setup

The standard keyboard route must transmit an explicitly received first neutral control once; it is not evidence that the DAW already has a neutral value. Repeats are suppressed and successful neutrals add no stop debt. World Logic gain CC7/11 can be reset by an explicit full-scale physical knob event when no live owner controls that target; active Helper or Touch Bar intent must not be stolen. Failed sends retain the existing scoped cleanup obligation. While a World Helper is playing, its surface, mapping, routing and sustain settings are locked; Stop remains available. The legacy output audit is not offered for the dedicated World port. Gamepad Quick Setup no longer offers a local note output for a control-only patch. These are source changes and core regressions, not physical, acoustic or GUI-crash acceptance. Keep the existing timing gates, receiver route and all prior runtime failures open.

### Repeated window clipping report (2 December)

Owner screenshot after earlier layout changes shows sidebar rows and Helper content under the title bar, with the shared transport absent. Actual installed build and native window measurements are unknown. Candidate constrains the split view and each page to finite measured viewport, makes sidebar footer a separate sibling, keeps Stop/Panic first, uses bounded chord strip and adaptive capture controls, and adds a Studio menu Fit Window to Screen / Copy Window Diagnostics recovery path. No automatic window movement or performance start/stop. The screenshot proves a visible layout symptom, not crash or root cause; native validation must reproduce on original build, compare resized/fitted and restored windows, both densities, navigation, expanded controls, live Helper and separate display sizes, and retain the actual frame report. Gamepad hybrid mapping has new core regressions; physical device and DAW evidence remain open.

### World Gamepad ownership (Preview candidate)

Single-controller, explicitly armed World Logic routing is proposed on top of the verified GUI/Gamepad draft. It separates Builder drum notes from World master controls and uses a separate lowest-priority Gamepad owner and maximum pedal arbitration; no RPN, member-channel or arbitrary control passthrough. Every attached session is tied to the original keyboard generation; keyboard loss stops Builder rather than changing destinations. Cleanup failure may retire the original World keyboard through the existing fail-closed policy; unresolved debt must remain visible and be retried on that keyboard. Core projection and arbitration regressions authored; exact CI and physical Logic, Xbox, acoustic and GUI acceptance remain separate gates. Do not equate MIDI sink submissions with physical delivery, since arbitration may suppress wire messages.

### Native MPE + Helpers receiver (Preview candidate)

Explicit opt-in raw MPE master-control route, with independent local pedal ownership, prevents delegation of sustained member notes to an unverified receiver. Existing legacy MPE and Scripter routes remain separate. Do not silently change a running receiver or fall back on a later keyboard session. Three new core regressions cover independent member tuning/combined pedals, immutable receiver selection and legacy isolation, and failed final-pedal cleanup debt. Native UI/Logic/CHIMERA audition still required; direct receiver CC support remains independently gated.

### Repeated title-bar clipping after #475/#477 (2 December)

Owner's second screenshot shows Performance sidebar item and first shared transport row (including Stop/Panic) obscured by the title bar; sidebar footer is absent. The build identifier is not visible. The earlier finite SwiftUI viewport and clipping change did not prevent the symptom. This is a visible layout defect, not evidence of a MIDI or process crash. Replace automatic NavigationSplitView chrome with an explicit two-column shell in a stable AppKit child hosting controller. Compute its frame from the actual NSWindow.contentLayoutRect intersected with the parent bounds; no guessed title-bar inset or forced root window-sized frame. Keep the home item, density selector, and primary safety controls outside scrolling regions. Secondary transport options and chord panel are independently bounded and scrollable. Consistent Play Setup cards replace the mixed card/button grid. Diagnostics report actual native marker rectangles with inside/outside status.

Mandatory macOS CI now launches the actual debug inspection bundle (isolated defaults, hardware startup disabled), visits Performance, MIDI Helper, Play Setup and Drum Sequencer at three requested window sizes in Basic/Pro, both with an ordinary titled window and with full-size content beneath the title bar (48 scenarios), with capture controls expanded and chord strip on the Pro Helper page. Each scenario requires nonempty native host/home/density/transport/Stop/Panic/page markers inside the actual unobscured content rectangle, no header/page overlap, and at least 120 pt page viewport. The audit fails if no report is produced, keeps full evidence, and gates DMG packaging. It does not assert an acoustic result or physical fullscreen/multi-display acceptance. Native layout regression and the exact installed Mac build must be verified before closing the original report.

### Native window audit result and screen-aware successor (2 December)

Exact #483 initial run 46822168526 launched the real isolated debug app and executed 48 scenarios. Sixteen passed; 32 failed because the runner clamped 760/900-point requested heights to 645. All reported native marker-containment checks passed at the actual sizes; the required gate correctly failed and packaging was skipped. Do not mark the original larger dimensions exercised or erase that failure.

The successor keeps all 48 combinations, calculates three distinct actual frame sizes per title-bar style from measured NSScreen.visibleFrame and the native preferred frame sizes, and fails if the display cannot accommodate meaningfully distinct widths/heights. It records preferred dimensions not run and actual substitute sizes explicitly. It checks actual window frame dimensions within two points, screen containment, every required marker (including secondary transport), exact intersection of the native outer viewport and unobscured content rect, and non-overlap with actual native title-bar button frames. Full-size outer-viewport top-underlap sample count is separately reported; do not infer overlap reproduction from style flags alone. Three portable planning regressions cover full coverage, constrained screens and rejection of insufficient capacity. Existing native/physical acceptance gates remain separate. Larger unavailable screen sizes, physical full-screen/multi-display, input focus, modal sheets and real Stop/Panic performance require local Mac rehearsal.

## Scale Piano timbre confusion and catalogue coverage (9 December 2026)

The owner reports insufficient sound banks and instruments whose names do
not seem to match their sound. The browser audit found no existing option-ID
swap, but reproduced constant held-note sustain in modeled piano, Baglama,
Oud and other plucked sounds, plus an engine-level delayed Kanun load that
could create a stale voice after selecting another sound. The native Mac
player and Scale Piano plugin had a single fixed timbre rather than the
browser's named sound palette.

The candidate shares 50 stable sound IDs across ten banks, keeps tuning
separate, gives struck/plucked models continuing natural decay, and uses
noninteger partials for five mallet/bell sounds. Recorded Kanun retains the
actual 18 calibrated recordings and its attribution. Synthesized models are
identified explicitly. Old saved IDs remain valid. The browser now explains
that MIDI-only sound comes from the receiving instrument; local sound
selection sends no MIDI Program Change or Bank Select.

Actual browser PCM measurements exercise all 50 sounds, fractional tuning,
held decay/sustain, family spectra, fractional bell modes, dense chords and
sample/context cancellation. UI checks cover every named choice, bank
filter, legacy saved ID, TR/EN, mobile geometry and embedded Stage. Native
Core rendering, plugin DSP/state, actual Mac compilation and packaged Desktop
verification are separate evidence. See [the sound-bank contract and host
map](SCALE_PIANO_SOUND_BANKS.md). A passing renderer measurement does not prove
that every modeled instrument satisfies the musician's expected acoustic
character. Keep specific listening feedback, installed Mac/DAW audition and
physical latency acceptance open until observed.

### Follow-up expansion (10 December 2026)

The next candidate adds 46 modeled sounds, bringing the total to 96 across
14 banks. The Turkish bank grows from eight to sixteen choices. New tests
cover the expanded catalogue, including plucked and bowed Tanbur, the fast
Cura and longer Divan sazı, and the sustained reed and wind models. Browser
search, native bank menus and plugin filtering use stable sound IDs or
catalogue indices. Plugin automation keeps the first 50 choices at their old
normalized values. The expansion has a separate parameter. Mac builds,
real DAW recall and listening still require independent evidence.
