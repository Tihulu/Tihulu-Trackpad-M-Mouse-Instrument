#if os(macOS)
import SwiftUI

enum PerformanceStagePresentation: String, CaseIterable {
    case grid, hand, gamepad, pocket, scale

    static let preference = "TIHULU.performanceStage.view.v1"
    static let columnsPreference = "TIHULU.performanceStage.columns.v1"
    static let rowsPreference = "TIHULU.performanceStage.rows.v1"

    var title: String {
        switch self {
        case .grid: "All four"
        case .hand: "Hand Studio"
        case .gamepad: "Gamepad Studio"
        case .pocket: "Phone MIDI"
        case .scale: "Scale Piano"
        }
    }
}

@MainActor
struct PerformanceStageView: View {
    @EnvironmentObject private var studio: StudioController
    @AppStorage("macStudioLanguage") private var language = "en"
    @AppStorage(PerformanceStagePresentation.preference) private var presentation = PerformanceStagePresentation.grid
    @AppStorage(PerformanceStagePresentation.columnsPreference) private var columns = 0.5
    @AppStorage(PerformanceStagePresentation.rowsPreference) private var rows = 0.55
    @GestureState private var draggedColumns: Double? = nil
    @GestureState private var draggedRows: Double? = nil
    let openSetup: () -> Void
    let openMIDI: () -> Void

    private static let divider: CGFloat = 10

    private func label(_ english: String) -> String {
        macStudioText(english, language: language)
    }

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 10) {
                ViewThatFits(in: .horizontal) {
                    viewPicker.pickerStyle(.segmented).labelsHidden().fixedSize()
                    viewPicker.pickerStyle(.menu).fixedSize()
                }
                Spacer(minLength: 0)
                if presentation == .grid {
                    Button {
                        columns = 0.5
                        rows = 0.55
                    } label: {
                        Label(label("Reset split sizes"), systemImage: "arrow.counterclockwise")
                    }
                    .labelStyle(.iconOnly)
                    .help(label("Reset split sizes"))
                }
            }
            .padding(.horizontal, 12).padding(.vertical, 7)
            Divider()

            GeometryReader { geometry in
                let size = geometry.size
                let width = max(0, size.width - Self.divider)
                let height = max(0, size.height - Self.divider)
                let left = width * CGFloat(Self.bounded(draggedColumns ?? columns))
                let top = height * CGFloat(Self.bounded(draggedRows ?? rows))
                let right = left + Self.divider
                let bottom = top + Self.divider
                let scaleWidth = presentation == .scale ? size.width : width - left

                // Keep every pane and its live session in the same place in the view tree.
                // Focusing an instrument covers its neighbours without detaching their documents.
                ZStack(alignment: .topLeading) {
                    pane(.hand, rect: CGRect(x: 0, y: 0, width: left, height: top), size: size) {
                        PerformanceStudioPane(studio: .camera)
                    }
                    pane(.gamepad, rect: CGRect(x: right, y: 0, width: width - left, height: top), size: size) {
                        PerformanceStudioPane(studio: .gamepad)
                    }
                    pane(.pocket, rect: CGRect(x: 0, y: bottom, width: left, height: height - top), size: size) {
                        ScrollView {
                            VStack(alignment: .leading, spacing: 12) {
                                PocketHapticRoutePanel(routes: studio.liveRoutes)
                                HStack {
                                    Button(label("Play Setup"), action: openSetup)
                                    Button(label("MIDI / Logic"), action: openMIDI)
                                }
                            }
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .padding(12)
                        }
                    }
                    pane(.scale, rect: CGRect(x: right, y: bottom, width: width - left, height: height - top), size: size) {
                        ScrollView([.vertical, .horizontal]) {
                            VStack(alignment: .leading, spacing: 8) {
                                Label(label("Scale Piano · MIDI keyboard"), systemImage: "pianokeys").font(.headline)
                                KeyboardScaleInputPanel(scale: studio.chordBank.keyboardScale,
                                                        tonic: studio.chordBank.root, scaleName: studio.chordBank.scaleName)
                            }
                            .padding(12)
                            .frame(minWidth: max(scaleWidth, 400), alignment: .topLeading)
                        }
                    }
                    if presentation == .grid {
                        divider(vertical: true, available: width, fraction: $columns, preview: $draggedColumns)
                            .frame(width: Self.divider, height: size.height)
                            .offset(x: left)
                        divider(vertical: false, available: height, fraction: $rows, preview: $draggedRows)
                            .frame(width: size.width, height: Self.divider)
                            .offset(y: top)
                    }
                }
                .frame(width: size.width, height: size.height, alignment: .topLeading)
                .clipped()
                .coordinateSpace(name: "performance-stage")
                .background(StudioLayoutMarker("stage-viewport"))
            }
        }
    }

    private var viewPicker: some View {
        Picker(label("Stage view"), selection: $presentation) {
            ForEach(PerformanceStagePresentation.allCases, id: \.self) { view in
                Text(label(view.title)).tag(view)
            }
        }
        .help(label("Show all four panels or expand one instrument"))
    }

    private func pane<Content: View>(_ id: PerformanceStagePresentation, rect: CGRect, size: CGSize,
                                     @ViewBuilder content: () -> Content) -> some View {
        let focused = presentation == id
        let visible = presentation == .grid || focused
        let frame = focused ? CGRect(origin: .zero, size: size) : rect
        return content()
            .frame(width: frame.width, height: frame.height, alignment: .topLeading)
            .clipped()
            .background(Color(nsColor: .windowBackgroundColor))
            .background(StudioLayoutMarker("stage-" + id.rawValue))
            .allowsHitTesting(visible)
            .accessibilityHidden(!visible)
            .offset(x: frame.minX, y: frame.minY)
            .zIndex(focused ? 1 : 0)
    }

    private static func bounded(_ fraction: Double) -> Double {
        fraction.isFinite ? min(0.75, max(0.25, fraction)) : 0.5
    }

    private func divider(vertical: Bool, available: CGFloat, fraction: Binding<Double>,
                         preview: GestureState<Double?>) -> some View {
        func position(_ drag: DragGesture.Value) -> Double {
            guard available > 0 else { return fraction.wrappedValue }
            let location = vertical ? drag.location.x : drag.location.y
            return Self.bounded(Double((location - Self.divider / 2) / available))
        }
        return ZStack {
            Rectangle().fill(Color(nsColor: .windowBackgroundColor))
            Capsule().fill(.secondary)
                .frame(width: vertical ? 2 : 28, height: vertical ? 28 : 2)
        }
        .contentShape(Rectangle())
        .gesture(DragGesture(minimumDistance: 1, coordinateSpace: .named("performance-stage"))
            .updating(preview) { drag, value, _ in value = position(drag) }
            .onEnded { drag in fraction.wrappedValue = position(drag) })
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
