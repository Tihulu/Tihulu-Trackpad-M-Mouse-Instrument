# Five-perspective review gate

Apply these five lenses on every substantial development round, not only UI changes. They are review roles, not additional agents. Keep the scope of actual evidence explicit.

| Lens | Review question | Evidence / acceptance |
| --- | --- | --- |
| Software engineer | Are transitions, ownership, lifecycle, invalid inputs and compatibility safe? | Exact candidate build and regression tests; retryable cleanup, no silent auto-rearm. |
| UI/UX designer | Can the user see intent, actual state, unavailable capability and recovery? | Inspect dark/light, narrow windows, keyboard/VoiceOver and touch targets on the relevant platform; do not label simulation as live. |
| Astrophysicist | What is measured, estimated, calibrated or inferred? What is the time base? | Report units, calibration range, sampling, timestamps, missing data and limitations. Never infer pressure from contact area, absolute heading from relative yaw, receiver receipt from intended MIDI, or depth from unsupported hardware. |
| Scientist / engineer | Is the claim reproducible and falsifiable? | Exact revision, environment, input/output conditions, bounds, negative controls, regression and physical acceptance. Report latency distributions only when measured. |
| First-time user | Can a musician discover a ready-to-play setup and recover without knowing MIDI? | Clear prerequisites, defaults, preview/live separation, explicit arming, visible stop/recovery. Test first-run, missing devices and disconnects. |

## R59 concrete review — lid angle simulator

- Software: simulator admission now lives in the controller, not view-local state. Ready output is required; no automatic legacy MIDI start by moving the slider. Stop/panic/profile change retire admission. Manual Touch Bar control on the same destination revokes the simulator rather than neutralizing another producer's later value. Builder lid input refuses to start while independent Tilt is armed.
- UX: switch reflects actual admission; tell the user to start MIDI or arm selected output first. Moving a preview slider sends nothing by default. Closing an unused simulator must not emit a neutral.
- Measurement: simulator values and intended MIDI values are not observations of actual lid angle or confirmed DAW state. The hardware path remains experimental, approximately 10 Hz polling, with no measured end-to-end latency claim.
- Engineering: two portable admission regressions cover refusal, unused arm, movement, readiness loss, retirement and explicit rearm. Integration acceptance still requires actual Mac MIDI and haptic output checks.
- First-time user: check no output on preview or unused toggle; start MIDI, arm simulator, move once, stop; move again (preview only); explicitly rearm if desired. Repeat after panic and profile changes. Manual control takeover must not be reset on leaving the simulator.

## Reporting

Each round separates code written, exact CI passed, skipped jobs, physical acceptance and remaining blockers. Progress estimates are not derived from test counts and must not be described as measured completion. No automatic merge or release. Hardware acceptance remains open until an actual device/DAW test is recorded. For mobile changes, use a CI candidate that enables both native jobs and pins the same revision.
