#if os(macOS)
import SwiftUI
import NoSpeakerCore

struct ExpressivePresetPanel: View {
    @Binding var patch: InstrumentPatch
    @State private var preset: ExpressivePreset = .expression
    @State private var curveExponent = 1.0
    @State private var smoothingMS = 0.0
    @State private var customizeSmoothing = false
    @State private var customizeRange = false
    @State private var rangeMin = 0
    @State private var rangeMax = 127
    @State private var learnCC = 19
    @State private var source: SensorSource = .trackpad
    @State private var signal: SensorSignal = .x
    @State private var channel = 1
    @State private var inverted = false
    @State private var lidLower = 90.0
    @State private var lidUpper = 120.0
    @State private var message = ""
    @State private var expanded = false

    private var signals: [SensorSignal] { preset.compatibleSignals(for: source) }
    private var physical: Bool { [.trackpad,.magicMouse,.touchBar,.lid,.camera].contains(source) || GamepadFrame.sources.contains(source) }
    private var selectedSignal: SensorSignal { preset == .xyFilter ? .x : preset == .tiltEffects ? .tiltRoll : signal }

    var body: some View {
        DisclosureGroup("Universal MIDI / FX controller presets", isExpanded: $expanded) {
            VStack(alignment: .leading, spacing: 8) {
                HStack {
                    Picker("Control", selection: $preset) {
                        ForEach(ExpressivePreset.Category.allCases, id: \.self) { category in
                            Section(category.rawValue) {
                                ForEach(ExpressivePreset.allCases.filter { $0.category == category }) {
                                    Text($0.title).tag($0)
                                }
                            }
                        }
                    }
                    Stepper("Channel \(channel)", value: $channel, in: 1...16)
                }
                HStack {
                    Picker("Source", selection: $source) {
                        ForEach(preset.compatibleSources, id: \.self) {
                            Text(sourceLabel($0)).tag($0)
                        }
                    }
                    if preset == .xyFilter {
                        Text("X + Y").font(.callout)
                    } else if preset == .tiltEffects {
                        Text("Roll + Pitch + Yaw").font(.callout)
                    } else {
                        Picker("Signal", selection: $signal) {
                            ForEach(signals, id: \.self) { Text($0.rawValue).tag($0) }
                        }
                    }
                    Toggle("Invert", isOn: $inverted)
                }
                if source == .lid {
                    Stepper("Comfortable lower angle: \(Int(lidLower))°",value:$lidLower,in:5...165,step:5)
                    Stepper("Comfortable upper angle: \(Int(lidUpper))°",value:$lidUpper,in:15...175,step:5)
                    Text("Use a small comfortable sweep, never force the display. The sensor must be available; the slider is configuration, not measured movement.")
                        .font(.caption).foregroundStyle(.secondary)
                }
                Picker("Response curve", selection: $curveExponent) {
                    Text("Linear").tag(1.0)
                    Text("Soft start").tag(2.0)
                    Text("Fast start").tag(0.5)
                }.pickerStyle(.segmented)
                Toggle("Override preset smoothing", isOn: $customizeSmoothing)
                if customizeSmoothing {
                    HStack {
                        Text("Smoothing \(Int(smoothingMS)) ms")
                        Slider(value: $smoothingMS, in: 0...250, step: 5)
                    }
                }
                if preset == .macro {
                    Picker("Learned CC", selection: $learnCC) {
                        ForEach(ExpressivePreset.learnCCChoices, id: \.self) { Text("CC \($0)").tag($0) }
                    }
                }
                Toggle("Limit live sweep", isOn: $customizeRange)
                if customizeRange {
                    Stepper("Minimum \(rangeMin) / 127", value: $rangeMin, in: 0...rangeMax)
                    Stepper("Maximum \(rangeMax) / 127", value: $rangeMax, in: rangeMin...127)
                    Text("Normalized range, also scales pitch bend. Release remains absolute and may be outside the live range. Limit receiver gain and feedback separately.")
                        .font(.caption).foregroundStyle(.secondary)
                }
                Text(preset.instructions).font(.caption).foregroundStyle(.secondary)
                Text("These are editable MIDI routes, not audio effects. Use the route editor for custom CC, range, release and eligible relative control. Map learned CCs in the receiver; verify the destination before arming.")
                    .font(.caption).foregroundStyle(.secondary)
                Text(physical ? "Native input is experimental; release returns to the configured position. Select Native inputs to test the surface, lid, ribbon, camera or gamepad." :
                    "Real paired phone/tablet input is available through the Remote panel in Native inputs. Motion sensors require browser permission and explicit arming; simulation is also available.")
                    .font(.caption).foregroundStyle(.secondary)
                HStack {
                    Button("Add to instrument") {
                        do {
                            patch = try preset.appending(to: patch, source: source,
                                                         signal: selectedSignal,
                                                         channel: channel - 1, inverted: inverted,
                                                         lidRange: source == .lid && lidUpper-lidLower >= 10 ? lidLower...lidUpper : nil,
                                                         curveExponent: curveExponent,
                                                         smoothingMS: customizeSmoothing ? Int(smoothingMS) : nil,
                                                         customCC: preset == .macro ? learnCC : nil,
                                                         outputRange: customizeRange ? (Double(rangeMin)/127)...(Double(rangeMax)/127) : nil)
                            message = "Added to draft. Edit calibration below, then save or start a test."
                        } catch { message = error.localizedDescription }
                    }.disabled(!preset.supports(source: source, signal: selectedSignal) || !patch.isValid || (source == .lid && lidUpper-lidLower < 10))
                    Text(message).font(.caption).foregroundStyle(.secondary)
                }
            }.padding(.vertical, 6)
        }
        .onChange(of: source) { value in
            signal = preset.compatibleSignals(for: value).first ?? .x
            message = ""
        }
        .onChange(of: preset) { value in
            if !value.compatibleSources.contains(source), let first = value.compatibleSources.first {
                source = first
            }
            signal = value.compatibleSignals(for: source).first ?? .x
            message = ""
        }
    }

    private func sourceLabel(_ source: SensorSource) -> String {
        switch source {
        case .trackpad: "Trackpad"
        case .magicMouse: "Magic Mouse / external touch"
        case .touchBar: "Touch Bar / ribbon (experimental)"
        case .lid: "Lid angle (experimental)"
        case .phone: "Phone (Remote)"
        case .tablet: "Tablet (Remote)"
        case .camera: "Camera / hand (experimental)"
        case .gamepad1,.gamepad2,.gamepad3,.gamepad4: "Gamepad " + source.rawValue.suffix(1)
        default: source.rawValue
        }
    }
}
#endif
