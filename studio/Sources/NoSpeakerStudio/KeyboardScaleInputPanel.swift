#if os(macOS)
import AppKit
import SwiftUI
import UniformTypeIdentifiers
import NoSpeakerCore
import NoSpeakerMac

extension NativeKeyboardScaleHost.PerformanceRoute {
    var dawInputDescription: String {
        switch target {
        case .standard: return portName + " · CH " + String(channel + 1)
        case .world: return portName + " · receive all channels (Helper on CH 1)"
        }
    }
}

struct KeyboardScaleInputPanel: View {
    let scale: CustomScale
    let tonic: Int
    let scaleName: String
    private let host: NativeKeyboardScaleHost
    private var family = KeyboardFamilySettings()

    @MainActor init(scale: CustomScale, tonic: Int, scaleName: String, host: NativeKeyboardScaleHost = .shared) {
        self.scale = scale
        self.tonic = tonic
        self.scaleName = scaleName
        self.host = host
    }

    private var keyScope: String {
        let preset: String
        switch family.family {
        case .world: preset = family.worldID
        case .classical: preset = family.classical.rawValue
        case .jazz: preset = family.jazz.rawValue
        case .chordBank: preset = scaleName + "|" + scale.degreeCents.map(String.init).joined(separator: ",")
        }
        return "\(family.family.rawValue)|\(family.root(chord: tonic))|\(preset)"
    }

    var body: some View {
        KeyboardScaleSessionControls(scale: scale, tonic: tonic, scaleName: scaleName, host: host,
                                     family: family, keyScope: keyScope)
    }
}

private struct KeyboardScaleSessionControls: View {
    let scale: CustomScale
    let tonic: Int
    let scaleName: String
    @ObservedObject private var host: NativeKeyboardScaleHost
    @Environment(\.openKeyboardMIDIHelper) private var openMIDIHelper
    @Environment(\.openKeyboardTouchBar) private var openTouchBar
    @StateObject private var audition = WorldAuditionPlayer()
    @State private var sources: [NativeKeyboardScaleHost.Source] = []
    @State private var selected: NativeKeyboardScaleHost.Source?
    @State private var scanned = false
    @State private var released = false
    @State private var channel = 1
    @State private var useWorkspaceUnlocks = false
    @State private var pianoOctave: Int?
    @State private var selectedKey: Int?
    @State private var logicSetStatus = ""
    @State private var cameraTuningStatus = ""
    @State private var openingCameraTuning = false
    @AppStorage private var savedKeyPermissions: Data
    @AppStorage private var recoveredKeyPermissions: Data
    @AppStorage private var savedCents: Data
    @AppStorage private var recoveredCents: Data
    @AppStorage("screenPracticeMode.v1") private var playingMode: PracticeKeyMode = .free
    @AppStorage("screenPracticeOverrides.v1") private var workspaceUnlocks = ""

    @MainActor init(scale: CustomScale, tonic: Int, scaleName: String, host: NativeKeyboardScaleHost,
                    family: KeyboardFamilySettings, keyScope: String) {
        self.host = host
        self.family = family
        self.keyScope = keyScope
        let key = "keyboardExactKeyPermissions.v1." + keyScope
        _savedKeyPermissions = AppStorage(wrappedValue: Data(), key)
        _recoveredKeyPermissions = AppStorage(wrappedValue: Data(), key + ".recovery")
        let centsKey = "keyboardWorldCents.v1." + keyScope
        _savedCents = AppStorage(wrappedValue: Data(), centsKey)
        _recoveredCents = AppStorage(wrappedValue: Data(), centsKey + ".recovery")
        self.scale = scale
        self.tonic = tonic
        self.scaleName = scaleName
    }

    private var family: KeyboardFamilySettings
    private let keyScope: String
    @State private var mpeReady = false
    @AppStorage("keyboardWorldNativeLogicSustain.v1") private var nativeLogicSustain = false
    @AppStorage("keyboardWorldNativeMPEPerformance.v1") private var nativeMPEPerformance = false
    private var performanceMPESelected: Bool { nativeMPEPerformance && !nativeLogicSustain }
    private var receiverChoice: Binding<Int> {
        Binding(get: { nativeLogicSustain ? 1 : (performanceMPESelected ? 2 : 0) },
                set: { choice in
                    guard host.sessionID == nil else { return }
                    nativeLogicSustain = choice == 1
                    nativeMPEPerformance = choice == 2
                })
    }
    private var root: Int { family.root(chord: tonic) }
    private var selectedScale: CustomScale { family.standardScale(chord: scale) }
    private var name: String {
        if family.family == .world { return family.world?.name ?? "Choose a tuning" }
        return family.family == .chordBank ? scaleName : selectedScale.name
    }
    private var worldLock: Bool { family.family == .world && playingMode == .locked }

    private var editableWorldSession: Bool {
        worldLock && host.activeFilter?.usesWorldMPE == true && !host.inputUnavailable && !host.outputCleanupPending
    }

    private func refreshLiveWorld() {
        guard editableWorldSession, let session = host.sessionID, let filter = preparedFilter else { return }
        _ = host.updateWorldMap(filter, session: session, name: name)
    }

    private var keyPermissions: [Int: Bool]? {
        if savedKeyPermissions.isEmpty { return [:] }
        guard let edits = try? JSONDecoder().decode([Int: Bool].self, from: savedKeyPermissions),
              edits.keys.allSatisfy({ (0...127).contains($0) }) else { return nil }
        return edits
    }

    private func setPermission(_ allowed: Bool?, for note: Int, allOctaves: Bool = false) {
        guard host.sessionID == nil || editableWorldSession, playingMode == .locked, (0...127).contains(note),
              var edits = keyPermissions else { return }
        let keys = allOctaves ? preparedFilter?.octaveKeys(for: note) ?? [] : [note]
        guard !keys.isEmpty else { return }
        for key in keys { edits[key] = allowed }
        if let data = try? JSONEncoder().encode(edits) {
            savedKeyPermissions = data
            released = false
        }
    }

    private var centOverrides: [Int: Double]? {
        if savedCents.isEmpty { return [:] }
        return try? JSONDecoder().decode([Int: Double].self, from: savedCents)
    }

    private func setCents(_ cents: Double?, for note: Int, allOctaves: Bool = false) {
        guard host.sessionID == nil || editableWorldSession, worldLock, var edits = centOverrides,
              let tuning = preparedFilter?.worldKeyTuning(note) else { return }
        if let cents, !tuning.editableRange.contains(cents) { return }
        if allOctaves, let cents, let filter = preparedFilter {
            for key in filter.worldCentOctaveKeys(for: note, cents: cents) { edits[key] = cents }
        } else {
            edits[note] = cents
        }
        if let data = try? JSONEncoder().encode(edits) {
            savedCents = data
            released = false
        }
    }

    private var preparedFilter: PhysicalKeyboardScaleLock? {
        guard let edits = playingMode == .locked ? keyPermissions : [:] else { return nil }
        if family.family == .world {
            guard let preset = family.world, let cents = worldLock ? centOverrides : [:] else { return nil }
            return PhysicalKeyboardScaleLock(world: preset, root: root, channel: host.activeFilter?.channel ?? (channel - 1), mode: playingMode,
                                            keyPermissions: edits, centOverrides: cents, includeFiniteSpan: true,
                                            nativeLogicSustain: host.activeFilter?.usesNativeLogicSustain ?? nativeLogicSustain,
                                            nativeMPEPerformance: host.activeFilter?.usesNativeMPEPerformance ?? performanceMPESelected)
        }
        return PhysicalKeyboardScaleLock(scale: selectedScale, root: root, channel: channel - 1, mode: playingMode,
                                        overrideToken: family.family == .chordBank && useWorkspaceUnlocks ? workspaceUnlocks : "",
                                        keyPermissions: edits)
    }

    private func sessionDescription(for filter: PhysicalKeyboardScaleLock) -> String {
        switch playingMode {
        case .free:
            return "Free · all notes at their original MIDI pitch"
        case .highlight:
            return "Highlight scale · \(name) · tonic MIDI \(root) · all notes at their original MIDI pitch"
        case .locked:
            if worldLock {
                let receiver = filter.usesNativeLogicSustain ? "Logic native pedal" : (filter.usesNativeMPEPerformance ? "MPE + Helpers" : "tuned MPE")
                return "World · \(name) · tonic MIDI \(root) · \(receiver) · \(permissionSummary(for: filter))"
            }
            return "Scale lock · \(name) · tonic MIDI \(root) · \(permissionSummary(for: filter))"
        }
    }

    private func permissionSummary(for filter: PhysicalKeyboardScaleLock) -> String {
        let edited = keyPermissions?.count ?? 0
        if edited > 0 { return edited == 1 ? "1 custom key" : "\(edited) custom keys" }
        guard family.family == .chordBank && useWorkspaceUnlocks else {
            return filter.map.layout == .allKeys ? "consecutive tuning degrees" : "outside notes muted"
        }
        let unlocked = (0...127).filter { note in
            if case .originalMIDI = filter.output(note) { return true }
            return false
        }
        guard !unlocked.isEmpty else { return "no matching unlocks · outside notes muted" }
        let first = unlocked.prefix(3).map { note in
            let name = (try? MusicTheory.noteName(midi: note)) ?? String(note)
            return "\(name) (MIDI \(note))"
        }.joined(separator: ", ")
        let remaining = unlocked.count - min(unlocked.count, 3)
        return "also allowed · " + first + (remaining > 0 ? " and \(remaining) more" : "")
    }

    var body: some View {
        workspace
            .onChange(of: selected) { _ in released = false }
            .onChange(of: channel) { _ in released = false }
            .onChange(of: keyScope) { _ in
                released = false
                mpeReady = false
                selectedKey = nil
                pianoOctave = nil
                refreshLiveWorld()
            }
            .onChange(of: playingMode) { _ in released = false; selectedKey = nil }
            .onChange(of: useWorkspaceUnlocks) { _ in released = false }
            .onChange(of: savedCents) { _ in released = false; refreshLiveWorld() }
            .onChange(of: savedKeyPermissions) { _ in released = false; refreshLiveWorld() }
            .onChange(of: workspaceUnlocks) { _ in if useWorkspaceUnlocks { released = false } }
            .onChange(of: worldLock) { _ in mpeReady = false }
            .onChange(of: nativeLogicSustain) { _ in mpeReady = false; released = false }
            .onChange(of: nativeMPEPerformance) { _ in mpeReady = false; released = false }
    }

    private var workspace: some View {
        VStack(alignment: .leading, spacing: 12) {
            if let session = host.sessionID {
                runningSession(session)
            } else if host.inputUnavailable {
                Text(host.status)
            }
            if host.sessionID == nil || !editableWorldSession {
                KeyboardFamilyPicker(settings: family, audition: audition)
                    .disabled(host.sessionID != nil || host.inputUnavailable)
            }
            if host.sessionID == nil && !host.inputUnavailable {
                if family.family == .chordBank {
                    Text("Current chord bank: \(name) · tonic MIDI \(root)")
                        .font(.subheadline)
                }
                keyboardSetup
                if family.family == .jazz {
                    JazzScalePracticePanel(keyboard: family)
                }
            }
            if !audition.error.isEmpty { Text(audition.error).font(.caption) }
        }
    }

    private func runningSession(_ session: UUID) -> some View {
        GroupBox("Keyboard session") {
            VStack(alignment: .leading, spacing: 8) {
                Text(host.status)
                Button(host.outputCleanupPending ? "Retry Stop" : "Stop keyboard") {
                    host.stop(session: session)
                }
                if let route = host.performanceRoute {
                    Text("DAW input: " + route.dawInputDescription)
                        .font(.caption).textSelection(.enabled)
                    if let openMIDIHelper {
                        Button("Open MIDI Helper") { openMIDIHelper() }
                            .accessibilityIdentifier("keyboard-open-midi-helper")
                    }
                    if let openTouchBar {
                        Button("Use Touch Bar with this keyboard") { openTouchBar(route.session) }
                            .accessibilityIdentifier("keyboard-use-touch-bar")
                    }
                    Text(route.target == .world
                         ? "In MIDI Helper, use the active World keyboard and choose Start MIDI Helper."
                         : "In MIDI Helper, use the active Standard keyboard and choose Start MIDI Helper.")
                        .font(.caption).foregroundStyle(.secondary)
                } else if editableWorldSession && host.activeFilter?.usesWorldPerformanceControls == false {
                    Text("For the keyboard wheel, vibrato and MIDI Helper, stop the keyboard and choose Logic Scripter + native sustain or Native MPE + Helpers under World receiver.")
                        .font(.caption).fixedSize(horizontal: false, vertical: true)
                }
                if !host.outputCleanupPending && !host.inputUnavailable {
                    Text(editableWorldSession
                         ? "Change the World scale or apply cents while playing. New notes use the new tuning. Held and sustained notes keep their pitch until released."
                         : "You can switch pages while playing. Stop the keyboard to change its scale.")
                        .font(.caption).foregroundStyle(.secondary)
                }
                if editableWorldSession { WorldTuningLibraryPanel(keyboard: family, audition: audition) }
                if let filter = host.activeFilter { scaleKeys(filter, editable: editableWorldSession) }
            }.frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    private var keyboardSetup: some View {
        let filter = preparedFilter
        return GroupBox("Play a MIDI keyboard") {
            VStack(alignment: .leading, spacing: 8) {
                Picker("Playing mode", selection: $playingMode) {
                    ForEach(PracticeKeyMode.allCases, id: \.self) { Text($0.rawValue).tag($0) }
                }.pickerStyle(.segmented)
                if let filter {
                    if family.family == .world && playingMode != .locked {
                        Text(playingMode == .free
                             ? "Free plays the original pitches. Choose Scale lock to play this World tuning on your keyboard."
                             : "Highlight shows the scale while playing the original pitches. Choose Scale lock for tuned output.")
                            .font(.caption).foregroundStyle(.secondary)
                    } else {
                        Text(sessionDescription(for: filter)).font(.caption).foregroundStyle(.secondary)
                    }
                }
                if worldLock {
                    DisclosureGroup("Save a standalone Logic set (optional)") {
                        VStack(alignment: .leading, spacing: 5) {
                            Text("For a saved set, select your physical keyboard input in Logic and insert Scripter before the instrument. This works with Tihulu’s keyboard session stopped.")
                            Button("Save Logic tuning preset (.pst)…") { saveLogicSet(presetFile: true) }
                            Button("Export JavaScript (.js)…") { saveLogicSet(presetFile: false) }
                            Text("In Scripter, choose Load Setting and select the .pst file (Preview compatibility). The .js export is a fallback for pasting into the editor and running the script. Export again after changing keys or cents.")
                        }.font(.caption)
                    }
                }
                HStack {
                    Button(scanned ? "Refresh inputs" : "Find MIDI inputs") {
                        sources = host.sources()
                        scanned = true
                        if !sources.contains(where: { $0 == selected }) { selected = nil }
                        released = false
                    }
                    .background(StudioLayoutMarker("keyboard-source"))
                    if !sources.isEmpty {
                        Picker("Keyboard input", selection: $selected) {
                            Text("Choose your keyboard").tag(nil as NativeKeyboardScaleHost.Source?)
                            ForEach(sources) { source in
                                let duplicate = sources.contains { $0.id != source.id && $0.name == source.name }
                                Text(duplicate ? "\(source.name) · ID \(source.id)" : source.name).tag(Optional(source))
                            }
                        }
                    }
                }
                if !scanned {
                    Text("Connect your keyboard, then choose Find MIDI inputs.").font(.caption)
                } else if sources.isEmpty {
                    Text("No MIDI inputs found. Connect a keyboard and refresh inputs.").font(.caption)
                } else if selected == nil {
                    Text("Choose the input that carries your keyboard notes.").font(.caption)
                }
                Stepper("Keyboard input channel \(channel)", value: $channel, in: 1...16)
                    .accessibilityHint("Choose the transmit channel of the keyboard zone you want to play.")
                    .background(StudioLayoutMarker("keyboard-channel"))
                if playingMode == .locked && keyPermissions == nil {
                    Text("The saved key edits for this scale and tonic could not be read.")
                    Button("Reset this scale’s key edits") {
                        recoveredKeyPermissions = savedKeyPermissions
                        savedKeyPermissions = Data()
                        released = false
                    }
                } else if worldLock && !savedCents.isEmpty && filter == nil {
                    Text("The saved cent offsets for this tuning and tonic could not be applied.")
                    Button("Restore preset cents for this tuning") {
                        recoveredCents = savedCents
                        savedCents = Data()
                        released = false
                    }
                } else if filter == nil {
                    Text(worldLock ? "This tuning or its saved edits could not be mapped at this tonic." : "This scale needs a tuned receiver. Choose Free to play the original pitches.")
                } else if worldLock {
                    worldReceiver
                } else if selected != nil {
                    Button("Show keyboard MIDI port in DAW") { host.prepareStandardOutput() }
                    Text("DAW input: Tihulu Keyboard Scale Out · channel \(channel). This port carries the keyboard notes, wheel, modulation, pedal and attached Helpers.")
                        .font(.caption).textSelection(.enabled)
                }

                if selected != nil {
                    Toggle("All keys and the sustain pedal are released; pitch wheel is centered", isOn: $released)
                        .disabled(filter == nil)
                }
                Button("Start keyboard") {
                    guard let selected, let filter else { return }
                    host.start(source: selected, filter: filter, confirmedReleased: released,
                               scaleDescription: sessionDescription(for: filter))
                    released = false
                }
                .buttonStyle(.borderedProminent)
                .disabled(selected == nil || !released || filter == nil || (worldLock && !mpeReady))
                .background(StudioLayoutMarker("keyboard-start"))

                if host.status != "Stopped" { Text(host.status).font(.caption) }
                if !logicSetStatus.isEmpty { Text(logicSetStatus).font(.caption) }

                if let filter { scaleKeys(filter, editable: playingMode == .locked) }
                if playingMode == .locked && family.family == .chordBank {
                    DisclosureGroup("Scale key mapping") {
                        Toggle("Use matching Scale workspace unlocks", isOn: $useWorkspaceUnlocks)
                            .disabled(filter == nil)
                    }
                }
            }.frame(maxWidth: .infinity, alignment: .leading).padding(4)
        }
    }

    private func saveLogicSet(presetFile: Bool) {
        guard let preset = family.world, let permissions = keyPermissions, let offsets = centOverrides else {
            logicSetStatus = "Could not read the selected tuning and its saved key edits."
            return
        }
        do {
            let set = try LogicWorldSet(preset: preset, root: root, channel: channel,
                                       permissions: permissions, cents: offsets)
            let data = presetFile ? try set.scripterPreset() : Data(try set.scripter().utf8)
            saveScripterFile(data, name: "\(preset.id)-MIDI-\(root)", presetFile: presetFile)
        } catch { logicSetStatus = error.localizedDescription }
    }

    private func saveScripterFile(_ data: Data, name: String, presetFile: Bool) {
        let suffix = presetFile ? "pst" : "js"
        let panel = NSSavePanel()
        panel.nameFieldStringValue = name + "." + suffix
        panel.title = presetFile ? "Save Logic Scripter preset" : "Export Scripter JavaScript"
        panel.allowedContentTypes = [UTType(filenameExtension: suffix) ?? .data]
        panel.allowsOtherFileTypes = false
        if presetFile {
            let folder = FileManager.default.homeDirectoryForCurrentUser
                .appendingPathComponent("Music/Audio Music Apps/Plug-In Settings/Scripter", isDirectory: true)
            var directory: ObjCBool = false
            if FileManager.default.fileExists(atPath: folder.path, isDirectory: &directory), directory.boolValue {
                panel.directoryURL = folder
            }
        }
        guard panel.runModal() == .OK, let url = panel.url else { return }
        guard url.pathExtension.lowercased() == suffix else {
            logicSetStatus = "Choose a file ending in ." + suffix + "."
            return
        }
        do {
            try data.write(to: url, options: .atomic)
            logicSetStatus = "Saved \(url.lastPathComponent). " +
                (presetFile ? "Use Load Setting in Logic Scripter; verify the preset before performing." : "Paste the script into Logic Scripter and run it.")
        } catch { logicSetStatus = error.localizedDescription }
    }

    private func saveLogicReceiverPreset() {
        guard let url = Bundle.main.url(forResource: "Tihulu-World-Live", withExtension: "js") else {
            logicSetStatus = "Receiver script unavailable in this build."
            return
        }
        do {
            let source = try String(contentsOf: url, encoding: .utf8)
            let data = try LogicScripterPreset.encode(script: source, parameterDefaults: [0])
            saveScripterFile(data, name: "Tihulu-World-Live", presetFile: true)
        } catch { logicSetStatus = error.localizedDescription }
    }

    private var worldReceiver: some View {
        VStack(alignment: .leading, spacing: 6) {
            Picker("World receiver", selection: receiverChoice) {
                Text("Legacy MPE · tuning and sustain only").tag(0)
                Text("Logic Scripter + native sustain (Preview)").tag(1)
                Text("Native MPE + Helpers · CHIMERA / MPE (Preview)").tag(2)
            }
            .disabled(host.sessionID != nil)
            let port = nativeLogicSustain ? NativeKeyboardScaleHost.worldLogicOutputName : NativeKeyboardScaleHost.worldOutputName
            Button("Show World MIDI port in DAW") { host.prepareWorldOutput(nativeLogicSustain: nativeLogicSustain) }
            Toggle(nativeLogicSustain
                   ? "My Logic track uses the updated Tihulu World Live script on the dedicated Logic port."
                   : (performanceMPESelected
                      ? "My receiving instrument uses native MPE, master and member ranges ±2, and no Scripter."
                      : "My track uses Tihulu World Live or an MPE instrument set to ±2 semitones."), isOn: $mpeReady)
                .fixedSize(horizontal: false, vertical: true)
            Text("In Logic, set MIDI Input to \(port), and MIDI In Channel and MIDI Out Channel to All (not Round Robin). Select only this input to avoid doubled notes.")
                .font(.caption)
            if !performanceMPESelected {
            Text("For a diagnostic take, use a polyphonic Apple instrument and Equal Tempered project tuning with no Hermode Tuning or other pitch processors. Tihulu still applies each note’s cent offset. The updated Scripter offers Trace routing to identify missing tuning bends, wrong channels and occupied members.")
                .font(.caption)
            Button("Save Logic receiver preset (.pst)…") { saveLogicReceiverPreset() }
            Button("Copy Logic receiver script") {
                if let url = Bundle.main.url(forResource: "Tihulu-World-Live", withExtension: "js"),
                   let source = try? String(contentsOf: url, encoding: .utf8) {
                    NSPasteboard.general.clearContents()
                    NSPasteboard.general.setString(source, forType: .string)
                    logicSetStatus = "Receiver copied. In Logic, paste into MIDI FX → Scripter → Open Script in Editor, then choose Run Script."
                } else { logicSetStatus = "Receiver script unavailable in this build. Use the script in studio/logic." }
            }
            }
            Text("Set up the receiver once. Choose your World tuning and key edits here. Changes to the scale or applied cents take effect on the next strike.").font(.caption)
            if nativeLogicSustain {
                Text("Use the updated Scripter before a polyphonic instrument that supports note detune. Leave instrument MPE off for this route. The pedal sends its original CC64 values; the instrument controls sustain and release tails. The physical pitch wheel and CC1/4/7/11/74 pass through this port. In MIDI Helper, choose Use active World keyboard, then Start MIDI Helper. Up to 15 physically held notes; extra held notes are muted, not retuned. Audition three distinct offsets, the wheel and pedal before performing.")
                    .font(.caption)
            } else if performanceMPESelected {
                Text("Use native MPE with ±2 semitones on the master and member channels. For Tihulu CHIMERA Preview select MPE ±2. Do not insert the World Scripter. Tihulu retains member-note ownership and combines keyboard, surface Helper and Gamepad sustain locally. Master pitch bend and supported CCs are sent independently; the receiver decides which CCs it supports. CHIMERA is monophonic per instance. Confirm real pitch and controller response before performing.")
                    .font(.caption)
            } else {
                Text("For native MPE, use an instrument such as Sampler or Retro Synth. Set MIDI Mono Mode to Common Base Channel 1 and Mono Mode Bend Range to 2. At 15 voices, a new strike replaces the oldest note held only by sustain. The legacy route does not forward the physical wheel or World Helper master controls; choose either of the explicit performance receivers for those.")
                    .font(.caption)
            }
        }
    }

    @ViewBuilder private func scaleKeys(_ filter: PhysicalKeyboardScaleLock, editable: Bool) -> some View {
        let octave = pianoOctave ?? (filter.map.inputRoot / 12 - 1)
        let start = (octave + 1) * 12
        Stepper("Piano octave C\(octave)", value: Binding(get: { octave }, set: {
            pianoOctave = $0
            selectedKey = nil
        }), in: -1...9)
        if filter.usesWorldMPE, let preset = family.world {
            let snapshot = HandStudioKeyboardTuning(name: preset.name, filter: filter,
                firstInput: start, source: preset.source, note: preset.note,
                commaDivisions: preset.equalDivisions == 53 ? 53 : nil)
            HStack {
                Button("Play this tuning with camera") {
                    guard let snapshot else { return }
                    openCameraTuning(snapshot)
                }.disabled(snapshot == nil || openingCameraTuning)
                Button("Save camera tuning for phone…") {
                    guard let snapshot else { return }
                    saveCameraTuning(snapshot)
                }.disabled(snapshot == nil)
            }
            Text("The camera receives this keyboard’s unlocked pitches and applied cents. It starts near the displayed piano octave. Import the saved JSON in Hand Studio on a phone or tablet.")
                .font(.caption)
            if !cameraTuningStatus.isEmpty { Text(cameraTuningStatus).font(.caption) }
        }
        if filter.usesWorldMPE {
            Text(filter.map.layout == .allKeys
                 ? "Adjacent keys play successive tuning degrees from the tonic."
                 : "Highlighted keys play the selected tuning’s cent offsets.").font(.caption)
        } else if filter.mode == .highlight && filter.guideMap == nil {
            Text("This reference has no repeating keyboard map. All keys play their original pitches.").font(.caption)
        }
        let tuningLabel: ((Int) -> String)? = filter.usesWorldMPE ? { note in
            guard let tuning = filter.worldKeyTuning(note) else { return "—" }
            let cents = WorldKeyCentsEditor.format(tuning.cents) + "¢"
            if tuning.anchor == note { return cents }
            let anchor = (try? MusicTheory.noteName(midi: tuning.anchor)) ?? String(tuning.anchor)
            return "\(anchor) \(cents)"
        } : nil
        if editable {
            Text(filter.usesWorldMPE
                 ? "Select a key to lock it or edit its tuning in cents. A note name beside the cents identifies a different sounding key."
                 : "Select a piano key to change whether it plays.").font(.caption)
            BasicPianoOctaveView(start: start, selected: selectedKey, state: { note in
                .init(filter.guideDisposition(note))
            }, tuningLabel: tuningLabel, canEdit: { filter.guideDisposition($0) != .unavailable }, action: { selectedKey = $0 })
            if let note = selectedKey, (start..<min(start + 12, 128)).contains(note) {
                let allowed = filter.permits(note)
                let label = (try? MusicTheory.noteName(midi: note)) ?? "MIDI \(note)"
                let state = BasicPianoOctaveView.State(filter.guideDisposition(note))
                Label("\(label) · MIDI \(note) · \(state.shortLabel)", systemImage: state.symbol)
                    .font(.subheadline)
                HStack {
                    Button(allowed ? "Lock \(label)" : "Unlock \(label)") { setPermission(!allowed, for: note) }
                    Button("Remove custom setting") { setPermission(nil, for: note) }
                        .disabled(keyPermissions?[note] == nil)
                    if filter.map.tuning.repeatsAtOctave {
                        Menu("All Octaves") {
                            Button("Lock All Octaves") { setPermission(false, for: note, allOctaves: true) }
                            Button("Unlock All Octaves") { setPermission(true, for: note, allOctaves: true) }
                        }
                        .help("Set this key’s permissions in every matching octave.")
                    }
                }
                if let tuning = filter.worldKeyTuning(note) {
                    WorldKeyCentsEditor(tuning: tuning, custom: centOverrides?[note] != nil, audition: audition,
                                        apply: { setCents($0, for: note) },
                                        applyAllOctaves: filter.map.tuning.repeatsAtOctave ? { setCents($0, for: note, allOctaves: true) } : nil)
                        .id("\(keyScope)|\(note)")
                } else if filter.usesWorldMPE && !allowed {
                    Text("Unlock this key to edit its pitch.").font(.caption)
                }
            }
        } else {
            BasicPianoOctaveView(start: start, state: { note in
                .init(filter.guideDisposition(note))
            }, tuningLabel: tuningLabel)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("Scale keys in this octave")
            .accessibilityValue(pianoSummary(filter, start: start, tuningLabel: tuningLabel))
        }
    }

    private func pianoSummary(_ filter: PhysicalKeyboardScaleLock, start: Int, tuningLabel: ((Int) -> String)?) -> String {
        if filter.mode == .free || filter.guideMap == nil { return "All keys play their original pitches." }
        let notes = start..<min(start + 12, 128)
        func names(_ disposition: PracticeKeyDisposition) -> String {
            notes.filter { filter.guideDisposition($0) == disposition }
                .compactMap { note -> String? in
                    guard let name = try? MusicTheory.noteName(midi: note) else { return nil }
                    return name + (tuningLabel.map { " " + $0(note) } ?? "")
                }.joined(separator: ", ")
        }
        let members = names(.member)
        let unlocks = names(.manualUnlock)
        if members.isEmpty && unlocks.isEmpty {
            return filter.mode == .locked ? "No playable keys in this octave." : "No scale members in this octave."
        }
        let unlockedKeys = unlocks.isEmpty ? "" : "Manually unlocked: \(unlocks)."
        return [members, unlockedKeys].filter { !$0.isEmpty }.joined(separator: ". ")
    }

    private func openCameraTuning(_ snapshot: HandStudioKeyboardTuning) {
        guard !openingCameraTuning else { return }
        openingCameraTuning = true
        Task { @MainActor in
            defer { openingCameraTuning = false }
            do {
                let base = try await RemoteLoopbackPageServer.localWebcamMusicURL()
                let url = try snapshot.playerURL(base: base)
                guard NSWorkspace.shared.open(url) else { throw URLError(.cannotOpenFile) }
                cameraTuningStatus = "Opened Hand Studio with the current keyboard tuning. Select Start camera to play."
            } catch { cameraTuningStatus = "Could not open the camera tuning. " + error.localizedDescription }
        }
    }

    private func saveCameraTuning(_ snapshot: HandStudioKeyboardTuning) {
        let panel = NSSavePanel()
        panel.allowedContentTypes = [.json]
        panel.nameFieldStringValue = "Tihulu-Camera-Tuning.json"
        guard panel.runModal() == .OK, let url = panel.url else { return }
        do {
            try snapshot.data().write(to: url, options: .atomic)
            cameraTuningStatus = "Saved current keyboard tuning. Import the JSON in Hand Studio on the playing device."
        } catch { cameraTuningStatus = error.localizedDescription }
    }
}
private struct WorldKeyCentsEditor: View {
    let tuning: PhysicalKeyboardScaleLock.WorldKeyTuning
    let custom: Bool
    let apply: (Double?) -> Void
    let applyAllOctaves: ((Double) -> Void)?
    @State private var draft: String
    let audition: WorldAuditionPlayer

    init(tuning: PhysicalKeyboardScaleLock.WorldKeyTuning, custom: Bool, audition: WorldAuditionPlayer,
         apply: @escaping (Double?) -> Void, applyAllOctaves: ((Double) -> Void)?) {
        self.tuning = tuning
        self.custom = custom
        self.audition = audition
        self.apply = apply
        self.applyAllOctaves = applyAllOctaves
        _draft = State(initialValue: Self.format(tuning.cents))
    }

    static func format(_ cents: Double) -> String {
        String(format: "%+.2f", abs(cents) < 0.005 ? 0 : cents)
    }

    private var value: Double? {
        let text = draft.trimmingCharacters(in: .whitespacesAndNewlines).replacingOccurrences(of: ",", with: ".")
        guard let value = Double(text), tuning.editableRange.contains(value) else { return nil }
        return value
    }

    var body: some View {
        let anchor = (try? MusicTheory.noteName(midi: tuning.anchor)) ?? "MIDI \(tuning.anchor)"
        VStack(alignment: .leading, spacing: 4) {
            HStack {
                TextField("Cents from \(anchor)", text: $draft)
                    .textFieldStyle(.roundedBorder).frame(maxWidth: 210)
                    .onSubmit { if let value { apply(value) } }
                Button("Apply cents") { if let value { apply(value) } }.disabled(value == nil)
                if let applyAllOctaves {
                    Button("Apply to All Octaves") { if let value { applyAllOctaves(value) } }
                        .disabled(value == nil)
                        .help("Copy the offset to this degree in every octave where it fits. Key locks stay in effect.")
                }
            }
            HStack {
                Button("Hear applied key") { audition.play { tuning.auditionWAV() } }
                    .help("Play this key’s saved tuning through Mac audio.")
                Button("Restore preset cents") { apply(nil); draft = Self.format(tuning.presetCents) }
                    .disabled(!custom)
            }
            Text("Applied \(Self.format(tuning.cents))¢ · preset \(Self.format(tuning.presetCents))¢ · range \(Int(tuning.editableRange.lowerBound)) to \(Int(tuning.editableRange.upperBound))¢")
                .font(.caption).foregroundStyle(.secondary)
            if value == nil { Text("Enter a number within the displayed range.").font(.caption) }
        }
        .onChange(of: tuning.cents) { draft = Self.format($0); audition.stop() }
        .onDisappear { audition.stop() }
    }
}
#endif
