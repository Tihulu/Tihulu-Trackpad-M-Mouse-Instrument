#if os(macOS)
import SwiftUI
import NoSpeakerCore

/// Flat, accessible piano guide shared by the three scale editors.
/// Buttons inspect or edit permissions only; never send notes.
struct BasicPianoOctaveView: View {
    enum State: Equatable {
        case member, unlocked, free, muted, unavailable
        var description: String {
            switch self {
            case .member: "In scale"
            case .unlocked: "Manually unlocked"
            case .free: "Outside scale, playable"
            case .muted: "Outside scale, muted"
            case .unavailable: "Unavailable"
            }
        }
        func color(black: Bool) -> Color {
            switch self {
            case .member: black ? Color(red:0.22,green:0.43,blue:0.32) : Color(red:0.67,green:0.83,blue:0.73)
            case .unlocked: black ? Color(red:0.60,green:0.35,blue:0.13) : Color(red:0.96,green:0.76,blue:0.48)
            case .free: black ? Color(white:0.16) : Color(white:0.95)
            case .muted: black ? Color(white:0.23) : Color(white:0.66)
            case .unavailable: black ? Color(white:0.13) : Color(white:0.45)
            }
        }
    }
    let start: Int
    var selected: Int? = nil
    let state: (Int) -> State
    var canEdit: (Int) -> Bool = { _ in false }
    var action: (Int) -> Void = { _ in }
    private let labels = ["C","C♯","D","D♯","E","F","F♯","G","G♯","A","A♯","B"]
    var body: some View {
        if let layout = PianoOctaveLayout(start: start) {
            GeometryReader { geo in
                ZStack(alignment: .topLeading) {
                    RoundedRectangle(cornerRadius: 5).fill(Color(white:0.12))
                    ForEach(layout.keys) { key in
                        let width = geo.size.width * CGFloat(key.width)
                        let height = geo.size.height * CGFloat(key.height)
                        keyView(key)
                            .frame(width: max(1,width-2), height: height-2)
                            .offset(x: geo.size.width * CGFloat(key.x)+1, y: 1)
                            .zIndex(key.isBlack ? 1 : 0)
                    }
                }
            }.frame(height: 150)
        }
    }
    private func keyView(_ key: PianoOctaveLayout.Key) -> some View {
        let status = key.available ? state(key.note) : .unavailable
        let name = labels[key.note % 12] + (key.isBlack ? "" : String(key.note / 12 - 1))
        return Button {
            action(key.note)
        } label: {
            ZStack(alignment: .bottom) {
                RoundedRectangle(cornerRadius: 4).fill(status.color(black:key.isBlack))
                RoundedRectangle(cornerRadius: 4).strokeBorder(
                    selected == key.note ? Color.accentColor : Color(white:0.17),
                    lineWidth: selected == key.note ? 2 : 1)
                VStack(spacing: 2) {
                    Text(name).font(.system(size: 12, weight: .medium))
                        .lineLimit(1).minimumScaleFactor(0.5)
                    Text(String(key.note)).font(.caption2.monospacedDigit())
                    if status == .muted { Image(systemName: "lock").font(.caption2) }
                    if status == .unlocked { Image(systemName: "lock.open").font(.caption2) }
                    if status == .unavailable { Image(systemName: "xmark").font(.caption2) }
                }.foregroundStyle(key.isBlack ? Color.white : Color.black).padding(.bottom, 8)
            }.contentShape(Rectangle())
        }.buttonStyle(.plain)
            .disabled(!key.available || !canEdit(key.note))
            .accessibilityLabel("\(name), MIDI \(key.note), \(status.description)")
    }
}
#endif
