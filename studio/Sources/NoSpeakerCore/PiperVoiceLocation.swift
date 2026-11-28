import Foundation

/// Stable local model identity. Existing Turkish IDs keep their legacy form.
public struct PiperVoiceLocation: Equatable, Sendable {
    public let locale: String
    public let filename: String

    public static func validLocale(_ value: String) -> Bool {
        let parts = value.split(separator: "_", omittingEmptySubsequences: false)
        return parts.count == 2 && (2...3).contains(parts[0].utf8.count) &&
            parts[0].utf8.allSatisfy { (97...122).contains($0) } &&
            parts[1].utf8.count == 2 && parts[1].utf8.allSatisfy { (65...90).contains($0) }
    }

    public init?(locale: String, filename: String) {
        guard Self.validLocale(locale), LocalVoiceModel.validName(filename) else { return nil }
        self.locale = locale
        self.filename = filename
    }

    public var identifier: String {
        "piper:" + (locale == "tr_TR" ? filename : locale + "/" + filename)
    }

    public init?(identifier: String) {
        guard identifier.hasPrefix("piper:") else { return nil }
        let parts = identifier.dropFirst(6).split(separator: "/", omittingEmptySubsequences: false)
        if parts.count == 1 {
            self.init(locale: "tr_TR", filename: String(parts[0]))
        } else if parts.count == 2, parts[0] != "tr_TR" {
            self.init(locale: String(parts[0]), filename: String(parts[1]))
        } else { return nil }
    }

    /// Official Piper filenames carry a locale prefix. Custom legacy names
    /// require an explicit locale rather than guessing their spoken language.
    public static func declaredLocale(filename: String) -> String? {
        guard LocalVoiceModel.validName(filename), let dash = filename.firstIndex(of: "-") else { return nil }
        let prefix = String(filename[..<dash])
        return validLocale(prefix) ? prefix : nil
    }

    public func directory(in root: URL) -> URL {
        root.appendingPathComponent(locale, isDirectory: true)
    }

    public func model(in root: URL) -> URL {
        directory(in: root).appendingPathComponent(filename)
    }

    public static func isDirectoryWithoutSymlink(_ url: URL) -> Bool {
        guard url.isFileURL, let attributes = try? FileManager.default.attributesOfItem(atPath: url.path) else { return false }
        return attributes[.type] as? FileAttributeType == .typeDirectory
    }

    public func isAvailable(in root: URL) -> Bool {
        Self.isDirectoryWithoutSymlink(root) && Self.isDirectoryWithoutSymlink(directory(in: root)) &&
            LocalVoiceModel.validPair(model(in: root))
    }

    public static func discover(in root: URL) -> [Self] {
        let fm = FileManager.default
        guard isDirectoryWithoutSymlink(root), let directories = try? fm.contentsOfDirectory(at: root, includingPropertiesForKeys: nil, options: [.skipsHiddenFiles]) else { return [] }
        return directories.flatMap { directory -> [Self] in
            let locale = directory.lastPathComponent
            guard validLocale(locale), isDirectoryWithoutSymlink(directory),
                  let files = try? fm.contentsOfDirectory(at: directory, includingPropertiesForKeys: nil, options: [.skipsHiddenFiles]) else { return [] }
            return files.compactMap { file in
                guard let entry = Self(locale: locale, filename: file.lastPathComponent), entry.isAvailable(in: root) else { return nil }
                return entry
            }
        }.sorted { $0.identifier < $1.identifier }
    }
}
