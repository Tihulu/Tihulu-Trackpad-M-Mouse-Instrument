import Foundation

/// Discovery is metadata-only. Never starts a process or downloads an engine.
public enum PiperExecutableDiscovery {
    public static func executable(at path: String) -> URL? {
        // Validate the raw string before URL expands a relative path.
        guard path.hasPrefix("/"), !path.unicodeScalars.contains(where: {
            CharacterSet.controlCharacters.contains($0)
        }) else { return nil }
        let url = URL(fileURLWithPath: path)
        guard FileManager.default.isExecutableFile(atPath: url.path),
              let values = try? url.resolvingSymlinksInPath().resourceValues(forKeys: [.isRegularFileKey]),
              values.isRegularFile == true else { return nil }
        return url
    }

    /// A user-selected engine is authoritative until reset, including when
    /// it disappears. Never silently execute a different engine in its place.
    public static func resolve(selectedPath: String?, environmentPath: String?,
                               defaultPaths: [String]) -> URL? {
        if let selectedPath { return executable(at: selectedPath) }
        return ([environmentPath].compactMap { $0 } + defaultPaths)
            .lazy.compactMap { executable(at: $0) }.first
    }
}
