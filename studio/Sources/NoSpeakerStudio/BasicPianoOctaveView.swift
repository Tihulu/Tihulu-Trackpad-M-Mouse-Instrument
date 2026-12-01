#if os(macOS)
import SwiftUI
import NoSpeakerCore

/// Flat, accessible piano guide shared by the three scale editors.
/// Buttons inspect or edit permissions only; never send notes.
struct BasicPianoOctaveView: View {
    enum State: Hashable {
        case member, unlocked, free, muted, unavailable
        init(_ disposition: PracticeKeyDisposition) {
            switch disposition {
            case .member: self = .member
            case .manualUnlock: self = .unlocked
            case .freeOutside: self = .free
            case .locked: self = .muted
            case .unavailable: self = .unavailable
            }
        }
        var symbol: String {
            switch self {
            case .member: "checkmark"
            case .unlocked: "lock.open.fill"
            case .free: "circle"
            case .muted: "lock.fill"
            case .unavailable: "xmark"
            }
        }
        var shortLabel: String {
            switch self {
            case .member: "In scale"
            case .unlocked: "Manual"
            case .free: "Free"
            case .muted: "Locked"
            case .unavailable: "Unavailable"
            }
        }
        var description: String {
            switch self {
            case .member: "In scale"
            case .unlocked: "Manually unlocked"
            case .free: "Outside scale, playable"
            case .muted: "Locked, muted"
            case .unavailable: "Unavailable"
            }
        }
        func color(black: Bool) -> Color {
            switch self {
            case .member: black ? Color(red:0.22,green:0.43,blue:0.32) : Color(red:0.67,green:0.83,blue:0.73)
            case .unlocked: black ? Color(red:0.60,green:0.35,blue:0.13) : Color(red:0.96,green:0.76,blue:0.48)
            case .free: black ? Color(white:0.16) : Color(white:0.95)
            case .muted: black ? Color(white:0.30) : Color(white:0.63)
            case .unavailable: black ? Color(white:0.13) : Color(white:0.45)
            }
        }
    }
    let start: Int
    var selected: Int? = nil
    let state: (Int) -> State
    var tuningLabel: ((Int) -> String)? = nil
    var canEdit: (Int) -> Bool = { _ in false }
    var action: (Int) -> Void = { _ in }
    private let labels = ["C","C♯","D","D♯","E","F","F♯","G","G♯","A","A♯","B"]
    private var keys: [PianoOctaveLayout.Key]? {
        if start == 120 { // The last MIDI octave ends at G9.
            return PianoRangeLayout(low: start, count: 128 - start)?.keys
        }
        return PianoOctaveLayout(start: start)?.keys
    }

    var body: some View {
        if let keys {
            GeometryReader { geo in
                ZStack(alignment: .topLeading) {
                    RoundedRectangle(cornerRadius: 5).fill(Color(white:0.12))
                    ForEach(keys) { key in
                        let width = geo.size.width * CGFloat(key.width)
                        let height = geo.size.height * CGFloat(key.height)
                        keyView(key)
                            .frame(width: max(1,width-2), height: height-2)
                            .offset(x: geo.size.width * CGFloat(key.x)+1, y: 1)
                            .zIndex(key.isBlack ? 1 : 0)
                    }
                }
            }.frame(height: tuningLabel == nil ? 150 : 195)
        }
    }
    private func keyView(_ key: PianoOctaveLayout.Key) -> some View {
        let status = key.available ? state(key.note) : .unavailable
        let name = labels[key.note % 12] + (key.isBlack ? "" : String(key.note / 12 - 1))
        let content =
            ZStack(alignment: .bottom) {
                RoundedRectangle(cornerRadius: 4).fill(status.color(black:key.isBlack))
                RoundedRectangle(cornerRadius: 4).strokeBorder(
                    selected == key.note ? Color.accentColor : Color(white:0.17),
                    lineWidth: selected == key.note ? 2 : 1)
                VStack(spacing: 2) {
                    Text(name).font(.system(size: 12, weight: .medium))
                        .lineLimit(1).minimumScaleFactor(0.5)
                    Text(String(key.note)).font(.caption2.monospacedDigit())
                    if let tuningLabel {
                        Text(tuningLabel(key.note)).font(.caption2.monospacedDigit())
                            .lineLimit(1).minimumScaleFactor(0.65)
                    }
                    Image(systemName: status.symbol).font(.caption2.weight(.semibold))
                }.foregroundStyle(key.isBlack ? Color.white : Color.black).padding(.bottom, 8)
            }.contentShape(Rectangle())
        let detail = (tuningLabel?(key.note)).map { ", " + $0 } ?? ""
        return Group {
            if key.available && canEdit(key.note) {
                Button { action(key.note) } label: { content }
                    .buttonStyle(.plain)
                    .accessibilityAddTraits(selected == key.note ? .isSelected : [])
            } else {
                content
            }
        }.accessibilityLabel("\(labels[key.note % 12])\(key.note / 12 - 1), MIDI \(key.note), \(status.description)\(detail)")
    }
}
struct PianoPermissionLegend: View {
    var body: some View {
        LazyVGrid(columns: [GridItem(.adaptive(minimum: 110), alignment: .leading)], alignment: .leading, spacing: 4) {
            ForEach([BasicPianoOctaveView.State.member,.unlocked,.muted,.free,.unavailable], id: \.self) { state in
                HStack(spacing: 4) {
                    Image(systemName: state.symbol)
                        .frame(width: 18,height: 18)
                        .foregroundStyle(Color.black)
                        .background(state.color(black:false), in: RoundedRectangle(cornerRadius:3))
                    Text(state.shortLabel).font(.caption)
                }
            }
        }
    }
}

/// Same status projection for note chips and inspected detail. Selection
/// never changes permission; explicit buttons make the edit.
struct PianoPermissionEditor: View {
    let start: Int
    let policy: PracticeKeyPolicy
    @Binding var selected: Int?
    @Binding var allOctaves: Bool
    let editable: Bool
    let change: (String) -> Void
    private let labels = ["C","C♯","D","D♯","E","F","F♯","G","G♯","A","A♯","B"]
    var body: some View {
        VStack(alignment:.leading,spacing:8) {
            BasicPianoOctaveView(start:start,selected:selected,state:{ .init(policy.disposition($0)) },
                                canEdit:{ _ in true },action:{ selected = $0 })
            LazyVGrid(columns: Array(repeating:GridItem(.flexible(),spacing:4),count:6),spacing:4) {
                ForEach(start..<min(start+12,128),id:\.self) { note in
                    let state = BasicPianoOctaveView.State(policy.disposition(note))
                    Button { selected = note } label: {
                        VStack(spacing:3) {
                            Text(labels[note%12]).font(.caption.weight(.medium))
                            Image(systemName:state.symbol).font(.caption2)
                            Text(state.shortLabel).font(.caption2).lineLimit(1).minimumScaleFactor(0.7)
                        }.frame(maxWidth:.infinity).padding(4)
                            .foregroundStyle(Color.black)
                            .background(state.color(black:false),in:RoundedRectangle(cornerRadius:4))
                            .overlay(RoundedRectangle(cornerRadius:4).strokeBorder(selected == note ? Color.accentColor : Color.clear,lineWidth:2))
                    }.buttonStyle(.plain)
                        .accessibilityLabel("\(labels[note%12]), MIDI \(note), \(state.description)")
                        .accessibilityAddTraits(selected == note ? .isSelected : [])
                }
            }
            PianoPermissionLegend()
            if let note = selected, (start..<min(start+12,128)).contains(note) {
                let state = BasicPianoOctaveView.State(policy.disposition(note))
                VStack(alignment:.leading,spacing:5) {
                    Label("\(labels[note%12])\(note/12-1) · MIDI \(note) · \(state.description)",systemImage:state.symbol)
                        .font(.callout.weight(.medium))
                    if policy.hasExactOverride(note) {
                        Text(policy.mode == .locked ? "Single-key exception takes precedence over all-octave permission." : "Single-key exception stored · inactive until Scale Lock.").font(.caption)
                    } else if policy.isClassException(note) {
                        Text("All-octave exception stored" + (policy.mode == .locked ? "." : " · inactive until Scale Lock.")).font(.caption)
                    }
                    if editable && policy.disposition(note).canChangePermission {
                        Picker("Change scope",selection:$allOctaves) {
                            Text("Single MIDI key").tag(false)
                            Text("All octaves").tag(true)
                        }.pickerStyle(.segmented)
                        if allOctaves {
                            Text("Applies to every octave and replaces individual exceptions for this pitch class.")
                                .font(.caption).foregroundStyle(.secondary)
                            HStack {
                                Button("Unlock all octaves") { change(policy.settingException(note,allowed:true,allOctaves:true)) }
                                Button("Lock all octaves") { change(policy.settingException(note,allowed:false,allOctaves:true)) }
                            }
                        } else {
                            let allowed = policy.disposition(note) == .locked
                            Button(allowed ? "Unlock this key" : "Lock this key") {
                                change(policy.settingException(note,allowed:allowed,allOctaves:false))
                            }
                        }
                    }
                }.padding(8).frame(maxWidth:.infinity,alignment:.leading)
                    .background(Color.secondary.opacity(0.08),in:RoundedRectangle(cornerRadius:6))
            }
            Text("Select any available MIDI key to inspect it, including locked keys. Selecting never changes permission or plays a note.")
                .font(.caption).foregroundStyle(.secondary)
        }
    }
}
#endif
