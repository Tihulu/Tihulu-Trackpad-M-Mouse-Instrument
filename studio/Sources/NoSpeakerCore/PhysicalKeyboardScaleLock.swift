import Foundation

/// Frozen single-source keyboard filter, with an optional World MPE output. Injected
/// sink only, no native subscription or MIDI output port. Mapping is frozen.
/// The adapter must own a dedicated output lane, explicitly arm with all
/// keys/pedal released, and retire on source loss. No shared-port panic.
public struct PhysicalKeyboardScaleLock: Sendable {
    public enum Result: Equatable, Sendable {
        case delivered, muted, ignored, invalid, retired, failed
    }
    /// Base tuning map, without manual exceptions. Use permits(_:) for admission.
    public let map:PhysicalKeyboardScaleMap
    /// Physical keys shown to the musician. World Highlight can show a tuning
    /// while every original MIDI pitch passes through the independent output map.
    public private(set) var guideMap: PhysicalKeyboardScaleMap?
    public private(set) var mode: PracticeKeyMode
    public let channel:Int
    private let practice: PracticeKeyPolicy?
    private var keyPermissions: [Int: Bool] = [:]
    private var centOverrides: [Int: Double] = [:]
    private var world: WorldKeyboardMPE?
    public var usesWorldMPE: Bool { world != nil }
    public var usesNativeLogicSustain: Bool { world?.nativeLogicSustain == true }
    public var usesNativeMPEPerformance: Bool { world?.nativeMPEPerformance == true }
    public var usesWorldPerformanceControls: Bool { world?.performanceEnabled == true }
    public private(set) var retired=false
    private var held=Set<Int>()
    private var pedal=false
    // Standard keyboard output is isolated. Own only the controllers that
    // actually arrived from the selected physical keyboard.
    private var standardControls: [SensorDestination: Int] = [:]
    // Distinguish an unobserved receiver from a successfully sent neutral.
    private var standardObservedControls: Set<SensorDestination> = []
    public var isIdle: Bool { world?.idle ?? (held.isEmpty && !pedal && standardControls.isEmpty) }
    public var pendingCleanup:Bool { world?.pendingCleanup ?? (retired && (!held.isEmpty || pedal || !standardControls.isEmpty)) }
    public init?(intervals:[Int],root:Int,channel:Int=0,allowOutsideScale:Bool=false,overrideToken:String=""){
        guard (0...15).contains(channel),
              let map=PhysicalKeyboardScaleMap.standardLock(intervals:intervals,root:root,allowOutsideScale:allowOutsideScale),
              let practice=PracticeKeyPolicy(intervals:intervals,root:root,mode:allowOutsideScale ? .free : .locked,overrideToken:overrideToken) else{return nil}
        self.map=map;self.channel=channel;self.practice=practice
        guideMap = map
        mode = allowOutsideScale ? .free : .locked
    }
    /// Freeze the musician's selected mode when arming the native keyboard.
    /// Free and Highlight pass the original MIDI pitches, including when
    /// the displayed scale has cent offsets. Live retuning is a separate route.
    public init?(scale: CustomScale, root: Int, channel: Int = 0, mode: PracticeKeyMode,
                 overrideToken: String = "", keyPermissions: [Int: Bool] = [:]) {
        guard mode != .locked || Self.validPermissions(keyPermissions) else { return nil }
        guard scale.isValid, mode != .locked || !scale.isMicrotonal else { return nil }
        self.init(intervals: scale.intervals, root: root, channel: channel,
                  allowOutsideScale: mode != .locked,
                  overrideToken: mode == .locked ? overrideToken : "")
        self.mode = mode
        if mode == .locked { self.keyPermissions = keyPermissions }
    }
    public init?(world preset: WorldTuningPreset, root: Int, channel: Int, mode: PracticeKeyMode,
                 keyPermissions: [Int: Bool] = [:]) {
        self.init(world: preset, root: root, channel: channel, mode: mode,
                  keyPermissions: keyPermissions, centOverrides: [:])
    }

    public init?(world preset: WorldTuningPreset, root: Int, channel: Int, mode: PracticeKeyMode,
                 keyPermissions: [Int: Bool] = [:], centOverrides: [Int: Double], includeFiniteSpan: Bool = false,
                 nativeLogicSustain: Bool = false, nativeMPEPerformance: Bool = false) {
        guard (0...15).contains(channel), (0...127).contains(root),
              !(nativeLogicSustain && nativeMPEPerformance) else { return nil }
        if mode != .locked {
            self.init(intervals: Array(0...11), root: root, channel: channel, allowOutsideScale: true)
            self.mode = mode
            guideMap = preset.keyboardMap(root: root, includeFiniteSpan: includeFiniteSpan)
            return
        }
        guard Self.validPermissions(keyPermissions), let map = preset.keyboardMap(root: root, includeFiniteSpan: includeFiniteSpan) else { return nil }
        for (note, cents) in centOverrides {
            guard let tuning = Self.worldKeyBase(map, note: note, allowOutside: true),
                  tuning.editableRange.contains(cents) else { return nil }
        }
        self.init(worldMap: map, channel: channel, nativeLogicSustain: nativeLogicSustain,
                  nativeMPEPerformance: nativeMPEPerformance)
        self.centOverrides = centOverrides
        self.keyPermissions = keyPermissions
    }

    /// Adopt a validated map for future attacks. Releases continue to use
    /// the original per-voice anchor and member, including under sustain.
    mutating func updateWorldMap(_ next: Self) -> Bool {
        guard !retired, usesWorldMPE, next.usesWorldMPE, next.isIdle,
              channel == next.channel, usesNativeLogicSustain == next.usesNativeLogicSustain,
              usesNativeMPEPerformance == next.usesNativeMPEPerformance, !next.retired else { return false }
        let sounding = world
        self = next
        world = sounding
        return true
    }

    private static func validPermissions(_ values: [Int: Bool]) -> Bool {
        values.count <= 128 && values.keys.allSatisfy { (0...127).contains($0) }
    }

    private init(worldMap: PhysicalKeyboardScaleMap, channel: Int, nativeLogicSustain: Bool,
                 nativeMPEPerformance: Bool) {
        self.channel = channel
        map = worldMap
        guideMap = worldMap
        mode = .locked
        practice = nil
        world = WorldKeyboardMPE(nativeLogicSustain: nativeLogicSustain, nativeMPEPerformance: nativeMPEPerformance)
    }
    /// The guide describes the frozen routing policy, independent of held keys.
    public func guideDisposition(_ note: Int) -> PracticeKeyDisposition {
        guard (0...127).contains(note) else { return .unavailable }
        if mode == .free { return .freeOutside }
        if mode == .highlight {
            return guideMap?.key(note)?.isMapped == true ? .member : .freeOutside
        }
        switch output(note) {
        case .originalMIDI: return .manualUnlock
        case .muted: return .locked
        case .unavailable: return .unavailable
        case .tuned: return .member
        }
    }

    public struct WorldKeyTuning: Sendable {
        public let anchor: Int
        public let presetCents: Double
        public fileprivate(set) var cents: Double
        public var editableRange: ClosedRange<Double> {
            Double(max(-200, -anchor * 100))...Double(min(200, (127 - anchor) * 100))
        }
    }

    private static func worldKeyBase(_ map: PhysicalKeyboardScaleMap, note: Int, allowOutside: Bool) -> WorldKeyTuning? {
        switch map.memberOutput(note) {
        case .tuned(let pitch):
            return WorldKeyTuning(anchor: pitch.anchor, presetCents: pitch.cents, cents: pitch.cents)
        case .muted where !allowOutside: return nil
        case .muted, .original:
            return WorldKeyTuning(anchor: note, presetCents: 0, cents: 0)
        case .unavailable: return nil
        }
    }

    /// The piano and wire share the same frozen note, anchor and offset.
    public func worldKeyTuning(_ note: Int) -> WorldKeyTuning? {
        guard usesWorldMPE, keyPermissions[note] != false else { return nil }
        guard var tuning = Self.worldKeyBase(map, note: note, allowOutside: keyPermissions[note] == true) else { return nil }
        tuning.cents = centOverrides[note] ?? tuning.presetCents
        return tuning
    }

    /// The same physical pitch class, or the same tuning degree for dense World maps.
    public func octaveKeys(for note: Int) -> [Int] {
        guard map.tuning.repeatsAtOctave, mode == .locked, guideDisposition(note) != .unavailable else { return [] }
        let period = map.layout == .allKeys ? map.tuning.degrees.count : 12
        return (0...127).filter { candidate in
            (candidate - note).isMultiple(of: period) && guideDisposition(candidate) != .unavailable
        }
    }

    /// Include locked copies so their offsets are ready if the player unlocks them later.
    public func worldCentOctaveKeys(for note: Int, cents: Double) -> [Int] {
        guard let selected = worldKeyTuning(note), selected.editableRange.contains(cents) else { return [] }
        return octaveKeys(for: note).filter { candidate in
            Self.worldKeyBase(map, note: candidate, allowOutside: true)?.editableRange.contains(cents) == true
        }
    }

    /// Same disposition for offline preview and the live injected sink.
    public func output(_ note: Int) -> PhysicalKeyboardScaleMap.Output {
        let base = map.output(note)
        if case .unavailable = base { return .unavailable }
        if let allow = keyPermissions[note] {
            if !allow { return .muted }
            if case .muted = base { return .originalMIDI(note) }
            return base
        }
        guard let practice else { return base }
        guard practice.permits(note) else { return .muted }
        if case .muted = base { return .originalMIDI(note) }
        return base
    }
    public func permits(_ note: Int) -> Bool {
        switch output(note) {
        case .tuned, .originalMIDI: return true
        case .muted, .unavailable: return false
        }
    }
    public mutating func note(_ note:Int,velocity:Int,send:(SensorCommand)->Bool)->Result {
        guard !retired else{return .retired}
        guard (0...127).contains(note),(0...127).contains(velocity) else{return .invalid}
        // A release uses its held member's original anchor, including under sustain.
        let destination = velocity > 0 ? worldKeyTuning(note) : nil
        if let result = world?.note(note, velocity: velocity, destination: destination, send: send) {
            if result == .failed { retired = true }
            return result
        }
        // The standard route is explicitly 12-TET, frozen at arm time. Exceptions
        // never change the note number or bypass the owned output ledger.
        guard permits(note) else { return .muted }
        let target=SensorDestination(.note,channel:channel,number:note)
        if velocity==0 {
            guard held.contains(note) else{return .ignored}
            guard send(.init(target,value:0)) else{return fail(send:send)}
            held.remove(note)
        } else {
            // No duplicate retrigger; the physical release owns the note.
            guard held.insert(note).inserted else{return .ignored}
            guard send(.init(target,value:velocity)) else{return fail(send:send)}
        }
        return .delivered
    }
    public mutating func sustain(_ value:Int,send:(SensorCommand)->Bool)->Result {
        guard !retired else{return .retired}
        guard (0...127).contains(value) else{return .invalid}
        if let result = world?.sustain(value, send: send) {
            if result == .failed { retired = true }
            return result
        }
        let down=value>=64
        guard down != pedal else{return .ignored}
        if down {pedal=true}
        guard send(.init(.init(.sustain,channel:channel),value:down ? 127:0)) else{return fail(send:send)}
        pedal=down
        return .delivered
    }
    /// Physical wheel and named expressive CCs on the standard route.
    /// No bank/program/RPN or other channel-mode traffic is admitted.
    mutating func keyboardPerformanceControl(_ kind: SensorDestinationKind, number: Int = 0,
        value: Int, send: (SensorCommand) -> Bool) -> Result {
        guard !retired else { return .retired }
        let master = SensorDestination(kind, channel: 0, number: number)
        guard let neutral = WorldLogicControlPolicy.neutral(for: master), kind != .sustain,
              (kind == .pitchBend ? (0...16383).contains(value) : (0...127).contains(value))
        else { return .invalid }
        if usesWorldMPE {
            return keyboardWorldLogicControl(master, value: value, send: send)
        }
        let target = SensorDestination(kind, channel: channel, number: number)
        guard !standardObservedControls.contains(target) || standardControls[target, default: neutral] != value
        else { return .ignored }
        // A failed send may have reached the instrument. Retain its cleanup
        // obligation even for an attempted neutral value until acknowledged.
        standardControls[target] = value
        guard send(.init(target, value: value)) else { return fail(send: send) }
        standardObservedControls.insert(target)
        if value == neutral { standardControls.removeValue(forKey: target) }
        return .delivered
    }

    /// Master performance controls exist only on explicitly selected World performance routes.
    public mutating func replaceWorldLogicControls(_ owner: WorldLogicPerformanceOwner,
        values: [SensorDestination: LegacyContinuousOwners.Value], permits: () -> Bool = { true },
        send: (SensorCommand) -> Bool) -> Result {
        guard !retired else { return .retired }
        guard let result = world?.performanceControls(owner, values: values, permits: permits, send: send) else { return .ignored }
        if result == .failed { retired = true }
        return result
    }

    public mutating func setWorldLogicPedal(_ owner: WorldLogicPerformanceOwner, value: Int,
        send: (SensorCommand) -> Bool) -> Result {
        guard !retired else { return .retired }
        guard let result = world?.performancePedal(owner, value: value, send: send) else { return .ignored }
        if result == .failed { retired = true }
        return result
    }

    mutating func keyboardWorldLogicControl(_ target: SensorDestination, value: Int,
        send: (SensorCommand) -> Bool) -> Result {
        guard !retired else { return .retired }
        guard let result = world?.keyboardPerformanceControl(target, value: value, send: send) else { return .ignored }
        if result == .failed { retired = true }
        return result
    }

    private mutating func fail(send:(SensorCommand)->Bool)->Result {
        _=stop(send:send);return .failed
    }
    @discardableResult public mutating func stop(send:(SensorCommand)->Bool)->Bool {
        retired=true
        if let clean = world?.stop(send: send) { return clean }
        for note in held.sorted(){
            if send(.init(.init(.note,channel:channel,number:note),value:0)){held.remove(note)}
        }
        if pedal,send(.init(.init(.sustain,channel:channel),value:0)){pedal=false}
        for target in standardControls.keys.sorted(by: {
            if $0.kind != $1.kind { return $0.kind.rawValue < $1.kind.rawValue }
            return $0.number < $1.number
        }) {
            let master = SensorDestination(target.kind, channel: 0, number: target.number)
            if let neutral = WorldLogicControlPolicy.neutral(for: master),
               send(.init(target, value: neutral)) {
                standardControls.removeValue(forKey: target)
            }
        }
        return !pendingCleanup
    }
}
