#if os(macOS)
import Foundation

private enum MacStudioLocalization {
    static let turkish: [String: String] = {
        let sourceResource = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Resources/MacStudio-tr.json")
        let url = Bundle.main.url(forResource: "MacStudio-tr", withExtension: "json") ?? sourceResource
        guard let data = try? Data(contentsOf: url),
              let strings = try? JSONDecoder().decode([String: String].self, from: data)
        else { return [:] }
        return strings
    }()
}

func macStudioText(_ english: String, language: String) -> String {
    language == "tr" ? MacStudioLocalization.turkish[english] ?? english : english
}
#endif
