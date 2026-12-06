#if os(macOS)
import AppKit
import Testing
@testable import NoSpeakerStudio

@Test @MainActor func detachedCameraKeepsItsLiveHostAcrossSidebarChanges() throws {
    _ = NSApplication.shared
    let camera = PerformanceStudioWindow.session(for: .camera)
    defer { PerformanceStudioWindow.closeAll() }
    let original = PerformanceStudioDock(studio: .camera)
    let stage = try #require(original.viewport.subviews.first)
    let window = try #require(camera.window)
    #expect(!window.isVisible)
    PerformanceStudioWindow.open(.camera)
    #expect(stage.superview === window.contentView)
    original.leave()
    #expect(PerformanceStudioWindow.session(for: .camera) === camera)
    let xbox = PerformanceStudioDock(studio: .gamepad)
    #expect(xbox.viewport.subviews.first !== stage)
    xbox.leave()
    #expect(stage.superview === window.contentView)
    let current = PerformanceStudioDock(studio: .camera)
    #expect(current.viewport.subviews.isEmpty)
    camera.embed(in: current)
    #expect(stage.superview === current.viewport)
    #expect(!window.isVisible)
    PerformanceStudioWindow.open(.camera)
    window.close()
    #expect(stage.superview === current.viewport)
    #expect(!window.isVisible)
    current.leave()
    #expect(PerformanceStudioWindow.session(for: .camera) !== camera)
}
#endif
