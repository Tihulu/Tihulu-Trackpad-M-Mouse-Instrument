#if os(macOS)
import AppKit
import NoSpeakerCore

/// Native NSTouchBar surface. Configured at the application responder level so
/// it remains accessible while the user switches between Studio modes.
/// On Macs with no physical Touch Bar the same controls are available in the
/// Touch Bar & Tilt page as a working on-screen fallback.
@MainActor
final class StudioTouchBarBridge: NSObject, NSTouchBarDelegate {
    weak var controller: StudioController?
    private var profile = TouchBarProfile()
    private var keyboardControls = false
    private var profileEpoch = TouchBarGestureEpoch()
    private let profileControls = NSHashTable<NSControl>.weakObjects()
    private weak var installedBar: NSTouchBar?
    private weak var attachedWindow: NSWindow?
    private weak var chordControl: NSSegmentedControl?
    private weak var sustainToggle: NSButton?
    private weak var sustainStrip: DirectTouchBarControl?
    private let prefix = "com.tihulu.instrument.touchbar."

    private var builderToken: UUID?
    private var synthPrefix:String {prefix+"synth."}
    private func synthID(_ id:UUID)->NSTouchBarItem.Identifier {.init(synthPrefix+id.uuidString)}
    private var builderID: NSTouchBarItem.Identifier { .init(prefix + "builderRibbon") }

    func install(profile: TouchBarProfile, builderToken: UUID? = nil, keyboardControls: Bool = false, force: Bool = false) {
        let normalized = profile.normalized()
        if !force, installedBar != nil, normalized == self.profile, builderToken == self.builderToken, keyboardControls == self.keyboardControls {
            attachToKeyWindow()
            return
        }
        // Adding/removing the Builder ribbon replaces AppKit controls. Retire
        // held gestures before fencing their old release callbacks.
        if !force, installedBar != nil, normalized == self.profile, builderToken != self.builderToken {
            controller?.releaseTouchBarPerformance()
        }
        self.builderToken = builderToken
        self.keyboardControls = keyboardControls
        profileEpoch.invalidate()
        profileControls.removeAllObjects()
        self.profile = normalized
        chordControl = nil
        sustainToggle = nil
        sustainStrip = nil
        // Detach only our own old bar before installing a replacement.
        if let oldBar = installedBar, let oldWindow = attachedWindow, oldWindow.touchBar === oldBar {
            oldWindow.touchBar = nil
        }
        attachedWindow = nil
        let bar = NSTouchBar()
        bar.delegate = self
        bar.customizationIdentifier = NSTouchBar.CustomizationIdentifier(prefix + (keyboardControls ? "keyboardControls" : "layout"))
        bar.defaultItemIdentifiers = self.profile.zones.map(identifier)
        bar.customizationAllowedItemIdentifiers = (keyboardControls ? self.profile.zones : TouchBarZone.allCases).map(identifier)
        let customIDs=self.profile.effectiveSynthBank.controls.map{synthID($0.id)}
        bar.defaultItemIdentifiers.append(contentsOf:customIDs)
        bar.customizationAllowedItemIdentifiers.append(contentsOf:customIDs)
        if builderToken != nil {
            bar.defaultItemIdentifiers.append(builderID)
            bar.customizationAllowedItemIdentifiers.append(builderID)
        }
        installedBar = bar
        NSApplication.shared.touchBar = bar
        attachToKeyWindow()
        NSApplication.shared.isAutomaticCustomizeTouchBarMenuItemEnabled = true
    }

    /// Window-level responder routing supplements the application fallback.
    func attachToKeyWindow() {
        guard let bar = installedBar, let window = NSApplication.shared.mainWindow,
              window.isVisible, !window.isSheet else { return }
        if let old = attachedWindow, old !== window, old.touchBar === bar { old.touchBar = nil }
        window.touchBar = bar
        attachedWindow = window
    }

    private func identifier(_ zone: TouchBarZone) -> NSTouchBarItem.Identifier {
        NSTouchBarItem.Identifier(prefix + zone.rawValue)
    }

    private func zone(for identifier: NSTouchBarItem.Identifier) -> TouchBarZone? {
        guard identifier.rawValue.hasPrefix(prefix) else { return nil }
        let raw = String(identifier.rawValue.dropFirst(prefix.count))
        return TouchBarZone(rawValue: raw)
    }

    func touchBar(_ touchBar: NSTouchBar, makeItemForIdentifier identifier: NSTouchBarItem.Identifier) -> NSTouchBarItem? {
        guard touchBar === installedBar else { return nil }
        controller?.recordNativeTouchBarItemRequest()
        let profileStamp = profileEpoch.revision
        if identifier == builderID, let token = builderToken {
            let item = NSCustomTouchBarItem(identifier: identifier)
            item.customizationLabel = "Builder ribbon"
            let slider = BuilderRibbonSlider(value: 0.5, minValue: 0, maxValue: 1, target: nil, action: nil)
            slider.onValue = { [weak self] value in
                guard let self, self.profileEpoch.accepts(profileStamp) else { return }
                self.controller?.recordNativeTouchBarInput()
                self.controller?.builderBarValue(value, token: token)
            }
            slider.setAccessibilityLabel("Builder ribbon")
            item.view = slider
            return item
        }
        if identifier.rawValue.hasPrefix(synthPrefix),
           let id=UUID(uuidString:String(identifier.rawValue.dropFirst(synthPrefix.count))),
           let control=profile.effectiveSynthBank.controls.first(where:{$0.id==id}) {
            let item=NSCustomTouchBarItem(identifier:identifier)
            item.customizationLabel=control.name
            if control.style == .toggle {
                let button=NSButton(checkboxWithTitle:control.name,target:self,action:#selector(synthToggleChanged(_:)))
                button.identifier = .init(id.uuidString)
                button.state=(controller?.touchBarSynthPosition(control) ?? control.initialPosition)>=0.5 ? .on:.off
                profileControls.add(button)
                item.view=button
            } else {
                let slider=PerformanceTouchSlider(value:controller?.touchBarSynthPosition(control) ?? control.initialPosition,minValue:0,maxValue:1,target:self,action:#selector(synthSliderChanged(_:)))
                slider.identifier = .init(id.uuidString)
                slider.sliderType=control.style == .knob ? .circular:.linear
                slider.isContinuous=true
                slider.setAccessibilityLabel(control.name)
                profileControls.add(slider)
                slider.onPress={ [weak self,weak slider] pressed in
                    guard let slider else{return}
                    if pressed,let self,self.profileEpoch.accepts(profileStamp),let controller=self.controller {
                        slider.gesture=controller.touchBarGestureEpoch.revision
                    } else {slider.gesture=nil}
                }
                let label=NSTextField(labelWithString:control.name)
                let stack=NSStackView(views:[label,slider])
                stack.orientation = .horizontal
                stack.alignment = .centerY
                slider.widthAnchor.constraint(greaterThanOrEqualToConstant:control.style == .knob ? 32:70).isActive=true
                item.view=stack
            }
            return item
        }
        guard let zone = zone(for: identifier), !keyboardControls || profile.zones.contains(zone) else { return nil }
        switch zone {
        case .keys:
            let item = NSCustomTouchBarItem(identifier: identifier)
            item.customizationLabel = "Piano keys (native tap)"
            let labels = profile.pianoKeys.map(\.label)
            let piano = NSSegmentedControl(
                labels: labels,
                trackingMode: .momentary,
                target: self,
                action: #selector(pianoKeyPressed(_:))
            )
            profileControls.add(piano)
            piano.segmentStyle = .rounded
            item.view = piano
            return item
        case .chords:
            let item = NSCustomTouchBarItem(identifier: identifier)
            item.customizationLabel = "Chord Pads (arm in Studio)"
            let pads = NSSegmentedControl(
                labels: chordLabels(), trackingMode: .momentary,
                target: self, action: #selector(chordPadPressed(_:))
            )
            profileControls.add(pads)
            pads.segmentStyle = .rounded
            pads.isEnabled = controller?.chordArmed == true
            chordControl = pads
            item.view = pads
            return item
        case .sustain:
            let item = NSCustomTouchBarItem(identifier: identifier)
            item.customizationLabel = "Sustain"
            if profile.sustainMode != .toggle {
                let strip = DirectTouchBarControl(zone: .sustain, sustainMode: profile.sustainMode)
                var gesture: UInt64?
                strip.onBegin = { [weak self] in
                    guard let self, self.profileEpoch.accepts(profileStamp),
                          let controller = self.controller, controller.touchBarAcceptsGestures, NSApplication.shared.isActive,
                          gesture == nil else { return false }
                    controller.recordNativeTouchBarInput()
                    let revision = controller.touchBarGestureEpoch.revision
                    gesture = revision
                    controller.touchBarSustainGesture(.begin, owner: .native, revision: revision)
                    return true
                }
                strip.onEnd = { [weak self] cancelled, latch in
                    guard let captured = gesture else { return }
                    gesture = nil
                    guard let self, self.profileEpoch.accepts(profileStamp),
                          let controller = self.controller else { return }
                    controller.touchBarSustainGesture(cancelled ? .cancel : .end(lock: latch),
                                                      owner: .native, revision: captured)
                }
                sustainStrip = strip
                profileControls.add(strip)
                refreshSustainControl(active: controller?.touchBarSustainOn == true)
                item.view = strip
            } else {
                let button = NSButton(title: "Sustain Toggle", target: self, action: #selector(sustainToggled(_:)))
                sustainToggle = button
                refreshSustainControl(active: controller?.touchBarSustainOn == true)
                profileControls.add(button)
                item.view = button
            }
            return item
        case .fretless, .pitchBend, .vibrato, .expression, .filter, .wah:
            let item = NSCustomTouchBarItem(identifier: identifier)
            item.customizationLabel = zone.rawValue
            let strip = DirectTouchBarControl(zone: zone, liftBehavior: profile.liftBehavior(for: zone),
                preferredWidth: zone == .fretless ? CGFloat(profile.nativeFretlessWidth) : nil)
            if zone == .fretless && profile.effectiveFretlessLengthScale > 1 {
                strip.translatesAutoresizingMaskIntoConstraints = false
                strip.widthAnchor.constraint(greaterThanOrEqualToConstant: CGFloat(profile.nativeFretlessWidth)).isActive = true
            }
            var gesture: UInt64?
            let note = profile.baseNote
            strip.onBegin = { [weak self] in
                guard let self, self.profileEpoch.accepts(profileStamp),
                      let controller = self.controller, controller.touchBarAcceptsGestures, NSApplication.shared.isActive,
                      gesture == nil else { return false }
                gesture = controller.touchBarGestureEpoch.revision
                controller.recordNativeTouchBarInput()
                if zone == .fretless {
                    controller.touchBarKey(note, pressed: true, owner: .nativeRibbon)
                }
                return true
            }
            strip.onValue = { [weak self] position in
                guard let self, self.profileEpoch.accepts(profileStamp), let controller = self.controller,
                      let captured = gesture, controller.touchBarGestureEpoch.accepts(captured),
                      NSApplication.shared.isActive else { return false }
                controller.recordNativeTouchBarInput()
                controller.touchBarValue(zone, normalized: position)
                return true
            }
            strip.onEnd = { [weak self, weak strip] _, _ in
                guard let captured = gesture else { return }
                gesture = nil
                guard let self, self.profileEpoch.accepts(profileStamp),
                      let controller = self.controller, controller.touchBarGestureEpoch.accepts(captured) else { return }
                if zone == .fretless {
                    controller.touchBarKey(note, pressed: false, owner: .nativeRibbon)
                }
                if let position = controller.finishTouchBarControlGesture(zone, revision: captured) {
                    strip?.position = position
                }
            }
            profileControls.add(strip)
            item.view = strip
            return item
        }
    }

    private func chordLabels() -> [String] {
        (0..<ChordBank.padCount).map { slot in
            String((controller?.chordBank.pad(at: slot)?.name ?? "Pad " + String(slot + 1)).prefix(8))
        }
    }

    func refreshChordControls() {
        guard let control = chordControl else { return }
        for (index, title) in chordLabels().enumerated() {
            control.setLabel(title, forSegment: index)
        }
        control.isEnabled = controller?.chordArmed == true
    }

    @objc private func chordPadPressed(_ sender: NSSegmentedControl) {
        guard NSApplication.shared.isActive, profileControls.contains(sender) else { return }
        let slot = sender.selectedSegment
        guard (0..<ChordBank.padCount).contains(slot) else { return }
        controller?.recordNativeTouchBarInput()
        controller?.triggerChordPad(slot)
    }

    func resetBuiltInControls() {
        for case let strip as DirectTouchBarControl in profileControls.allObjects {
            // Do not admit a replacement gesture before the old finger lifts.
            // The controller epoch rejects remaining stale callbacks.
            strip.position = strip.zone.initialPosition
            strip.pedalPhase = .idle
            strip.pedalActive = false
        }
    }

    func refreshSynthControls(changedID: UUID? = nil) {
        guard let controller else{return}
        for view in profileControls.allObjects {
            guard let id = view.identifier.flatMap({ UUID(uuidString: $0.rawValue) }),
                  changedID == nil || changedID == id,
                  let control = profile.effectiveSynthBank.controls.first(where: { $0.id == id })
            else { continue }
            let position=controller.touchBarSynthPosition(control)
            if let slider=view as? PerformanceTouchSlider {
                if slider.gesture == nil {slider.doubleValue=position}
            } else if let button=view as? NSButton {
                button.state=position>=0.5 ? .on:.off
            }
        }
    }
    @objc private func synthSliderChanged(_ sender:NSSlider){
        guard NSApplication.shared.isActive, profileControls.contains(sender),let controller,
              let slider=sender as? PerformanceTouchSlider,
              let id=sender.identifier.flatMap({UUID(uuidString:$0.rawValue)}) else{return}
        if controller.touchBarSynthValue(id:id,normalized:sender.doubleValue,revision:slider.gesture) {
            controller.recordNativeTouchBarInput()
        } else if let control=profile.effectiveSynthBank.controls.first(where:{$0.id==id}) {
            sender.doubleValue=controller.touchBarSynthPosition(control)
        }
    }

    @objc private func synthToggleChanged(_ sender:NSButton){
        guard NSApplication.shared.isActive, profileControls.contains(sender),let controller,
              let id=sender.identifier.flatMap({UUID(uuidString:$0.rawValue)}) else{return}
        if controller.touchBarSynthValue(id:id,normalized:sender.state == .on ? 1:0) {
            controller.recordNativeTouchBarInput()
        } else {sender.state=sender.state == .on ? .off:.on}
    }

    @objc private func pianoKeyPressed(_ sender: NSSegmentedControl) {
        let keys=profile.pianoKeys
        guard NSApplication.shared.isActive, profileControls.contains(sender), keys.indices.contains(sender.selectedSegment) else { return }
        let note = keys[sender.selectedSegment].note
        // Controller owns the bounded tap and invalidates delayed releases on stop.
        controller?.recordNativeTouchBarInput()
        controller?.touchBarNativeTap(note)
    }

    @objc private func sustainToggled(_ sender: NSButton) {
        guard NSApplication.shared.isActive, profileControls.contains(sender) else { return }
        controller?.recordNativeTouchBarInput()
        controller?.toggleTouchBarSustain()
        refreshSustainControl(active: controller?.touchBarSustainOn == true)
    }

    func refreshSustainControl(active: Bool) {
        sustainToggle?.title = active ? "Sustain On" : "Sustain Toggle"
        sustainToggle?.setAccessibilityValue(active ? "On" : "Off")
        sustainStrip?.pedalPhase = controller?.touchBarSustainOwners.phase(.native) ?? .idle
        sustainStrip?.pedalActive = active
    }
}

@MainActor
private final class BuilderRibbonSlider: NSSlider {
    var onValue: ((Double?) -> Void)?
    override func mouseDown(with event: NSEvent) {
        target = self
        action = #selector(changed(_:))
        isContinuous = true
        defer { onValue?(nil) }
        super.mouseDown(with: event)
    }
    @objc private func changed(_ sender: NSSlider) { onValue?(sender.doubleValue) }
}

@MainActor
private final class PerformanceTouchSlider: NSSlider {
    var zone: TouchBarZone?
    var gesture: UInt64?
    var onPress: ((Bool) -> Void)?
    override func mouseDown(with event: NSEvent) {
        onPress?(true)
        defer { onPress?(false) }
        super.mouseDown(with: event)
    }
}

/// Native Touch Bar uses direct touches, not a mouse tracking loop. Own exactly
/// one contact until its end/cancellation; never transfer a held gesture to
/// another finger or silently rearm after a controller epoch change.
@MainActor
private final class DirectTouchBarControl: NSControl {
    let zone: TouchBarZone
    private let sustainMode: TouchBarSustainMode?
    private let liftBehavior: TouchBarLiftBehavior
    private let preferredWidth: CGFloat?
    var onBegin: (() -> Bool)?
    var onValue: ((Double) -> Bool)?
    var onEnd: ((Bool, Bool) -> Void)?
    var position: Double {
        didSet {
            guard position != oldValue else { return }
            needsDisplay = true
            if position.isFinite { setAccessibilityValue("\(Int((position * 100).rounded()))%") }
        }
    }
    var pedalPhase: SustainSlideLock.Phase = .idle { didSet { refreshPedalDisplay() } }
    var pedalActive = false { didSet { refreshPedalDisplay() } }
    private var identity: (any NSCopying & NSObjectProtocol)?
    private var startX: Double = 0
    private var gestureBounds = NSRect.zero
    private var lockTarget = false { didSet { needsDisplay = true } }

    init(zone: TouchBarZone, sustainMode: TouchBarSustainMode? = nil,
         liftBehavior: TouchBarLiftBehavior = .returnToNeutral, preferredWidth: CGFloat? = nil) {
        self.zone = zone
        self.sustainMode = sustainMode
        self.liftBehavior = liftBehavior
        self.preferredWidth = preferredWidth
        position = zone.initialPosition
        super.init(frame: .zero)
        allowedTouchTypes = [.direct]
        setAccessibilityElement(true)
        setAccessibilityLabel(zone.rawValue)
        setAccessibilityRole(zone == .sustain ? .button : .slider)
        if zone == .sustain { refreshPedalDisplay() }
        else { setAccessibilityValue("\(Int(position * 100))%") }
    }

    required init?(coder: NSCoder) { return nil }

    override var intrinsicContentSize: NSSize {
        NSSize(width: preferredWidth ?? (sustainMode == .slideLock ? 146 : (zone == .sustain ? 92 : 114)), height: 30)
    }

    private func refreshPedalDisplay() {
        guard zone == .sustain else { return }
        setAccessibilityValue(pedalPhase == .locked ? "Locked" : (pedalActive ? "Active" : "Released"))
        needsDisplay = true
    }

    private func isLockTarget(_ point: NSPoint) -> Bool {
        sustainMode == .slideLock && SustainSlideGeometry.shouldLock(
            startX: startX, endX: Double(point.x - gestureBounds.minX),
            endY: Double(point.y - gestureBounds.minY),
            width: Double(gestureBounds.width), height: Double(gestureBounds.height))
    }

    private func ownedTouch(_ event: NSEvent, phase: NSTouch.Phase) -> NSTouch? {
        guard let identity else { return nil }
        return event.touches(matching: phase, in: self).first {
            $0.type == .direct && $0.identity.isEqual(identity)
        }
    }

    override func touchesBegan(with event: NSEvent) {
        guard identity == nil else { return }
        let touches = event.touches(matching: .began, in: self).filter { $0.type == .direct }
        let frame = bounds
        guard touches.count == 1, let touch = touches.first,
              frame.width.isFinite, frame.height.isFinite, frame.width > 0, frame.height > 0 else { return }
        let location = touch.location(in: self)
        guard frame.contains(location), onBegin?() == true else { return }
        identity = touch.identity
        startX = Double(location.x - frame.minX)
        gestureBounds = frame
        update(location)
    }

    override func touchesMoved(with event: NSEvent) {
        guard let touch = ownedTouch(event, phase: .moved) else { return }
        guard gestureBounds == bounds else { finish(cancelled: true); return }
        update(touch.location(in: self))
    }

    override func touchesEnded(with event: NSEvent) {
        guard let touch = ownedTouch(event, phase: .ended) else { return }
        guard gestureBounds == bounds else { finish(cancelled: true); return }
        let point = touch.location(in: self)
        guard point.x.isFinite, point.y.isFinite else { finish(cancelled: true); return }
        if zone == .sustain {
            lockTarget = isLockTarget(point)
        } else if let value = liftBehavior.finalSample(at: normalizedX(point), after: position),
                  onValue?(value) == true {
            position = value
        }
        finish(cancelled: false)
    }

    override func touchesCancelled(with event: NSEvent) {
        // Cancellation is terminal for this view. In particular it cannot latch.
        finish(cancelled: true)
    }

    private func update(_ point: NSPoint) {
        guard point.x.isFinite, point.y.isFinite else { finish(cancelled: true); return }
        if zone == .sustain {
            lockTarget = isLockTarget(point)
        } else {
            let value = min(1, max(0, normalizedX(point)))
            if onValue?(value) == true { position = value }
        }
    }

    private func normalizedX(_ point: NSPoint) -> Double {
        Double((point.x - gestureBounds.minX) / gestureBounds.width)
    }

    private func finish(cancelled: Bool) {
        guard identity != nil else { return }
        identity = nil
        let latch = !cancelled && lockTarget
        lockTarget = false
        onEnd?(cancelled, latch)
    }

    override func draw(_ dirtyRect: NSRect) {
        super.draw(dirtyRect)
        let rect = bounds.insetBy(dx: 1, dy: 1)
        guard rect.width > 0, rect.height > 0 else { return }
        let background = NSBezierPath(roundedRect: rect, xRadius: 6, yRadius: 6)
        (zone == .sustain && pedalActive ? NSColor.controlAccentColor.withAlphaComponent(0.65)
            : NSColor.controlBackgroundColor).setFill()
        background.fill()
        let attributes: [NSAttributedString.Key: Any] = [
            .font: NSFont.systemFont(ofSize: 11, weight: .medium),
            .foregroundColor: NSColor.labelColor
        ]
        if zone == .sustain {
            var labelRect = rect
            if sustainMode == .slideLock {
                let lockWidth = min(rect.width, CGFloat(SustainSlideGeometry.lockWidth))
                let lockRect = NSRect(x: rect.maxX - lockWidth, y: rect.minY, width: lockWidth, height: rect.height)
                (lockTarget || pedalPhase == .locked ? NSColor.controlAccentColor : NSColor.quaternaryLabelColor).setFill()
                NSBezierPath(roundedRect: lockRect, xRadius: 5, yRadius: 5).fill()
                if let image = NSImage(systemSymbolName: pedalPhase == .locked ? "lock.fill" : "lock.open", accessibilityDescription: nil) {
                    let glyphRect = NSRect(x: lockRect.midX - 7, y: lockRect.midY - 7, width: 14, height: 14)
                    image.draw(in: glyphRect)
                }
                labelRect.size.width -= lockWidth
            }
            drawLabel(pedalPhase == .locked ? "Locked" : "Sustain", in: labelRect, attributes: attributes)
        } else {
            let value = CGFloat(position.isFinite ? min(1, max(0, position)) : zone.initialPosition)
            let track = NSRect(x: rect.minX + 6, y: rect.minY + 4, width: max(0, rect.width - 12), height: 5)
            NSColor.tertiaryLabelColor.setFill()
            NSBezierPath(roundedRect: track, xRadius: 2.5, yRadius: 2.5).fill()
            let marker = NSRect(x: track.minX + value * track.width - 4, y: track.midY - 4, width: 8, height: 8)
            NSColor.controlAccentColor.setFill()
            NSBezierPath(ovalIn: marker).fill()
            let caption = NSRect(x: rect.minX, y: rect.minY + 11, width: rect.width, height: max(0, rect.height - 11))
            drawLabel(zone == .fretless ? "Fretless" : zone.rawValue, in: caption, attributes: attributes)
        }
    }

    private func drawLabel(_ text: String, in rect: NSRect, attributes: [NSAttributedString.Key: Any]) {
        let string = text as NSString
        let size = string.size(withAttributes: attributes)
        string.draw(at: NSPoint(x: rect.midX - size.width / 2, y: rect.midY - size.height / 2),
                    withAttributes: attributes)
    }
}
#endif
