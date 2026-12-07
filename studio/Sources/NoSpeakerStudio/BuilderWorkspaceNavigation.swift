// Native editor destinations. These values describe navigation only; selecting a
// section never prepares a patch, binds devices or opens a MIDI endpoint.
enum BuilderWorkspaceSection: String, CaseIterable {
    case device = "Set up"
    case connections = "Connections"
    case assignments = "Assignments"
    case tools = "Tools"

    var firstAnchor: String {
        switch self {
        case .device: "builder-device-setup"
        case .connections: "builder-test"
        case .assignments: "builder-editor"
        case .tools: "builder-tools"
        }
    }

    static func containing(_ anchor: String) -> Self {
        switch anchor {
        case "builder-device-setup", "builder-gamepad-quick": .device
        case "builder-tools", "builder-groups", "builder-templates", "builder-keyboard-setup",
             "builder-custom-pads", "builder-jam-setup": .tools
        case "builder-editor", "builder-saved-instrument", "builder-gamepad-map",
             "builder-route-editor", "builder-air-motion": .assignments
        default: .connections
        }
    }
}

enum BuilderAssignmentEditor: String, CaseIterable {
    case routes = "Routes"
    case controller = "Controller buttons and sticks"
    case mobile = "Phone and tablet controls"
    case camera = "Camera and motion"
    case instrument = "Save, import and export"

    static func containing(_ anchor: String) -> Self? {
        switch anchor {
        case "builder-gamepad-map": .controller
        case "builder-air-motion": .camera
        case "builder-route-editor": .routes
        case "builder-saved-instrument": .instrument
        default: nil
        }
    }
}
