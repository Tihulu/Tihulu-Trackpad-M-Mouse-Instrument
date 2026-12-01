# Guided hardware acceptance for Tihulu Instrument

Use a named development candidate and an isolated DAW project. Budget about
25 minutes for the Mac, capture and basic DAW pass. Schedule additional devices
in the same session if present. Record an unavailable test as NOT RUN. Use
BLOCKED when a feature or prerequisite is absent, and FAIL only for an observed
mismatch. A visual rehearsal or synthetic callback provides its own evidence.

## Prepare once

1. Record the build SHA, Mac model identifier and macOS version. Add the DAW
   version and any participating device models. Keep serial numbers, IPs and
   private MIDI data out of shared notes.
2. In an isolated DAW project, set up a standard software instrument, an MPE
   receiver with the selected member bend range, and a GM drum kit if needed.
   Open a local MIDI monitor and begin at a modest audio and haptic level.
3. Keep mouse capture off at first. Locate Studio **Panic Stop** and confirm
   the recorded capture shortcut is known before enabling capture. On any
   stuck note, unexpected capture or output fault, stop the test and record
   whether scoped Stop or Panic recovered it.
4. Keep the evidence worksheet below. Record actual note/CC pairs and audible
   or tactile results separately. Warm-up and render timings belong in the
   matching test only. Any latency claim needs an explicit measurement method.

## Automated Preview preflight

Run the full `studio/scripts/verify.sh` suite from the candidate checkout.
Collect the exact product and retrieval CI runs. Check that the macOS job
executed every isolated fixture in `tools/test_native_fixture_inventory.py`.
Verify the matching downloaded DMG with `studio/scripts/verify-preview-dmg.sh`
using the published checksum and checkout SHA. The CI fixture suite uses
disposable runners for virtual MIDI playback and receiver measurements.

When a physical MIDI keyboard is already connected, use the native CLI
`midi endpoints --names` to select its musical input. A receive-only
`midi monitor NAME 10 --confirm` run can verify presence and monitor cleanup.
Record zero packets as an idle observation. Keep the played note, pedal,
device disconnect and physical Touch Bar cases together for a hardware pass.

For a focus test, record the app activation transition alongside MIDI
timestamps. Count a release only when the target was active with a held note
or pedal before the confirmed transition and the corresponding release was
received. Check the second source on both sides of the same transition.

The development host reports `Mac14,7`, the [13-inch M2 MacBook Pro](https://support.apple.com/en-us/108052).
Apple lists a [Touch Bar](https://support.apple.com/en-us/111869) for this model.
This establishes that the physical model is suitable. BAR still needs a human
button or ribbon action and observed output.

## Pass 1 · Mac and DAW

| ID | Physical action | Expected result and evidence |
| --- | --- | --- |
| UI-B | In Basic, choose Trackpad, a pitched surface and a standard MIDI route. Start and play one note. Create and recover an invalid split as in Mac acceptance Gate K. | First note heard; Start and recovery visible; note-on/off observed. Record setup steps and any unexplained silence. |
| UI-P | Repeat in Pro. Switch Basic/Pro while active, then stop explicitly. | Same draft, route and playing session across the switch; visible Stop; cleanup received. |
| TP | Play a single note, two overlapping fingers, and repeated short notes. Try Play on Touch then Contact Size at two thresholds with comparable motions. | Independent releases, counted pairs, controllable threshold. Record contact size and physical pressure observations separately. |
| CL | Try a physical trackpad click, tap-to-click, and another pointer click while a finger rests on the trackpad. For a source diagnostic, compare per-device edge counts. | Record attributable edges separately. Live Play on Click is BLOCKED on R78. Once enabled in an approved candidate, one note per qualified click, with exact release on button-up/lift, loss and ambiguity. |
| MM | Connect Magic Mouse, start its touch surface, exercise both orientations and lift, then disconnect while active. | Intended orientation and route; no stuck output; no replay on reconnect. Test Mouse click provenance separately. |
| GC | Arm Global Capture, focus another app, toggle capture and test pointer motion. Press Escape while captured. Repeat the failure/recovery checks in Mac acceptance Gates I/J where available. | Cursor freezes only while captured and Escape releases it. Record diagnostics before/after and distinguish independent MIDI from capture recovery. |
| LP | In Logic Pro, hold overlapping notes, use sustain, retrigger, then use MPE to bend one of two voices. If available, switch the Continuity audio input during the run. | Observe note-on/off, pedal and bend on expected channels; no stuck notes, channel drift, or unintended changes on the untouched voice. Record any OSStatus separately from audio symptoms. |
| GB | In GarageBand, discover the exported source with a standard software instrument. Play a short held and repeated-note pattern, then test only advertised controls. | Record what the target consumes. Mark unsupported MPE or routing separately from MIDI delivery. |
| LAT | Record a reference input edge and received MIDI event on a common clock, or record the physical input and audible onset together at a known frame rate. Keep each method in a separate row. | Report sample count, p50/p95, resolution and units, and missing/duplicate pairs. If no synchronized reference is available, record counts only. |
| HAP | With other haptic sessions stopped, audition trackpad notes, then Speaker mode with approved capture. Stop each separately. | Tactile and conventional speaker results recorded separately; output stops promptly and ordinary app audio is unaffected. |
| BAR | Use the physical Touch Bar in Studio. Trigger piano, quickly repeat the same key, hold a ribbon, toggle sustain, adjust a mapped CC, change profile, and switch focus. Try screen and native overlap, then Release Touch Bar Notes & Controls and Panic separately. | Native callbacks plus real finger action. For an unshared rapid repeat, observe on/off/on/off. Verify no stale note/control after release; independent Trackpad or Helper ownership survives scoped release; sustain label follows actual state. Test profile reorder and saved recall. |
| LID | Use read-only Probe first. If supported, choose a MIDI mapping and calibrate a comfortable open range. Move slowly, test inversion and stop. | Reading and CC move monotonically through the selected range and neutral is settled. Avoid near-closed positions. Record unsupported, denied, simulator and real sensor states separately. |
| USB | Connect a USB MIDI keyboard or external pad device. Test two notes, repeat, pedal, selected route, then disconnect while held. | Distinguish monitoring an event from producing live routed output. No retained ownership on disconnect. |

### DW-303 receiver rehearsal

**R100 evidence.** The maintainer reported passing MIDI delivery and
scoped Stop on the Logic receiver and confirmed hearing the accent
difference and the upward slide near the end of the test phrase.
See the [R100 record](../../docs/PRODUCT_ACCEPTANCE.md#r100-logic--dw-303-receiver-rehearsal--2026-11-30)
for the exact scope and remaining cases.

The disposable CoreMIDI fixture for scoped Stop holds the same pitch and
channel on two isolated virtual sources. It checks that stopping and closing
bass playback clears its owned note while the sibling receiver gets its next
Note On and its own two Note Offs. Use the receiver trial below for the
actual Logic route and audible track isolation.

Use an isolated Logic software instrument track with the DW-303 Audio Unit,
Standard MIDI channel 1 and the DW-303 internal pattern stopped. Confirm
the starting accent setting and inspect MIDI independently of the audio.
The original test phrase uses 120 BPM and 960 ticks per beat.

| Start tick | Duration in ticks | MIDI note | Velocity |
| ---: | ---: | ---: | ---: |
| 0 | 120 | 36 | 99 |
| 240 | 120 | 36 | 100 |
| 480 | 600 | 36 | 110 |
| 840 | 480 | 43 | 92 |

Confirm eight ordered MIDI events, with note 43 starting before note 36
releases on the last pair. Audition both initial attacks, the accent
boundary and the transition in the overlap. Then repeat the test with
scoped Stop, Panic, loop wrap and route loss while an unrelated track
plays. Record Logic, plug-in and Preview versions, MIDI routing and audio
results separately. The disposable native receiver test covers the
packet order. Actual synthesizer behavior needs its own run.

### Generated Acid Bass · local acceptance

Use the exact Preview and record its commit plus the Mac, Logic and plug-in
versions. Use the dedicated Standard MIDI channel 1 track described above.
These checks use a newly generated take on **TIHULU Sequencer**. The R100
rehearsal evidence remains attached to its original phrase.

1. In Note Sequencer, open Bass & Solo Generator. In the regular generator
   choose Solo, select a non-default genre, and adjust the register and key.
   Enable Acid Bass and check that it opens with its own bass settings.
   In Pro, enable slide and change one generation setting. Turn the preset
   off and back on. Verify both sets of settings were retained independently.
2. Generate in Basic and check that the draft and output stay idle. In Pro,
   generate with slide disabled and then enabled. For the enabled take, select
   a seed and density with at least one Slide marker. Record the controls and
   seed. Switch Basic/Pro and edit a generation setting without regenerating.
   The frozen grid, accent and slide labels must remain stable. With VoiceOver
   and keyboard navigation, confirm the step number, note or rest, accent and
   outgoing slide announcements against the visible grid.
3. Play that frozen take into the dedicated Logic track. Capture note number,
   velocity, order and releases. Hear the accented attack and rising slide.
   Repeat with Loop enabled to check the last release and next onset, and
   stop during a held or overlapping pair while a sibling track plays.
   Verify releases on the owned route and continued sibling audio. Record
   the MIDI trace and listening observations separately.

## Pass 2 · Optional sensor and ensemble equipment

| ID | Physical action | Expected result and evidence |
| --- | --- | --- |
| PAD | Pair an Xbox or supported controller. Test stick XY, assigned notes and pedal, then disconnect it while another source holds a note. | Expected axis, scoped cleanup, other source keeps playing. Record reported controller profile. |
| CAM | Authorize camera intentionally. Test a supported hand/source control, turn away or leave frame, then reacquire. | Status reflects tracking loss; safe release; reacquisition requires fresh consent/gesture where applicable. |
| DEP | Test XYZ and D-Beam gestures on the available platform. Record device and selected camera. If the platform exposes LiDAR, test its capability separately and compare near/far gestures. | Estimated and measured depth are labeled accurately; invalid/occluded samples release or neutralize the mapped output. |
| MOT | On a supported phone or tablet, calibrate and move gyro/accelerometer from neutral, then stop and rotate the device. | Correct direction, no uncontrolled jumps, reported neutral on stop. Record the actual sensor path. |
| MOB | Connect iPhone, iPad and Android separately over their supported host transport. Exercise reconnect and held-note mode changes. | Record browser vs native, OS, transport, capabilities and exact cleanup by device. Capture screen permission only if that feature needs it. |
| JAM | Connect at least two physical clients with distinct instrument/helper roles. Mix with a Mac input, change roles and disconnect one client during a held note. | Only departed ownership clears; other participants continue. Record participants and tested preset separately from simulator runs. |

## Evidence worksheet

Copy each test ID once per device and output path. Keep the working sheet local
until reviewed. Provide one record per evidence layer where needed.

```text
Candidate SHA:
Host / macOS / DAW version:
Case / device / route:
Evidence layer (UI / wire / audio / haptic / observed hardware):
Result (PASS / FAIL / NOT RUN / BLOCKED):
Observed values or event counts:
Timing method, samples, resolution, p50/p95 (if measured):
Cleanup action and result:
Follow-up:
```

Current candidate coverage is tracked independently. A model/descriptor
check or application screenshot can be attached as setup evidence.

| Hardware or receiver | Cases | Current physical result |
| --- | --- | --- |
| Trackpad contact, pressure, release and haptics | TP, HAP | NOT RUN |
| Trackpad click attribution and live Play on Click | CL | Attribution NOT RUN; live mode BLOCKED |
| Magic Mouse | MM, CL | NOT RUN |
| Capture and Escape/Panic | GC | NOT RUN |
| Logic Pro and CoreMIDI/MPE | LP, LAT | NOT RUN |
| GarageBand | GB | NOT RUN |
| Physical Touch Bar | BAR | Model support confirmed; performance NOT RUN |
| Lid sensor | LID | NOT RUN |
| USB MIDI keyboard and external controllers | USB | NOT RUN |
| Xbox and other gamepads | PAD | NOT RUN |
| Camera and measured depth (LiDAR) | CAM, DEP | NOT RUN for either capability |
| Gyro/accelerometer | MOT | NOT RUN |
| iPhone, iPad and Android | MOB | NOT RUN for each platform |
| Simultaneous inputs and Party Jam | JAM | NOT RUN |
| Basic and Pro first sound | UI-B, UI-P | Screen recovery inspected; first sound NOT RUN in either mode |

For repeatability, reuse Studio Diagnostics' **Copy Report** for Global Capture.
Use `tihulu-mac-instrument-native preflight` and `pointer descriptors` as setup
evidence. Collect two pointer inventories with the test mouse absent and
connected. Report only the anonymous descriptor change. A later instrumented
session still needs actual physical click edges. The app inspection
bundle can verify layout before this pass, without claiming any physical gate.

From a clean SwiftPM checkout on macOS, build the debug Studio product and
prepare a temporary UI inspection bundle with an isolated preference domain:

```sh
cd studio
swift build --product NoSpeakerStudio
debug_bin=$(swift build --show-bin-path)
sh scripts/make-ui-inspection-bundle.sh "$debug_bin/NoSpeakerStudio"
```

Open the printed bundle for navigation, layout and accessibility checks. It
launches the real SwiftUI UI with startup engine and native bar setup disabled.
Use the normal candidate for physical acceptance. The script rejects binaries
without the debug inspection marker and verifies the copied bundle signature.

## Play Setup · first sound and responsiveness

Run the same walkthrough in Basic and Pro on the exact Preview. Record build,
macOS version, input model, output, and receiver settings. Keep separate
columns for screen behavior, MIDI trace, heard audio, and observed touch or
haptic feedback. Give each unexercised result a reason.

| Walkthrough | Expected observation |
| --- | --- |
| One-phone Air Drums | Open Play Setup from Performance, prepare the motion snare, follow the jump to Web Remote, pair one phone, enable its motion input and explicitly select a MIDI drum receiver. Confirm channel 10 note 38, release and sound. Test monitor-only separately with MIDI off. |
| Xbox assignments | Prepare the Xbox melody, verify the jump to binding and the unbound status, then pair and bind one neutral controller. Check A/B/X/Y, left X bend, right Y filter, and RT sustain at the receiving instrument. Disconnect while held and verify scoped release. |
| Trackpad MIDI pad grid | Select Force Touch Trackpad, Drums and MIDI Instrument. Start explicitly. Strike separate pads, repeat a pad, hold two contacts, and stop with a held note. Observe the selected pad and channel 10 MIDI independently of audible output. Repeat with Trackpad Haptic for the DAW-free path. |
| USB MIDI keyboard | On a draft with live keyboard input, open Play Setup in Basic and Pro. Select the physical input, C major and its channel. Receive only **Tihulu Keyboard Scale Out** on the instrument track. Select **Free**, release all keys and the pedal, confirm release and choose **Start keyboard**. Record C4 and C♯4 attacks and releases at their original pitches. Stop, select **Highlight scale** and repeat. Stop, select **Scale lock** with workspace unlocks off, confirm release and start. Verify C4 passes and C♯4 produces no event. Hold E4 with sustain down through navigation to Performance. Stop the keyboard while a second instrument plays and check E4 off, pedal up and the second instrument's eventual release. Repeat with a held-key disconnect. Record heard sound separately. On an older offline-only build, record the guide result and its build. |
| First-time and accessible use | Reach each route in both densities. Use keyboard navigation and VoiceOver to check the jump destination, pairing/binding names, disabled or silent states, and Panic and scoped Stop. Verify that navigation alone does not arm or emit sound. |

For drafts offering manual keyboard unlocks, set a single C♯4 exception in the
scale workspace. Keep C♯5 locked. Verify strict mode first, then start a new
keyboard session with matching unlocks enabled. Check C♯4 on/off and C♯5
silence at the receiver. Change the workspace after Start and check that the
armed mapping holds until Stop. Record the input model and the MIDI note numbers
(61 and 73), since DAWs can use different octave labels.

Before each pass reset **Diagnostics → Touch performance**. Record one
idle-navigation pass, one live pass with local output and one Logic MIDI
pass using the same repeated gestures. Save the copied queue and processing
mean/max, delays at or above 10 ms, stale/reordered count and backlog recovery
count. For a freeze, record the action, time, whether only the UI stopped or
the output stopped, and sample the app with Time Profiler when available.
Include the Logic buffer and sample rate when capturing MIDI or audible
timing. UI callback timing measures neither MIDI arrival nor audio latency.
