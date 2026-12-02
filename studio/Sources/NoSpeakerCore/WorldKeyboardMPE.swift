/// Independent member channels for a keyboard connected to a lower-zone MPE
/// receiver configured for ±2 semitones. Selection and bend range are frozen
/// at Start. The keyboard owns its sustain locally, including repeat strikes.
struct WorldKeyboardMPE: Sendable {
    private struct Voice: Sendable {
        let input: Int
        let anchor: Int
        let bend: Int
        var released = false
    }

    private struct FreeMember: Sendable {
        let channel: Int
        let lastBend: Int?
    }

    // Unused channels come first, followed by members in Note Off delivery order.
    // A freed member can still carry the receiver's audible release envelope.
    private var freeMembers = (1...15).map { FreeMember(channel: $0, lastBend: nil) }
    private var voices: [Int: Voice] = [:]
    private var pedalReleaseOrder: [Int] = []
    private var bent: Set<Int> = []
    private var refused: Set<Int> = []
    private var pedal = false
    let nativeLogicSustain: Bool
    let nativeMPEPerformance: Bool
    var performanceEnabled: Bool { nativeLogicSustain || nativeMPEPerformance }
    private var logicPerformance: KeyboardPerformanceLedger
    private var localPedalOwners: Set<WorldLogicPerformanceOwner> = []

    init(nativeLogicSustain: Bool = false, nativeMPEPerformance: Bool = false) {
        self.nativeLogicSustain = nativeLogicSustain
        self.nativeMPEPerformance = nativeMPEPerformance
        self.logicPerformance = KeyboardPerformanceLedger(usesLogicReceiver: nativeLogicSustain)
    }
    private(set) var retired = false
    var heldInputNotes: [Int] {
        voices.values.compactMap { $0.released ? nil : $0.input }.sorted()
    }
    var idle: Bool { voices.isEmpty && !pedal && !logicPerformance.pedalActive && !logicPerformance.hasCleanup && !retired }
    var pendingCleanup: Bool { retired && (!voices.isEmpty || !bent.isEmpty || logicPerformance.hasCleanup) }

    mutating func note(_ input: Int, velocity: Int, destination: PhysicalKeyboardScaleLock.WorldKeyTuning?,
                       send: (SensorCommand) -> Bool) -> PhysicalKeyboardScaleLock.Result {
        guard !retired else { return .retired }
        guard (0...127).contains(input), (0...127).contains(velocity) else { return .invalid }
        let held = voices.first { $0.value.input == input && !$0.value.released }
        if velocity == 0 {
            refused.remove(input)
            guard let (channel, _) = held else { return .ignored }
            if pedal {
                voices[channel]?.released = true
                pedalReleaseOrder.append(channel)
            } else if !release(channel, send: send) {
                return failed(send)
            }
            return .delivered
        }
        guard held == nil, !refused.contains(input) else { return .ignored }
        guard let destination,
              let bend = PhysicalKeyboardScaleMap.pitchBend(cents: destination.cents, rangeSemitones: 2) else { return .muted }
        let anchor = destination.anchor
        // At capacity, end the oldest pedal-held note before reusing its
        // member. A physically held key is never eligible for replacement.
        if freeMembers.isEmpty, let oldest = pedalReleaseOrder.first {
            guard release(oldest, send: send) else { return failed(send) }
        }
        guard let member = takeMember(for: bend) else {
            refused.insert(input)
            return .muted
        }
        // A failed wire send may have reached the receiver. Record its debt first.
        bent.insert(member)
        guard send(.init(.init(.pitchBend, channel: member), value: bend)) else { return failed(send) }
        if bend == 8192 { bent.remove(member) }
        voices[member] = Voice(input: input, anchor: anchor, bend: bend)
        guard send(.init(.init(.note, channel: member, number: anchor), value: velocity)) else { return failed(send) }
        return .delivered
    }

    mutating func sustain(_ value: Int, send: (SensorCommand) -> Bool) -> PhysicalKeyboardScaleLock.Result {
        guard !retired else { return .retired }
        guard (0...127).contains(value) else { return .invalid }
        if performanceEnabled {
            return performancePedal(.keyboard, value: value, send: send)
        }
        return setLocalPedal(value >= 64, send: send)
    }

    /// MPE instruments receive ordinary note-offs only when the last local
    /// pedal owner releases. Member channels remain reserved until then.
    private mutating func setLocalPedal(_ down: Bool, send: (SensorCommand) -> Bool) -> PhysicalKeyboardScaleLock.Result {
        guard down != pedal else { return .ignored }
        pedal = down
        if !pedal {
            for member in voices.keys.sorted() where voices[member]?.released == true {
                if !release(member, send: send) { return failed(send) }
            }
        }
        return .delivered
    }

    mutating func performancePedal(_ owner: WorldLogicPerformanceOwner, value: Int,
                                   send: (SensorCommand) -> Bool) -> PhysicalKeyboardScaleLock.Result {
        guard !retired else { return .retired }
        guard performanceEnabled else { return .ignored }
        guard (0...127).contains(value) else { return .invalid }
        if nativeMPEPerformance {
            let wasOwned = localPedalOwners.contains(owner)
            let owns = value >= 64
            guard wasOwned != owns else { return .ignored }
            if owns { localPedalOwners.insert(owner) } else { localPedalOwners.remove(owner) }
            let result = setLocalPedal(!localPedalOwners.isEmpty, send: send)
            return result == .ignored ? .delivered : result
        }
        let result = logicPerformance.pedal(owner, value: value, send: send)
        return result == .failed ? failed(send) : result
    }

    mutating func performanceControls(_ owner: WorldLogicPerformanceOwner,
                                     values: [SensorDestination: LegacyContinuousOwners.Value],
                                     permits: () -> Bool,
                                     send: (SensorCommand) -> Bool) -> PhysicalKeyboardScaleLock.Result {
        guard !retired else { return .retired }
        guard performanceEnabled else { return .ignored }
        let result = logicPerformance.replace(owner, values: values, permits: permits, send: send)
        return result == .failed ? failed(send) : result
    }

    mutating func keyboardPerformanceControl(_ target: SensorDestination, value: Int,
                                             send: (SensorCommand) -> Bool) -> PhysicalKeyboardScaleLock.Result {
        guard !retired else { return .retired }
        guard performanceEnabled else { return .ignored }
        let result = logicPerformance.keyboardControl(target, value: value, send: send)
        return result == .failed ? failed(send) : result
    }

    private mutating func takeMember(for bend: Int) -> Int? {
        guard let oldest = freeMembers.first else { return nil }
        if oldest.lastBend == nil { return freeMembers.removeFirst().channel }
        // Once all members have sounded, preserve a tail's pitch if possible.
        // Otherwise change the bend on the oldest release.
        let index = freeMembers.firstIndex { $0.lastBend == bend } ?? 0
        return freeMembers.remove(at: index).channel
    }

    private mutating func release(_ channel: Int, send: (SensorCommand) -> Bool) -> Bool {
        guard let voice = voices[channel] else { return true }
        guard send(.init(.init(.note, channel: channel, number: voice.anchor), value: 0)) else { return false }
        voices.removeValue(forKey: channel)
        if voice.released { pedalReleaseOrder.removeAll { $0 == channel } }
        freeMembers.append(FreeMember(channel: channel, lastBend: voice.bend))
        return true
    }

    private mutating func failed(_ send: (SensorCommand) -> Bool) -> PhysicalKeyboardScaleLock.Result {
        _ = stop(send: send)
        return .failed
    }

    mutating func stop(send: (SensorCommand) -> Bool) -> Bool {
        retired = true
        pedal = false
        localPedalOwners.removeAll()
        refused.removeAll()
        for member in voices.keys.sorted() { _ = release(member, send: send) }
        _ = logicPerformance.stop(send: send)
        for member in bent.sorted() where voices[member] == nil {
            if send(.init(.init(.pitchBend, channel: member), value: 8192)) { bent.remove(member) }
        }
        return !pendingCleanup
    }
}

extension WorldTuningPreset {
    /// Prefer the familiar physical pitch classes when every degree has a
    /// distinct key. Dense divisions use consecutive keys starting at the tonic.
    public func keyboardMap(root: Int, includeFiniteSpan: Bool = false) -> PhysicalKeyboardScaleMap? {
        if !octavePeriodic && includeFiniteSpan {
            guard let span = MicrotonalKeyboardTuning(degrees: cents, rootMIDI: root,
                                                       referenceA4: 440, repeatsAtOctave: false) else { return nil }
            return .init(tuning: span, inputRoot: root, layout: .allKeys)
        }
        guard let tuning = tuning(rootMIDI: root) else { return nil }
        var slots = [Int?](repeating: nil, count: 12)
        for (degree, cents) in tuning.degrees.enumerated() {
            let slot = Int((cents / 100).rounded())
            guard slots.indices.contains(slot), slots[slot] == nil else {
                return .init(tuning: tuning, inputRoot: root, layout: .allKeys)
            }
            slots[slot] = degree
        }
        return .init(tuning: tuning, inputRoot: root, layout: .chromatic(slots))
    }
}
