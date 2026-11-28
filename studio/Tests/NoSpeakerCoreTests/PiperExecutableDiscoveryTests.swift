import Foundation
import Testing
@testable import NoSpeakerCore

@Test func piperDiscoveryHonorsExplicitChoiceAndFailsClosedIfRemoved() throws {
    let fm = FileManager.default
    let dir = fm.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    try fm.createDirectory(at: dir, withIntermediateDirectories: false)
    defer { try? fm.removeItem(at: dir) }
    let preferred = dir.appendingPathComponent("custom piper")
    let fallback = dir.appendingPathComponent("piper")
    for url in [preferred, fallback] {
        try Data("not a real engine; discovery must not execute".utf8).write(to: url)
        try fm.setAttributes([.posixPermissions: 0o700], ofItemAtPath: url.path)
    }
    #expect(PiperExecutableDiscovery.resolve(selectedPath: preferred.path, environmentPath: fallback.path, defaultPaths: [fallback.path])?.path == preferred.path)
    try fm.removeItem(at: preferred)
    #expect(PiperExecutableDiscovery.resolve(selectedPath: preferred.path, environmentPath: fallback.path, defaultPaths: [fallback.path]) == nil)
    #expect(PiperExecutableDiscovery.resolve(selectedPath: nil, environmentPath: nil, defaultPaths: [fallback.path])?.path == fallback.path)
    #expect(PiperExecutableDiscovery.resolve(selectedPath: nil, environmentPath: "relative/piper", defaultPaths: [fallback.path])?.path == fallback.path)
}

@Test func piperDiscoveryRejectsRelativeDirectoriesAndNonExecutableFiles() throws {
    let fm = FileManager.default
    let dir = fm.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    try fm.createDirectory(at: dir, withIntermediateDirectories: false)
    defer { try? fm.removeItem(at: dir) }
    let file = dir.appendingPathComponent("piper")
    try Data([1]).write(to: file)
    try fm.setAttributes([.posixPermissions: 0o600], ofItemAtPath: file.path)
    for path in ["", "piper", "./piper", "~/piper", dir.path, file.path, "/bad\npath"] {
        #expect(PiperExecutableDiscovery.executable(at: path) == nil)
    }
    try fm.setAttributes([.posixPermissions: 0o700], ofItemAtPath: file.path)
    let link = dir.appendingPathComponent("pipx-link")
    try fm.createSymbolicLink(at: link, withDestinationURL: file)
    #expect(PiperExecutableDiscovery.executable(at: link.path)?.path == link.path)
    try fm.removeItem(at: file)
    #expect(PiperExecutableDiscovery.executable(at: link.path) == nil)
}
