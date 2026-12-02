import Foundation

/// Experimental Scripter preset envelope. The format is not an Apple public
/// specification. Header and chunk fields are documented by the independent
/// GPL-3.0 logic-pro-script-compiler project (Benjamin Dehli):
/// https://github.com/benjamindehli/logic-pro-script-compiler
/// This encoder uses Foundation for the binary property list and does not
/// embed, download or execute the external compiler.
public enum LogicScripterPreset {
    public enum EncodingError: LocalizedError {
        case invalidScript, invalidParameterDefaults
        public var errorDescription: String? {
            switch self {
            case .invalidScript: "Scripter preset requires a nonempty script of at most 65,535 UTF-8 bytes."
            case .invalidParameterDefaults: "Scripter preset parameter defaults are invalid."
            }
        }
    }

    private static let headerBytes = 4104
    private static let parameterStart = 104

    public static func encode(script: String, parameterDefaults: [Float] = []) throws -> Data {
        guard !script.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
              script.utf8.count <= 65_535, !script.utf8.contains(0) else {
            throw EncodingError.invalidScript
        }
        guard parameterDefaults.count <= (headerBytes - parameterStart) / 4,
              parameterDefaults.allSatisfy(\.isFinite) else {
            throw EncodingError.invalidParameterDefaults
        }

        // Preserve the original script, including fractional cent values.
        let plist = try PropertyListSerialization.data(fromPropertyList: script, format: .binary, options: 0)
        let chunkBytes = 8 + plist.count
        var data = Data(repeating: 0, count: headerBytes)
        func putWord(_ word: UInt32, at offset: Int) {
            var little = word.littleEndian
            withUnsafeBytes(of: &little) { bytes in
                data.replaceSubrange(offset..<(offset + 4), with: bytes)
            }
        }
        putWord(UInt32(headerBytes + 2 * chunkBytes), at: 0)
        putWord(1, at: 4)
        putWord(1020, at: 8)
        data.replaceSubrange(12..<20, with: "GAMETSPP".utf8)
        putWord(302, at: 20)
        for (index, value) in parameterDefaults.enumerated() {
            putWord(value.bitPattern, at: parameterStart + index * 4)
        }

        // Both the active script and the editor script are stored. No script
        // is evaluated during export.
        for tag in ["TSCS", "TSDE"] {
            data.append(contentsOf: tag.utf8)
            var size = UInt32(chunkBytes).littleEndian
            withUnsafeBytes(of: &size) { data.append(contentsOf: $0) }
            data.append(plist)
        }
        return data
    }
}
