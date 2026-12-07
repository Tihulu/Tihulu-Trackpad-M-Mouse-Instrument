#if os(macOS) && DEBUG
import Foundation
import NoSpeakerCore

/// Invoked exclusively by the isolated native window audit. All gestures are
/// simulated; no physical input, network listener, sound, MIDI or motor is armed.
@MainActor
enum NativeStudioPresetAudit {
    static func verify(_ studio: StudioController) throws {
        guard studio.uiInspection, !studio.patchRunning, studio.nativeStudioRun == nil,
              !studio.groupGamepadsRunning, !studio.ensembleRecordNext else {
            throw MacStudioWindowAudit.Failure(message: "Preset audit requires the idle UI inspection application.")
        }

        let saved = studio.savedInstrumentPatch
        let previousDraft = studio.resumeBuilderDraft()
        let stored = UserDefaults.standard.data(forKey: "TIHULU.instrumentPatch.v1")
        var draft = saved
        draft.name = "Unsaved audit draft"
        studio.rememberBuilderDraft(draft)
        defer {
            if studio.nativeStudioRun != nil { studio.stopInstrumentPatch() }
            studio.rememberBuilderDraft(previousDraft)
        }

        for preset in [StudioInstrumentPreset.pinch, .drums, .phoneNotes] {
            guard let patch = preset.patch(root: 65, channel: 4),
                  let route = patch.routes.first(where: { $0.destination.kind == .note }) else {
                throw MacStudioWindowAudit.Failure(message: "Missing playable route in " + preset.rawValue)
            }
            studio.startInstrumentPatch(sendMIDI: false, physical: false, nativePreset:
                .init(preset: preset, patch: patch, root: 65, channel: 4))
            guard studio.patchRunning, studio.nativeStudioRun?.preset == preset,
                  !studio.patchPhysical, !studio.patchMIDIEnabled, !studio.patchHapticEnabled,
                  studio.instrumentPatch == patch, studio.resumeBuilderDraft() == draft else {
                throw MacStudioWindowAudit.Failure(message: "Temporary preset did not acquire a simulated session: " + preset.rawValue + " · " + studio.patchStatus)
            }

            // Drive the first playable note through the actual monitor and release paths.
            let input = PatchSimulation.Input(source: route.source, signal: route.signal)
            let attack = route.calibration.inverted ? 0.0 : 1.0
            studio.sendPatchInput(input, value: 1 - attack)
            studio.sendPatchInput(input, value: attack)
            let expectedOn = BuilderCommandMonitor.updated([], attempted: [SensorCommand(route.destination, value: route.velocity)])
            guard studio.patchMessages.contains(expectedOn[0]) else {
                throw MacStudioWindowAudit.Failure(message: "Simulated attack missing for " + preset.rawValue + ": " + studio.patchMessages.joined(separator: ", "))
            }
            studio.releasePatchInput(input)
            let expectedOff = BuilderCommandMonitor.updated([], attempted: [SensorCommand(route.destination, value: 0)])
            guard studio.patchMessages.contains(expectedOff[0]) else {
                throw MacStudioWindowAudit.Failure(message: "Simulated release missing for " + preset.rawValue)
            }
            studio.stopInstrumentPatch()
            guard !studio.patchRunning, studio.nativeStudioRun == nil, studio.instrumentPatch == saved,
                  studio.resumeBuilderDraft() == draft, studio.savedInstrumentPatch == saved,
                  UserDefaults.standard.data(forKey: "TIHULU.instrumentPatch.v1") == stored else {
                throw MacStudioWindowAudit.Failure(message: "Stopping the simulated preset changed the saved patch or pending draft.")
            }
        }
    }
}
#endif
