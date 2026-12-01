#if os(macOS)
import AppKit
import SwiftUI
import NoSpeakerCore

/// Read-only reference library, intentionally separate from the active
/// chord/touch/MPE routing configuration. No automatic apply.
struct WorldTuningLibraryPanel: View {
    private var keyboard = KeyboardFamilySettings()
    @State private var expanded=false
    @State private var region:WorldTuningPreset.Region = .turkish
    @State private var query=""
    @State private var selection:String?
    @State private var degree = 0
    @State private var sound: NSSound?
    @State private var playbackError = ""
    @State private var selectedForKeyboard = false

    private func stopAudition() {
        sound?.stop()
        sound = nil
        playbackError = ""
        degree = 0
        selectedForKeyboard = false
    }

    private var results:[WorldTuningPreset] {
        WorldTuningLibrary.presets.filter{
            $0.region==region && (query.isEmpty || $0.name.localizedStandardContains(query) || $0.id.localizedStandardContains(query))
        }
    }
    var body:some View {
        DisclosureGroup("World tuning library · reference",isExpanded:$expanded) {
            VStack(alignment:.leading,spacing:8) {
                Text("Browse reference pitches. Your live keyboard keeps its current tuning.").font(.caption).foregroundStyle(.secondary)
                Picker("Tradition / system",selection:$region) {
                    ForEach(WorldTuningPreset.Region.allCases,id:\.self){Text($0.rawValue).tag($0)}
                }
                TextField("Search in this collection",text:$query)
                if results.isEmpty {Text("No matching references.").foregroundStyle(.secondary)}
                else {
                    Picker("Reference",selection:$selection) {
                        Text("Choose a reference").tag(String?.none)
                        ForEach(results){Text($0.name).tag(Optional($0.id))}
                    }
                }
                if let selection,let preset=results.first(where:{$0.id==selection}) {
                    Text(preset.name).font(.headline)
                    Text(preset.kind.rawValue + (preset.octavePeriodic ? " · octave-periodic model":" · finite reference, cannot repeat")).font(.caption)
                    Text(preset.cents.map{String(format:"%.2f¢",$0)}.joined(separator:" · ")).font(.caption.monospacedDigit()).textSelection(.enabled)
                    if preset.octavePeriodic {
                        Button("Use this World tuning for keyboard") {
                            keyboard.worldID = preset.id
                            keyboard.family = .world
                            selectedForKeyboard = true
                        }
                        if selectedForKeyboard {
                            Text("Selected for the next keyboard Start. Choose Scale lock to play tuned pitches.").font(.caption)
                        }
                        let tonicName = (try? MusicTheory.noteName(midi: keyboard.worldRoot)) ?? "Unknown"
                        Stepper("World tonic \(tonicName) · MIDI \(keyboard.worldRoot)", value: keyboard.$worldRoot, in: 0...127)
                        Picker("Audition pitch", selection: $degree) {
                            ForEach(preset.cents.indices, id: \.self) { index in
                                Text("Degree \(index + 1)").tag(index)
                            }
                            Text("Octave").tag(preset.cents.count)
                        }
                        let pitch = preset.tuning(rootMIDI: keyboard.worldRoot)?.pitch(step: degree)
                        Button("Play degree on Mac audio output") {
                            sound?.stop()
                            guard let wav = preset.auditionWAV(step: degree, rootMIDI: keyboard.worldRoot),
                                  let next = NSSound(data: wav), next.play() else {
                                playbackError = "Could not play the reference. Check the Mac audio output."
                                return
                            }
                            sound = next
                            playbackError = ""
                        }
                        .disabled(pitch == nil)
                        if let pitch {
                            Text("\(pitch.frequency, specifier: "%.2f") Hz · A4 = 440 Hz").font(.caption)
                        } else {
                            Text("Choose a lower World tonic to hear this degree within MIDI range.").font(.caption)
                        }
                        if !playbackError.isEmpty { Text(playbackError) }
                    } else {
                        Text("Degree audition is available for octave-periodic scales.").font(.caption)
                    }
                    Text(preset.note).font(.caption).foregroundStyle(.secondary)
                    Text(preset.source).font(.caption2).textSelection(.enabled)
                }
            }.padding(.vertical,4)
        }
        .onChange(of: keyboard.worldRoot) { _ in
            sound?.stop()
            playbackError = ""
        }
        .onChange(of: selection) { _ in stopAudition() }
        .onChange(of: expanded) { open in if !open { stopAudition() } }
        .onDisappear { stopAudition() }
        .onChange(of:region){_ in selection=nil;query=""}
        .onChange(of:query){_ in selection=nil}
    }
}
#endif
