#if os(macOS)
import Foundation
import SwiftUI
import NoSpeakerCore

/// A pointer-driven rehearsal, never an armed hardware instrument.
struct SurfaceGesturePreviewPanel: View {
    let running: Bool
    let prepareTrackpad: (SurfaceGesturePreview, NaturalSurfaceContact.Trigger) -> Void
    @State private var draft = SurfaceGesturePreview()
    @State private var prepared = false
    @State private var expanded = false
    @State private var contact = NaturalSurfaceContact()
    @State private var trigger: NaturalSurfaceContact.Trigger = .click
    @State private var travel: NaturalSurfaceContact.StringTravel = .lock
    @GestureState private var dragging = false
    @State private var clickInProgress = false
    @State private var clickBlocked = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    private var layoutSelection: Binding<SurfaceGesturePreview.Layout> {
        Binding(get: { draft.layout }, set: { layout in
            let old = SurfaceGesturePreview.recommended(for: draft.layout)
            let next = SurfaceGesturePreview.recommended(for: layout)
            // Only migrate unedited defaults; custom axis assignments survive.
            if draft.xAxis == old.xAxis && draft.yAxis == old.yAxis &&
                draft.bendTravel == old.bendTravel && draft.bendDeadZone == old.bendDeadZone {
                draft.xAxis = next.xAxis; draft.yAxis = next.yAxis
                draft.bendTravel = next.bendTravel; draft.bendDeadZone = next.bendDeadZone
            }
            resetContact()
            draft.layout = layout
        })
    }
    private var gestureConfiguration: SurfaceGesturePreview {
        var configuration = draft
        configuration.animationEnabled = true
        return configuration
    }
    private var values: SurfaceGesturePreview.Values? {
        draft.values(dx: contact.dx, dy: contact.dy)
    }

    var body: some View {
        GroupBox("Expressive surface lab · offline preview") {
            DisclosureGroup("Try slide, bend and XY on any layout", isExpanded: $expanded) {
                VStack(alignment: .leading, spacing: 10) {
                    Text("Move the pointer over the diagram in Touch mode. Press and drag in Click mode. Prepare the live layout below to play the physical trackpad.")
                        .font(.caption).foregroundStyle(.secondary)
                    Picker("Appearance", selection: layoutSelection) {
                        ForEach(SurfaceGesturePreview.Layout.allCases) { Text($0.rawValue).tag($0) }
                    }
                    Picker("Slide pitch", selection: $draft.pitchMode) {
                        ForEach(SurfaceGesturePreview.PitchMode.allCases) { Text($0.rawValue).tag($0) }
                    }.pickerStyle(.segmented)
                    Picker("Play", selection: $trigger) {
                        ForEach(NaturalSurfaceContact.Trigger.allCases) { Text($0.rawValue).tag($0) }
                    }.pickerStyle(.segmented)
                    if draft.layout == .strings {
                        Picker("String movement", selection: $travel) {
                            ForEach(NaturalSurfaceContact.StringTravel.allCases) { Text($0.rawValue).tag($0) }
                        }.pickerStyle(.segmented)
                        Text(travel == .lock ? "Nearest string stays held until release; vertical motion can bend it." : "Small movements bend the held string; cross the boundary margin to change strings and reset bend.")
                            .font(.caption).foregroundStyle(.secondary)
                    }
                    Button("Use recommended gestures for this surface") {
                        let preset = SurfaceGesturePreview.recommended(for: draft.layout)
                        draft.xAxis = preset.xAxis; draft.yAxis = preset.yAxis
                        draft.bendTravel = preset.bendTravel; draft.bendDeadZone = preset.bendDeadZone
                        draft.xyEnabled = true
                    }.buttonStyle(.bordered)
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
                    if draft.xyEnabled && (draft.xAxis == .bend || draft.yAxis == .bend) {
                        HStack {
                            Text("Full bend travel")
                            Slider(value: $draft.bendTravel, in: 0.05...1, step: 0.01)
                            Text("\(Int((draft.bendTravel * 100).rounded()))%").monospacedDigit()
                        }
                        HStack {
                            Text("Bend dead zone")
                            Slider(value: $draft.bendDeadZone, in: 0...0.04, step: 0.005)
                            Text(String(format: "%.1f%%", draft.bendDeadZone * 100)).monospacedDigit()
                        }
                    }
                    Button("Prepare live trackpad layout and trigger") {
                        prepareTrackpad(draft, trigger)
                        prepared = true
                    }.disabled(running || draft.layout == .custom)
                    if running {
                        Text("Stop Touch Instrument above to change the live trackpad layout.").font(.caption)
                    } else if draft.layout == .custom {
                        Text("Choose a note, string, drum or chord layout to prepare the physical trackpad.").font(.caption)
                    } else if prepared {
                        Text("Trackpad draft updated. Choose its Output above, then press Start Touch Instrument. Adjust live string bending in Trackpad · Strings.").font(.caption)
                    } else {
                        Text("Copy the instrument, fretted or fretless mode and touch or press trigger to the physical trackpad setup. The XY sliders rehearse pointer gestures here.").font(.caption)
                    }
                    Toggle("Visual movement", isOn: $draft.animationEnabled)
                    if reduceMotion {
                        Text("System Reduce Motion is on; string deformation is suppressed. Gesture values remain available.").font(.caption)
                    }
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
                        .onContinuousHover { phase in
                            switch phase {
                            case .active(let location):
                                if trigger == .touch || !clickInProgress {
                                    update(location, width: width, height: height, active: trigger == .touch)
                                }
                            case .ended:
                                if clickInProgress { clickBlocked = true }
                                contact = .init()
                            }
                        }
                        .gesture(DragGesture(minimumDistance: 0)
                            .updating($dragging) { _, state, _ in state = true }
                            .onChanged { event in
                                if trigger == .click && !clickBlocked {
                                    if !clickInProgress {
                                        clickInProgress = true
                                        update(event.startLocation, width: width, height: height, active: true)
                                    }
                                    update(event.location, width: width, height: height, active: true)
                                }
                            }
                            .onEnded { event in
                                if trigger == .click {
                                    update(event.location, width: width, height: height, active: false)
                                }
                                clickInProgress = false
                                clickBlocked = false
                            })
                        .accessibilityLabel("Offline expressive gesture surface")
                        .accessibilityHint("Pointer rehearsal only; use the settings to select gesture assignments.")
                    }.frame(height: 140)
                    Text(contact.held.map { "Held: " + targetName($0) } ?? "No held target").font(.caption.bold())
                    Text(contact.aimed.map { "Aim: " + targetName($0) } ?? "No contact").font(.caption)
                    if draft.layout == .strings && (!draft.xyEnabled || (draft.xAxis != .bend && draft.yAxis != .bend)) {
                        Text("String bending is off. Enable XY and assign Bend to an axis.").font(.caption).foregroundStyle(.secondary)
                    }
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
        .onChange(of: draft) { _ in prepared = false }
        .onChange(of: trigger) { _ in prepared = false }
        .onChange(of: dragging) { active in
            if !active {
                clickInProgress = false
                clickBlocked = false
                if trigger == .click {
                    contact.update(contact.location, activated: false, layout: draft.layout, travel: travel)
                }
            }
        }
        .onChange(of: gestureConfiguration) { _ in resetContact() }
        .onChange(of: trigger) { _ in resetContact() }
        .onChange(of: travel) { _ in resetContact() }
        .onChange(of: expanded) { _ in resetContact() }
        .onDisappear { resetContact() }
    }

    private func resetContact() {
        if clickInProgress || dragging { clickBlocked = true }
        contact = .init()
    }

    private func update(_ location: CGPoint, width: CGFloat, height: CGFloat, active: Bool) {
        let point = NaturalSurfaceContact.Point(x: Double(location.x / width), y: Double(location.y / height))
        if point == nil && clickInProgress { clickBlocked = true }
        contact.update(point, activated: active && draft.isValid, layout: draft.layout, travel: travel)
    }

    private func targetName(_ index: Int) -> String {
        let strings = ["E", "B", "G", "D", "A", "E"]
        let keys = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"]
        if draft.layout == .strings, strings.indices.contains(index) { return strings[index] + " · string " + String(index + 1) }
        if draft.layout == .piano, keys.indices.contains(index) { return keys[index] }
        return "Target " + String(index + 1)
    }

    private func draw(context: GraphicsContext, size: CGSize) {
        let w = size.width, h = size.height
        let movement = draft.animationEnabled && !reduceMotion && contact.held != nil && values != nil
        if draft.layout == .strings {
            for i in 0..<6 {
                let y = h * CGFloat(NaturalSurfaceContact.stringCenter(i) ?? 0)
                let selected = contact.held
                let deflection = movement && i == selected ? CGFloat(values?.bendSemitones ?? 0) / CGFloat(draft.bendRange) * h / 9 : 0
                var string = Path()
                string.move(to: CGPoint(x: 6, y: y))
                let fingerX = min(max(6, w * CGFloat(contact.location?.x ?? 0.5)), max(6, w - 6))
                string.addQuadCurve(to: CGPoint(x: fingerX, y: y - deflection), control: CGPoint(x: (6 + fingerX) / 2, y: y))
                string.addQuadCurve(to: CGPoint(x: w - 6, y: y), control: CGPoint(x: (fingerX + w - 6) / 2, y: y))
                context.stroke(string, with: .color(selected == i ? .green : contact.aimed == i ? .orange : .secondary), lineWidth: selected == i ? 3 : 1 + CGFloat(i) / 3)
                if selected == i {
                    let marker = Path(ellipseIn: CGRect(x: fingerX - 4, y: y - deflection - 4, width: 8, height: 8))
                    context.fill(marker, with: .color(.green))
                }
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
                context.fill(Path(roundedRect: rect, cornerRadius: 4), with: .color(contact.held == [0,2,4,5,7,9,11][i] ? .green : contact.aimed == [0,2,4,5,7,9,11][i] ? .orange : .white.opacity(0.85)))
            }
            for i in [0, 1, 3, 4, 5] {
                let rect = CGRect(x: (CGFloat(i) + 0.72) * w / 7, y: 2, width: w / 12, height: h * 0.61)
                context.fill(Path(roundedRect: rect, cornerRadius: 3), with: .color(contact.held == [1,3,0,6,8,10][i] ? .green : contact.aimed == [1,3,0,6,8,10][i] ? .orange : .black))
            }
        } else {
            let columns = draft.layout == .strips ? 7 : 4
            let rows = draft.layout == .strips ? 1 : 2
            for i in 0..<(columns * rows) {
                let cellW = w / CGFloat(columns), cellH = h / CGFloat(rows)
                let rect = CGRect(x: CGFloat(i % columns) * cellW + 2, y: CGFloat(i / columns) * cellH + 2,
                                  width: max(1, cellW - 4), height: max(1, cellH - 4))
                context.fill(Path(roundedRect: rect, cornerRadius: 5), with: .color(contact.held == i ? .green : contact.aimed == i ? .orange : .accentColor.opacity(0.25)))
            }
        }
        if let location = contact.location, draft.animationEnabled {
            let x = w * CGFloat(location.x)
            let y = h * CGFloat(location.y)
            let marker = Path(ellipseIn: CGRect(x: x - 6, y: y - 6, width: 12, height: 12))
            context.fill(marker, with: .color(.orange))
        }
    }
}
#endif
