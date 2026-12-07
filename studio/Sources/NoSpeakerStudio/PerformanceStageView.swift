#if os(macOS)
import SwiftUI

@MainActor
struct PerformanceStageView: View {
    @EnvironmentObject private var studio: StudioController
    @AppStorage("macStudioLanguage") private var language = "en"
    @AppStorage("TIHULU.performanceStage.columns.v1") private var columns = 0.5
    @AppStorage("TIHULU.performanceStage.rows.v1") private var rows = 0.55
    let openSetup: () -> Void
    let openMIDI: () -> Void

    private static let divider: CGFloat = 10

    private func label(_ english: String) -> String {
        macStudioText(english, language: language)
    }

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                Text(label("Performance Stage")).font(.headline)
                Spacer()
                Button(label("Reset layout")) { columns = 0.5; rows = 0.55 }
            }
            .padding(.horizontal, 12).padding(.vertical, 5)

            GeometryReader { geometry in
                let width = max(0, geometry.size.width - Self.divider)
                let height = max(0, geometry.size.height - Self.divider)
                let left = width * CGFloat(Self.bounded(columns))
                let top = height * CGFloat(Self.bounded(rows))

                // Stable pane identity preserves camera, browser, MIDI and keyboard sessions during resizing.
                ZStack(alignment: .topLeading) {
                    PerformanceStudioPane(studio: .camera)
                        .frame(width: left, height: top).clipped()
                        .background(StudioLayoutMarker("stage-hand"))

                    PerformanceStudioPane(studio: .gamepad)
                        .frame(width: width - left, height: top).clipped()
                        .background(StudioLayoutMarker("stage-gamepad"))
                        .offset(x: left + Self.divider)

                    ScrollView {
                        VStack(alignment: .leading, spacing: 12) {
                            PocketHapticRoutePanel(routes: studio.liveRoutes)
                            HStack {
                                Button(label("Play Setup"), action: openSetup)
                                Button(label("MIDI / Logic"), action: openMIDI)
                            }
                        }
                        .padding(10)
                    }
                    .frame(width: left, height: height - top).clipped()
                    .background(StudioLayoutMarker("stage-pocket"))
                    .offset(y: top + Self.divider)

                    ScrollView([.vertical, .horizontal]) {
                        VStack(alignment: .leading, spacing: 8) {
                            Label("Scale Piano", systemImage: "pianokeys").font(.headline)
                            KeyboardScaleInputPanel(scale: studio.chordBank.keyboardScale,
                                                    tonic: studio.chordBank.root, scaleName: studio.chordBank.scaleName)
                        }
                        .padding(10)
                        .frame(minWidth: max(width - left, 400), alignment: .topLeading)
                    }
                    .frame(width: width - left, height: height - top).clipped()
                    .background(StudioLayoutMarker("stage-scale"))
                    .offset(x: left + Self.divider, y: top + Self.divider)

                    divider(vertical: true, available: width, fraction: $columns)
                        .frame(width: Self.divider, height: geometry.size.height)
                        .offset(x: left)
                    divider(vertical: false, available: height, fraction: $rows)
                        .frame(width: geometry.size.width, height: Self.divider)
                        .offset(y: top)
                }
                .coordinateSpace(name: "performance-stage")
            }
        }
    }

    private static func bounded(_ fraction: Double) -> Double {
        fraction.isFinite ? min(0.75, max(0.25, fraction)) : 0.5
    }

    private func divider(vertical: Bool, available: CGFloat, fraction: Binding<Double>) -> some View {
        ZStack {
            Rectangle().fill(Color(nsColor: .windowBackgroundColor))
            Capsule().fill(.secondary)
                .frame(width: vertical ? 2 : 28, height: vertical ? 28 : 2)
        }
        .contentShape(Rectangle())
        .gesture(DragGesture(minimumDistance: 1, coordinateSpace: .named("performance-stage"))
            .onChanged { drag in
                guard available > 0 else { return }
                let location = vertical ? drag.location.x : drag.location.y
                fraction.wrappedValue = Self.bounded(Double((location - Self.divider / 2) / available))
            })
        .accessibilityElement()
        .accessibilityLabel(label(vertical ? "Column divider" : "Row divider"))
        .accessibilityValue(Text(Self.bounded(fraction.wrappedValue), format: .percent))
        .accessibilityAdjustableAction { direction in
            switch direction {
            case .increment: fraction.wrappedValue = Self.bounded(fraction.wrappedValue + 0.05)
            case .decrement: fraction.wrappedValue = Self.bounded(fraction.wrappedValue - 0.05)
            @unknown default: break
            }
        }
    }
}
#endif
