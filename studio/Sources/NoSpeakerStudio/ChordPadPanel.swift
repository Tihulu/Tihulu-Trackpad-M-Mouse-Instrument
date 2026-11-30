#if os(macOS)
import Foundation
import SwiftUI
import NoSpeakerCore

struct SharedNoteOutputSetting: View {
    @EnvironmentObject private var studio: StudioController
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Toggle("Shared Chord Pads + Touch Bar + Xbox (experimental)", isOn: Binding(
                get: { studio.sharedNoteOutputEnabled },
                set: { studio.setSharedNoteOutputEnabled($0) }
            )).disabled(studio.liveNoteOwnsHaptics)
            Text("Off by default. Enable before arming Trackpad/Both output. Chord Pads, Touch Bar and native gamepad-only Builder can share one six-tone budget. Other haptic engines remain exclusive. Panic resets this setting.")
                .font(.caption).foregroundStyle(.secondary)
        }
    }
}

struct ChordPadPanel: View {
    @EnvironmentObject private var studio: StudioController
    let compact: Bool
    var openKeyboardGuide: Bool = false
    @Environment(\.studioInterfaceDensity) private var interfaceDensity
    @State private var advanced: Bool?
    @State private var editSlot: Int?
    @State private var presetRoot = 60
    @State private var presetQuality: ChordVoicingPreset = .major
    private var advancedBinding: Binding<Bool> {
        Binding(get: { advanced ?? interfaceDensity.expandsAdvancedByDefault }, set: { advanced = $0 })
    }
    @State private var customName = ""
    @State private var customNotes = ""
    @State private var editError = ""

    private func binding<T>(_ key: WritableKeyPath<ChordBank, T>) -> Binding<T> {
        Binding(get: { studio.chordBank[keyPath: key] }, set: { value in
            var bank = studio.chordBank
            bank[keyPath: key] = value
            studio.updateChordBank(bank)
        })
    }

    var body: some View {
        if compact {
            content
        } else {
            ScrollViewReader { proxy in
                ScrollView { content.padding(24) }
                    .onAppear {
                        if openKeyboardGuide { proxy.scrollTo("keyboard-scale-guide", anchor: .top) }
                    }
            }
        }
    }

    private var content: some View {
        VStack(alignment: .leading, spacing: compact ? 8 : 16) {
            HStack {
                Text("Chord Pads").font(compact ? .headline : .largeTitle.bold())
                Spacer()
                Text(studio.chordStatus).font(.caption).foregroundStyle(.secondary).lineLimit(2)
                if studio.progressionRunning {
                    Button("Stop progression") { studio.stopChordProgression() }
                }
                Button(studio.chordArmed ? "Disarm" : "Arm Output") {
                    if studio.chordArmed { studio.disarmChordPads() }
                    else { studio.armChordPads() }
                }.buttonStyle(.borderedProminent)
                Button("Release All") { studio.releaseChordPads() }
            }
            if !compact {
                Text("Choose a key, play or assign voicings, and select MIDI, Trackpad or Both. For MIDI use the dedicated TIHULU Chord Pads DAW input and a separate track/channel.")
                    .font(.callout).foregroundStyle(.secondary)
                GroupBox("Output") {
                    VStack(alignment: .leading, spacing: 8) {
                        Picker("Destination", selection: Binding(
                            get: { studio.chordBank.effectiveOutput },
                            set: { output in
                                var bank = studio.chordBank
                                bank.output = output
                                studio.updateChordBank(bank)
                            }
                        )) {
                            ForEach(MusicalOutput.allCases) { Text($0.rawValue).tag($0) }
                        }.pickerStyle(.segmented).disabled(studio.chordArmed)
                        DisclosureGroup("Advanced output and MIDI settings", isExpanded: advancedBinding) {
                        if studio.chordBank.effectiveOutput.sendsMIDI {
                            Toggle("Dedicated MPE tuning (experimental)", isOn: Binding(
                                get: { studio.chordBank.microtonalMPE == true },
                                set: { enabled in
                                    var bank = studio.chordBank
                                    bank.microtonalMPE = enabled
                                    studio.updateChordBank(bank)
                                }
                            )).disabled(studio.chordArmed)
                            if studio.chordBank.microtonalMPE == true {
                                Text("Use only the TIHULU Chord MPE source with an MPE-compatible receiver. Lower zone: 15 member channels, ±2 semitone bend range. The ordinary MIDI channel setting is bypassed. Configure the receiver before arming; re-arm after changing the receiver.")
                                    .font(.caption).foregroundStyle(.secondary)
                            }
                        }
                        SharedNoteOutputSetting()
                        Text("Trackpad uses up to six tones with octave folding. Standard MIDI retains the complete voicing; dedicated MPE supports up to 15 simultaneous notes. Other legacy haptic performances require disarming first.")
                            .font(.caption).foregroundStyle(.secondary)
                        }
                    }.padding(8)
                }
                GroupBox("Harmony") {
                    VStack(alignment: .leading, spacing: 10) {
                        HStack {
                            Picker("Root", selection: binding(\.root)) {
                                ForEach(36...71, id: \.self) { note in
                                    Text((try? MusicTheory.noteName(midi: note)) ?? String(note)).tag(note)
                                }
                            }
                            Picker("Built-in scale", selection: binding(\.scale)) {
                                ForEach(ChordScale.allCases) { Text($0.rawValue).tag($0) }
                            }.disabled(studio.chordBank.customScale != nil)
                        }
                        HStack {
                            Picker("Voicing", selection: binding(\.stack)) {
                                ForEach(ChordStack.allCases) { Text($0.rawValue).tag($0) }
                            }
                            Stepper("Inversion \(studio.chordBank.inversion)", value: binding(\.inversion), in: 0...2)
                        }
                        if advancedBinding.wrappedValue {
                        HStack {
                            Stepper("MIDI channel \(studio.chordBank.channel)", value: binding(\.channel), in: 1...16)
                                .disabled(studio.chordBank.usesMPE)
                            Stepper("Velocity \(studio.chordBank.velocity)", value: binding(\.velocity), in: 1...127)
                        }
                        }
                        HStack {
                            Toggle("Latch / toggle chords", isOn: binding(\.latch))
                            if !studio.chordBank.latch {
                                Stepper("Gate \(studio.chordBank.gateMS) ms", value: binding(\.gateMS), in: 100...2000, step: 100)
                            }
                        }
                        Text("Built-in makam-inspired options are equal-tempered pitch collections. Custom tuning is an arranging tool, not authentic makam seyir or traditional chord rules.")
                            .font(.caption).foregroundStyle(.secondary)
                    }.padding(8).disabled(studio.chordArmed)
                }
                if openKeyboardGuide {
                    CustomScalePanel(openKeyboardGuide: true)
                        .disabled(studio.chordArmed)
                        .id("keyboard-scale-guide")
                } else if advancedBinding.wrappedValue || studio.chordBank.customScale != nil {
                    CustomScalePanel().disabled(studio.chordArmed)
                }
            } else {
                Text(compactSummary)
                    .font(.caption).foregroundStyle(.secondary)
            }
            padGrid
            if !compact {
                ChordProgressionPanel()
                Text("Custom chords stay fixed when you change the scale. Disarm before editing. Settings are saved locally; no notes or output resume on launch.")
                    .font(.caption).foregroundStyle(.secondary)
            }
        }
        .sheet(isPresented: Binding(get: { editSlot != nil }, set: { if !$0 { editSlot = nil } })) {
            VStack(alignment: .leading, spacing: 12) {
                Text("Assign custom chord").font(.title2.bold())
                HStack {
                    Picker("Root", selection: $presetRoot) {
                        ForEach(36...84, id: \.self) { note in
                            Text((try? MusicTheory.noteName(midi: note)) ?? String(note)).tag(note)
                        }
                    }
                    Picker("Chord type", selection: $presetQuality) {
                        ForEach(ChordVoicingPreset.allCases) { quality in
                            Text(quality.rawValue).tag(quality)
                        }
                    }
                }
                Button("Use chord type") {
                    guard let pad = presetQuality.pad(root: presetRoot) else { return }
                    customName = pad.name
                    customNotes = pad.notes.map(String.init).joined(separator: ", ")
                    editError = ""
                }
                Divider()
                Text("Or enter your own voicing").font(.caption)
                TextField("Chord name", text: $customName)
                TextField("Notes or MIDI numbers", text: $customNotes)
                Text("Enter 1–8 distinct notes, separated by commas or spaces. Examples: C4 E4 G4 B4 or 60, 64, 67, 71.")
                    .font(.caption).foregroundStyle(.secondary)
                if !editError.isEmpty { Text(editError).foregroundStyle(.red) }
                HStack {
                    Spacer()
                    Button("Cancel") { editSlot = nil }
                    Button("Assign") { saveCustom() }.buttonStyle(.borderedProminent)
                }
            }.padding(24).frame(width: 420)
        }
        .onDisappear { studio.releaseManualChordPadsOnDisappear() }
    }

    private var compactSummary: String {
        let bank = studio.chordBank
        return [bank.scaleName, bank.effectiveOutput.rawValue,
                bank.latch ? "Latch" : "Timed gate", "Ch " + String(bank.channel)].joined(separator: " · ")
    }

    private var padGrid: some View {
        let columns = Array(repeating: GridItem(.flexible(), spacing: 6), count: compact ? 8 : 4)
        return LazyVGrid(columns: columns, spacing: 8) {
            ForEach(0..<ChordBank.padCount, id: \.self) { slot in
                if let pad = studio.chordBank.pad(at: slot) {
                    padCell(slot: slot, pad: pad)
                }
            }
        }
    }

    private func padCell(slot: Int, pad: ChordPad) -> some View {
        let isCustom = studio.chordBank.overrides[slot] != nil
        let label = (isCustom ? "Custom " : "Pad ") + String(slot + 1)
        let active = studio.chordActiveSlots.contains(slot)
        let accessibility = "Chord pad " + String(slot + 1) + ", " + pad.name + ", " + pad.noteNames
        return VStack(spacing: 4) {
            Button { studio.triggerChordPad(slot) } label: {
                VStack(spacing: 4) {
                    Text(pad.name).font(.headline).lineLimit(1)
                    if !compact { Text(pad.noteNames).font(.caption).lineLimit(2) }
                    Text(label).font(.caption2)
                }.frame(maxWidth: .infinity, minHeight: compact ? 38 : 64)
            }
            .buttonStyle(.borderedProminent)
            .tint(active ? Color.green : Color.accentColor)
            .disabled(!studio.chordArmed)
            .accessibilityLabel(accessibility)
            if !compact {
                padEditorButtons(slot: slot, pad: pad, isCustom: isCustom)
                if studio.chordProgression.arpeggio != nil {
                    Button("Arp") { studio.startChordProgression(singleSlot: slot) }
                        .disabled(!studio.chordArmed || studio.progressionRunning)
                        .accessibilityLabel("Arpeggiate " + pad.name)
                }
            }
        }
    }

    private func padEditorButtons(slot: Int, pad: ChordPad, isCustom: Bool) -> some View {
        HStack {
            Button("Assign") {
                editSlot = slot
                customName = pad.name
                presetRoot = min(84, max(36, pad.notes.min() ?? studio.chordBank.root))
                presetQuality = .major
                customNotes = pad.notes.map(String.init).joined(separator: ", ")
                editError = ""
            }
            if isCustom {
                Button("Reset") {
                    var bank = studio.chordBank
                    bank.overrides.removeValue(forKey: slot)
                    studio.updateChordBank(bank)
                }
            }
        }.disabled(studio.chordArmed)
    }

    private func saveCustom() {
        guard let slot = editSlot, !studio.chordArmed else { return }
        guard let notes = ChordPad.parseNotes(customNotes) else {
            editError = "Enter 1–8 distinct valid notes or MIDI numbers."
            return
        }
        let pad = ChordPad(name: customName.trimmingCharacters(in: .whitespacesAndNewlines), notes: notes)
        guard pad.isValid else {
            editError = "Enter a valid chord name."
            return
        }
        var bank = studio.chordBank
        bank.overrides[slot] = pad
        studio.updateChordBank(bank)
        editSlot = nil
    }
}
#endif
