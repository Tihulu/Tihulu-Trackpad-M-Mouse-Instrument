#if os(macOS)
import Foundation
import SwiftUI
import NoSpeakerCore

/// A pointer-driven rehearsal, never an armed hardware instrument.
struct SurfaceGesturePreviewPanel: View {
    @State private var draft = SurfaceGesturePreview()
    @State private var expanded = false
    @State private var displacement = CGSize.zero
    @State private var origin = CGPoint(x: 0.5, y: 0.5)
    @GestureState private var dragging = false
    private var values: SurfaceGesturePreview.Values? {
        draft.values(dx: Double(displacement.width), dy: Double(displacement.height))
    }

    var body: some View {
        GroupBox("Expressive surface lab · offline preview") {
            DisclosureGroup("Try slide, bend and XY on any layout", isExpanded: $expanded) {
                VStack(alignment: .leading, spacing: 10) {
                    Text("Drag the visual surface with your pointer. This rehearsal does not capture hardware or send MIDI/audio. The live instrument configuration above/below is unchanged.")
                        .font(.caption).foregroundStyle(.secondary)
                    Picker("Appearance", selection: $draft.layout) {
                        ForEach(SurfaceGesturePreview.Layout.allCases) { Text($0.rawValue).tag($0) }
                    }
                    Picker("Slide pitch", selection: $draft.pitchMode) {
                        ForEach(SurfaceGesturePreview.PitchMode.allCases) { Text($0.rawValue).tag($0) }
                    }.pickerStyle(.segmented)
                    Toggle("XY gestures", isOn: $draft.xyEnabled)
                    HStack {
                        Picker("Horizontal", selection: $draft.xAxis) {
                            ForEach(SurfaceGesturePreview.Axis.allCases) { Text($0.rawValue).tag($0) }
                        }
                        Picker("Vertical", selection: $draft.yAxis) {
                            ForEach(SurfaceGesturePreview.Axis.allCases) { Text($0.rawValue).tag($0) }
                        }
                    }.disabled(!draft.xyEnabled)
                    HStack {
                        Stepper("Bend ±\(Int(draft.bendRange)) st", value: $draft.bendRange, in: 1...24, step: 1)
                        Stepper("Slide ±\(Int(draft.slideRange)) st", value: $draft.slideRange, in: 1...48, step: 1)
                    }
                    Toggle("Visual movement", isOn: $draft.animationEnabled)
                    if !draft.isValid {
                        Label("Choose different axis assignments.", systemImage: "exclamationmark.triangle").foregroundStyle(.orange)
                    }
                    GeometryReader { geometry in
                        let width = max(1, geometry.size.width)
                        let height = max(1, geometry.size.height)
                        Canvas { context, size in
                            draw(context: context, size: size)
                        }
                        .background(Color.primary.opacity(0.06))
                        .clipShape(RoundedRectangle(cornerRadius: 8))
                        .contentShape(Rectangle())
                        .gesture(DragGesture(minimumDistance: 0)
                            .updating($dragging) { _, state, _ in state = true }
                            .onChanged { event in
                                origin = CGPoint(x: max(0, min(1, event.startLocation.x / width)),
                                                 y: max(0, min(1, event.startLocation.y / height)))
                                displacement = CGSize(
                                    width: max(-1, min(1, event.translation.width / width)),
                                    height: max(-1, min(1, -event.translation.height / height))
                                )
                            }
                            .onEnded { _ in displacement = .zero })
                        .accessibilityLabel("Offline expressive gesture surface")
                        .accessibilityHint("Pointer rehearsal only; use the settings to select gesture assignments.")
                    }.frame(height: 140)
                    if let values {
                        Text(String(format: "Slide %+.2f st · Bend %+.2f st · Vibrato depth %.0f%% · Expression %.0f%% · Modulation %.0f%%",
                                    values.slideSemitones, values.bendSemitones,
                                    100 * values.vibratoDepth, 100 * values.expression, 100 * values.modulation))
                            .font(.caption.monospacedDigit())
                    } else {
                        Text("Invalid gesture configuration; preview is neutral.").font(.caption)
                    }
                }.padding(.top, 8)
            }
        }
        .onChange(of: dragging) { active in if !active { displacement = .zero } }
        .onChange(of: draft) { _ in displacement = .zero }
        .onChange(of: expanded) { _ in displacement = .zero }
        .onDisappear { displacement = .zero }
    }

    private func draw(context: GraphicsContext, size: CGSize) {
        let w = size.width, h = size.height
        let movement = draft.animationEnabled && dragging && values != nil
        if draft.layout == .strings {
            for i in 0..<6 {
                let y = h * CGFloat(i + 1) / 7
                let selected = min(5, max(0, Int((origin.y * 7 - 1).rounded())))
                let deflection = movement && i == selected ? CGFloat(values?.bendSemitones ?? 0) / CGFloat(max(1, draft.bendRange)) * h / 12 : 0
                var string = Path()
                string.move(to: CGPoint(x: 6, y: y))
                string.addQuadCurve(to: CGPoint(x: w - 6, y: y), control: CGPoint(x: w / 2, y: y - deflection * 2))
                context.stroke(string, with: .color(.accentColor), lineWidth: 1 + CGFloat(i) / 3)
            }
            if draft.pitchMode == .fretted {
                for i in 1..<12 {
                    var fret = Path()
                    let x = w * CGFloat(i) / 12
                    fret.move(to: CGPoint(x: x, y: 3))
                    fret.addLine(to: CGPoint(x: x, y: h - 3))
                    context.stroke(fret, with: .color(.secondary.opacity(0.4)), lineWidth: 1)
                }
            }
        } else if draft.layout == .piano {
            for i in 0..<7 {
                let rect = CGRect(x: CGFloat(i) * w / 7 + 1, y: 2, width: max(1, w / 7 - 2), height: h - 4)
                context.fill(Path(roundedRect: rect, cornerRadius: 4), with: .color(.white.opacity(0.85)))
            }
            for i in [0, 1, 3, 4, 5] {
                let rect = CGRect(x: (CGFloat(i) + 0.72) * w / 7, y: 2, width: w / 12, height: h * 0.61)
                context.fill(Path(roundedRect: rect, cornerRadius: 3), with: .color(.black))
            }
        } else {
            let columns = draft.layout == .strips ? 7 : 4
            let rows = draft.layout == .strips ? 1 : 2
            for i in 0..<(columns * rows) {
                let cellW = w / CGFloat(columns), cellH = h / CGFloat(rows)
                let rect = CGRect(x: CGFloat(i % columns) * cellW + 2, y: CGFloat(i / columns) * cellH + 2,
                                  width: max(1, cellW - 4), height: max(1, cellH - 4))
                context.fill(Path(roundedRect: rect, cornerRadius: 5), with: .color(.accentColor.opacity(0.25)))
            }
        }
        if movement {
            let x = w * max(0, min(1, origin.x + displacement.width))
            let y = h * max(0, min(1, origin.y - displacement.height))
            let marker = Path(ellipseIn: CGRect(x: x - 6, y: y - 6, width: 12, height: 12))
            context.fill(marker, with: .color(.orange))
        }
    }
}
#endif
