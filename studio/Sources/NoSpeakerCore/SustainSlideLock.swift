/// Shared momentary pedal / deliberate slide-lock state. No MIDI sends.
/// Separate owners cannot release another owner's pedal. A retired
/// gesture must be rejected by the enclosing session epoch.
public struct SustainSlideLock: Equatable, Sendable {
    public enum Owner:Hashable,Sendable {case screen,native}
    public enum Phase:Equatable,Sendable {case idle,held,locked,unlocking}
    public enum Event:Sendable {case begin,end(lock:Bool),toggleLock,cancel}
    private var phases:[Owner:Phase]=[:]
    public init(){}
    public func phase(_ owner:Owner)->Phase {phases[owner] ?? .idle}
    public var active:Bool {phases.values.contains{ $0 == .held || $0 == .locked }}
    /// Returns only aggregate transitions, not redundant pedal edges.
    @discardableResult public mutating func apply(_ event: Event, owner: Owner) -> Bool? {
        apply(event, owner: owner, mode: .slideLock)
    }

    @discardableResult public mutating func apply(_ event: Event, owner: Owner,
                                                 mode: TouchBarSustainMode) -> Bool? {
        guard mode != .toggle else { return nil }
        let before=active
        switch (phase(owner),event) {
        case (.idle,.begin):phases[owner] = .held
        case (.locked,.begin):phases[owner] = .unlocking
        case (.held,.end(let lock)):phases[owner] = mode == .slideLock && lock ? .locked : .idle
        case (.unlocking,.end):phases[owner] = .idle
        case (.idle,.toggleLock) where mode == .slideLock:phases[owner] = .locked
        case (.locked,.toggleLock) where mode == .slideLock:phases.removeValue(forKey:owner)
        case (_,.cancel):phases.removeValue(forKey:owner)
        default:break
        }
        return active == before ? nil : active
    }
    @discardableResult public mutating func reset()->Bool? {
        let before=active;phases.removeAll();return before ? false:nil
    }
}


/// Geometry shared by the screen and direct native Touch Bar gesture.
/// A tap, backwards slide, cancelled/outside lift or invalid frame never latches.
public enum SustainSlideGeometry {
    public static let lockWidth: Double = 36
    public static let minimumTravel: Double = 24

    public static func shouldLock(startX: Double, endX: Double, endY: Double,
                                  width: Double, height: Double) -> Bool {
        guard height.isFinite, height > 0, endY.isFinite else { return false }
        return shouldLock(startX: startX, endX: endX, width: width,
                          inside: (0...height).contains(endY))
    }

    public static func shouldLock(startX: Double, endX: Double, width: Double,
                                  inside: Bool = true) -> Bool {
        guard inside, startX.isFinite, endX.isFinite, width.isFinite,
              width >= lockWidth + minimumTravel else { return false }
        let lockStart = width - lockWidth
        return startX >= 0 && startX < lockStart &&
            endX >= lockStart && endX <= width &&
            endX - startX >= minimumTravel
    }
}
