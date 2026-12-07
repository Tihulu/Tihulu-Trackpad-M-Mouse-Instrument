#if os(macOS)
import NoSpeakerCore
import SwiftUI

/// Opens existing editors. Selecting a source never changes the running instrument or its output.
struct PerformanceStartView: View {
    let language: String
    let open: (StudioMode) -> Void
    let openHardware: (MacStudioSection) -> Void
    let openRoute: (LiveRouteFocus) -> Void
    let openDevice: (BuilderSetupDevice) -> Void
    let openKeyboard: () -> Void
    let openMIDI: (MIDIRouteDirection) -> Void

    private enum Source: String, CaseIterable {
        case xbox = "Xbox / Game Controller"
        case phone = "Phone / Pocket Studio"
        case surfaces = "Trackpad & Magic Mouse"
        case keyboard = "MIDI keyboard"
        case midi = "DAW or MIDI instrument"
        case camera = "Camera / Hand Studio"
        case touchBar = "Touch Bar"
        case lid = "Lid sensor"
        case tablet = "Tablet"
        case lidar = "LiDAR"
    }

    @AppStorage("TIHULU.performanceStartSource.v1") private var source = Source.xbox

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .firstTextBaseline, spacing: 12) {
                Text(text("Play with")).font(.headline)
                Spacer(minLength: 4)
                Picker(text("Input device"), selection: $source) {
                    ForEach(Source.allCases, id: \.self) { Text(text($0.rawValue)).tag($0) }
                }
                .labelsHidden()
                .accessibilityLabel(text("Input device"))
            }
            Divider()
            VStack(alignment: .leading, spacing: 4) {
                switch source {
                case .xbox:
                    destination("Feel notes on the trackpad", "Select the controller, test the trackpad, then press A.", "hand.tap") { openRoute(.xbox) }
                    destination("Play Gamepad Studio", "Play drums, chords and bass with the controller.", "gamecontroller") { open(.xboxStudio) }
                    destination("Edit controller mappings", "Assign buttons, sticks and pedals in Play Setup.", "slider.horizontal.3") { openDevice(.gamepad) }
                case .phone, .tablet:
                    destination("Feel Pocket Studio on the trackpad", "Pair Pocket Studio with the Mac, then play a phone pad.", "hand.tap") { openRoute(.pocket) }
                    destination("Set up a remote instrument", "Map a touch surface to notes, drums or effects.", "slider.horizontal.3") { openDevice(source == .tablet ? .tablet : .phone) }
                case .surfaces:
                    destination("Play the touch instrument", "Choose your surface, instrument and haptic or MIDI output.", "hand.point.up.left") { openHardware(.surfaces) }
                    destination("Control another instrument", "Use the surface for bend, vibrato, expression or sustain.", "slider.horizontal.3") { openHardware(.midiHelper) }
                    destination("Send touch notes to a DAW", "Connect a software instrument to the Mac's touch MIDI output.", "cable.connector") { openMIDI(.send) }
                case .keyboard:
                    destination("Play Scale Piano", "Select a MIDI keyboard, then choose a scale and output.", "pianokeys") { openKeyboard() }
                    destination("Route MIDI to the trackpad", "Connect the keyboard, enable incoming MIDI and play a note.", "hand.tap") { openMIDI(.receive) }
                case .midi:
                    destination("Route MIDI to the trackpad", "Send instrument notes to the Mac's haptic MIDI input.", "hand.tap") { openMIDI(.receive) }
                    destination("Receive Mac instruments in a DAW", "Choose the MIDI input for your software-instrument track.", "cable.connector") { openMIDI(.send) }
                case .camera:
                    destination("Play Hand Studio", "Use the camera to play notes, chords or expressive controls.", "hand.raised") { open(.cameraStudio) }
                    destination("Route Hand Studio MIDI", "Connect the studio's virtual output to a DAW or trackpad.", "cable.connector") { openMIDI(.send) }
                case .touchBar:
                    destination("Play Touch Bar controls", "Choose zones, pads and controls for the native or on-screen bar.", "pianokeys") { openHardware(.touchBar) }
                case .lid:
                    destination("Configure the lid pedal", "Calibrate the lid sensor or try the angle simulator.", "laptopcomputer") { openHardware(.lidPedal) }
                case .lidar:
                    destination("Set up LiDAR", "Connect the depth companion and assign distance to notes or effects.", "sensor.tag.radiowaves.forward") { openDevice(.lidar) }
                }
            }
        }
        .padding(16)
        .background(Color.accentColor.opacity(0.045), in: RoundedRectangle(cornerRadius: 12))
        .overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(.secondary.opacity(0.25), lineWidth: 1))
    }

    private func destination(_ title: String, _ detail: String, _ icon: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 12) {
                Image(systemName: icon)
                    .font(.title3.weight(.medium)).foregroundStyle(Color.accentColor)
                    .frame(width: 36, height: 36)
                    .background(Color.accentColor.opacity(0.1), in: RoundedRectangle(cornerRadius: 8))
                VStack(alignment: .leading, spacing: 3) {
                    Text(text(title)).font(.headline)
                    Text(text(detail)).font(.callout).foregroundStyle(.secondary)
                        .fixedSize(horizontal: false, vertical: true)
                }
                Spacer(minLength: 8)
                Image(systemName: "chevron.right").font(.caption.weight(.medium)).foregroundStyle(.secondary)
            }
            .padding(.vertical, 5).padding(.horizontal, 4)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }

    private func text(_ key: String) -> String { macStudioText(key, language: language) }
}
#endif
