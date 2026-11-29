import Foundation

/// Bounded local snapshots; independent of the active chord bank.
public struct SavedPracticeScale: Codable, Equatable, Identifiable, Sendable {
    public let id: UUID
    public var scale: CustomScale
    public var root: Int
    public var favorite: Bool
    public init(id: UUID = UUID(), scale: CustomScale, root: Int, favorite: Bool = false) {
        self.id = id; self.scale = scale; self.root = root; self.favorite = favorite
    }
    public var isValid: Bool { scale.isValid && (0...127).contains(root) }
}

public enum PracticeScaleLibrary {
    public static let limit = 128
    public static func decode(_ data: Data) -> [SavedPracticeScale]? {
        if data.isEmpty { return [] }
        guard data.count <= 262_144,
              let values = try? JSONDecoder().decode([SavedPracticeScale].self, from: data),
              values.count <= limit, values.allSatisfy(\.isValid),
              Set(values.map(\.id)).count == values.count else { return nil }
        return values
    }
    public static func encode(_ values: [SavedPracticeScale]) -> Data? {
        guard values.count <= limit, values.allSatisfy(\.isValid),
              Set(values.map(\.id)).count == values.count,
              let data = try? JSONEncoder().encode(values), data.count <= 262_144 else { return nil }
        return data
    }
}
