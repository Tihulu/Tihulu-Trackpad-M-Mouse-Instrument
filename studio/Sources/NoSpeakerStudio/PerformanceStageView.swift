#if os(macOS)
import SwiftUI
import NoSpeakerCore

private struct NativeStudioTileKey: EnvironmentKey {
    static let defaultValue = false
}

extension EnvironmentValues {
    var nativeStudioIsTile: Bool {
        get { self[NativeStudioTileKey.self] }
        set { self[NativeStudioTileKey.self] = newValue }
    }
}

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

enum PerformanceStageInstrumentSet: String, CaseIterable {
    case classic, native
    static let preference = "TIHULU.performanceStage.instruments.v1"

    static var initial: Self {
        let existing = [PerformanceStagePresentation.preference, PerformanceStagePresentation.columnsPreference,
                        PerformanceStagePresentation.rowsPreference]
        guard let bundleID = Bundle.main.bundleIdentifier,
              let stored = UserDefaults.standard.persistentDomain(forName: bundleID) else { return .native }
        return existing.contains { stored[$0] != nil } ? .classic : .native
    }

    var title: String { self == .native ? "Swift instruments" : "Original Stage" }
}

@MainActor
struct PerformanceStageView: View {
    @EnvironmentObject private var studio: StudioController
    @AppStorage("macStudioLanguage") private var language = "en"
    @AppStorage(PerformanceStagePresentation.preference) private var presentation = PerformanceStagePresentation.grid
    @AppStorage(PerformanceStagePresentation.columnsPreference) private var columns = 0.5
    @AppStorage(PerformanceStagePresentation.rowsPreference) private var rows = 0.55
    @AppStorage(PerformanceStageInstrumentSet.preference) private var instrumentSet = PerformanceStageInstrumentSet.initial
    @State private var loadedClassic = false
    @State private var loadedNative = false
    @GestureState private var draggedColumns: Double? = nil
    @GestureState private var draggedRows: Double? = nil
    let openSetup: () -> Void
    let openMIDI: () -> Void
    let openKeyboard: () -> Void
    @Binding var drumDraft: DrumDraft
    let destination: (NativePlayDestination) -> Void

    private static let divider: CGFloat = 10

    private func label(_ english: String) -> String {
        macStudioText(english, language: language)
    }

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 10) {
                Picker(label("Stage instruments"), selection: $instrumentSet) {
                    ForEach(PerformanceStageInstrumentSet.allCases, id: \.self) { set in
                        Text(label(set.title)).tag(set)
                    }
                }
                .labelsHidden().pickerStyle(.menu).fixedSize()
                .accessibilityLabel(label("Stage instruments"))
                Divider().frame(height: 16)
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
                        playerPane(.hand) { PerformanceStudioPane(studio: .camera) }
                    }
                    pane(.gamepad, rect: CGRect(x: right, y: 0, width: width - left, height: top), size: size) {
                        playerPane(.gamepad) { PerformanceStudioPane(studio: .gamepad) }
                    }
                    pane(.pocket, rect: CGRect(x: 0, y: bottom, width: left, height: height - top), size: size) {
                        playerPane(.pocket) { originalPocket }
                    }
                    pane(.scale, rect: CGRect(x: right, y: bottom, width: width - left, height: height - top), size: size) {
                        // Both layouts use the same native manual and retain the current key owner.
                        VStack(spacing: 0) {
                            if instrumentSet == .native { paneHeader(.scale) }
                            ScrollView([.vertical, .horizontal]) {
                                NativeScaleStudioView(openEditor: openKeyboard)
                                    .padding(12)
                                    .frame(minWidth: max(scaleWidth, 400), alignment: .topLeading)
                            }
                        }
                        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
                        .background { if instrumentSet == .native { StudioLayoutMarker("native-stage-scale") } }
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
        .onAppear {
            UserDefaults.standard.set(instrumentSet.rawValue, forKey: PerformanceStageInstrumentSet.preference)
            retainVisiblePlayers()
        }
        .onChange(of: instrumentSet) { _ in retainVisiblePlayers() }
    }

    private var originalPocket: some View {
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

    private func paneHeader(_ room: PlayStudio) -> some View {
        let pane = stagePane(for: room)
        let expanded = presentation == pane
        return HStack {
            Image(systemName: room.symbol).foregroundStyle(room.color)
            Text(room.rawValue).font(.callout.weight(.semibold)).foregroundStyle(.white)
            Spacer(minLength: 4)
            Button {
                presentation = expanded ? .grid : pane
            } label: {
                Image(systemName: expanded ? "rectangle.grid.2x2" : "arrow.up.left.and.arrow.down.right")
                    .foregroundStyle(.white)
            }
            .buttonStyle(.borderless)
            .accessibilityLabel(label(expanded ? "All four" : "Expand instrument"))
            .help(label(expanded ? "All four" : "Expand instrument"))
        }
        .padding(.horizontal, 10).frame(height: 30)
        .background(Color(red: 0.10, green: 0.12, blue: 0.14))
    }

    private func stagePane(for room: PlayStudio) -> PerformanceStagePresentation {
        switch room {
        case .hand: .hand
        case .gamepad: .gamepad
        case .pocket: .pocket
        case .scale: .scale
        }
    }

    private func playerPane<Original: View>(_ room: PlayStudio,
                                             @ViewBuilder original: () -> Original) -> some View {
        let native = instrumentSet == .native
        return ZStack {
            if loadedClassic || !native {
                original().opacity(native ? 0 : 1).allowsHitTesting(!native).accessibilityHidden(native)
            }
            if loadedNative || native {
                VStack(spacing: 0) {
                    paneHeader(room)
                    GeometryReader { proxy in
                        // At narrow splits, keep all controls reachable without forcing the window wider.
                        ScrollView(.horizontal) {
                            NativePlayStudioRoom(room: room, drumDraft: $drumDraft, destination: destination)
                                .environment(\.nativeStudioShowsHeading, false)
                                .environment(\.nativeStudioIsTile, presentation == .grid)
                                .frame(width: max(presentation == .grid ? 270 : 490, proxy.size.width), height: proxy.size.height)
                        }
                    }
                }
                .background { if native { StudioLayoutMarker("native-stage-" + stagePane(for: room).rawValue) } }
                .opacity(native ? 1 : 0).allowsHitTesting(native).accessibilityHidden(!native)
            }
        }
    }

    private func retainVisiblePlayers() {
        if instrumentSet == .classic { loadedClassic = true }
        else { loadedNative = true }
    }

    private var viewPicker: some View {
        Picker(label("Stage view"), selection: $presentation) {
            ForEach(PerformanceStagePresentation.allCases, id: \.self) { view in
                Text(label(view == .pocket && instrumentSet == .native ? PlayStudio.pocket.rawValue : view.title)).tag(view)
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
