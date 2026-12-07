#if os(macOS)
import Testing
@testable import NoSpeakerStudio

@Test func deviceWorkspaceTabsAndDeepLinksOpenTheVisibleControl() {
    for destination in BuilderWorkspaceSection.allCases {
        #expect(BuilderWorkspaceSection.containing(destination.firstAnchor) == destination)
    }
    let controls: [(BuilderWorkspaceSection, [String])] = [
        (.device, ["builder-gamepad-quick"]),
        (.connections, ["builder-gamepad-binding", "builder-remote-pairing", "builder-webcam-start",
                        "builder-monitor", "builder-performance-diagnostics"]),
        (.tools, ["builder-keyboard-setup", "builder-custom-pads", "builder-groups", "builder-templates", "builder-jam-setup"]),
        (.assignments, ["builder-saved-instrument", "builder-gamepad-map", "builder-route-editor", "builder-air-motion"])
    ]
    for (destination, anchors) in controls {
        for anchor in anchors { #expect(BuilderWorkspaceSection.containing(anchor) == destination) }
    }
    #expect(BuilderAssignmentEditor.containing("builder-gamepad-map") == .controller)
    #expect(BuilderAssignmentEditor.containing("builder-air-motion") == .camera)
    #expect(BuilderAssignmentEditor.containing("builder-saved-instrument") == .instrument)
    #expect(BuilderAssignmentEditor.containing("builder-route-editor") == .routes)
    #expect(BuilderAssignmentEditor.containing("builder-editor") == nil)
}
#endif
