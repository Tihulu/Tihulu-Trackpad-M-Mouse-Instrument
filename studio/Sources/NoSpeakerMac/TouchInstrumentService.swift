#if os(macOS)
import Foundation
import NoSpeakerCore

public enum TouchScale: String, CaseIterable, Identifiable, Sendable, Codable {
    case chromatic = "Chromatic"
    case major = "Major"
    case minor = "Minor"
    case pentatonic = "Pentatonic"

    public var id: String { rawValue }

    public var intervals: [Int] {
        switch self {
        case .chromatic: return Array(0...24)
        case .major: return [0,2,4,5,7,9,11,12,14,16,17,19,21,23,24]
        case .minor: return [0,2,3,5,7,8,10,12,14,15,17,19,20,22,24]
        case .pentatonic: return [0,2,4,7,9,12,14,16,19,21,24]
        }
    }

    private var octaveDegrees: [Int] {
        switch self {
        case .chromatic: return Array(0...11)
        case .major: return [0,2,4,5,7,9,11]
        case .minor: return [0,2,3,5,7,8,10]
        case .pentatonic: return [0,2,4,7,9]
        }
    }

    public func mappedMIDINotes(root: Int, zoneWidth: Double) -> [Int] {
        guard (0...127).contains(root), zoneWidth.isFinite else { return [] }
        let safeWidth = min(2.5, max(0.45, zoneWidth))
        let requested = max(3, min(32, Int((Double(intervals.count) / safeWidth).rounded())))
        let degrees = octaveDegrees
        return (0..<requested).compactMap { step in
            let octave = step / degrees.count
            let degree = step % degrees.count
            let note = root + octave * 12 + degrees[degree]
            return note <= 127 ? note : nil
        }
    }
}

public enum TouchSurfaceSelection: String, CaseIterable, Identifiable, Sendable, Codable {
    case trackpad = "Trackpad"
    case magicMouse = "Magic Mouse"
    case both = "Both"

    public var id: String { rawValue }

    public func accepts(_ surface: TouchSurfaceKind) -> Bool {
        switch self {
        case .trackpad: return surface == .trackpad
        case .magicMouse: return surface == .magicMouse
        case .both: return true
        }
    }
}

public enum TouchTriggerMode: String, CaseIterable, Identifiable, Sendable, Codable {
    case touch = "Touch"
    case press = "Press"

    public var id: String { rawValue }
}

public struct TouchInstrumentConfiguration: Sendable, Equatable {
    public var baseMIDINote: Int
    public var scale: TouchScale
    public var customScale: CustomScale?
    public var physicalChordBank: ChordBank?
    public var stringLayout: StringSurfaceLayout
    public var mouseStringLayout: StringSurfaceLayout?
    public var fretless: Bool
    public var zoneWidth: Double
    public var pitchSpanSemitones: Double
    public var surfaceSelection: TouchSurfaceSelection
    public var triggerMode: TouchTriggerMode
    public var pressThreshold: Double
    public var velocityFromPressure: Bool
    public var fixedVelocity: Int
    public var pressureToExpression: Bool
    public var localHapticSound: Bool
    public var masterLevel: Double
    public var trackpadInstrument: SurfaceInstrumentMode
    public var magicMouseInstrument: SurfaceInstrumentMode
    public var trackpadOutput: SurfaceOutputRoute
    public var magicMouseOutput: SurfaceOutputRoute
    public var drumLayout: DrumPadLayout
    public var magicMouseOrientation: SurfaceOrientation

    public init(
        baseMIDINote: Int = 67,
        scale: TouchScale = .pentatonic,
        fretless: Bool = false,
        zoneWidth: Double = 1,
        pitchSpanSemitones: Double = 24,
        surfaceSelection: TouchSurfaceSelection = .trackpad,
        triggerMode: TouchTriggerMode = .touch,
        pressThreshold: Double = 0.5,
        velocityFromPressure: Bool = true,
        fixedVelocity: Int = 100,
        pressureToExpression: Bool = true,
        localHapticSound: Bool = true,
        masterLevel: Double = 0.8,
        trackpadInstrument: SurfaceInstrumentMode = .melodic,
        magicMouseInstrument: SurfaceInstrumentMode = .melodic,
        trackpadOutput: SurfaceOutputRoute = .trackpadHaptic,
        magicMouseOutput: SurfaceOutputRoute = .midiInstrument,
        drumLayout: DrumPadLayout = .standard12,
        magicMouseOrientation: SurfaceOrientation = .horizontal,
        customScale: CustomScale? = nil,
        physicalChordBank: ChordBank? = nil,
        stringLayout: StringSurfaceLayout = .init(),
        mouseStringLayout: StringSurfaceLayout? = nil
    ) {
        self.baseMIDINote = baseMIDINote
        self.scale = scale
        self.customScale = customScale
        self.physicalChordBank = physicalChordBank
        self.stringLayout = stringLayout
        self.mouseStringLayout = mouseStringLayout
        self.fretless = fretless
        self.zoneWidth = zoneWidth
        self.pitchSpanSemitones = pitchSpanSemitones
        self.surfaceSelection = surfaceSelection
        self.triggerMode = triggerMode
        self.pressThreshold = pressThreshold
        self.velocityFromPressure = velocityFromPressure
        self.fixedVelocity = fixedVelocity
        self.pressureToExpression = pressureToExpression
        self.localHapticSound = localHapticSound
        self.masterLevel = masterLevel
        self.trackpadInstrument = trackpadInstrument
        self.magicMouseInstrument = magicMouseInstrument
        self.trackpadOutput = trackpadOutput
        self.magicMouseOutput = magicMouseOutput
        self.drumLayout = drumLayout
        self.magicMouseOrientation = magicMouseOrientation
    }

    public func permitsLocalStringBend(for surface: TouchSurfaceKind) -> Bool {
        let layout = strings(for: surface)
        return surfaceSelection.accepts(surface) && instrument(for: surface).isStringSurface &&
            output(for: surface) == .trackpadHaptic && layout.isValid &&
            layout.localStringBend == true && layout.effectiveLocalStringResponse.isValid
    }

    public func requestsMPEStringBend(for surface: TouchSurfaceKind) -> Bool {
        surfaceSelection.accepts(surface) && instrument(for: surface).isStringSurface &&
            output(for: surface).sendsMIDI && strings(for: surface).mpeStringBend == true
    }

    public func permitsMPEStringBend(for surface: TouchSurfaceKind) -> Bool {
        let layout = strings(for: surface)
        return requestsMPEStringBend(for: surface) && layout.isValid &&
            layout.effectiveLocalStringResponse.isValid
    }

    public func permitsExpressiveStringMIDI(isMPE: Bool) -> Bool {
        selectedSurfaces.allSatisfy { !requestsMPEStringBend(for: $0) ||
            (isMPE && permitsMPEStringBend(for: $0)) }
    }

    public func strings(for surface: TouchSurfaceKind) -> StringSurfaceLayout {
        surface == .magicMouse ? (mouseStringLayout ?? stringLayout) : stringLayout
    }

    public func instrument(for surface: TouchSurfaceKind) -> SurfaceInstrumentMode {
        surface == .trackpad ? trackpadInstrument : magicMouseInstrument
    }

    public func output(for surface: TouchSurfaceKind) -> SurfaceOutputRoute {
        surface == .trackpad ? trackpadOutput : magicMouseOutput
    }

    public var selectedSurfaces: [TouchSurfaceKind] {
        TouchSurfaceKind.allCases.filter { surfaceSelection.accepts($0) }
    }

    /// Project the controls explicitly editable during an active session.
    /// A view refresh, preference reload or stale binding cannot silently
    /// change the frozen MIDI surface, scale, output or string mapping.
    public func applyingLiveControls(from proposed:Self) -> Self {
        var result = self
        result.masterLevel = proposed.masterLevel
        result.triggerMode = proposed.triggerMode
        result.pressThreshold = proposed.pressThreshold
        result.velocityFromPressure = proposed.velocityFromPressure
        result.fixedVelocity = proposed.fixedVelocity
        result.pressureToExpression = proposed.pressureToExpression
        result.localHapticSound = proposed.localHapticSound
        result.magicMouseOrientation = proposed.magicMouseOrientation
        return result
    }

    // Volume-only changes do not discard held voices. All other changes
    // conservatively invalidate old mapped states and pending percussion.
    func requiresHapticReset(comparedTo previous: Self) -> Bool {
        var old = previous
        old.masterLevel = masterLevel
        return old != self
    }

    /// A valid gain adjustment must not retire queued musical snapshots.
    /// Invalid gain still fails closed and recovery rebuilds the note cache.
    public func requiresSampleInvalidation(comparedTo previous: Self) -> Bool {
        requiresHapticReset(comparedTo:previous) ||
            !hasValidSampleDomain || !previous.hasValidSampleDomain
    }

    public var hasValidSampleDomain: Bool {
        TouchSampleDomain.validConfiguration(root:baseMIDINote,width:zoneWidth,span:pitchSpanSemitones,
                                             threshold:pressThreshold,level:masterLevel)
    }

    public var mappedMIDINotes: [Int] {
        guard hasValidSampleDomain else { return [] }
        if !fretless, let customScale {
            return customScale.mappedMIDINotes(root: baseMIDINote, zoneWidth: zoneWidth)
        }
        return scale.mappedMIDINotes(root: baseMIDINote, zoneWidth: zoneWidth)
    }

    /// Only MIDI-routed melodic contacts require independent bend channels.
    /// Haptic-only surfaces and GM drums do not require an MPE receiver.
    /// A conservative first split: two pitched, Standard MIDI surfaces.
    /// Drums, MPE and shared fretless restrictions keep their existing paths.
    public var permitsSeparateDAWSurfaceChannels: Bool {
        surfaceSelection == .both && !fretless &&
            permitsStringMIDI(isMPE:false) && permitsMelodicMIDI(isMPE:false) &&
            permitsPhysicalChordMIDI(isMPE:false) &&
            selectedSurfaces.allSatisfy {
                output(for:$0).sendsMIDI && instrument(for:$0) != .drums
            }
    }

    public func requiresPolyphonicFretlessMPE(multiTouch: Bool) -> Bool {
        multiTouch && fretless && selectedSurfaces.contains {
            instrument(for: $0) == .melodic && output(for: $0).sendsMIDI
        }
    }

    public var permitsMelodicMIDI: Bool { permitsMelodicMIDI(isMPE:false) }

    public func permitsMelodicMIDI(isMPE:Bool) -> Bool {
        guard !fretless, let customScale else { return true }
        guard customScale.isValid else { return false }
        let sendsMelodicMIDI = selectedSurfaces.contains {
            instrument(for: $0) == .melodic && output(for: $0).sendsMIDI
        }
        return !sendsMelodicMIDI || !customScale.isMicrotonal || isMPE || customScale.allowEqualTemperedMIDI
    }

    public func melodicMPEPitch(midi:Int,isMPE:Bool) -> CustomScale.TunedMIDIPitch? {
        guard isMPE,!fretless,let customScale,customScale.isMicrotonal else { return nil }
        return customScale.mpePitch(midi:midi,root:baseMIDINote)
    }

    public func frettedFrequency(midi: Int) -> Double? {
        if let customScale {
            return customScale.tunedFrequency(midi: midi, root: baseMIDINote)
        }
        return try? MusicTheory.frequency(midi: midi)
    }

    public func permitsStringMIDI(isMPE:Bool) -> Bool {
        guard permitsExpressiveStringMIDI(isMPE: isMPE) else { return false }
        let stringSurfaces = selectedSurfaces.filter { instrument(for:$0).isStringSurface && output(for:$0).sendsMIDI }
        guard !stringSurfaces.isEmpty else { return true }
        if stringSurfaces.contains(where: { instrument(for:$0) == .fretlessStrings || strings(for:$0).isMicrotonal }) && !isMPE { return false }
        let mixedFretless = fretless && selectedSurfaces.contains {
            instrument(for:$0) == .melodic && output(for:$0).sendsMIDI
        }
        return stringSurfaces.allSatisfy { strings(for:$0).permitsMIDI(mixedFretless:mixedFretless,isMPE:isMPE) }
    }

    public var hasPhysicalChords: Bool {
        selectedSurfaces.contains { instrument(for:$0) == .chords }
    }
    public func permitsPhysicalChordMIDI(isMPE: Bool) -> Bool {
        guard selectedSurfaces.contains(where: { instrument(for:$0) == .chords && output(for:$0).sendsMIDI }) else { return true }
        guard let bank = physicalChordBank else { return false }
        let mixedFretless = fretless && selectedSurfaces.contains {
            instrument(for:$0) == .melodic && output(for:$0).sendsMIDI
        }
        return PhysicalChordGrid.permitsMIDI(bank:bank,isMPE:isMPE,mixedFretless:mixedFretless)
    }

    public var hasMIDIOutput: Bool {
        selectedSurfaces.contains { output(for: $0).sendsMIDI }
    }
}

/// Aggregate counters only; no touch identifiers, coordinates or recordings.
public struct TouchHapticMetrics: Sendable {
    public fileprivate(set) var trackpadRawMax = 0
    public fileprivate(set) var mouseRawMax = 0
    public fileprivate(set) var trackpadTriggeredMax = 0
    public fileprivate(set) var mouseTriggeredMax = 0
    public fileprivate(set) var acceptedDrumStrikes = 0
    public fileprivate(set) var drainedDrumStrikes = 0
    public fileprivate(set) var motorSubmissions = 0
    public fileprivate(set) var motorErrors = 0
    public fileprivate(set) var outputFaulted = false
}

public struct TouchPerformanceState: Sendable, Equatable, Identifiable {
    public var id: String { "\(surface.rawValue)-\(contactID)" }
    public var contactID: Int
    public var surface: TouchSurfaceKind
    public var isTouching: Bool
    public var isDown: Bool
    public var x: Double
    public var y: Double
    public var pressure: Double
    public var quantizedMIDI: Int
    public var chordSlot: Int? = nil
    public var localStringRow: Int? = nil
    public var localStringBendSemitones: Double = 0
    public var localStringBendRange: Double = 2
    public var continuousMIDI: Double
    public var velocity: Int
    public var expression: Int
    public var vibrato: Double

    public init(
        contactID: Int,
        surface: TouchSurfaceKind,
        isTouching: Bool,
        isDown: Bool,
        x: Double,
        y: Double,
        pressure: Double,
        quantizedMIDI: Int,
        continuousMIDI: Double,
        velocity: Int,
        expression: Int,
        vibrato: Double
    ) {
        self.contactID = contactID
        self.surface = surface
        self.isTouching = isTouching
        self.isDown = isDown
        self.x = x
        self.y = y
        self.pressure = pressure
        self.quantizedMIDI = quantizedMIDI
        self.continuousMIDI = continuousMIDI
        self.velocity = velocity
        self.expression = expression
        self.vibrato = vibrato
    }
}

/// A physical Helper contact has no note, trigger, chord or scale identity.
public struct HelperSurfaceContact: Sendable, Equatable, Identifiable {
    public let contactID:Int
    public let surface:TouchSurfaceKind
    public let x,y,pressure:Double
    public var id:String { "\(surface.rawValue)-\(contactID)" }
    public init?(contactID:Int,surface:TouchSurfaceKind,x:Double,y:Double,pressure:Double) {
        guard let sample = TouchSampleDomain.normalize(x:x,y:y,pressure:pressure) else { return nil }
        self.contactID = contactID; self.surface = surface
        self.x = sample.x; self.y = sample.y; self.pressure = sample.pressure
    }
    private init(contactID:Int,surface:TouchSurfaceKind,orientedX:Double,orientedY:Double,pressure:Double) {
        self.contactID = contactID; self.surface = surface
        self.x = orientedX; self.y = orientedY; self.pressure = pressure
    }
    public func oriented(_ orientation:SurfaceOrientation) -> Self {
        guard surface == .magicMouse else { return self }
        let (x,y) = orientation.transformed(x:self.x,y:self.y)
        return .init(contactID:contactID,surface:surface,orientedX:x,orientedY:y,pressure:pressure)
    }
}

public struct QueuedTouchSnapshot: Sendable {
    public let states: [TouchPerformanceState]
    public let helperContacts: [HelperSurfaceContact]
    public let clickObservation: PhysicalSurfaceObservation?
    public let stamp: TouchSnapshotStamp
    public let sourceSurface: TouchSurfaceKind
    public let queuedAt: Double
    /// Source-local raw observation, separate from the combined preview.
    public var relativeFrame: NativeHelperRelativeClutch.SourceFrame? = nil
}

public final class TouchInstrumentService: @unchecked Sendable {
    private let driver: HapticTrackpadDriver
    private let lock = NSLock()

    private var configuration = TouchInstrumentConfiguration()
    // The mapping changes only with configuration, not with contact motion.
    private var cachedMIDINotes = TouchInstrumentConfiguration().mappedMIDINotes
    private var sampleRevision: UInt64 = 0
    private var renderRevision: UInt64 = 0
    private var frameSequence: UInt64 = 0
    private var publicationSequence: UInt64 = 0
    private var lastFrameBySurface: [TouchSurfaceKind:UInt64] = [:]
    private var monitoring = false
    private var monitoringToken: UUID?
    private var patchMailbox: PatchSurfaceMailbox?
    private var customSurfaceInboxes: [TouchSurfaceKind: CustomSurfaceNativeInbox] = [:]
    private var active = false
    private var performanceHandler: (@Sendable ([TouchPerformanceState],TouchSnapshotStamp) -> Void)?
    private var queuedInbox: OrderedTouchInbox<QueuedTouchSnapshot>?
    private var queuedReady: (@Sendable () -> Void)?
    private var latestStatesBySurface: [TouchSurfaceKind: [TouchPerformanceState]] = [:]
    private var helperContactCache = PhysicalSurfaceSnapshotCache<TouchSurfaceKind,HelperSurfaceContact>()
    private var liveHapticStates: [TouchPerformanceState] = []
    private var sustainedHapticStates = HapticSustainVoices<TouchPerformanceState>()
    private var sustainActive = false
    private var drumStrikes = DrumHapticStrikeBuffer()
    private var hapticMetrics = TouchHapticMetrics()
    private var hapticFailureGate = HapticConsecutiveFailureGate()
    private let onHapticFault: (@Sendable (String) -> Void)?

    public func hapticDiagnosticSnapshot() -> TouchHapticMetrics {
        lock.lock(); defer { lock.unlock() }
        var result = hapticMetrics
        result.outputFaulted = hapticFailureGate.retired
        return result
    }

    public func resetHapticDiagnostics() {
        lock.lock(); defer { lock.unlock() }
        hapticMetrics = TouchHapticMetrics()
    }
    // Grid strikes survive sample-publication invalidation, but never a
    // structural layout change or an explicit performance stop.
    private var gridDrumNotes: [TouchSurfaceKind: [Int: Int]] = [:]
    private var chordSlots: [TouchSurfaceKind: [Int: Int]] = [:]
    private var localStringGestures: [TouchSurfaceKind: [Int: LocalStringBend]] = [:]
    private var pendingMelodicAttacks = HapticAttackBuffer<[TouchPerformanceState]>()
    // Accessed only on the serial render queue.
    private var mixedHapticPlan = TouchHapticRenderPlan()
    private var drumRenderToken: UUID?
    private var drumRenderRevision: UInt64?
    private var renderTimer: DispatchSourceTimer?
    private let renderFence = HapticSourceFence()
    private let renderQueue = DispatchQueue(
        label: "com.tihulu.nospeaker.touch-haptic-render",
        qos: .userInteractive
    )

    public init(driver: HapticTrackpadDriver,onHapticFault:(@Sendable (String) -> Void)? = nil) {
        self.driver = driver
        self.onHapticFault = onHapticFault
    }

    public func startPreview(
        configuration: TouchInstrumentConfiguration,
        onPerformance: @escaping @Sendable ([TouchPerformanceState]) -> Void
    ) throws {
        try startStampedPreview(configuration:configuration) { states,_ in onPerformance(states) }
    }

    public func startStampedPreview(configuration: TouchInstrumentConfiguration,
        onPerformance: @escaping @Sendable ([TouchPerformanceState],TouchSnapshotStamp) -> Void) throws {
        try startMonitoring(configuration:configuration, handler:onPerformance, inbox:nil, onReady:nil)
    }

    /// Enqueue under the publication lock, notify after unlocking. This
    /// preserves committed snapshot order across concurrent device callbacks.
    public func startQueuedPreview(configuration: TouchInstrumentConfiguration,
        inbox: OrderedTouchInbox<QueuedTouchSnapshot>, onReady: @escaping @Sendable () -> Void) throws {
        try startMonitoring(configuration:configuration, handler:nil, inbox:inbox, onReady:onReady)
    }

    private func startMonitoring(configuration: TouchInstrumentConfiguration,
        handler: (@Sendable ([TouchPerformanceState],TouchSnapshotStamp) -> Void)?,
        inbox: OrderedTouchInbox<QueuedTouchSnapshot>?, onReady: (@Sendable () -> Void)?) throws {
        lock.lock()
        let changed = applyConfigurationLocked(configuration)
        self.performanceHandler = handler
        self.queuedInbox = inbox
        self.queuedReady = onReady
        let needsStart = !monitoring
        let token = needsStart ? UUID() : monitoringToken
        monitoringToken = token
        monitoring = true
        lock.unlock()
        if changed { renderFence.drain() }

        guard needsStart, let token else { return }

        do {
            try driver.startSurfaceMonitoring(includeExternalSurfaces: true) { [weak self] frame in
                self?.handle(frame, token: token)
            }
        } catch {
            lock.lock()
            if monitoringToken == token {
                monitoring = false
                monitoringToken = nil
                performanceHandler = nil
                queuedInbox = nil
                queuedReady = nil
                latestStatesBySurface.removeAll()
                helperContactCache.reset()
            }
            lock.unlock()
            throw error
        }
    }

    /// A per-run bounded raw-frame subscriber. Does not register another
    /// private callback or alter Touch Instrument rendering.
    public func setPatchMailbox(_ mailbox: PatchSurfaceMailbox?) {
        lock.lock()
        patchMailbox = mailbox
        lock.unlock()
    }

    /// Separate raw subscriber; never replaces the existing Builder mailbox.
    public func setCustomSurfaceInbox(_ inbox: CustomSurfaceNativeInbox?) {
        // Preserve the existing single-surface API.
        _ = setCustomSurfaceInboxes(inbox.map { [$0] } ?? [])
    }

    /// Atomically replace the complete subscription set. Each physical
    /// kind keeps its own queue, receipt clock and sequence. Duplicate kinds
    /// are refused without changing the currently installed subscription.
    @discardableResult
    public func setCustomSurfaceInboxes(_ inboxes: [CustomSurfaceNativeInbox]) -> Bool {
        guard inboxes.count <= 2, Set(inboxes.map(\.surface)).count == inboxes.count else { return false }
        lock.lock()
        customSurfaceInboxes = Dictionary(uniqueKeysWithValues: inboxes.map { ($0.surface, $0) })
        lock.unlock()
        return true
    }

    public func update(configuration: TouchInstrumentConfiguration) {
        lock.lock()
        let changed = applyConfigurationLocked(configuration)
        lock.unlock()
        // Never hold the state lock while draining the source fence.
        if changed { renderFence.drain() }
    }

    // Caller holds lock. Invalid settings cannot retain old cached notes.
    private func applyConfigurationLocked(_ next: TouchInstrumentConfiguration) -> Bool {
        let changed = configuration != next
        let invalidate = next.requiresSampleInvalidation(comparedTo:configuration)
        if changed {
            if invalidate {
                cachedMIDINotes = next.mappedMIDINotes
                invalidateSamplesLocked()
            }
            // Render gain still changes atomically through the existing fence.
            renderRevision &+= 1
        }
        if invalidate || cachedMIDINotes.isEmpty {
            latestStatesBySurface.removeAll()
            liveHapticStates.removeAll()
            sustainedHapticStates.removeAll()
            drumStrikes.reset()
            gridDrumNotes.removeAll()
            chordSlots.removeAll()
            sustainActive = false
        }
        configuration = next
        return changed
    }

    public var currentSampleRevision: UInt64 {
        lock.lock(); defer { lock.unlock() }
        return sampleRevision
    }

    /// Sample the publication watermark and observed held surfaces under
    /// the same lock as publication. No global revision/cache invalidation.
    public func consumerPublicationBoundary() -> (sequence:UInt64,touching:Set<TouchSurfaceKind>) {
        lock.lock(); defer { lock.unlock() }
        return (publicationSequence,helperContactCache.touchingSurfaces)
    }

    /// Freeze both publication and original callback-time cutoffs while
    /// publication is locked. The caller supplies its current shared inbox
    /// and selected registration, and still checks them before every send.
    /// A callback acquired earlier but published later cannot arm Relative.
    public func relativeConsumerPublicationBoundary(surface: TouchSurfaceKind, registration: UUID,
        inbox: OrderedTouchInbox<QueuedTouchSnapshot>) -> NativeHelperRelativeArmBoundary? {
        lock.lock(); defer { lock.unlock() }
        guard monitoring, monitoringToken != nil, queuedInbox === inbox,
              HapticTrackpadDriver.matchesTouchRegistrations([surface: registration]) else { return nil }
        let acquired = Int64(clamping: DispatchTime.now().uptimeNanoseconds)
        let selected: NativeHelperRelativeClutch.Surface = surface == .trackpad ? .trackpad : .magicMouse
        return .init(source: selected, registration: registration,
            afterSequence: publicationSequence, afterAcquisitionNS: acquired)
    }

    /// Explicit publication invalidation also retires the corresponding
    /// motor state. This is not a Helper-only consumer boundary.
    public func invalidatePendingSamples() {
        lock.lock()
        invalidateSamplesLocked()
        renderRevision &+= 1
        liveHapticStates.removeAll()
        sustainedHapticStates.removeAll()
        sustainActive = false
        drumStrikes.reset()
        gridDrumNotes.removeAll()
        chordSlots.removeAll()
        lock.unlock()
        // Wait for an already admitted motor submission without holding
        // the state lock. Old render snapshots cannot submit again.
        renderFence.drain()
    }

    private func invalidateSamplesLocked() {
        sampleRevision &+= 1
        localStringGestures.removeAll()
        pendingMelodicAttacks.removeAll()
        drumStrikes.discardPending()
        latestStatesBySurface.removeAll()
        lastFrameBySurface.removeAll()
    }

    public func setActive(_ active: Bool) {
        if !active { renderFence.revoke() }
        lock.lock()
        if self.active != active {
            invalidateSamplesLocked()
            hapticFailureGate.reset()
            gridDrumNotes.removeAll()
            chordSlots.removeAll()
            renderRevision &+= 1
        }
        self.active = active
        if !active {
            sustainActive = false
            liveHapticStates.removeAll()
            sustainedHapticStates.removeAll()
            drumStrikes.reset()
            gridDrumNotes.removeAll()
            chordSlots.removeAll()
        }
        lock.unlock()

        if active {
            guard renderTimer == nil else { return }
            let token = renderFence.begin()
            let timer = DispatchSource.makeTimerSource(queue: renderQueue)
            timer.schedule(deadline: .now(), repeating: .milliseconds(18), leeway: .milliseconds(2))
            timer.setEventHandler { [weak self] in self?.renderHapticFrame(token: token) }
            renderTimer = timer
            timer.resume()
        } else {
            renderTimer?.cancel()
            renderTimer = nil
        }
    }

    /// Holds already triggered local haptic notes when sustain is active.
    /// The output timer, not a touch callback, keeps the motor refreshed after
    /// the last finger lifts. No playback is performed while Preview is idle.
    public func setSustainActive(_ isOn: Bool) {
        lock.lock()
        let admitted=HapticSustainVoices<TouchPerformanceState>.permitsSustain(
            requested:isOn,active:active,localSound:configuration.localHapticSound,
            hasValidMapping:!cachedMIDINotes.isEmpty,outputHealthy:!hapticFailureGate.retired)
        let changed = sustainActive != admitted
        if changed {
            renderRevision &+= 1
            pendingMelodicAttacks.removeAll()
        }
        sustainActive = admitted
        if admitted {
            for state in liveHapticStates where configuration.output(for: state.surface).sendsHaptics && configuration.instrument(for: state.surface) != .drums {
                sustainedHapticStates.remember(id:state.id,value:state)
            }
        } else {
            sustainedHapticStates.removeAll()
        }
        lock.unlock()
        if changed && !admitted { renderFence.drain() }
    }

    public func stopPreview() {
        setActive(false)
        lock.lock()
        monitoring = false
        monitoringToken = nil
        customSurfaceInboxes.removeAll()
        performanceHandler = nil
        queuedInbox = nil
        queuedReady = nil
        latestStatesBySurface.removeAll()
        helperContactCache.reset()
        lock.unlock()
        driver.stopSurfaceMonitoring()
    }

    public func start(
        baseMIDINote: Int,
        scale: TouchScale,
        fretless: Bool = false,
        masterLevel: Double,
        onPerformance: (@Sendable (TouchPerformanceState) -> Void)? = nil
    ) throws {
        let config = TouchInstrumentConfiguration(
            baseMIDINote: baseMIDINote,
            scale: scale,
            fretless: fretless,
            masterLevel: masterLevel
        )
        try startPreview(configuration: config) { states in
            if let first = states.first { onPerformance?(first) }
        }
        setActive(true)
    }

    public func stop() {
        setActive(false)
    }

    private func handle(_ frame: SurfaceTouchFrame, token: UUID) {
        lock.lock()
        guard monitoring, monitoringToken == token else { lock.unlock(); return }
        let config = configuration
        let mappedNotes = cachedMIDINotes
        let revision = sampleRevision
        frameSequence &+= 1
        let frameID = frameSequence
        let isActive = active
        let callback = performanceHandler
        // Submit under the subscription lock to serialize detachment with
        // the bounded enqueue; no MIDI or actor dispatch in the subscriber.
        patchMailbox?.submit(frame)
        customSurfaceInboxes[frame.surface]?.submit(frame)

        // Mapping is bounded by the native contact limit and has no I/O.
        // Keep it in the same critical section as the publication so an
        // earlier admitted down/up cannot be overtaken by a later mapper.
        guard config.surfaceSelection.accepts(frame.surface) else { lock.unlock(); return }

        let instrument = config.instrument(for: frame.surface)
        let stringLayout = config.strings(for: frame.surface)
        let usesLocalBend = isActive && config.localHapticSound && !hapticFailureGate.retired &&
            config.permitsLocalStringBend(for: frame.surface)
        let usesMPEBend = isActive && config.permitsMPEStringBend(for: frame.surface)
        let priorStringGestures = localStringGestures[frame.surface] ?? [:]
        var nextStringGestures: [Int: LocalStringBend] = [:]
        var states: [TouchPerformanceState] = mappedNotes.isEmpty ? [] : frame.contacts.compactMap { contact -> TouchPerformanceState? in
            guard contact.surface == frame.surface,
                  let sample = TouchSampleDomain.normalize(x:Double(contact.x),y:Double(contact.y),pressure:Double(contact.size)) else { return nil }
            let rawX = sample.x
            let rawY = sample.y
            let (x, y) = contact.surface == .magicMouse
                ? config.magicMouseOrientation.transformed(x: rawX, y: rawY)
                : (rawX, rawY)
            let pressure = sample.pressure
            let triggered = contact.isDown && (
                config.triggerMode == .touch || pressure >= config.pressThreshold
            )

            var gesture: LocalStringBend? = nil
            if (usesLocalBend || usesMPEBend) && triggered {
                if let previous = priorStringGestures[contact.id] {
                    gesture = previous.advancing(y: y, glide: stringLayout.localStringGlide == true,
                                                 response: stringLayout.effectiveLocalStringResponse)
                } else {
                    gesture = LocalStringBend(y: y, stringCount: stringLayout.rows)
                }
                if let gesture { nextStringGestures[contact.id] = gesture }
            }
            let mappingY = gesture?.mappingY ?? y
            let quantized: Int
            var stringPitch: Double? = nil
            var chordSlot: Int? = nil
            if instrument == .fretlessStrings {
                guard let cell = stringLayout.continuousCell(x:x,y:mappingY) else { return nil }
                stringPitch = cell.pitch
                quantized = Int(cell.pitch.rounded())
            } else if instrument == .guitar && stringLayout.isMicrotonal {
                guard let cell = stringLayout.microtonalCell(x:x,y:mappingY) else { return nil }
                quantized = cell.anchor
                stringPitch = cell.pitch
            } else if instrument == .guitar {
                guard let cell = stringLayout.cell(x:x,y:mappingY) else { return nil }
                quantized = cell.note
            } else if instrument == .chords {
                guard let slot = PhysicalChordGrid.slot(x:x,y:y),
                      let pad = config.physicalChordBank?.pad(at:slot), let first = pad.notes.first else { return nil }
                chordSlot = slot
                quantized = first
            } else if instrument == .drums {
                guard let pad = config.drumLayout.pad(x:x,y:y) else { return nil }
                quantized = pad.midiNote
            } else {
                let zoneIndex = min(mappedNotes.count - 1, Int(x * Double(mappedNotes.count)))
                quantized = mappedNotes[zoneIndex]
            }
            let continuous = stringPitch ?? min(
                127,
                max(0, Double(config.baseMIDINote) + x * max(1, config.pitchSpanSemitones))
            )
            let velocity = config.velocityFromPressure
                ? Int((max(0.05, pressure) * 127).rounded())
                : min(127, max(1, config.fixedVelocity))
            let expression = config.pressureToExpression
                ? Int((pressure * 127).rounded())
                : 127

            var state = TouchPerformanceState(
                contactID: contact.id,
                surface: contact.surface,
                isTouching: contact.isDown,
                isDown: triggered,
                x: x,
                y: y,
                pressure: pressure,
                quantizedMIDI: quantized,
                continuousMIDI: continuous,
                velocity: velocity,
                expression: expression,
                vibrato: y
            )
            state.chordSlot = chordSlot
            state.localStringRow = gesture?.row
            state.localStringBendSemitones = gesture?.semitones(y: y, response: stringLayout.effectiveLocalStringResponse) ?? 0
            if gesture != nil { state.localStringBendRange = stringLayout.effectiveLocalStringResponse.range }
            return state
        }

        guard monitoring, monitoringToken == token, sampleRevision == revision,
              frameID > (lastFrameBySurface[frame.surface] ?? 0) else { lock.unlock(); return }
        localStringGestures[frame.surface] = nextStringGestures
        lastFrameBySurface[frame.surface] = frameID
        publicationSequence &+= 1
        let stamp = TouchSnapshotStamp(revision:revision,sequence:publicationSequence)
        let physical = frame.contacts.compactMap { contact -> HelperSurfaceContact? in
            guard contact.surface == frame.surface,contact.isDown else { return nil }
            return HelperSurfaceContact(contactID:contact.id,surface:contact.surface,
                x:Double(contact.x),y:Double(contact.y),pressure:Double(contact.size))
        }
        let receivedAt = ProcessInfo.processInfo.systemUptime
        // Preserve the original driver envelope and callback clock. A
        // filtered empty list is never evidence of a genuine release.
        let relativeSurface: NativeHelperRelativeClutch.Surface = frame.surface == .trackpad ? .trackpad : .magicMouse
        let registrationCurrent = frame.nativeRegistration.map {
            HapticTrackpadDriver.matchesTouchRegistrations([frame.surface: $0])
        } ?? false
        let relativeFrame = NativeHelperRelativeEnvelope.project(
            surface: relativeSurface, registration: frame.nativeRegistration, registrationCurrent: registrationCurrent,
            acquisitionNS: frame.acquisitionNS, validEnvelope: frame.validNativeEnvelope,
            rawCount: frame.rawNativeContactCount, rawStates: frame.rawNativeStates,
            records: frame.contacts.map { contact in
                .init(state: contact.state, isDown: contact.isDown,
                      contact: .init(surface: contact.surface == .trackpad ? .trackpad : .magicMouse,
                          id: contact.id, x: Double(contact.x), y: Double(contact.y), contactSize: Double(contact.size)))
            }, maximumRecords: NativeTouchFramePolicy.maximumContacts)
        helperContactCache.replace(frame.surface,contacts:physical,
            observation:.init(stamp:stamp,receivedAt:receivedAt))
        let helperContacts = helperContactCache.combined(order:TouchSurfaceKind.allCases)
        let clickObservation = helperContactCache.singleTouchObservation
        if instrument == .drums && config.drumLayout.isGrid {
            let previous = gridDrumNotes[frame.surface] ?? [:]
            var next: [Int: Int] = [:]
            for index in states.indices where states[index].isDown {
                let id = states[index].contactID
                states[index].quantizedMIDI = config.drumLayout.strikeNote(
                    at:states[index].quantizedMIDI, previousDownNote:previous[id])
                next[id] = states[index].quantizedMIDI
            }
            gridDrumNotes[frame.surface] = next
        }
        if instrument == .chords {
            let previous = chordSlots[frame.surface] ?? [:]
            var next: [Int:Int] = [:]
            for index in states.indices where states[index].isDown {
                let id = states[index].contactID
                guard let slot = previous[id] ?? states[index].chordSlot,
                      let pad = config.physicalChordBank?.pad(at:slot), let first = pad.notes.first else {
                    states[index].isDown = false
                    continue
                }
                states[index].chordSlot = slot
                states[index].quantizedMIDI = first
                next[id] = slot
            }
            chordSlots[frame.surface] = next
        }
        latestStatesBySurface[frame.surface] = states.filter(\.isTouching)
        let combined = TouchSurfaceKind.allCases
            .filter { config.surfaceSelection.accepts($0) }
            .flatMap { latestStatesBySurface[$0] ?? [] }
        // Commit the haptic snapshot under the same lock as publication.
        // A preview is never a percussion trigger.
        guard isActive && active else {
            let inbox = queuedInbox, notify = queuedReady
            let ready = inbox?.submit(.init(states:combined,helperContacts:helperContacts,clickObservation:clickObservation,stamp:stamp,sourceSurface:frame.surface,queuedAt:ProcessInfo.processInfo.systemUptime,relativeFrame:relativeFrame)) ?? false
            lock.unlock()
            if inbox != nil { if ready { notify?() } }
            else { callback?(combined,stamp) }
            return
        }
        let liveConfig = configuration
        let rawCount = frame.contacts.reduce(0) { $0 + ($1.isDown ? 1 : 0) }
        let triggeredCount = states.reduce(0) { $0 + ($1.isDown ? 1 : 0) }
        if frame.surface == .trackpad {
            hapticMetrics.trackpadRawMax = max(hapticMetrics.trackpadRawMax,rawCount)
            hapticMetrics.trackpadTriggeredMax = max(hapticMetrics.trackpadTriggeredMax,triggeredCount)
        } else {
            hapticMetrics.mouseRawMax = max(hapticMetrics.mouseRawMax,rawCount)
            hapticMetrics.mouseTriggeredMax = max(hapticMetrics.mouseTriggeredMax,triggeredCount)
        }
        let previousIDs = Set(liveHapticStates.map(\.id))
        liveHapticStates = combined.filter { $0.isDown }
        if liveConfig.localHapticSound {
            let attacks = liveHapticStates.filter {
                !previousIDs.contains($0.id) && liveConfig.output(for:$0.surface).sendsHaptics &&
                    liveConfig.instrument(for:$0.surface) != .drums
            }
            if !attacks.isEmpty {
                pendingMelodicAttacks.offer(attacks,now:ProcessInfo.processInfo.systemUptime)
            }
        }
        let drums = liveHapticStates.filter {
            liveConfig.localHapticSound &&
            liveConfig.output(for: $0.surface).sendsHaptics &&
            liveConfig.instrument(for: $0.surface) == .drums
        }
        let accepted = drumStrikes.receive(contacts:drums.map(\.id),now:ProcessInfo.processInfo.systemUptime) { id in
            guard let state = drums.first(where:{ $0.id == id }) else { return nil }
            return HapticPatternRenderer.drumFrame(
                midiNote:state.quantizedMIDI,velocity:Double(state.velocity)/127)
        }
        hapticMetrics.acceptedDrumStrikes &+= accepted
        if sustainActive {
            for state in liveHapticStates where liveConfig.output(for: state.surface).sendsHaptics && liveConfig.instrument(for: state.surface) != .drums {
                sustainedHapticStates.remember(id:state.id,value:state)
            }
        }
        let inbox = queuedInbox, notify = queuedReady
        let ready = inbox?.submit(.init(states:combined,helperContacts:helperContacts,clickObservation:clickObservation,stamp:stamp,sourceSurface:frame.surface,queuedAt:ProcessInfo.processInfo.systemUptime,relativeFrame:relativeFrame)) ?? false
        lock.unlock()
        if inbox != nil { if ready { notify?() } }
        else { callback?(combined,stamp) }
    }

    private func renderHapticFrame(token: UUID) {
        var snapshot: (TouchInstrumentConfiguration, [TouchPerformanceState], [TouchPerformanceState],
                        HapticSustainVoices<TouchPerformanceState>, Bool, [HapticFrame], UInt64)?
        renderFence.submit(token) {
            lock.lock()
            defer { lock.unlock() }
            guard active && configuration.localHapticSound && !hapticFailureGate.retired else { return }
            // A released attack that occurred entirely between ticks gets
            // one bounded local pulse. Current contact state always wins.
            let now = ProcessInfo.processInfo.systemUptime
            let hits = drumStrikes.drain(now:now)
            hapticMetrics.drainedDrumStrikes &+= hits.count
            let current = liveHapticStates
            var seen = Set(current.map(\.id))
            var transients:[TouchPerformanceState] = []
            for attacks in pendingMelodicAttacks.drain(now:now).reversed() {
                transients += attacks.filter { seen.insert($0.id).inserted }
            }
            snapshot = (configuration, current, transients, sustainedHapticStates,
                        sustainActive, hits, renderRevision)
        }
        guard let (config, current, transients, sustained, isSustained, hits, revision) = snapshot else { return }
        if drumRenderToken != token || drumRenderRevision != revision {
            drumRenderToken = token
            drumRenderRevision = revision
            mixedHapticPlan.reset()
        }

        let now = ProcessInfo.processInfo.systemUptime
        let sounding = sustained.sounding(
            live:current.map { (id:$0.id,value:$0) },
            includeSustained:isSustained,
            transient:transients.map { (id:$0.id,value:$0) }
        ) { state in
            config.output(for:state.surface).sendsHaptics &&
            config.instrument(for:state.surface) != .drums
        }
        var voices:[TouchHapticVoicing.Voice] = []
        for state in sounding {
            let gain = Double(state.velocity)/127
            if config.instrument(for:state.surface) == .chords {
                guard let slot = state.chordSlot, let bank = config.physicalChordBank,
                      let pad = bank.pad(at:slot) else { continue }
                let pitches = pad.notes.compactMap { note in
                    bank.customScale?.tunedFrequency(midi:note,root:bank.root) ?? (try? MusicTheory.frequency(midi:note))
                }
                voices.append(.init(frequencies:pitches,gain:gain))
                continue
            }
            let baseFrequency: Double
            if config.instrument(for:state.surface) == .fretlessStrings ||
                (config.instrument(for:state.surface) == .guitar && config.strings(for:state.surface).isMicrotonal) ||
                (config.fretless && config.instrument(for: state.surface) == .melodic) {
                baseFrequency = 440.0 * pow(2.0, (state.continuousMIDI - 69.0) / 12.0)
            } else if config.instrument(for:state.surface) == .guitar {
                guard let frequency = try? MusicTheory.frequency(midi:state.quantizedMIDI) else { continue }
                baseFrequency = frequency
            } else {
                guard let frequency = config.frettedFrequency(midi: state.quantizedMIDI) else {
                    continue
                }
                baseFrequency = frequency
            }
            // Y selects the string; it must not simultaneously add vibrato.
            let vibrato = config.instrument(for:state.surface).isStringSurface ? 0 : 0.5 * state.vibrato * sin(now * 6 * 2 * Double.pi)
            let bend = config.permitsLocalStringBend(for: state.surface) || config.permitsMPEStringBend(for: state.surface)
                ? state.localStringBendSemitones : 0
            voices.append(.init(frequencies:[baseFrequency * pow(2,(vibrato + bend)/12)],gain:gain))
        }

        let melody = TouchHapticVoicing.frame(voices)
        if let frame = mixedHapticPlan.next(hits:hits,melody:melody,now:now) {
            submitFrame(frame,level:config.masterLevel,token:token,revision:revision)
        }
    }

    @discardableResult
    private func submitFrame(_ frame: HapticFrame, level: Double, token: UUID, revision: UInt64) -> Bool {
        var submitted = false
        renderFence.submit(token) {
            lock.lock()
            let allowed = active && configuration.localHapticSound && !hapticFailureGate.retired && renderRevision == revision
            lock.unlock()
            guard allowed else { return }
            do {
                try driver.play(frame, masterLevel: level)
                submitted = true
                lock.lock()
                hapticMetrics.motorSubmissions &+= 1
                if active && renderRevision == revision { hapticFailureGate.recordSuccess() }
                lock.unlock()
            } catch {
                lock.lock()
                hapticMetrics.motorErrors &+= 1
                let faulted = active && renderRevision == revision && hapticFailureGate.recordFailure()
                if faulted {
                    pendingMelodicAttacks.removeAll()
                    drumStrikes.discardPending()
                    sustainedHapticStates.removeAll()
                    // Motor retirement must not reanchor a still-playing MPE voice.
                    // Preserve MIDI-capable contacts; haptic-only origins retire.
                    localStringGestures = localStringGestures.filter { configuration.permitsMPEStringBend(for: $0.key) }
                    sustainActive=false
                }
                lock.unlock()
                if faulted { onHapticFault?(error.localizedDescription) }
            }
        }
        return submitted
    }
}
#endif
