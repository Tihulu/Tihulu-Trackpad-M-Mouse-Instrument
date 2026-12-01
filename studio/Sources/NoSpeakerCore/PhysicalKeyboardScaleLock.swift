import Foundation

/// Standard 12-TET single-source, single-channel scale filter. Injected
/// sink only, no native subscription or MIDI output port. Mapping is frozen.
/// The adapter must own a dedicated output lane, explicitly arm with all
/// keys/pedal released, and retire on source loss. No shared-port panic.
public struct PhysicalKeyboardScaleLock: Sendable {
    public enum Result: Equatable, Sendable {
        case delivered, muted, ignored, invalid, retired, failed
    }
    /// Base tuning map, without manual exceptions. Use permits(_:) for admission.
    public let map:PhysicalKeyboardScaleMap
    public let channel:Int
    private let practice: PracticeKeyPolicy
    public private(set) var retired=false
    private var held=Set<Int>()
    private var pedal=false
    public var isIdle: Bool { held.isEmpty && !pedal }
    public var pendingCleanup:Bool {retired && (!held.isEmpty || pedal)}
    public init?(intervals:[Int],root:Int,channel:Int=0,allowOutsideScale:Bool=false,overrideToken:String=""){
        guard (0...15).contains(channel),
              let map=PhysicalKeyboardScaleMap.standardLock(intervals:intervals,root:root,allowOutsideScale:allowOutsideScale),
              let practice=PracticeKeyPolicy(intervals:intervals,root:root,mode:allowOutsideScale ? .free : .locked,overrideToken:overrideToken) else{return nil}
        self.map=map;self.channel=channel;self.practice=practice
    }
    /// Freeze the musician's selected mode when arming the native keyboard.
    /// Free and Highlight pass the original MIDI pitches, including when
    /// the displayed scale has cent offsets. Live retuning is a separate route.
    public init?(scale: CustomScale, root: Int, channel: Int = 0, mode: PracticeKeyMode,
                 overrideToken: String = "") {
        guard scale.isValid, mode != .locked || !scale.isMicrotonal else { return nil }
        self.init(intervals: scale.intervals, root: root, channel: channel,
                  allowOutsideScale: mode != .locked,
                  overrideToken: mode == .locked ? overrideToken : "")
    }
    /// Same disposition for offline preview and the live injected sink.
    public func output(_ note: Int) -> PhysicalKeyboardScaleMap.Output {
        let base = map.output(note)
        if case .unavailable = base { return .unavailable }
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
        // This adapter is explicitly 12-TET, frozen at arm time. Exceptions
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
        let down=value>=64
        guard down != pedal else{return .ignored}
        if down {pedal=true}
        guard send(.init(.init(.sustain,channel:channel),value:down ? 127:0)) else{return fail(send:send)}
        pedal=down
        return .delivered
    }
    private mutating func fail(send:(SensorCommand)->Bool)->Result {
        _=stop(send:send);return .failed
    }
    @discardableResult public mutating func stop(send:(SensorCommand)->Bool)->Bool {
        retired=true
        for note in held.sorted(){
            if send(.init(.init(.note,channel:channel,number:note),value:0)){held.remove(note)}
        }
        if pedal,send(.init(.init(.sustain,channel:channel),value:0)){pedal=false}
        return !pendingCleanup
    }
}
