#if os(macOS)
import Foundation
import SwiftUI
import NoSpeakerCore
import NoSpeakerMac

/// A presentation-only projection of live snapshots. No sensor or MIDI work.
struct LiveStringBendOverlay: View {
    let states: [TouchPerformanceState]
    let rows: Int
    let reduceMotion: Bool

    var body: some View {
        Canvas { context, size in
            draw(context: context, size: size)
        }
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }

    private func draw(context: GraphicsContext, size: CGSize) {
        guard rows > 0, size.width > 0, size.height > 0 else { return }
        let held = states.filter { state in
            guard let row = state.localStringRow else { return false }
            return state.isDown && (0..<rows).contains(row) &&
                state.x.isFinite && state.localStringBendSemitones.isFinite
        }
        let rowHeight = size.height / CGFloat(rows)
        var counts: [Int: Int] = [:]
        for state in held {
            if let row = state.localStringRow { counts[row, default: 0] += 1 }
        }
        for state in held {
            guard let row = state.localStringRow else { continue }
            let y: CGFloat = (CGFloat(row) + 0.5) * rowHeight
            let x: CGFloat = min(size.width, max(0, CGFloat(state.x) * size.width))
            let bend: Double = min(2, max(-2, state.localStringBendSemitones))
            let offset: CGFloat = reduceMotion ? 0 : CGFloat(bend / 2) * rowHeight * 0.65
            let tipY: CGFloat = min(size.height, max(0, y - offset))
            if counts[row] == 1 {
                var curve = Path()
                curve.move(to: CGPoint(x: 0, y: y))
                curve.addQuadCurve(to: CGPoint(x: x, y: tipY), control: CGPoint(x: x / 2, y: y))
                curve.addQuadCurve(to: CGPoint(x: size.width, y: y), control: CGPoint(x: (x + size.width) / 2, y: y))
                context.stroke(curve, with: .color(Color.accentColor), lineWidth: 2.5)
            }
            let marker = CGRect(x: x - 4, y: tipY - 4, width: 8, height: 8)
            context.fill(Path(ellipseIn: marker), with: .color(Color.accentColor))
        }
    }
}

struct LiveTouchContactMarker: View {
    let state: TouchPerformanceState
    let index: Int
    let size: CGSize

    private var label: String {
        if let row = state.localStringRow {
            let amount = String(format: "%+.2f", state.localStringBendSemitones)
            return "String \(row + 1), bend \(amount) semitones"
        }
        return state.isDown ? "Contact \(index + 1), active" : "Contact \(index + 1), not triggered"
    }

    private var tint: Color {
        state.surface == .trackpad ? Color.accentColor : Color.cyan
    }

    private var diameter: CGFloat {
        let pressure = state.pressure.isFinite ? min(1, max(0, state.pressure)) : 0
        return 24 + 24 * CGFloat(pressure)
    }

    private var position: CGPoint {
        let x = state.x.isFinite ? min(1, max(0, state.x)) : 0.5
        let y = state.y.isFinite ? min(1, max(0, state.y)) : 0.5
        let insetX = min(12, size.width / 2)
        let insetY = min(12, size.height / 2)
        return CGPoint(x: min(size.width - insetX, max(insetX, CGFloat(x) * size.width)),
                       y: min(size.height - insetY, max(insetY, (1 - CGFloat(y)) * size.height)))
    }

    var body: some View {
        ZStack {
            Circle().fill(tint.opacity(state.isDown ? 0.82 : 0.3))
            Circle().stroke(Color.white.opacity(0.9), lineWidth: 2)
            Text(String(index + 1)).font(.caption.bold()).foregroundStyle(Color.white)
        }
        .frame(width: diameter, height: diameter)
        .position(position)
        .transaction { $0.animation = nil }
        .accessibilityLabel(Text(label))
    }
}
#endif
