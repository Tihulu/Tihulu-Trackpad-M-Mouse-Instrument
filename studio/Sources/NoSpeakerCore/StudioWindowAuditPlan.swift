/// Three distinct actual window frame sizes for a native layout rehearsal.
/// Preferred frames include the current native title-bar chrome. A smaller
/// CI screen can supply an explicitly different matrix; it cannot masquerade
/// as the preferred desktop coverage.
public struct StudioWindowAuditSize: Equatable, Hashable, Sendable {
    public let width: Int
    public let height: Int
    public init(width: Int, height: Int) {
        self.width = width
        self.height = height
    }
}

public enum StudioWindowAuditPlan {
    public static let preferredContentSizes = [
        StudioWindowAuditSize(width: 900, height: 560),
        StudioWindowAuditSize(width: 1120, height: 760),
        StudioWindowAuditSize(width: 1320, height: 900)
    ]

    /// Fail if the screen cannot exercise meaningfully different widths and
    /// heights, or cannot fit the minimum. Never silently drop a scenario.
    public static func frameSizes(preferred: [StudioWindowAuditSize],
                                  maximum: StudioWindowAuditSize) -> [StudioWindowAuditSize]? {
        guard preferred.count == 3,
              preferred.allSatisfy({ (1...32768).contains($0.width) && (1...32768).contains($0.height) }),
              (1...32768).contains(maximum.width), (1...32768).contains(maximum.height) else { return nil }
        let small = preferred[0], normal = preferred[1], large = preferred[2]
        guard small.width < normal.width, normal.width < large.width,
              small.height < normal.height, normal.height < large.height else { return nil }
        let biggest = StudioWindowAuditSize(width: min(large.width, maximum.width),
                                            height: min(large.height, maximum.height))
        guard biggest.width - small.width >= 80, biggest.height - small.height >= 40 else { return nil }
        let middle = StudioWindowAuditSize(
            width: biggest.width == large.width ? normal.width : small.width + (biggest.width - small.width) / 2,
            height: biggest.height == large.height ? normal.height : small.height + (biggest.height - small.height) / 2
        )
        return [small, middle, biggest]
    }
}
