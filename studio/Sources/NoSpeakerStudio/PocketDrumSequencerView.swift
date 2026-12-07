#if os(macOS)
import SwiftUI
import NoSpeakerCore

/// Both editors bind to the current workspace. Inspecting or editing a step never arms an output.
struct PocketDrumSequencerView: View {
    @Binding var draft: DrumDraft
    var openFullEditor: (() -> Void)? = nil
    @EnvironmentObject private var studio: StudioController
    @AppStorage("macStudioLanguage") private var language = "en"
    @State private var failure: String?

    init(draft: Binding<DrumDraft>, openFullEditor: (() -> Void)? = nil) {
        _draft = draft
        self.openFullEditor = openFullEditor
    }

    private func word(_ key: String) -> String { macStudioText(key, language: language) }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                Label(word("Drum sequencer"), systemImage: "circle.grid.cross").font(.title2.bold())
                Spacer()
                if let openFullEditor {
                    Button(word("Open full sequencer"), action: openFullEditor).buttonStyle(.link)
                }
            }
            ViewThatFits(in: .horizontal) {
                HStack(spacing: 16) { transport }
                VStack(alignment: .leading, spacing: 6) { transport }
            }
            if let issue = failure ?? (studio.pocketDrumsPlaying ? nil : studio.pocketDrumBlockReason(draft)) {
                Text(word(issue)).font(.callout).foregroundStyle(.secondary)
            }
            StudioDrumStepGrid(active: $draft.active)
            ViewThatFits(in: .horizontal) {
                HStack(spacing: 14) { soundControls }
                VStack(alignment: .leading, spacing: 8) { soundControls }
            }
            if (draft.output ?? .haptic).sendsHaptics && studio.masterLevel == 0 {
                Text(word("Haptic level is zero. Raise it in the transport to feel notes."))
                    .font(.callout).foregroundStyle(.secondary)
            }
            if (draft.output ?? .haptic).sendsMIDI {
                Text("TIHULU Sequencer · " + word("Channel") + " 10")
                    .font(.callout.monospacedDigit()).textSelection(.enabled)
            }
            if studio.pocketDrumsPlaying {
                Text(word("Pattern edits apply the next time you play.")).font(.caption).foregroundStyle(.secondary)
            }
            DisclosureGroup(word("Groove and pattern tools")) {
                VStack(alignment: .leading, spacing: 8) {
                    DrumComposerPanel(active: $draft.active)
                    GroovePanel(settings: $draft.groove)
                    MIDIClipExportButton(filename: "TIHULU Drums") { try draft.take(bpm: studio.bpm).clip }
                        .disabled(draft.active.isEmpty)
                }.padding(.top, 6)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .onChange(of: draft.output) { _ in failure = nil }
        .onChange(of: studio.pocketDrumsPlaying) { running in if running { failure = nil } }
    }

    @ViewBuilder private var transport: some View {
        Button {
            failure = nil
            if studio.pocketDrumsPlaying { studio.stopPocketDrums() }
            else {
                studio.playDrumDraft(draft, fromPocket: true)
                if !studio.pocketDrumsPlaying {
                    failure = studio.lastError ?? ((draft.output ?? .haptic).sendsMIDI
                        ? studio.sequenceStatus : word("Could not start drum playback."))
                }
            }
        } label: {
            Label(word(studio.pocketDrumsPlaying ? "Stop drum pattern" : "Play drum pattern"),
                  systemImage: studio.pocketDrumsPlaying ? "stop.fill" : "play.fill")
        }
        .buttonStyle(.borderedProminent)
        .disabled(studio.uiInspection || (!studio.pocketDrumsPlaying && studio.pocketDrumBlockReason(draft) != nil))
        Stepper(value: $studio.bpm, in: 20...300, step: 1) {
            Text("\(Int(studio.bpm.rounded())) BPM").monospacedDigit()
        }.fixedSize()
        Toggle(word("Loop"), isOn: $draft.loop).toggleStyle(.switch).fixedSize()
    }

    @ViewBuilder private var soundControls: some View {
        Picker(word("Output"), selection: Binding(get: { draft.output ?? .haptic }, set: { draft.output = $0 })) {
            ForEach(MusicalOutput.allCases) { Text(word($0.rawValue)).tag($0) }
        }.pickerStyle(.segmented)
        HStack {
            Text(word("Hit velocity"))
            Slider(value: Binding(get: { draft.hitVelocity }, set: { draft.velocity = $0 }), in: 0.01...1)
                .frame(minWidth: 70, idealWidth: 110, maxWidth: 160).accessibilityLabel(word("Hit velocity"))
            Text("\(Int((127 * draft.hitVelocity).rounded()))").monospacedDigit().frame(minWidth: 26)
        }
    }
}

/// Maintains accessible step hit areas on small panes and groups the grid into four beats.
struct StudioDrumStepGrid: View {
    @Binding var active: Set<String>
    @AppStorage("macStudioLanguage") private var language = "en"

    private func word(_ key: String) -> String { macStudioText(key, language: language) }

    var body: some View {
        SequencerGridDisplay(kind: .drums) { current in
            GeometryReader { bounds in
                ScrollView(.horizontal) {
                    VStack(alignment: .leading, spacing: 5) {
                        HStack(spacing: 6) {
                            Color.clear.frame(width: 72, height: 1)
                            ForEach(0..<4, id: \.self) { beat in
                                Text(word("Beat") + " \(beat + 1)").font(.caption.weight(.semibold))
                                    .frame(maxWidth: .infinity)
                            }
                        }
                        ForEach(DrumVoice.allCases, id: \.self) { voice in
                            lane(voice, current: current)
                        }
                    }.padding(.vertical, 4).frame(width: max(580, bounds.size.width))
                }
            }.frame(height: 246)
        }
    }

    private func lane(_ voice: DrumVoice, current: Int?) -> some View {
        HStack(spacing: 6) {
            Text(word(label(voice))).font(.callout).frame(width: 72, alignment: .leading)
            ForEach(0..<4, id: \.self) { beat in
                HStack(spacing: 2) {
                    ForEach(0..<4, id: \.self) { subdivision in
                        cell(voice, beat: beat, step: beat * 4 + subdivision, current: current)
                    }
                }.frame(maxWidth: .infinity)
            }
        }
    }

    private func cell(_ voice: DrumVoice, beat: Int, step: Int, current: Int?) -> some View {
        let key = "\(voice.rawValue):\(step)"
        let enabled = active.contains(key)
        return Button {
            if active.contains(key) { active.remove(key) } else { active.insert(key) }
        } label: {
            Text("\(step + 1)").font(.caption.monospacedDigit())
                .foregroundStyle(enabled ? Color.white : Color.primary)
                .frame(maxWidth: .infinity, minHeight: 29)
                .background(enabled ? Color.accentColor : Color.secondary.opacity(beat.isMultiple(of: 2) ? 0.18 : 0.10),
                            in: RoundedRectangle(cornerRadius: 4))
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(word(label(voice)) + ", " + word("Step") + " \(step + 1)")
        .accessibilityValue(word(enabled ? "On" : "Off"))
        .modifier(SequencerGridMarker(current: current == step))
    }

    private func label(_ voice: DrumVoice) -> String {
        switch voice {
        case .kick: "Kick"
        case .snare: "Snare"
        case .closedHat: "Closed Hat"
        case .openHat: "Open Hat"
        case .clap: "Clap"
        case .tom: "Tom"
        }
    }
}
#endif
