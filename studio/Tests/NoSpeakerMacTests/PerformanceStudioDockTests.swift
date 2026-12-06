#if os(macOS)
import AppKit
import Testing
@testable import NoSpeakerStudio

@Test @MainActor func detachedCameraKeepsItsLiveHostAcrossSidebarChanges() throws {
    _ = NSApplication.shared
    let previous = UserDefaults.standard.object(forKey: PerformanceStudio.camera.backgroundKey)
    UserDefaults.standard.removeObject(forKey: PerformanceStudio.camera.backgroundKey)
    let camera = PerformanceStudioWindow.session(for: .camera)
    defer {
        PerformanceStudioWindow.closeAll()
        UserDefaults.standard.set(previous, forKey: PerformanceStudio.camera.backgroundKey)
    }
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

@Test @MainActor func backgroundPlaybackKeepsOnlyTheOptedInStudioUntilQuit() throws {
    _ = NSApplication.shared
    let studios: [PerformanceStudio] = [.camera, .gamepad]
    let defaults = UserDefaults.standard
    let previous = studios.map { defaults.object(forKey: $0.backgroundKey) }
    for studio in studios { defaults.removeObject(forKey: studio.backgroundKey) }
    defer {
        PerformanceStudioWindow.closeAll()
        for (studio, preference) in zip(studios, previous) { defaults.set(preference, forKey: studio.backgroundKey) }
    }

    let cameraDock = PerformanceStudioDock(studio: .camera)
    let camera = PerformanceStudioWindow.session(for: .camera)
    let xboxDock = PerformanceStudioDock(studio: .gamepad)
    let xbox = PerformanceStudioWindow.session(for: .gamepad)
    let cameraHost = try #require(camera.window)
    let stage = try #require(cameraDock.viewport.subviews.first)
    let originalContent = try #require(stage.subviews.first)
    let checkbox = try #require(cameraDock.subviews.compactMap { $0 as? NSButton }.first)
    let titlebar = try #require(cameraHost.titlebarAccessoryViewControllers.compactMap { $0.view as? NSButton }
        .first { $0.title == checkbox.title })
    #expect(checkbox.state == .off && titlebar.state == .off)
    checkbox.performClick(nil)
    #expect(camera.keepsPlayingInBackground && titlebar.state == .on)
    #expect(!xbox.keepsPlayingInBackground)
    xboxDock.leave()
    #expect(PerformanceStudioWindow.session(for: .gamepad) !== xbox)
    cameraDock.leave()
    #expect(stage.superview === cameraHost.contentView && !cameraHost.isVisible)

    PerformanceStudioWindow.open(.camera)
    cameraHost.performClose(nil)
    #expect(!cameraHost.isVisible && stage.subviews.first === originalContent)
    #expect(PerformanceStudioWindow.session(for: .camera) === camera)
    let returned = PerformanceStudioDock(studio: .camera)
    #expect(stage.superview === returned.viewport && stage.subviews.first === originalContent)
    PerformanceStudioWindow.open(.camera)
    cameraHost.performClose(nil)
    #expect(stage.superview === returned.viewport && stage.subviews.first === originalContent)

    PerformanceStudioWindow.panicAll()
    #expect(stage.subviews.first !== originalContent)
    PerformanceStudioWindow.closeAll()
    #expect(stage.superview == nil)
    let reopened = PerformanceStudioWindow.session(for: .camera)
    #expect(reopened !== camera && reopened.keepsPlayingInBackground)
}
#endif
