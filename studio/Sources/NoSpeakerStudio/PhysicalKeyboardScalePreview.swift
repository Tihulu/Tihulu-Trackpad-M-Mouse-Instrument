#if os(macOS)
import SwiftUI
import NoSpeakerCore

/// Offline source-key guide; never subscribes to MIDI or advertises
/// live note feedback. The same mapping model supplies labels and details.
struct PhysicalKeyboardScalePreview: View {
    let scale:CustomScale
    let workspaceRoot: Int
    var openOnEntry: Bool = false
    private enum Layout:String,CaseIterable,Identifiable {
        case lock="Standard scale · 12-TET", scale="Selected scale · retune", white="White keys only", edo="EDO · all keys"
        var id:String{rawValue}
    }
    @State private var expanded=false
    @State private var scaleLock=true
    @State private var layout:Layout = .lock
    @State private var root=60
    @State private var edo=24
    @State private var selected:Int?
    @State private var inputOctave = 4
    @State private var useWorkspaceUnlocks = false
    @State private var localUnlocks = ""
    @State private var allOctaves = false
    @AppStorage("screenPracticeOverrides.v1") private var workspaceUnlocks = ""
    private var previewLock: PhysicalKeyboardScaleLock? {
        guard layout == .lock else { return nil }
        return .init(intervals: scale.intervals, root: root, allowOutsideScale: !scaleLock,
                     overrideToken: useWorkspaceUnlocks ? workspaceUnlocks : localUnlocks)
    }
    private var permissionPolicy: PracticeKeyPolicy? {
        guard layout == .lock else { return nil }
        return .init(intervals:scale.intervals,root:root,mode:scaleLock ? .locked : .free,
                     overrideToken:useWorkspaceUnlocks ? workspaceUnlocks : localUnlocks)
    }
    private var inputStart: Int { (inputOctave + 1) * 12 }
    private var plan:PhysicalKeyboardScaleMap? {
        switch layout {
        case .lock:return .standardLock(intervals:scale.intervals,root:root,allowOutsideScale:!scaleLock)
        case .scale:return .legacy(scale,inputRoot:60,outputRoot:root,allowOutsideScale:!scaleLock)
        case .white:
            guard let t=MicrotonalKeyboardTuning(degrees:scale.degreeCents.map(Double.init),rootMIDI:root) else{return nil}
            return .init(tuning:t,inputRoot:60,layout:.whiteKeys,allowOutsideScale:!scaleLock)
        case .edo:
            guard let t=MicrotonalKeyboardTuning.edo(edo,rootMIDI:root) else{return nil}
            return .init(tuning:t,inputRoot:60,layout:.allKeys)
        }
    }
    private let names=["C","C♯","D","D♯","E","F","F♯","G","G♯","A","A♯","B"]
    var body:some View {
        DisclosureGroup("USB MIDI keyboard · scale map preview",isExpanded:$expanded) {
            VStack(alignment:.leading,spacing:8) {
                Text("Offline guide · clicking a key previews its mapping").font(.caption).foregroundStyle(.secondary)
                Picker("Key mapping",selection:$layout){
                    ForEach(Layout.allCases){Text($0.rawValue).tag($0)}
                }
                Stepper(layout == .lock ? "Scale tonic \(label(root))" : "Output root MIDI \(root)",value:$root,in:0...127)
                if layout != .edo {
                    Toggle("Scale Lock · mute unassigned keys",isOn:$scaleLock)
                    Text(scaleLock ? "Only assigned keys and applicable explicit unlocks are playable." : "Unassigned keys retain their original 12-TET MIDI pitch (A4 = 440 Hz); assigned tuning is unchanged.").font(.caption).foregroundStyle(.secondary)
                }
                if layout == .lock {
                    Button("Use chord-bank tonic") { root = workspaceRoot; selected = nil }
                        .disabled(!(0...127).contains(workspaceRoot) || root == workspaceRoot)
                    Toggle("Preview matching workspace unlocks (read-only)", isOn: $useWorkspaceUnlocks)
                        .disabled(!scaleLock)
                    if !useWorkspaceUnlocks {
                        Button("Clear local preview unlocks") { localUnlocks = "" }.disabled(localUnlocks.isEmpty || !scaleLock)
                        Text("Manual edits here are local to this preview; they do not change the screen piano or any running instrument.").font(.caption).foregroundStyle(.secondary)
                    }
                    if useWorkspaceUnlocks && root % 12 != workspaceRoot % 12 {
                        Text("Workspace tonic differs. Use chord-bank tonic to preview its scoped exceptions.")
                            .font(.caption).foregroundStyle(.secondary)
                    }
                    Text("In-scale keys keep their original MIDI pitch. Standard 12-TET only; custom cent offsets do not apply. Workspace exceptions apply only when scale intervals and tonic pitch class match. These preview settings apply only to this guide.")
                        .font(.caption).foregroundStyle(.secondary)
                }
                Stepper("Physical input octave C\(inputOctave) · MIDI \(inputStart)", value: $inputOctave, in: -1...9)
                    .onChange(of: inputOctave) { _ in selected = nil }
                if layout == .edo {
                    Picker("Equal octave divisions",selection:$edo){
                        ForEach([12,19,24,31,53],id:\.self){Text("\($0)-EDO").tag($0)}
                    }
                }
                if let plan {
                    let lock = previewLock
                    if let policy = permissionPolicy {
                        PianoPermissionEditor(start:inputStart,policy:policy,selected:$selected,
                                              allOctaves:$allOctaves,editable:scaleLock && !useWorkspaceUnlocks) { localUnlocks = $0 }
                    } else {
                    BasicPianoOctaveView(start: inputStart, selected: selected, state: { note in
                        switch lock?.output(note) ?? plan.output(note) {
                        case .tuned: return .member
                        case .originalMIDI: return scaleLock && layout == .lock ? .unlocked : .free
                        case .muted: return .muted
                        case .unavailable: return .unavailable
                        }
                    }, canEdit: { _ in true }, action: { selected = $0 })
                    PianoPermissionLegend()
                    }
                    Text("Click a key to inspect. No live MIDI or audio is sent.")
                        .font(.caption).foregroundStyle(.secondary)
                    if let selected {
                        switch lock?.output(selected) ?? plan.output(selected) {
                        case .tuned(let pitch):
                            if layout == .lock {
                                Text("Input \(label(selected)) · in scale · original MIDI \(selected), 12-TET")
                                    .font(.caption.monospacedDigit())
                            } else {
                                Text("Input \(label(selected)) · degree \(pitch.degree+1) · \(pitch.centsFromRoot,format:.number.precision(.fractionLength(2)))¢ · \(pitch.frequency,format:.number.precision(.fractionLength(2))) Hz")
                                    .font(.caption.monospacedDigit())
                            }
                        case .originalMIDI(let note):
                            Text("Input \(label(selected)) · \(layout == .lock && scaleLock ? "manual unlock" : "free outside mapping") · original MIDI \(note), A4 = 440 Hz").font(.caption)
                        case .unavailable:
                            Text("Input \(label(selected)) · unavailable pitch").font(.caption)
                        case .muted:
                            Text("Input \(label(selected)) · muted · no output").font(.caption)
                        }
                    }
                    if layout == .edo {
                        Text("Physical semitone keys advance one tuning step, not one semitone. The physical C-to-C span is not necessarily an octave.")
                            .font(.caption).foregroundStyle(.secondary)
                    }
                } else {Text("Invalid scale mapping").foregroundStyle(.orange)}
            }.padding(.vertical,4)
        }
        .onAppear {
            if openOnEntry { expanded = true; root = workspaceRoot }
        }
    }
    private func label(_ note:Int)->String {names[note%12]+String(note/12-1)}
}
#endif
