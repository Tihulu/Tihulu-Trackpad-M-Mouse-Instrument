# Musician-first UX — implementation and acceptance

This is the first UX increment, stacked on PR #24. It is not the full Universal Instrument Studio.

## Design principles
- Play first: a single Performance overview with real session state, explicit Open/Stop, no automatic instrument starts. Configure on a dedicated page. Group navigation by Workspace, Play, Compose, Sound and Support.
- Keep the universal transport visible: tempo with tap input, playback stop (not global stop), independent session stop, explicit Panic, actual capture state. Hide optional capture controls when space is needed, never hide panic. No fake connection indicators.
- Preserve musicians' work: a single workspace window owns all editor drafts for voice, touch, helper and note/drum patterns across navigation. UI preview subscriptions end when leaving a page while running sessions persist. Closing/relaunching the application is not yet a project save; no automatic performance resume.
- Separate primary controls and live instrument surface from advanced configuration. All 16 drum steps visible in four beat groups, with accessibility labels. Use text and status shape as well as color. Do not render decorative animations in real-time callback paths.
- Future: actual editable reusable instrument presets, setup/perform split with fullscreen performance, visible note/channel ownership, MIDI Learn, undo/redo, tempo clock and playhead, device capabilities, per-device latency, patch builder and responsive phone interface. Branding: approved static PNGs and ICNS remain a separate integration gate.

## Acceptance
1. Create a non-default Touch Instrument assignment (surface, root, scale, output and sustain). Start, navigate to another mode, then return. Values and live routing are unchanged; no second start is required.
2. Configure MIDI Helper on the other surface; switch to note/drum patterns, back to Helper. Both sessions remain active; stop one from Performance without stopping the other. Leaving idle editor previews and then stopping a background session must stop monitoring when no consumer remains.
3. Edit voice text and a non-default note/drum pattern; navigate away and return. Draft stays intact. Confirm no unexpected notes on navigation or return.
4. Test 120 BPM taps, reset after long pause, invalid tempo input; verify pattern timing. Verify all 16 drum steps fit default window, readable at minimum size and with accessibility settings. Preserve sequencer audio.
5. Verify Panic, capture shortcut and independent Stop while another app has focus (physical Mac). Verify system audio stop reachable from Performance and toolbar. No hardware PASS from CI.
6. Verify no idle camera/mic/remote features, no fake status, no forced reconnect. Profile load with two surfaces. Check VoiceOver, keyboard focus and native window resizing.
7. Follow-up: inspect known master-level behavior for live sessions, capture state, audio scheduling and source ownership before adding full performance scene switching.

## Next UX increment
Implement a shared versioned preset/project model and explicit Edit vs Play state. Add guided quick-start templates: solo haptic, Logic instrument, Trackpad + Mouse Helper, Touch Bar expression, camera and remote only after their actual engines exist. Build mobile with the same layout and mapping schema. Add accessible contrast, per-surface input preview, mapping confidence/calibration, no-hardware fallback and explicit resource conflicts.

## Cross-device extension quality gate
The [Expressive Controls plan](EXPRESSIVE_CONTROLS_PLAN.md#musician-first-anti-slop-gate-binding-for-all-subsequent-increments) defines the shared catalog, performance/edit separation, physically playable presets and end-to-end acceptance. Creative scope is preserved. No duplicate engine, per-effect sidebar proliferation, unsupported sensor claims or inert controls. Apply the same gate to AI, mobile, camera, Lab and Builder: feature usefulness and complete workflows over feature count. Experimental features are explicit, optional and isolated until validated.

## R59 recurring review gate

Every substantial increment should review three perspectives: UI/UX designer (consistent terminology, keyboard/accessibility, progressive disclosure, minimum window); musician (timing, playable mappings, explicit ownership, release and no surprise output); first-time user (choose a goal, connect, understand preview versus live, test safely, recover). Record concrete findings, action and evidence; an automated build is not a usability or hardware test.

R59 findings: simulator consent previously lived in the view and could restart a stopped bridge; now controller-owned and requires an already active output. No neutral is sent by an untouched simulator; another Touch Bar control taking over the same zone retires it. Shared bridge/custom synth/DAW target conflicts remain a physical acceptance concern. Universal FX preset picker is grouped by musical intent and lists compatible sources/signals only; switching to an incompatible preset selects a compatible source in the visible picker, never starts output. Custom macro title and instructions follow the selected learned CC. Performance overview no longer calls Camera/Remote merely planned, and group performance blocks workspace replacement.

Physical acceptance: start MIDI, arm simulator, move slider, Stop MIDI or Panic, move slider again (no output or rearm). Arm without moving, disarm (no neutral); move then exit page (neutral only if still owned). Switch to hardware lid or change profile (old simulator retired). Verify source picker for tilt and XY, DAW Learn and workspace switch refusal during group play. Inspect all three perspectives with actual UI and devices.

## R60 review and reconciliation

Reviewed both independent R59 candidates (#410 and #411). Continue from #411 to retain the FX picker and corrected review gate; incorporate #410's additional competing-output guards, group startup retirement, Builder lid exclusion and optional-output reset retirement. A failed admission after an attempted write is cleaned up when the original output still accepts release, rather than requiring all new-start conditions to hold. Duplicate arm must not erase ownership. Do not merge both overlapping branches without reconciliation.

- UI/UX: Performance gains a goal-based Start here section, active Builder/group/simulator status and explicit recovery wording. All entry buttons navigate only.
- Musician: group and Builder starts cannot silently coexist with an armed independent lid simulator; Stop is scoped. MIDI bridge remains shared and has no misleading independent Stop button on the overview.
- First-time user: quick-start workspace descriptions distinguish local output, DAW routing, and two-device setup; workspace replacement is blocked by retained Custom Pad/group recovery.

Verify the real app at minimum window size, with VoiceOver and on a physical Mac. Check that navigation never starts output; stop one session without affecting unrelated sessions; recover from failed MIDI release; repeat simulator arm/stop and competing-output scenarios. Code review and CI do not prove those physical workflows.

## R61 ready-workspace audit

- UI/UX: the prepared-workspace guidance is visible on the destination Touch/Helper page, dismissible, and distinguishes defaults from edits. MIDI / Logic includes ordered connection instructions, a bridge status and navigation to Touch, with a scroll container for smaller windows.
- Musician: the two expression-helper templates now explicitly enable CC11 on the helper and turn off Touch pressure expression so the two defaults do not compete. Sustain is not enabled for these expression-only templates. Both use channel 1 by default, with complementary surfaces. This does not guarantee that user-edited routes or receiver mappings are conflict-free.
- First-time user: confirmation explicitly discloses that applying a ready workspace resets the independent Touch custom scale to the built-in preset; the chord bank and patterns remain unchanged. Loading a saved workspace dismisses any previous quick-start guidance. No session auto-starts.

Acceptance: choose each of the five presets, inspect active surface, output and helper assignments, then test actual notes and CC11 in Logic. Verify the two-device presets have no unsolicited pedal output. Resize MIDI / Logic, navigate to Touch and back, dismiss the guidance and verify actual receiver status separately. Workspace archives still exclude the independent Touch custom scale; do not treat them as complete project backups.

## R62 workspace integrity and recovery UX

Workspace files now include an optional explicit Touch tuning wrapper (built-in or validated custom scale with cent offsets). The existing version-1 envelope remains readable: older files missing the wrapper select their built-in Touch scale, with an explicit confirmation, not the current unrelated custom scale. Decode and validate all settings before replacing drafts, use the existing bounded local-file reader, and reject invalid active Helper CC mappings. The archive is still not a complete project backup: chord bank, Builder, permissions, voice and live sessions are excluded. R61's historical exclusion note is superseded for Touch tuning only.

Three-perspective check: UI/UX shows the actual workspace blockers instead of a generic list; musician gets repeatable intonation and retained group endpoint protection; first-time user sees the old-file tuning decision before confirming. Simulator stop paths update the same status helper rather than leaving an armed message after output stop. Physical acceptance: save custom tuning, switch workspace, reload and verify the same fretted scale and cents; import a legacy file and cancel/confirm; reject invalid CC and tuning; retain workspace during group endpoint recovery. No automatic MIDI, capture or playback start.

## R63 review

UI/UX: default USB keyboard guide to standard scale lock, explicit offline wording, key inspection reports actual permission rather than an underlying mapped pitch. Musician: bounded stale/overflow callback admission and strict UMP batches before native subscription; no dropped note-off may silently continue a session. First-time user: ordinary 12-TET is first; retune/EDO stay explicitly offline. Verify actual physical keyboard, pedal, DAW input and source-loss cleanup before any live arm control is shipped.

## R64 three-perspective review

UI/UX: piano and note chips share a color, icon and text state; static guide keys no longer appear as disabled buttons, and selection is distinct from permission edits. Musician: the selected physical key always shows its effective exact-over-class permission; explicit single-key and all-octave actions remove ambiguity and protect unrelated octaves. First-time user: locked keys remain selectable, local USB preview edits do not touch the screen piano, and read-only workspace permissions are labeled. Test C major with C-sharp manually opened, D-sharp locked, octave switching, an exact closure within an all-octave unlock, free mode and returning to lock; inspect VoiceOver and dark/light rendering on a real Mac. No physical acceptance claimed.

## R65 Basic / Pro presentation modes

Basic is the default for an unset local preference; Pro is the expanded presentation. The sidebar selector stores only the presentation preference, not a workspace or permission. Both modes keep all pages accessible, the same drafts, performance state, global Panic Stop, active sessions and recovery information. Basic groups specialist pages under Advanced tools, hides idle session rows, collapses capture controls when safe, and defaults Touch advanced and Helper advanced MIDI routing to collapsed. Pro expands these by default. Explicit disclosure controls remain available in both modes; armed/captured pointer controls cannot be hidden. MIDI CC/bend summaries and safety warnings stay visible even when routing detail is collapsed. Switching modes must not call a start, stop, arm or remap operation. Verify switching during held notes, active capture, relative Helper, output audit, recovery and a custom workspace; verify keyboard navigation, dark/light contrast, and a small window in both modes. This is initial coverage, not a complete per-page Basic redesign; Builder and specialist pages remain detailed, and native UI acceptance is pending.
