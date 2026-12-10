#if os(macOS)
import AppKit
import SwiftUI
import NoSpeakerCore
import NoSpeakerMac

/// The built-in manual has its own tuning and output. Editing it never changes
/// the selected MIDI keyboard, its per-key tuning edits, or the chord bank.
@MainActor
struct NativeScaleStudioView: View {
    @EnvironmentObject private var studio: StudioController
    let openEditor: () -> Void

    var body: some View {
        ScaleStudioManual(player: studio.scaleStudioPlayer, allowPlaying: !studio.uiInspection,
                          openEditor: openEditor)
    }
}

private enum ManualFamily: String, CaseIterable { case classical = "Classical", jazz = "Jazz", world = "World" }

@MainActor
private struct ScaleStudioManual: View {
    @ObservedObject var player: NativeScaleStudioPlayer
    let allowPlaying: Bool
    let openEditor: () -> Void
    @AppStorage("macStudioLanguage") private var language = "en"
    @AppStorage("TIHULU.scaleManual.family.v1") private var family = ManualFamily.classical
    @AppStorage("TIHULU.scaleManual.classical.v1") private var classical = ChordScale.major
    @AppStorage("TIHULU.scaleManual.jazz.v1") private var jazz = JazzScalePreset.dorian
    @AppStorage("TIHULU.scaleManual.world.v1") private var worldID = "tr.hicaz-a"
    @AppStorage("TIHULU.scaleManual.tonic.v1") private var tonic = 0
    @AppStorage("TIHULU.scaleManual.octave.v1") private var octave = 4
    @AppStorage("TIHULU.scaleManual.lock.v1") private var locked = true
    @AppStorage("TIHULU.scaleManual.output.v1") private var output = ScaleStudioOutput.sound
    @State private var viewID = UUID()
    @State private var editing = false
    @State private var editKey = 60
    @State private var centsText = ""
    @State private var keyEnabled = true
    @State private var panelExpanded = false
    @AppStorage("TIHULU.scaleManual.keyEdits.v1") private var savedEdits = Data()

    private typealias Library = [String: [Int: ScalePianoKeys.Edit]]
    private var scope: String {
        let id: String = switch family {
        case .classical: classical.rawValue
        case .jazz: jazz.rawValue
        case .world: worldID
        }
        return family.rawValue + "/" + id + "/" + String(tonic)
    }

    private var editLibrary: Library? {
        if savedEdits.isEmpty { return [:] }
        return try? JSONDecoder().decode(Library.self, from: savedEdits)
    }

    private var world: WorldTuningPreset? { WorldTuningLibrary.preset(id: worldID) }
    private var map: PhysicalKeyboardScaleMap? {
        let root = 60 + min(11, max(0, tonic))
        switch family {
        case .classical: return .standardLock(intervals: classical.intervals, root: root)
        case .jazz: return .standardLock(intervals: jazz.intervals, root: root)
        case .world: return world?.keyboardMap(root: root, includeFiniteSpan: true)
        }
    }
    private var first: Int { 12 * (min(9, max(-1, octave)) + 1) }
    private var sounding: ScalePianoKeys.Pitch? { player.owner == viewID ? player.current : nil }
    private func t(_ key: String) -> String { macStudioText(key, language: language) }
    private func name(_ note: Int) -> String { (try? MusicTheory.noteName(midi: note)) ?? "–" }
    private var selection: String {
        switch family {
        case .classical: classical.rawValue
        case .jazz: jazz.title
        case .world: world?.name ?? worldID
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            VStack(alignment: .leading, spacing: 8) {
                HStack {
                    Label("Scale Piano", systemImage: "pianokeys").font(.headline)
                    Spacer(minLength: 4)
                    if let sounding {
                        Text(name(Int(sounding.anchor)) + String(format: "  %+.1f¢", sounding.cents))
                            .font(.callout.monospacedDigit())
                    } else {
                        Text("C\(min(9, max(-1, octave)))").font(.callout.monospacedDigit())
                    }
                }
                keys
                HStack {
                    HStack(spacing: 4) {
                        Button { octave -= 1 } label: { Image(systemName: "minus") }
                            .disabled(octave <= -1).accessibilityLabel(t("Previous octave"))
                        Text(t("Octave") + " \(octave)").font(.caption.monospacedDigit())
                        Button { octave += 1 } label: { Image(systemName: "plus") }
                            .disabled(octave >= 9).accessibilityLabel(t("Next octave"))
                    }.buttonStyle(.borderless)
                    Spacer()
                    Toggle(t("Sustain"), isOn: Binding(get: { player.owner == viewID && player.sustain },
                        set: { player.setSustain($0, owner: viewID) })).toggleStyle(.checkbox).disabled(!allowPlaying)
                    Toggle(t("Scale lock"), isOn: $locked).toggleStyle(.checkbox)
                }
            }
            .padding(10)
            .foregroundStyle(Color.white)
            .background(Color(red: 0.095, green: 0.195, blue: 0.177),
                        in: RoundedRectangle(cornerRadius: 9))
            Text(t("Hold or slide to play. Click the piano, then use A W S E D F T G Y H U J K for chords."))
                .font(.caption).foregroundStyle(.secondary)
            soundSelector
            Picker(t("Scale library"), selection: $family) {
                ForEach(ManualFamily.allCases, id: \.self) { Text(t($0.rawValue)).tag($0) }
            }.pickerStyle(.segmented)
            switch family {
            case .classical:
                Picker(t("Scale"), selection: $classical) {
                    ForEach([ChordScale.major, .naturalMinor, .harmonicMinor, .melodicMinor]) { item in Text(t(item.rawValue)).tag(item) }
                }
            case .jazz:
                Picker(t("Scale"), selection: $jazz) {
                    ForEach(JazzScalePreset.allCases) { item in Text(item.title).tag(item) }
                }
            case .world:
                Picker(t("Scale / makam"), selection: $worldID) {
                    ForEach(WorldTuningPreset.Region.allCases, id: \.self) { region in
                        Section(region.rawValue) {
                            ForEach(WorldTuningLibrary.presets.filter { $0.region == region }) { preset in
                                Text(preset.name).tag(preset.id)
                            }
                        }
                    }
                }
            }
            HStack {
                Picker(t("Tonic"), selection: $tonic) {
                    ForEach(0..<12, id: \.self) { note in Text(Self.names[note]).tag(note) }
                }
                Picker(t("Output"), selection: $output) {
                    ForEach(ScaleStudioOutput.allCases, id: \.self) { out in Text(t(out.rawValue)).tag(out) }
                }
            }
            DisclosureGroup(t("Edit a key"), isExpanded: $editing) {
                VStack(alignment: .leading, spacing: 7) {
                    Text(t("Select a key on the piano to edit it. Edits are saved for this scale and tonic."))
                        .font(.caption)
                    if let base = ScalePianoKeys.pitch(editKey, map: map, locked: false), editLibrary != nil {
                        Text(name(editKey) + " · " + t("MIDI anchor") + " " + name(Int(base.anchor)))
                            .font(.callout.monospacedDigit())
                        HStack {
                            TextField(t("Cents from anchor"), text: $centsText)
                                .frame(maxWidth: 148).onSubmit { saveEdit(restore: false) }
                            Toggle(t("Allow key"), isOn: $keyEnabled).toggleStyle(.checkbox)
                        }
                        HStack {
                            Button(t("Apply tuning")) { saveEdit(restore: false) }.disabled(draftEdit == nil)
                            Button(t("Restore key")) { saveEdit(restore: true) }
                                .disabled(editLibrary?[scope]?[editKey] == nil)
                        }
                    } else {
                        Text(t("This key or its saved tuning is unavailable.")).font(.caption)
                    }
                }.frame(maxWidth: .infinity, alignment: .leading).padding(.top, 6)
            }
            if output.sendsMIDI {
                HStack {
                    Text(NativeScaleStudioPlayer.portName).font(.caption.monospaced()).textSelection(.enabled)
                    Spacer(minLength: 4)
                    if player.connected && player.owner == viewID {
                        Text(t("MIDI ready")).font(.caption)
                    } else {
                        Button(t("Connect MIDI")) { player.connect(viewID) }.disabled(!allowPlaying)
                    }
                }
                Text(t("Choose this source in your DAW. Receive channels 2–9 with a two-semitone pitch bend range for independently tuned notes."))
                    .font(.caption).foregroundStyle(.secondary)
            }
            if player.owner == viewID, let error = player.error {
                Label(t(error), systemImage: "exclamationmark.triangle").font(.callout).textSelection(.enabled)
            }
            DisclosureGroup(t("MIDI panel"), isExpanded: $panelExpanded) {
                if panelExpanded { midiPanel.frame(height: 440).padding(.top, 6) }
            }
            Button(t("USB keyboard and tuning editor"), action: openEditor).buttonStyle(.link)
        }
        .onChange(of: editing) { opened in
            player.leave(viewID)
            if opened {
                if !(first...(first + 12)).contains(editKey) { editKey = first }
                loadEdit()
            }
        }
        .onChange(of: scope) { _ in loadEdit() }
        .onChange(of: editKey) { _ in loadEdit() }
        .onChange(of: savedEdits) { _ in player.leave(viewID); loadEdit() }
        .onChange(of: selection) { _ in player.leave(viewID) }
        .onChange(of: family) { _ in player.leave(viewID) }
        .onChange(of: tonic) { _ in player.leave(viewID) }
        .onChange(of: octave) { _ in player.leave(viewID); editKey = first; loadEdit() }
        .onChange(of: locked) { _ in player.leave(viewID); loadEdit() }
        .onChange(of: output) { _ in player.leave(viewID) }
        .onDisappear { player.leave(viewID) }
    }

    private var soundSelector: some View {
        let session = player.panelSession
        let title = language == "tr" ? "Dahili ses" : "Built-in sound"
        let selected = ScaleSoundBank.patch(id: player.soundID)?.name(language: language) ?? player.soundID
        return VStack(alignment: .leading, spacing: 4) {
            HStack {
                Text(title)
                Menu {
                    ForEach(ScaleSoundBank.groups) { group in
                        Menu(group.name(language: language)) {
                            ForEach(ScaleSoundBank.patches.filter { $0.group == group.id }) { patch in
                                Button {
                                    _ = player.selectSound(patch.id, owner: viewID, session: session)
                                } label: {
                                    if patch.id == player.soundID {
                                        Label(patch.name(language: language), systemImage: "checkmark")
                                    } else {
                                        Text(patch.name(language: language))
                                    }
                                }
                            }
                        }
                    }
                } label: {
                    Text(selected)
                }
                .accessibilityLabel(Text(title))
                .accessibilityValue(Text(selected))
            }
            .disabled(!allowPlaying || !output.playsSound || !player.panelAvailable(for: viewID))
            if output == .midi {
                Text(language == "tr" ? "MIDI sesi i\u{00e7}in al\u{0131}c\u{0131} uygulamadaki enstr\u{00fc}man\u{0131} se\u{00e7}in."
                     : "For MIDI sound, choose the instrument in the receiving app.")
                    .font(.caption).foregroundStyle(.secondary)
            } else if let patch = ScaleSoundBank.patch(id: player.soundID) {
                Text(patch.kind == .sample
                     ? (language == "tr" ? "Ger\u{00e7}ek kanun kay\u{0131}tlar\u{0131}" : "Recorded Kanun samples")
                     : (language == "tr" ? "Modellenmi\u{015f} enstr\u{00fc}man sesi" : "Modeled instrument sound"))
                    .font(.caption).foregroundStyle(.secondary)
            }
        }
    }

    private var midiPanel: some View {
        let frozen = player.panelSession
        return NativeMIDIPanel(studio: "scale", snapshot: {
            guard player.panelSession == frozen else { return nil }
            let mode = output == .sound ? "internal" : output == .both ? "both" : "midi"
            let route = NativeMIDIPanel.route(id: "keyboard", label: "Scale Piano", channel: 1, mode: mode,
                available: allowPlaying && player.panelAvailable(for: viewID),
                actions: ["pitch", "sustain", "volume", "expression", "pan"],
                range: player.panelNoteRange, rangeAvailable: true)
            return ["routes": [route], "port": NativeScaleStudioPlayer.portName, "language": language,
                    "storageKey": "tihulu-native-scale-panel", "profile": NativeStudioMIDIBridge.pocketInstrumentContext]
        }, control: { command, owner, release in
            guard allowPlaying else { return false }
            return player.sendPanel(command, owner: owner, view: viewID, session: frozen, output: output, release: release)
        }, setRange: { range in
            allowPlaying && player.setPanelRange(range, view: viewID, session: frozen)
        }, release: { owner in
            player.releasePanel(owner, view: viewID, session: frozen, output: output)
        }).id(frozen.uuidString + "/" + output.rawValue + "/" + language)
    }

    private var draftEdit: ScalePianoKeys.Edit? {
        guard let value = Double(centsText.replacingOccurrences(of: ",", with: ".")),
              let base = ScalePianoKeys.pitch(editKey, map: map, locked: false),
              value.isFinite, (-1200...1200).contains(value),
              (0...127).contains(Double(base.anchor) + value / 100) else { return nil }
        return ScalePianoKeys.Edit(cents: value, enabled: keyEnabled)
    }

    private func loadEdit() {
        let stored = editLibrary?[scope]?[editKey]
        let base = ScalePianoKeys.pitch(editKey, map: map, locked: false)
        centsText = String(stored?.cents ?? base?.cents ?? 0)
        keyEnabled = stored?.enabled ?? (ScalePianoKeys.pitch(editKey, map: map, locked: locked) != nil)
    }

    private func saveEdit(restore: Bool) {
        guard var library = editLibrary else { return }
        var entries = library[scope] ?? [:]
        if restore { entries.removeValue(forKey: editKey) }
        else if let draftEdit { entries[editKey] = draftEdit }
        else { return }
        library[scope] = entries.isEmpty ? nil : entries
        guard let data = try? JSONEncoder().encode(library) else { return }
        savedEdits = data
    }

    private static let names = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"]
    private var keys: some View {
        let stored = editLibrary
        let tuning = stored == nil ? nil : map
        let edits = stored?[scope] ?? [:]
        let keys = ScalePianoKeys.layout
        return GeometryReader { geometry in
            let size = geometry.size
            ZStack(alignment: .topLeading) {
                ForEach(keys, id: \.offset) { key in
                    let midi = first + key.offset
                    let pitch = ScalePianoKeys.pitch(midi, map: tuning, locked: locked, edit: edits[midi])
                    let playable = pitch.map { player.accepts($0) } ?? false
                    let dark = key.black
                    let isOn = editing ? editKey == midi : player.owner == viewID && player.soundingKeys.contains(midi)
                    let fill = isOn ? Color.teal : dark ? Color(white: 0.15) : !playable ? Color(white: 0.75) : Color(white: 0.98)
                    RoundedRectangle(cornerRadius: 3)
                        .fill(fill)
                        .overlay(alignment: .bottom) {
                            if !dark {
                                Text(midi <= 127 ? name(midi) : "").font(.caption2.bold())
                                    .foregroundStyle(isOn ? Color.white : Color.black.opacity(playable ? 0.75 : 0.36)).padding(.bottom, 4)
                            } else if playable {
                                Circle().fill(Color.mint).frame(width: 4, height: 4).padding(.bottom, 6)
                            }
                        }
                        .frame(width: max(1, key.width * size.width - 1), height: key.height * size.height)
                        .offset(x: key.x * size.width)
                        .accessibilityHidden(true)
                }
                ManualPointerCapture(
                    down: { id, offset in
                        if editing {
                            if let offset, first + offset <= 127 { editKey = first + offset }
                            return
                        }
                        guard allowPlaying else { return }
                        player.begin(viewID, gesture: id, pitch: offset.flatMap { ScalePianoKeys.pitch(first + $0, map: tuning, locked: locked, edit: edits[first + $0]) }, output: output)
                    },
                    moved: { id, offset in
                        guard !editing else { return }
                        player.move(viewID, gesture: id, pitch: offset.flatMap { ScalePianoKeys.pitch(first + $0, map: tuning, locked: locked, edit: edits[first + $0]) }, output: output)
                    },
                    up: { player.end(viewID, gesture: $0) },
                    blur: { player.releaseInput(viewID) }, leave: { player.leave(viewID) }
                ).frame(width: size.width, height: size.height).accessibilityHidden(true)
            }
        }
        .frame(height: 104)
        .background(StudioLayoutMarker("native-scale-piano"))
        .accessibilityRepresentation {
            HStack {
                ForEach(keys.sorted { $0.offset < $1.offset }, id: \.offset) { key in
                    let midi = first + key.offset
                    if editing, midi <= 127 {
                        Button(name(midi)) { editKey = midi }
                    } else if let pitch = ScalePianoKeys.pitch(midi, map: tuning, locked: locked, edit: edits[midi]), allowPlaying, player.accepts(pitch) {
                        Button(name(midi)) {
                            let id = UUID()
                            player.begin(viewID, gesture: id, pitch: pitch, output: output)
                            Task { @MainActor in
                                try? await Task.sleep(for: .milliseconds(300))
                                player.end(viewID, gesture: id)
                            }
                        }
                    }
                }
            }
        }
    }
}

/// Capture stays with the original view through a drag. Window focus loss,
/// removal, and mouse-up release the exact gesture that acquired the note.
@MainActor
private struct ManualPointerCapture: NSViewRepresentable {
    let down: (UUID, Int?) -> Void
    let moved: (UUID, Int?) -> Void
    let up: (UUID) -> Void
    let blur: () -> Void
    let leave: () -> Void
    func makeNSView(context: Context) -> Surface { Surface() }
    func updateNSView(_ view: Surface, context: Context) { view.actions = self }

    final class Surface: NSView {
        var actions: ManualPointerCapture?
        var gesture: UUID?
        var typing: [UInt16: UUID] = [:]
        private let letters = Array("awsedftgyhujk")
        override var acceptsFirstResponder: Bool { true }
        override var isFlipped: Bool { true }

        private func key(_ event: NSEvent) -> Int? {
            let point = convert(event.locationInWindow, from: nil)
            guard bounds.width > 0, bounds.height > 0 else { return nil }
            return ScalePianoKeys.offset(atX: point.x / bounds.width, y: point.y / bounds.height)
        }
        override func keyDown(with event: NSEvent) {
            let modifiers = event.modifierFlags.intersection([.command, .option, .control])
            guard modifiers.isEmpty, let text = event.charactersIgnoringModifiers?.lowercased(), text.count == 1,
                  let character = text.first, let offset = letters.firstIndex(of: character) else {
                super.keyDown(with: event)
                return
            }
            guard !event.isARepeat, typing[event.keyCode] == nil else { return }
            let id = UUID()
            typing[event.keyCode] = id
            actions?.down(id, offset)
        }
        override func keyUp(with event: NSEvent) {
            if let id = typing.removeValue(forKey: event.keyCode) { actions?.up(id) }
            else { super.keyUp(with: event) }
        }
        override func resignFirstResponder() -> Bool {
            for id in typing.values { actions?.up(id) }
            typing.removeAll()
            return super.resignFirstResponder()
        }
        override func mouseDown(with event: NSEvent) {
            window?.makeFirstResponder(self)
            if let gesture { actions?.up(gesture) }
            let id = UUID()
            gesture = id
            actions?.down(id, key(event))
        }
        override func mouseDragged(with event: NSEvent) {
            if let gesture { actions?.moved(gesture, key(event)) }
        }
        override func mouseUp(with event: NSEvent) {
            if let gesture { actions?.up(gesture) }
            gesture = nil
        }
        override func viewWillMove(toWindow newWindow: NSWindow?) {
            if let old = window {
                NotificationCenter.default.removeObserver(self, name: NSWindow.didResignKeyNotification, object: old)
                NotificationCenter.default.removeObserver(self, name: NSWindow.willCloseNotification, object: old)
                if old !== newWindow { releaseInput(closing: true) }
            }
            super.viewWillMove(toWindow: newWindow)
            if let newWindow {
                for name in [NSWindow.didResignKeyNotification, NSWindow.willCloseNotification] {
                    NotificationCenter.default.addObserver(self, selector: #selector(windowActivityEnded(_:)), name: name, object: newWindow)
                }
            }
        }
        @objc private func windowActivityEnded(_ notification: Notification) {
            releaseInput(closing: notification.name == NSWindow.willCloseNotification)
        }
        private func releaseInput(closing: Bool) {
            gesture = nil
            typing.removeAll()
            if closing { actions?.leave() } else { actions?.blur() }
        }
    }
}
#endif
