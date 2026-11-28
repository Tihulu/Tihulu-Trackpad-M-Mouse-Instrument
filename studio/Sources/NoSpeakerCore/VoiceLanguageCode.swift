import Foundation

/// Group installed voices by primary language while retaining the original
/// locale and voice identifier on each voice record.
public enum VoiceLanguageCode {
    public static func primary(_ locale: String) -> String? {
        let parts = locale.replacingOccurrences(of: "_", with: "-").split(separator: "-", omittingEmptySubsequences: false)
        guard let first = parts.first, (2...3).contains(first.utf8.count),
              first.utf8.allSatisfy({ (65...90).contains($0) || (97...122).contains($0) }),
              parts.dropFirst().allSatisfy({ part in
                  (1...8).contains(part.utf8.count) && part.utf8.allSatisfy {
                      (65...90).contains($0) || (97...122).contains($0) || (48...57).contains($0)
                  }
              }) else { return nil }
        return first.lowercased()
    }

    public static func installedGroups(_ locales: [String]) -> [String] {
        Array(Set(locales.compactMap { primary($0) })).sorted()
    }

    public static func matches(_ locale: String, language: String) -> Bool {
        guard let code = primary(locale), let requested = primary(language) else { return false }
        return code == requested
    }
}
