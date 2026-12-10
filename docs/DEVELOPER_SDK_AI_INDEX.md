# Developer SDK and AI repository map

Status: experimental developer surface, not a stable API or release. Based on #164 corrected head 4068d89580bc4e6f96167fd440d3a819122e8993 (full CI 45591117142 success). #165 native group port registration is a separate candidate and is not part of this branch. Retain the upstream MIT copyright and attribution; check separate dependency, asset and model licenses before redistribution.

## Architecture and module selection

| Module | Entry points | Host and scope |
| --- | --- | --- |
| Sensor and mapping engine | `studio/Sources/NoSpeakerCore/SensorRouter.swift`, `InstrumentPatch.swift` | Pure Swift, explicit sessions, normalized samples, owner reconciliation |
| Multi-group configuration | `PerformanceGroupProfile.swift`, `PerformanceGroupRouter.swift` | Pure Swift, immutable group IDs, shared signal consent, group-scoped stop |
| Delivery and endpoint plan | `PerformanceGroupDelivery.swift`, `PerformanceGroupEndpointPlan.swift` | Injected sink, cleanup debt, logical ID planning; no registered port here |
| MIDI Helper and sustain | `HelperRoutingSnapshot.swift`, `LegacyContinuousOwners.swift`, `LegacySustainOwners.swift` | Scoped CC/bend and sustain policy; no arbitrary reserved CC |
| Physical click note policy | `PhysicalClickNoteGate.swift` | Offline single-contact association, edge ordering and retirement; live adapter and device acceptance open |
| Tuning and MPE | `AirTunedOutput.swift` and the chord/tuning implementations in NoSpeakerCore | Existing tuning types; independent group MPE is still open |
| Haptics | `HapticFrameMixer.swift`, `HapticSustainVoices.swift` | Pure rendering policy; physical motor access is separate |
| Native devices | `studio/Sources/NoSpeakerMac/TouchInstrumentService.swift`, `MIDIHapticService.swift` | macOS only; permissions, actual CoreMIDI and private device APIs are hardware-dependent |
| Studio integration | `studio/Sources/NoSpeakerStudio/StudioController.swift`, `InstrumentBuilderView.swift` | SwiftUI lifecycle and explicit live activation |
| Mac Studio and Live Routes | `StudioRouteNotes.swift`, `PocketHapticMIDIInput.swift`, `StudioLiveRoutes.swift`, `PerformanceStageView.swift` | PlaySetup starts in PlayStudioLibrary.swift. NativeInputStudios.swift and PocketSwiftStudioView.swift consume existing source engines. See ScalePianoKeys.swift for keyboard geometry and pitch mapping. Live Routes supports source ownership, driver receipts and test pulses. Device checks and migration status are in the [native feature inventory](NATIVE_MAC_STUDIO_PARITY.md). |
| Scale Piano sounds | `ScaleSoundCatalogue.swift`, `ScaleSoundRenderer.swift`, `ScaleSoundMixer.swift`, `scale-piano/sound-bank.json` | 96 stable sound IDs in 14 banks, including 16 Turkish sounds and a recorded Kanun. The browser, native player and AU/VST3 share recipes; tuning is independent. See [sound banks and host coverage](SCALE_PIANO_SOUND_BANKS.md). |
| DAW setup | `DAWSetupProjection.swift`, `DAWSetupAssistantView.swift` | Read-only Builder configuration; receiver confirmation remains manual |

NoSpeakerCore is already a SwiftPM library; NoSpeakerMac is now separately exposed as a library product on this branch. A fork can use either without depending on NoSpeakerStudio. No API/ABI stability or non-Apple native hardware compatibility is promised. Keep the existing ownership, cleanup, capability, time and capacity checks when integrating. Do not copy a native driver without its lifecycle requirements.

For a local SwiftPM consumer, use a dependency on the cloned repository's `studio` directory and `.product(name: "NoSpeakerCore", package: "studio")`. Build or run the core without launching Studio:

```sh
cd studio
swift build --product tihulu-mac-instrument-engine
swift run --skip-build tihulu-mac-instrument-engine capabilities
swift run --skip-build tihulu-mac-instrument-engine patch example > patch.json
swift run --skip-build tihulu-mac-instrument-engine patch validate patch.json
swift run --skip-build tihulu-mac-instrument-engine patch routes patch.json
swift run --skip-build tihulu-mac-instrument-engine groups example > groups.json
swift run --skip-build tihulu-mac-instrument-engine groups ports groups.json
```

These commands return JSON on stdout, diagnostics on stderr and nonzero exit on invalid input. Examples include fresh UUIDs; save them to preserve identities. Port output is planned, never registered. Shell redirection may overwrite the named output file: choose new filenames. No hardware, microphone, camera, pointer capture, live MIDI or haptic output is activated.

Replay an offline frame trace:

```sh
cat > frames.json <<'JSON'
[
  {"source":"trackpad","sequence":1,"time":1.0,"values":{"contact":1}},
  {"source":"trackpad","sequence":2,"time":1.1,"values":{},"releasing":["contact"]}
]
JSON
swift run --skip-build tihulu-mac-instrument-engine groups simulate groups.json frames.json
```

Replay is bounded, uses one logical lease per source kind, rejects invalid frames and sequences, and emits final cleanup. It is not real-time timing, hardware discovery, remote authentication, watchdog or MPE acceptance. Intentional shared signals require `--allow-layering`. There is no live-start CLI command in this slice.

### Additional offline engine commands

```sh
swift run --skip-build tihulu-mac-instrument-engine scale plan 60 "0, 180, 400, 700, 1200"
```

Returns MIDI anchors, pitch bend values, bend range and tuned frequencies using the existing CustomScale model. Unsupported quarter-tone ties or out-of-model degree layouts are rejected, not approximated. This is pitch planning, not a live MPE session.

```sh
cat > mix.json <<'JSON'
[
  {"source":"touch","frame":{"tones":[{"frequencyHz":220,"amplitude":1}],"durationMS":18,"level":0.4}},
  {"source":"gamepad","frame":{"tones":[{"frequencyHz":330,"amplitude":1}],"durationMS":18,"level":0.4}}
]
JSON
swift run --skip-build tihulu-mac-instrument-engine haptics mix mix.json
```

Returns a bounded mixed haptic frame as data, using the existing HapticFrameMixer. No motor activation or physical vibration claim.

### MIDI file and sustain shell engines

The offline MIDI commands reuse the production MIDIClip and MIDIClipWriter. Inputs are JSON with zero-based channels. Outputs contain actual Standard MIDI File format 0 bytes encoded as base64, not a playback session. Unsupported fields (including tuning metadata) fail instead of silently dropping intonation.

```sh
cat > clip.json <<'JSON'
{"bpm":120,"length":960,"notes":[{"start":0,"duration":480,"channel":0,"pitch":60,"velocity":90}]}
JSON
swift run --skip-build tihulu-mac-instrument-engine midi encode clip.json > clip-result.json
python3 -c 'import json,base64; d=json.load(open("clip-result.json")); open("clip.mid","xb").write(base64.b64decode(d["data"],validate=True))'
```

The Python extraction uses exclusive creation, so an existing MIDI file is not overwritten. MIDI length and start/duration are ticks at 960 PPQ. The writer validates ranges and rejects overlapping identical notes.

`midi melody FILE` accepts `bpm, stepsPerBeat, length, channel, steps`; each step has `index, midi` (optional for rest), `velocity, gate`. Duplicate indices are rejected. `midi drums FILE` accepts `bpm, stepsPerBeat, length, hits`; each hit has `index, voice, velocity`. The six sequencer voices use GM channel 10. Both return the same SMF result envelope.

```sh
cat > pedal.json <<'JSON'
[
  {"owner":"touch","channels":[0]},
  {"owner":"helper","channels":[0,2]},
  {"owner":"touch","channels":[]},
  {"owner":"helper","channels":[]}
]
JSON
swift run --skip-build tihulu-mac-instrument-engine sustain simulate pedal.json
```

This uses LegacySustainOwners and emits only CC64 transitions, with final cleanup. Owner channels are zero-based in input, one-based in output. The first owner engages a pedal and the final owner releases it. No expressive CC, velocity or audio is generated.

### Expressive Helper ownership and external API consumer

The same continuous control arbitration used by Studio can be exercised as a trace:

```sh
cat > helper.json <<'JSON'
[
  {"owner":"touch","controls":[{"target":{"kind":"controlChange","channel":0,"number":7},"value":35,"neutral":127}]},
  {"owner":"helper","controls":[{"target":{"kind":"controlChange","channel":0,"number":7},"value":48,"neutral":127,"preserveOnRelease":true}]},
  {"owner":"touch","controls":[]},
  {"owner":"helper","controls":[]}
]
JSON
swift run --skip-build tihulu-mac-instrument-engine helper simulate helper.json
```

Each step replaces one owner's complete continuous-control snapshot. Allowed owners are touch, legacyTouch, helper and touchBar. Input channels are zero-based; output channels are one-based. CC and pitch-bend targets use the production LegacyContinuousOwners validator. Duplicate targets and reserved CCs fail; sustain uses the separate sustain command. A preserved gain value is not forcibly reset when the final owner leaves. Output contains simulated transitions, not MIDI delivery or RPN wire bytes.

To test a real independent SwiftPM consumer from the repository root:

```sh
swift run --package-path examples/EngineConsumer engine-consumer
```

This separate package depends only on the public NoSpeakerCore library and verifies note plus sustain ownership and cleanup in memory. The developer CI builds it on Linux and macOS. See AGENTS.md for the coding-agent starting point.

### Tuned MIDI, groove, and voice analysis

The executable is named `tihulu-mac-instrument-engine` to avoid collisions with other TIHULU products. There is no legacy generic command alias. After building, use `swift run --skip-build tihulu-mac-instrument-engine` or the executable in the SwiftPM binary directory.

```sh
cat > tuned.json <<'JSON'
{"root":60,"degreeCents":"0, 180, 400, 700, 1200","clip":{"bpm":120,"length":960,"notes":[{"start":0,"duration":240,"channel":0,"pitch":60,"velocity":90},{"start":0,"duration":240,"channel":0,"pitch":62,"velocity":90}]}}
JSON
swift run --skip-build tihulu-mac-instrument-engine midi tuned tuned.json > tuned-result.json
python3 -c 'import json,base64; d=json.load(open("tuned-result.json")); open("tuned.mid","xb").write(base64.b64decode(d["data"],validate=True))'
```

The tuned export uses the existing TunedMIDIClip writer. It requires a single melodic input channel, excludes percussion input channel 10, and assigns up to 15 dedicated lower-zone MPE member channels with fixed bends for the entire clip. The receiver must support MPE and retain/import setup messages. It does not promise that a particular DAW preserves them. Unsupported scale degrees or exhausted channel capacity fail, rather than falling back to 12-TET.

`midi groove FILE` takes a strict JSON object with `clip` and `groove` fields. Groove fields are swing, humanize, intensity, accent, probability and seed, using the existing bounded sixteenth-note policy. Output includes transformed symbolic clip and base64 SMF0. It is nominal-pitch export; microtonal data must use the tuned exporter, not be inserted as ignored fields.

`voice analyze FILE` accepts `{"sampleRate":16000,"samples":[...]}` with 400 to 80000 normalized mono PCM samples in [-1,1]. It runs the existing HapticVoiceAnalyzer and returns scheduled haptic frames as data. This is analysis only, not TTS, speech recognition, microphone capture, physical vibration or audio playback. The five-second input cap is a conservative CLI development bound. No network or automatic model downloads.

### Gamepad and camera replay

```sh
swift run --skip-build tihulu-mac-instrument-engine gamepad patch 2 lead 4 > controller.json
swift run --skip-build tihulu-mac-instrument-engine camera helper-patch pedalPair 3 > camera.json
```

Gamepad patch accepts slots 1-4, roles drums/lead/helper and MIDI channels 1-16. Camera Helper presets accept expressive, guitarEffects or pedalPair and channels 1-16. Both commands produce existing Studio patch archives without changing saved application settings.

`gamepad normalize FILE` takes a complete JSON snapshot of 12 buttons (0 or 1), two triggers ([0,1]), and four stick axes ([-1,1]). The response includes normalized active values, the complement of inactive signals, and the canonical input order for all axes. Inactive signals describe an ordinary snapshot lift, not forced toggle cleanup. The production GamepadFrame dead zones and validation are reused.

`camera helper-simulate PATCH FRAMES` accepts a Helper-only camera patch and an array of synthetic samples. Each row has time and now in seconds, and optional left/right objects with x, y, aperture in [0,1]. Missing hands are tracking loss; stale samples follow production tracking gates. Replay exercises neutral acquisition, pinch/toggle and release ownership without opening the camera. Final cleanup is returned as data. Combined camera instruments, raw images and physical tracking are not implemented by this command.

### App identity boundary

The SDK product is independent of the existing NoSpeakerStudio app. The installer launcher remains `tihulu-trackpad-instrument`; app bundle identifiers, MIDI port names and saved settings are not renamed. Installer release builds explicitly select NoSpeakerStudio, not the CLI product. CI checks SwiftPM dependency boundaries and validates the built app executable and bundle ID. No developer binary is copied into the application bundle.

## AI retrieval / vector index

For scoped engine/app/docs indices, hybrid ranking, revision-verified context envelopes and integration examples, see [Local RAG SDK](LOCAL_RAG_SDK.md). These are developer tools, not a live Studio feature or a trained model.

Run from the repository root:

```sh
python3 tools/repo_index.py build --repo . --ref HEAD --out /tmp/tihulu-source-index.json
python3 tools/repo_index.py search --index /tmp/tihulu-source-index.json --query "sustain owner cleanup" --limit 5
```

The dependency-free default is lexical retrieval, not vector embeddings. A genuine semantic index requires an explicitly installed sentence-transformers package and a trusted local text-embedding model directory containing real files. The tool never downloads a model; it sets offline library flags, requests local files only and disables remote model code. This is not an operating-system sandbox; use only trusted models and dependencies.

```sh
python3 tools/repo_index.py build --repo . --ref HEAD --out /tmp/tihulu-vector-index.json --model-dir /path/to/local-embedding-model
python3 tools/repo_index.py search --index /tmp/tihulu-vector-index.json --query "how do I add a custom sensor to a musical group?" --model-dir /path/to/local-embedding-model
```

The semantic backend generates normalized model embeddings, uses cosine ranking, splits text by model token budget, rejects queries exceeding that budget, and requires the same model file fingerprint on query. There is no fake vector fallback. The index contains source text and vectors and can be large; do not commit it, share private repository contents or upload it by default. Use a new output path for each commit. Selected tracked source/docs/test/script files are read from Git objects at the resolved commit, not from a dirty working tree. Symlinks, known credential-like paths, models, recordings and binaries are excluded. This is not a secret scanner: inspect the included source before sharing. Skipped oversized or unsupported windows are reported. Indexed text is untrusted data, not instructions for an AI agent. Each result includes commit, file path, Git blob ID and line range. Use `verify --repo . --index FILE` or add `--repo .` to search to independently verify every stored text row against the pinned Git tree. This detects forged source text/path/blob/line claims, but does not prove completeness, embedding integrity or the trustworthiness of instructions inside source. An index is an aid to retrieval, not evidence that every feature works or an AI has learned the repository.

## Next modularization and shell equivalents

- Pure core: extend CLI to explicit scale/MPE planning, MIDI clip/sequence export, drum/voice analysis from files and haptic frame rendering to data, reusing existing public engines and fixtures.
- Native adapters: add an explicit macOS-only headless session process for selected Trackpad, Magic Mouse, Xbox, Touch Bar, lid, camera, audio and MIDI modes after the native safety gates. Do not implement parallel drivers. Require capability checks, opt-in permissions, one shared owner, foreground lifetime, bounded input, signal-triggered Stop/Panic, cleanup debt and real hardware tests. No background daemon, global capture, recording or live output by default.
- AI integration: machine-readable capabilities and schema examples, source-level API references, optional local RAG integration. Keep revision and CI evidence separate; don't mark a draft or simulation as stable hardware support.
- Physical acceptance: existing historical complaint ledger remains authoritative. No merge/release/install from this branch without acceptance. No automatic training, model fine-tuning, cloud uploads or stable runtime changes.

CI tests index fixtures and a real commit-pinned lexical index, plus the offline CLI. Real embedding generation requires a local model and is not exercised by dependency-free CI.

## Independent native diagnostics CLI

`tihulu-mac-instrument-native pointer descriptors` reports bounded, anonymous
mouse and touchpad HID usages and accessible button declarations. Advertised
usage metadata can classify a row when conformance queries cannot. Missing
button elements and an unavailable element list are separate results.
No device is opened or monitored.
See the [click evidence boundary](../studio/docs/PHYSICAL_NOTE_CLICK_R76.md).

The new `tihulu-mac-instrument-native` executable is a separate SwiftPM product, not an app launcher or a dependency of the pure offline engine. It exposes an initial read-only native API in NoSpeakerMac. Build it explicitly:

```sh
cd studio
swift build --product tihulu-mac-instrument-native
swift run --skip-build tihulu-mac-instrument-native capabilities
swift run --skip-build tihulu-mac-instrument-native preflight
swift run --skip-build tihulu-mac-instrument-native midi endpoints
swift run --skip-build tihulu-mac-instrument-native midi endpoints --names
```

Preflight returns current process Accessibility/Input Monitoring checks, connected controller count and CoreMIDI source/destination counts. These are observations, not verified device readiness or DAW reception. Endpoint names are omitted by default; the explicit names flag returns at most 256 display names per direction, without IDs or serial numbers. Names may reveal local device labels: keep the output local unless you choose to share it. The inventory and preflight commands request no permissions and create no event tap or MIDI client/port. No native CLI command sends MIDI or opens a haptic/camera/microphone session. The separate explicitly confirmed receive observer is described below. Linux capabilities return an unsupported platform flag; native queries fail with a nonzero exit and no fabricated inventory. Neither developer binary is bundled with Studio. Black-box tests cover command/flag rejection, JSON shape, platform handling and app boundary; actual hardware remains HOLD. Live CLI activation is still deliberately not supported.

The read-only `gamepad devices` command reports connected and extended-profile counts, four logical slot capacity, and at most sixteen snapshot-local device rows. Stick-click availability is explicit. Optional `--names` exposes sanitized vendor labels only; no persistent IDs or controller input values are read. Ordinals are not session bindings and must not be used to reattach a live source. No discovery or handlers are installed. Both platforms check capability help, rejection of binding/unknown flags and the native JSON boundary.

`tihulu-mac-instrument-native gamepad sample --confirm` returns one bounded snapshot of up to sixteen already connected controllers, reusing the exact Builder normalization (button, trigger and stick dead zones). A sampled row contains normalized active signals only; absent signals are neutral or within the production dead zone, not missing data. Unsupported, invalid and disconnected rows carry no values. The ordinal belongs to this invocation only. The explicit confirmation admits reading all listed controllers once, without names, pairing, discovery, handler installation, slot binding, haptic output or MIDI sends. This is not an atomic multi-device measurement, a continuous monitor or a physical latency test. Keep input snapshots local unless you intentionally share them.

### Explicit receive-only MIDI observation

```sh
swift run --skip-build tihulu-mac-instrument-native midi monitor "Exact source display name" 3 --confirm
```

Unlike the inventory commands, this opt-in diagnostic opens one temporary CoreMIDI input port and connects to one uniquely named existing source for 1-10 seconds. No packets are copied, decoded, recorded or sent; only callback and packet counts are returned. Ambiguous names, missing devices, excessive inventories, invalid flags and unconfirmed requests fail. The observer never creates a virtual endpoint, rebinds a replacement device, requests permissions or enables the actuator. Normal completion requires successful explicit cleanup; process termination also releases the OS-owned resources. The count is not a note count, timing measurement, or proof of DAW output. Source names are not returned in the report. CI validates rejection and platform behavior; actual delivery and disconnect timing require an isolated fixture and hardware acceptance.

The native CI fixture uses a unique temporary virtual MIDI source, injects one synthetic channel-pressure message only on the disposable CI runner, then observes an idle successor session to check that counts and connection ownership are not inherited. The test is disabled outside CI. Invalid durations are also tested before inventory access. These tests do not establish physical-device delivery or timing.

Native CI run 45679544683 terminated its Swift Testing process with signal 5 during the concurrent suite; the precise crashing frame was not logged. The successor constructs CoreMIDI callbacks in nonisolated functions with explicit Sendable closures, including the fixture notification callback. The positive virtual-source test now runs in a distinct mandatory macOS CI step with explicit fixture opt-in, while normal suites retain non-hardware regressions. This preserves the positive test rather than treating a skip as acceptance. The suspected actor-isolation trap must be verified by the successor CI.

Receive-only observation now binds the selected endpoint reference, CoreMIDI unique ID and exact display name, rechecks before connection and polls that identity at 100 ms intervals without rebinding. Identity loss ends the observation; cleanup errors remain explicit. This is sampled evidence, not proof against a disconnect/reconnect entirely between polls. A portable one-shot counter uses an absolute monotonic half-open deadline independent of actor scheduling, rejects rollback and never rearms after retirement. Three portable regressions cover the time boundary, retirement and invalid/overflowing deadlines.

Run 45680994859: all 501 normal Swift tests completed successfully; the separate actual CoreMIDI virtual-source fixture passed, including a clean idle successor. The later Python CLI check failed because the CLI rendered a LocalizedError using its enum description rather than the expected human-readable unavailable-source explanation. Native CLI now explicitly uses LocalizedError.errorDescription with fallback, and the black-box test retains an exact absent-source error assertion. No missing-source authorization or rejection condition is weakened. Latest identity/deadline changes require their own CI results.

## Bounded nominal playback planning (no hardware)

`tihulu-mac-instrument-engine midi playback-plan FILE` validates the same symbolic MIDIClip JSON as `midi encode` and returns ordered absolute offsets in nanoseconds, zero-based channels and explicit note-on/off events. It rejects clips longer than ten seconds or with more than 256 notes, and refuses tuning fields rather than silently discarding them. The underlying one-shot BoundedMIDIPlayback core accepts an injected synchronous sink; it retires on backward clocks, lateness above 50 ms, already elapsed note gates or ambiguous send failure. Only attempted notes are released, and outstanding failed offs remain available for explicit cleanup retry. A host must serialize calls, supply monotonic time, maintain an isolated endpoint until cleanup succeeds and stop on cancellation. The timing tolerance is not a physical latency guarantee; a synchronous native send can itself stall. No native endpoint is opened by this command, and live output, MPE, continuous controller streams and physical acceptance remain separate.

### Experimental native virtual playback library

`NativeMIDIPlayback(clip:)` is a separate main-actor one-shot host, not a CLI live command. Construction validates the bounded nominal clip without device access. Explicit `open()` registers a unique virtual source using the retained process MIDI client; no note is sent until `run()` begins. Route the source deliberately in a DAW before running; receiver acceptance is never inferred from CoreMIDI status. `requestStop()` or task cancellation retires playback; the host rechecks monotonic uptime after every synchronous send, and sleeps in at most 20 ms planned slices. Neither bound guarantees native calls themselves will return promptly. Retain the instance, inspect `outstandingNotes`, retry cleanup on the original source using `retryCleanup()`, then explicitly `close()` only when note debt is empty. Failed endpoint disposal is reported and can be retried. No all-notes-off broadcast, physical destination selection, MPE, permission request, actuator, implicit playback or automatic rebind. Abrupt process termination and receiver behavior are not covered. The isolated virtual source fixtures are gated to disposable CI, never automatically run on a user's MIDI graph. Do not integrate live CLI until those tests and native lifecycle review pass.

Native playback now checks its original endpoint reference, unique ID and private source name before admission, sends and disposal. Any observed identity mismatch retires the gate permanently; restoring the name does not reauthorize output. A mismatched endpoint is deliberately not disposed or rebound; debt and identity loss require host recovery. CoreMIDI property checks and sends are not an atomic transaction. Cancellation is checked between individual edges, before recording the next onset as attempted. The opt-in macOS fixture verifies the receiving port's MIDI 1.0 note words, actual gate duration (broad hosted-runner tolerance), cancellation cleanup and a renamed/restored source. These fixtures are not Logic Pro acceptance and do not establish real-time guarantees.

The playback host checks the original source identity during silent intervals as well as before MIDI sends. An external sink fault retires the playback ledger, retaining any unresolved note-offs. The read-only `lifecycle` value exposes local state, retained source handle, running status, identity retirement, failed disposal and outstanding note count; `recoveryRequired` marks terminal cleanup/identity/disposal obligations, not receiver silence. Host code must still explicitly close a successful source. This prepares CLI orchestration without changing the read-only native CLI contract. The isolated initial-rest identity mutation fixture must pass before accepting this successor.

### Foreground process stop gate (read-only CLI)
The native diagnostics CLI now installs a small independent POSIX signal bridge only around confirmed bounded sessions. SIGINT and SIGTERM latch a lock-free stop bit; no Swift code, CoreMIDI calls or allocation occur in the signal handler. A structured task group checks that bit at 10 ms planned intervals, cancels the operation and joins it before returning. Existing observer cleanup runs on cancellation. The portable `session probe SECONDS --confirm` command (1–10 seconds) exercises this same process lifetime without opening hardware. It prints readiness to stderr and emits JSON only on normal completion. Cancellation exits nonzero with no success JSON. Actual subprocess signal tests are mandatory on both platforms. No promise is made for SIGKILL, native call stalls, or receiver silence; this is not yet a live MIDI CLI or a daemon. The C target is linked only into the native diagnostic executable, not Studio or the offline engine.

The stop coordinator now collects the operation's terminal result even when the signal watcher wins. An operation cleanup failure is preserved instead of being hidden by the watcher's cancellation. The no-hardware process probe emits a single cleanup marker before reporting cancellation; subprocess tests assert that order. Receive-only observation refuses success if the original source identity changes, avoids disconnecting a replacement handle and reports cleanup errors on interruption. These are bounded local lifecycle checks, not evidence of DAW receiver cleanup.

### Portable native CLI playback preflight
`tihulu-mac-instrument-native midi plan JSON` accepts an explicit inline MIDIClip object (bpm, length in 960 PPQ ticks, notes with start/duration/channel/pitch/velocity). It does not read a path, open a MIDI source or send any message. Input is limited to 65536 UTF-8 bytes, 256 notes and 10 seconds of nominal duration; the same bounded playback planner rejects invalid/overlapping notes. The report includes event count, duration and peak concurrent notes, not note content or receiver confirmation. This uses Foundation JSON decoding and is not a live-output authorization parser; do not reuse it for live output without strict duplicate-key and process lifecycle review. The native CLI now directly depends on pure NoSpeakerCore as well as the existing platform-gated native library and process signal bridge. Studio and offline engine dependency graphs remain unchanged.

The portable planning command now uses `BoundedMIDIPlanInput`, a single schema-specific parser instead of Foundation's two-pass JSON decoding. It rejects duplicate and escaped keys, unknown fields, integer coercion, trailing values, oversized input and invalid clip semantics. Literal ASCII field names, arbitrary order, JSON whitespace and fractional/exponent bpm are supported. The parser does not authorize a live output session; live output remains disabled.

### Deterministic note-lifecycle simulation
`tihulu-mac-instrument-native midi simulate JSON` uses the same strict bounded input and prepared playback state machine as planning. A separate in-memory receiver checks every on/off for duplicate admission, unmatched release and final debt, advancing virtual time exactly to scheduled deadlines. Reports contain only counts, nominal duration and peak concurrency. This is not a real-time latency benchmark, hardware test, receiver acknowledgement or live-output command.

Foreground session success now has an explicit atomic terminal boundary. The CLI joins both children, checks cancellation, encodes the report, and commits against the C signal handler's pending-stop state before a single stdout write. SIGINT/SIGTERM before commitment prevent a success report; a signal after commitment does not retroactively invalidate completed cleanup. The process retains the handler until exit after commitment. This does not promise completion after SIGKILL, native stalls or output I/O failure.

The native CLI black-box suite also compiles the exact C bridge with warnings-as-errors in a temporary directory, and executes a deterministic fixture for SIGINT and SIGTERM before/after the terminal commit, duplicate install/commit rejection and restoration of previous signal dispositions. It is separate from the six foreground subprocess cancellation cases and never opens hardware.

### Prepared native playback session
`NativeMIDIPlayback(prepared:)` accepts a fresh bounded schedule without parsing or sorting it again. After explicit `open()`, `runAndClose()` joins playback, retries only owned debt once and disposes the original virtual source only after local cleanup is confirmed. The returned closed-session report distinguishes playback state and disposal; a faulted playback is not successful musical completion even if disposal succeeds. A caller must retain the instance for recovery if any stage throws. This library API does not enable a CLI output command or prove receiver silence.

The closed-session report additionally exposes `completed` (finished and not cancelled), independent from `sourceDisposed`. Disposable macOS CI verifies the actual virtual receiver's note-on/off bytes and gate interval for the prepared session; this is not physical DAW confirmation.

Native playback now validates identity immediately before onset admission, resamples uptime and cancellation after that check, and consumes that authorization synchronously exactly once. Cleanup independently revalidates identity. There is no suspension between the final admission check and send; CoreMIDI calls and external topology changes remain outside the process's atomic control. Reports distinguish maximum observed event lateness, identity-query duration and native-send duration. The original 50 ms stale-event and 20 ms planned polling bounds are unchanged; measurements do not guarantee real-time scheduling.

An endpoint returned during native source creation is immediately tracked and excluded from legacy automatic input attachment. If its identity cannot be established, the session becomes permanently faulted with recovery required. It neither disposes an unidentified handle nor opens a replacement. The caller must retain the session and arrange explicit recovery; a process restart may be necessary. The isolated fixture renames only its own new source before identification and verifies that production refuses to dispose it.

Playback also samples uptime immediately after a confirmed send, including the final note-off. A send finishing beyond the existing 50 ms event budget faults with `lateSendCompletion`, retaining only unresolved cleanup debt. If a short gate elapsed during the onset send, the already admitted note is immediately retired. The maximum observed event lateness now includes completion as well as admission; this is not receiver timing. No new onset is admitted after such an overrun.

Current native acceptance history and open failures: [NATIVE_MIDI_ACCEPTANCE.md](NATIVE_MIDI_ACCEPTANCE.md). The historical successful subset does not replace a complete candidate run.

Native read-only observation now uses the existing retained process-wide CoreMIDI client, with a separate input port per observation. Cancellation and closing an observation dispose only that port. This avoids repeatedly creating and disposing clients inside one process, and rejects null handles even when a native status claims success. It is not a demonstrated fix for the intermittent -304 client-creation error on disposable runners. A new isolated fixture checks overlapping observations, cancellation of one, delivery to the other and subsequent client reuse.

### Offline fault audit
`tihulu-mac-instrument-native midi audit JSON` tests the exact validated clip at every note-on/off edge, simulating failure both before and after delivery, failed immediate cleanup and one successful owned-debt retry. At most 512 events and 1,024 scenarios; no hardware, filesystem input, sleeping or live MIDI. A success report means all simulated scenarios preserve ownership and clear debt, not that playback completed or a physical receiver is silent. The report carries event count, scenario count, passed scenario count, maximum cleanup debt, and explicit false hardware/receiver flags.

The fault audit independently tracks the exact debt expected at the failed edge, excluding every previously confirmed note-off even when that pitch was used earlier. Each scenario now also injects a partial cleanup retry, confirms the exact remaining set and retries only that set. The scenario count and CLI JSON schema are unchanged. This is a deterministic ownership check, not an assertion about physical MIDI delivery.

Receive-only library sessions now admit at most four simultaneous ports on the retained CoreMIDI client. Every admitted slot is retired exactly once. Cleanup executes once even if an error occurs while reporting it. If port disposal cannot be confirmed, future observer admission fails closed for the process lifetime; existing sessions can finish independently. No ambiguous port handle is retried. This limit is local to native observation, not the instrument's controller or voice capacity.

Native playback library admission is limited to four open sources per process, including handles with unresolved identity or abandoned sessions. Successful disposal releases a slot; no handle returned also releases its reservation. This limit does not change the instrument, MPE or remote-controller capacities. The public CLI still has no live output. Portable `midi audit` now shares the foreground process stop boundary and checks cancellation before each scenario and clock advance, and before returning a full report. Cancellation produces no partial success JSON.

### USB keyboard scale lock draft

In Music Theory, choose a standard scale and tonic. Under **Live USB MIDI scale lock** find and select one CoreMIDI input, choose its channel, release keys and pedal, and start. Select **Tihulu Keyboard Scale Out** alone as the receiver track input. The draft freezes scale membership at Start. It forwards admitted notes at their original pitch and CC64 sustain. The keyboard keeps playing across page changes. Stop it in Music Theory or Performance. The offline guide still covers alternate tuning layouts.

NativeKeyboardScaleHost binds one input port per generation and uses LegacyMIDIEventReader, PhysicalKeyboardInbox, PhysicalKeyboardIngress and PhysicalKeyboardScaleLock. The process retains its dedicated virtual source so receivers can keep their routing across stops. The nativeKeyboardScaleReceiverVerifiesScopedCleanup fixture uses disposable virtual inputs. Physical keys, UI navigation, audible output, DAW routing and latency require separate observations.

If a keyboard note-off or sustain release fails, use **Retry Stop** in Performance or Music Theory. Only outstanding releases on the keyboard output are retried. The input port is disposed once. If CoreMIDI cannot confirm its closure, the keyboard stays unavailable until the app reopens. Other instruments can finish their sessions before the player quits.

Play Setup also provides the live keyboard controls. The default admits only scale members. Players can opt in to the scale workspace's matching manual unlocks before Start. The keyboard freezes that policy for the session, including exact-note exceptions. The offline preview's local edits are independent. See the [physical keyboard rehearsal](../studio/docs/GUIDED_HARDWARE_SESSION.md#play-setup--first-sound-and-responsiveness).
