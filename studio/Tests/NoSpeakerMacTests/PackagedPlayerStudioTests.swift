#if os(macOS)
import AppKit
import CoreMIDI
import Foundation
import Testing
@preconcurrency import WebKit
@testable import NoSpeakerMac
@testable import NoSpeakerStudio
import NoSpeakerCore

// The product workflow runs this after signing the Preview, against its actual resources.
// Use isolated web data so exercising the preset menus cannot change an existing jam.
@Test(.enabled(if: ProcessInfo.processInfo.environment["TIHULU_TEST_STUDIO_RESOURCES"] != nil))
@MainActor func packagedGamepadAndCameraRunTogetherInWebKit() async throws {
    let path = try #require(ProcessInfo.processInfo.environment["TIHULU_TEST_STUDIO_RESOURCES"])
    let resources = URL(fileURLWithPath: path, isDirectory: true)
    let server = RemoteLoopbackPageServer(
        handStudioDirectory: resources.appendingPathComponent("gesture-player"),
        gamepadStudioDirectory: resources.appendingPathComponent("gamepad-studio"),
        publishedDirectory: resources
    )
    defer { server.stop() }
    let root = try await server.startStandalone()

    _ = NSApplication.shared
    let store = WKWebsiteDataStore.nonPersistent()
    let bridge = try String(contentsOf: resources.appendingPathComponent("studio-midi.js"), encoding: .utf8)
    let gamepadPort = StudioFixturePort(name: "Tihulu WK Fixture Gamepad")
    let cameraPort = StudioFixturePort(name: "Tihulu WK Fixture Camera")
    let pocketPort = StudioFixturePort(name: "Tihulu WK Fixture Pocket", pocket: true)
    let scalePort = StudioFixturePort(name: "Tihulu WK Fixture Scale")
    defer {
        gamepadPort.midi.close(); cameraPort.midi.close()
        pocketPort.midi.close(); scalePort.midi.close()
    }
    func makeView(_ route: String, port: StudioFixturePort) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = store
        if port === pocketPort { config.userContentController.addScriptMessageHandler(port,contentWorld:.page,name:"tihuluPocketPairing") }
        config.userContentController.addScriptMessageHandler(port, contentWorld: .page, name: "tihuluMIDI")
        config.userContentController.addUserScript(WKUserScript(
            source: bridge, injectionTime: .atDocumentStart, forMainFrameOnly: true
        ))
        let view = WKWebView(frame: NSRect(x: 0, y: 0, width: 1024, height: 768), configuration: config)
        view.load(URLRequest(url: root.appendingPathComponent(route)))
        return view
    }
    let gamepad = makeView("gamepad-studio/index.html", port: gamepadPort)
    let camera = makeView("gesture/index.html", port: cameraPort)
    let pocket = makeView("mobile-studio/index.html", port: pocketPort)
    let scale = makeView("scale-piano/index.html", port: scalePort)
    defer {
        gamepad.stopLoading(); camera.stopLoading()
        pocket.stopLoading(); scale.stopLoading()
    }

    try await waitForStudio(pocket, "typeof document.getElementById('lang')?.onclick === 'function' && typeof document.getElementById('panic')?.onclick === 'function'")
    try await waitForStudio(scale, "typeof document.getElementById('lang')?.onclick === 'function' && document.getElementById('tonic')?.options.length === 128")
    for web in [pocket, scale] {
        #expect(try await studioBool(web, """
            (() => {
                const button = document.getElementById('lang');
                button.click();
                const translated = document.documentElement.lang === 'tr';
                button.click();
                return translated && document.documentElement.lang === 'en';
            })()
            """))
        #expect(web.cameraCaptureState == .none && web.microphoneCaptureState == .none)
    }

    try await waitForStudio(gamepad, "document.querySelectorAll('[data-select-player]').length === 4")
    try await waitForStudio(camera, "document.getElementById('layout')?.options.length > 1")

    // Verify WebKit's reply-bearing JS handler and real CoreMIDI accept messages
    // from both live documents. The separate native observer fixture checks input delivery.
    for (view, channel, port) in [(gamepad, 1, gamepadPort), (camera, 3, cameraPort), (pocket, 5, pocketPort), (scale, 6, scalePort)] {
        let begin = """
            window.fixtureSent = false;
            navigator.requestMIDIAccess().then(access => {
                const out = access.outputs.get("studio-out");
                out.send([144 + \(channel), 60, 92]);
                out.send([128 + \(channel), 60, 0]);
                window.fixtureSent = true;
            });
            true
            """
        _ = try await studioBool(view, begin)
        try await waitForStudio(view, "window.fixtureSent === true")
        let deadline = ContinuousClock.now.advanced(by: .seconds(5))
        while port.sent.count < 2 && ContinuousClock.now < deadline {
            try await Task.sleep(for: .milliseconds(20))
        }
        #expect(port.sent == [[144 + channel, 60, 92], [128 + channel, 60, 0]])
    }

    #expect(try await studioBool(pocket, "Boolean(document.getElementById('pocket-midi-panel') && document.getElementById('panel-sustain'))"))
    // Exercise the screenshot fallback with WebKit's actual document policy.
    // This never requests a camera or creates a pairing subscription.
    _ = try await studioBool(pocket, """
        window.fixtureQR = null;
        (async () => {
            const qr = await import(new URL('./pairing-qr.js', document.baseURI).href);
            const canvas = document.createElement('canvas');
            await qr.drawPairingQR(canvas, 'Pocket offline fixture');
            const file = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
            const url = URL.createObjectURL(file);
            try {
                const image = new Image();
                image.src = url;
                await image.decode();
                window.fixtureQR = (await qr.decodeQRImage(image)) === 'Pocket offline fixture';
            } finally { URL.revokeObjectURL(url); }
        })().catch(() => { window.fixtureQR = false; });
        true
        """)
    try await waitForStudio(pocket, "typeof window.fixtureQR === 'boolean'")
    #expect(try await studioBool(pocket, """
        window.fixtureQR && ['peer-quick', 'peer-internet', 'peer-bank'].every(id => !!document.getElementById(id))
        """))
    try await verifyPocketDAWDestination(pocket,port:pocketPort)
    try await verifyPackagedPairedMIDIPanel(root: root, store: store)

    let changePreset = """
        (name) => {
            const menu = document.getElementById('pad-preset');
            menu.value = name;
            menu.dispatchEvent(new Event('change', {bubbles:true}));
            return menu.value === name;
        }
        """
    _ = try await studioBool(gamepad, "document.querySelector('[data-select-player=\"3\"]').click(); true")
    try await waitForStudio(gamepad, "document.getElementById('world-collection')?.options.length === 4")
    #expect(try await studioBool(gamepad, """
        (() => {
            const field = id => document.getElementById(id);
            const values = id => [...field(id).options].map(o => o.value);
            const select = (id,value) => {
                field(id).value = value;
                field(id).dispatchEvent(new Event('change', {bubbles:true}));
            };
            const scales = new Set();
            for (const collection of values('world-collection')) {
                select('world-collection',collection);
                if (collection === 'world') {
                    for (const tradition of values('world-tradition')) {
                        select('world-tradition',tradition);
                        values('world-scale').forEach(id => scales.add(id));
                    }
                } else {
                    values('world-scale').forEach(id => scales.add(id));
                }
            }
            const pads = document.querySelectorAll('.pad-card [data-edit-button]');
            pads[6].click();
            const pedal = field('modal').open && field('modal').querySelector('h2').textContent.includes('LT');
            field('modal').querySelector('[data-close-modal]').click();
            return scales.size === 134 && scales.has('tr.furkans-ney') && scales.has('tr.nihavend-song53') && pads.length === 8 && pedal;
        })()
        """))
    #expect(try await studioBool(gamepad, "(\(changePreset))('bass-seq')"))
    try await waitForStudio(gamepad, "[...document.getElementById('sequence-style').options].some(o => o.value === 'disco')")
    #expect(try await studioBool(gamepad, "(\(changePreset))('synth-seq')"))
    try await waitForStudio(gamepad, "[...document.getElementById('sequence-style').options].some(o => o.value === 'synthwave')")

    // New sessions start on the compact stage. Advanced tools are a deliberate choice.
    #expect(try await studioBool(camera, """
        document.body.dataset.view === 'basic' &&
        document.getElementById('basicView').getAttribute('aria-pressed') === 'true' &&
        getComputedStyle(document.getElementById('fingerDebounce').closest('details')).display === 'none'
        """))
    _ = try await studioBool(camera, "document.getElementById('proView').click(); true")
    try await waitForStudio(camera, """
        document.body.dataset.view === 'pro' &&
        getComputedStyle(document.getElementById('fingerDebounce').closest('details')).display !== 'none'
        """)

    // Exercise the actual octave picker in the installed camera resources.
    #expect(try await studioBool(camera, """
        (() => {
            const choose = (id, value) => {
                const select = document.getElementById(id);
                select.value = value;
                select.dispatchEvent(new Event('change', {bubbles:true}));
            };
            choose('layout', 'fingerChords');
            document.getElementById('editChordBank').click();
            const second = document.getElementById('finger2-preview').textContent;
            choose('finger1-octave', '-1');
            return document.getElementById('finger1-preview').textContent.includes('C3') &&
                   document.getElementById('finger2-preview').textContent === second;
        })()
        """))

    // This switches the visible camera workspace and populates its playable arrangement without starting capture.
    _ = try await studioBool(camera, """
        (() => {
            document.getElementById('openPresets').click();
            for (const [id,value] of [['presetGroup','world'],['presetTradition','Turkish / Anatolian'],['presetChoice','kimseye-etmem-sikayet']]) {
                const field=document.getElementById(id); field.value=value; field.dispatchEvent(new Event('change'));
            }
            document.getElementById('songWorkspace').click();
            return true;
        })()
        """)
    try await waitForStudio(camera, """
        !document.getElementById('songPanel').hidden && document.getElementById('songStyle').options.length > 1
        """)
    #expect(try await studioBool(camera, """
        (() => {
            const select = document.getElementById('song-chord-octave');
            const preview = document.getElementById('songChordPreview');
            const before = preview.textContent;
            select.value = '1';
            select.dispatchEvent(new Event('change', {bubbles:true}));
            return select.value === '1' && preview.textContent !== before;
        })()
        """))
    #expect(try await studioBool(gamepad, "document.getElementById('pad-preset').value === 'synth-seq'"))

    try await verifyPackagedRepertoire(camera: camera, gamepad: gamepad)
}

@MainActor private func verifyPackagedRepertoire(camera: WKWebView, gamepad: WKWebView) async throws {
    // Exercise public DOM controls in each studio, including restoration after navigation.
    // Use names because each personal library deliberately issues opaque, distinct IDs.
    func act(_ view: WKWebView, _ body: String) async throws {
        let script = """
            (() => {
                const byId = id => document.getElementById(id);
                const click = id => byId(id).click();
                const select = (id, value) => {
                    const field = byId(id);
                    field.value = value;
                    if (!field.value) throw Error('Missing option in ' + id);
                    field.dispatchEvent(new Event('change', {bubbles: true}));
                };
                const named = (id, name) => select(id, [...byId(id).options].find(o => o.text === name)?.value);
                \(body)
                return true;
            })()
            """
        #expect(try await studioBool(view, script))
    }
    let cameraBank = """
        document.getElementById('scale')?.value === 'tr.rast' &&
        document.getElementById('finger3-preview')?.textContent.includes('B3') &&
        Math.abs(Number(document.getElementById('finger3-voice-2-cents')?.value) - (17 * 1200 / 53 - 400)) < 1e-9
        """
    let gamepadBank = """
        document.getElementById('world-scale')?.value === 'tr.rast' &&
        document.querySelector('[data-pad="2"] .pad-label')?.textContent === 'G–B–D' &&
        document.querySelector('[data-pad="2"] .pad-bottom')?.textContent.includes('58.8491')
        """

    try await act(camera, "click('freeWorkspace');")
    try await waitForStudio(camera, "document.getElementById('songPanel').hidden")
    try await act(camera, """
        click('openPresets');
        select('presetGroup', 'world'); select('presetTradition', 'Turkish / Anatolian');
        select('presetChoice', 'yine-bir-gulnihal'); click('loadPreset');
        """)
    try await waitForStudio(camera, cameraBank)
    try await act(camera, """
        click('openPresets'); byId('presetName').value = 'WK camera rehearsal'; click('savePreset');
        """)
    try await waitForStudio(camera, """
        [...document.getElementById('presetChoice').options].some(o => o.text === 'WK camera rehearsal')
        """)
    try await act(camera, """
        click('closePresets'); click('openPresets'); select('presetGroup', 'world');
        select('presetTradition', 'Mexico'); select('presetChoice', 'la-bamba'); click('loadPreset');
        """)
    try await waitForStudio(camera, "document.getElementById('scale').value === 'classical.Major'")

    try await act(gamepad, """
        click('song-presets'); select('song-collection', 'world');
        select('song-tradition', 'Turkish / Anatolian'); select('song-choice', 'yine-bir-gulnihal'); click('song-load');
        """)
    try await waitForStudio(gamepad, gamepadBank)
    try await act(gamepad, """
        click('song-presets'); byId('song-name').value = 'WK gamepad rehearsal';
        byId('song-save-form').requestSubmit();
        """)
    try await waitForStudio(gamepad, """
        [...document.getElementById('song-choice').options].some(o => o.text === 'WK gamepad rehearsal')
        """)
    try await act(gamepad, """
        select('song-collection', 'world'); select('song-tradition', 'Mexico');
        select('song-choice', 'la-bamba'); click('song-load');
        """)
    try await waitForStudio(gamepad, "document.getElementById('world-scale').value === 'classical.Major'")

    // Verify the new loop module was served through the native asset whitelist.
    #expect(try await studioBool(gamepad, """
        (() => {
            const bars = document.querySelector('#session-loop [data-loop-bars]');
            bars.value = '7';
            return bars.checkValidity() && bars.valueAsNumber === 7 &&
                document.querySelector('#session-loop [data-loop-state]').dataset.loopState === 'idle';
        })()
        """))
    #expect(try await studioBool(camera, "!document.getElementById('grooveMetronome').checked"))
    try await act(camera, "click('grooveMetronome');")

    // A navigation resets JS memory. The chosen UI level and named records must survive it.
    _ = try await studioBool(camera, "window.packagedRepertoireDocument = true; true")
    _ = try await studioBool(gamepad, "window.packagedRepertoireDocument = true; true")
    camera.reload()
    gamepad.reload()
    try await waitForStudio(camera, """
        !window.packagedRepertoireDocument && document.getElementById('layout')?.options.length > 1 &&
        document.body.dataset.view === 'pro'
        """)
    try await waitForStudio(gamepad, """
        !window.packagedRepertoireDocument && document.querySelectorAll('[data-select-player]').length === 4
        """)
    #expect(try await studioBool(camera, "document.getElementById('grooveMetronome').checked"))
    try await act(camera, """
        click('openPresets'); select('presetGroup', 'mine');
        named('presetChoice', 'WK camera rehearsal'); click('loadPreset');
        """)
    try await act(gamepad, """
        document.querySelector('[data-select-player="3"]').click(); click('song-presets');
        select('song-collection', 'mine'); named('song-choice', 'WK gamepad rehearsal'); click('song-load');
        """)
    try await waitForStudio(camera, cameraBank)
    try await waitForStudio(gamepad, gamepadBank)

    let cameraURL = try #require(camera.url)
    let drumsURL = cameraURL.deletingLastPathComponent().appendingPathComponent("drums.html")
    camera.load(URLRequest(url: drumsURL))
    try await waitForStudio(camera, """
        document.getElementById('penSurface')?.value === 'lanes' &&
        document.querySelectorAll('#penZones [data-zone]').length === 4
        """)
    try await act(camera, "select('penSurface', 'kit');")
    try await waitForStudio(camera, "document.querySelector('[data-zone=snare]') !== null")
    try await act(camera, "select('penKitSound', 'house');")
    #expect(try await studioBool(camera, """
        document.querySelector('[data-zone=snare]').dataset.sound === 'clap' &&
        document.getElementById('penSampleFrame').hidden
        """))
}


@MainActor private func verifyPackagedPairedMIDIPanel(root: URL, store: WKWebsiteDataStore) async throws {
    let sink = PairedPanelFixture()
    let config = WKWebViewConfiguration()
    config.websiteDataStore = store
    config.userContentController.addScriptMessageHandler(sink, contentWorld: .page, name: "pocketPanel")
    let view = WKWebView(frame: NSRect(x: 0, y: 0, width: 720, height: 480), configuration: config)
    defer { view.stopLoading() }
    view.load(URLRequest(url: root.appendingPathComponent("mobile-studio/paired-panel.html")))
    try await waitForStudio(view, "document.getElementById('panel-route')?.textContent.includes('Fixture Phone') === true")
    #expect(try await studioBool(view, """
        (() => {
            const cutoff = document.getElementById('panel-brightness');
            cutoff.value = '43';
            cutoff.dispatchEvent(new Event('input'));
            const group = document.getElementById('panel-group');
            group.value = 'winds';
            group.dispatchEvent(new Event('change'));
            const breath = document.getElementById('panel-breath');
            const tongue = document.getElementById('panel-tongue');
            breath.value = '22';
            breath.dispatchEvent(new Event('input'));
            tongue.value = '49';
            tongue.dispatchEvent(new Event('input'));
            document.getElementById('panel-reset-breath').click();
            if (breath.value !== '127' || tongue.value !== '49') return false;
            const pedal = document.getElementById('panel-sustain');
            pedal.dispatchEvent(new WheelEvent('wheel', {deltaY:40, cancelable:true}));
            const lock = document.getElementById('panel-lock');
            const latched = lock.getAttribute('aria-pressed') === 'true';
            document.getElementById('panel-reset-sustain').click();
            return latched && lock.getAttribute('aria-pressed') === 'false';
        })()
        """))
    let deadline = ContinuousClock.now.advanced(by: .seconds(5))
    let expected = [[0xb4,74,43], [0xb4,2,22], [0xb4,112,49], [0xb4,2,127], [0xb4,64,127], [0xb4,64,0]]
    while sink.sent.count < expected.count && ContinuousClock.now < deadline { try await Task.sleep(for: .milliseconds(20)) }
    #expect(sink.sent == expected)
    sink.profile = ["programs": [["channel": 5, "program": 73, "bankMSB": 0, "bankLSB": 0]]]
    #expect(try await studioBool(view, """
        (() => {
            const group = document.getElementById('panel-group');
            group.value = 'follow'; group.dispatchEvent(new Event('change'));
            return group.value === 'follow';
        })()
        """))
    try await waitForStudio(view, "document.getElementById('panel-breath') !== null")
    sink.profile = ["programs": [["channel": 5, "program": 0, "bankMSB": 0, "bankLSB": 0]]]
    try await waitForStudio(view, "document.getElementById('panel-tineMix') !== null")
    #expect(try await studioBool(view, """
        (() => {
            const group = document.getElementById('panel-group');
            group.value = 'mellotron'; group.dispatchEvent(new Event('change'));
            const flute = document.getElementById('panel-tapeFlute');
            flute.value='72'; flute.dispatchEvent(new Event('input'));
            document.getElementById('panel-reset-tapeFlute').click();
            return flute.value === '0';
        })()
        """))
    let previousReads = sink.profileReads
    sink.profile = ["programs": []]
    let pollingDeadline = ContinuousClock.now.advanced(by: .seconds(5))
    while sink.profileReads <= previousReads && ContinuousClock.now < pollingDeadline { try await Task.sleep(for: .milliseconds(20)) }
    #expect(sink.profileReads > previousReads)
    #expect(try await studioBool(view, "document.getElementById('panel-tapeFlute') !== null"))
    #expect(try await studioBool(view, """
        (() => {
            const group = document.getElementById('panel-group');
            group.value = 'follow'; group.dispatchEvent(new Event('change'));
            return true;
        })()
        """))
    try await waitForStudio(view, "document.getElementById('panel-profile-status').textContent.startsWith('Waiting')")
    #expect(Array(sink.sent.suffix(2)) == [[0xb4,14,72], [0xb4,14,0]])
}

@MainActor private final class PairedPanelFixture: NSObject, WKScriptMessageHandlerWithReply {
    var sent: [[Int]] = []
    var profile: [String: Any] = ["programs": []]
    var profileReads = 0
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping @MainActor @Sendable (Any?, String?) -> Void) {
        if message.body as? String == "route" {
            replyHandler(["channel": 5, "part": "helper", "port": "Fixture Phone", "language": "en"], nil)
        } else if message.body as? String == "profile" {
            profileReads += 1
            replyHandler(profile,nil)
        } else if let bytes = message.body as? [Int] {
            sent.append(bytes)
            replyHandler(true, nil)
        } else { replyHandler(nil, "Invalid panel fixture request.") }
    }
}

@MainActor private final class StudioFixturePort: NSObject, WKScriptMessageHandlerWithReply {
    let midi: NativeStudioMIDIBridge
    var sent: [[Int]] = []
    var bluetoothSetupRequests = 0
    init(name: String, pocket: Bool = false) {
        midi = NativeStudioMIDIBridge(outputName: name, pocketSystemOutputs: pocket, tracksPocketPrograms: pocket)
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping @MainActor @Sendable (Any?, String?) -> Void) {
        if message.name == "tihuluPocketPairing", message.frameInfo.isMainFrame, message.body as? String == "open" {
            bluetoothSetupRequests += 1
            replyHandler(true,nil); return
        }
        guard message.frameInfo.isMainFrame, let payload = message.body as? [String: Any] else {
            replyHandler(nil, "Invalid fixture request")
            return
        }
        do {
            let reply = try midi.handle(payload)
            if payload["op"] as? String == "send", reply as? Bool == true, let bytes = payload["bytes"] as? [Int] {
                sent.append(bytes)
            }
            replyHandler(reply, nil)
        } catch {
            replyHandler(nil, error.localizedDescription)
        }
    }
}

// A unique virtual destination stands in for a connected DAW or BLE device.
private final class PocketWireRecorder: @unchecked Sendable {
    private let lock = NSLock()
    private var received: [UInt32] = []
    func append(_ list: UnsafePointer<MIDIEventList>) {
        guard let batch = LegacyMIDIEventReader.boundedMIDI1(in:list) else { return }
        lock.lock(); defer { lock.unlock() }; received += batch
    }
    func words() -> [UInt32] {
        lock.lock(); defer { lock.unlock() }; return received
    }
}

@MainActor private func verifyPocketDAWDestination(_ view: WKWebView, port: StudioFixturePort) async throws {
    let client = try MIDIProcessClient.shared.acquire()
    let wire = PocketWireRecorder(), label = "Pocket test " + UUID().uuidString
    var sink = MIDIEndpointRef()
    let result = MIDIDestinationCreateWithProtocol(client,label as CFString,._1_0,&sink) { @Sendable packets,_ in
        wire.append(packets)
    }
    try #require(result == noErr)
    defer { MIDIEndpointDispose(sink) }
    var uid: MIDIUniqueID = 0
    try #require(MIDIObjectGetIntegerProperty(sink,kMIDIPropertyUniqueID,&uid) == noErr)
    let id = "destination-\(uid)"
    _ = try await studioBool(view,"""
        document.querySelector('#mixer-open').click();
        document.querySelector('#daw-pairing').open=true;
        document.querySelector('#daw-system-pair').click(); true
        """)
    try await waitForStudio(view,"document.querySelector('#daw-system-midi').disabled === false")
    _ = try await studioBool(view,"document.querySelector('#daw-system-midi').click();true")
    try await waitForStudio(view,"Array.from(document.querySelector('#daw-output').options).some(o=>o.value==='\(id)')")
    #expect(port.bluetoothSetupRequests == 1)
    _ = try await studioBool(view,"""
        const picker=document.getElementById('daw-output'), ch=document.getElementById('daw-channel');
        picker.value='\(id)';picker.dispatchEvent(new Event('change'));
        ch.value='4';ch.dispatchEvent(new Event('change'));
        document.getElementById('daw-test').click(); true
        """)
    let deadline = ContinuousClock.now.advanced(by:.seconds(5))
    while wire.words().count < 2 && ContinuousClock.now < deadline { try await Task.sleep(for:.milliseconds(15)) }
    #expect(wire.words() == [0x20933c60,0x20833c00])

    // The Swift Play Setup room uses the same physical destination. Verify its
    // own test-note gate and the cleanup of a playing phone/tablet performance.
    let defaultSource = ChordMIDIOutput(name:"Pocket Logic test " + UUID().uuidString)
    let room = PocketRoomDAW(logicSource:defaultSource)
    room.prepareLogicSource()
    let defaultWire = PocketWireRecorder()
    var defaultInput = MIDIPortRef()
    let createInput = MIDIInputPortCreateWithProtocol(client,"Pocket Logic receiver" as CFString,._1_0,&defaultInput) { @Sendable packets,_ in
        defaultWire.append(packets)
    }
    try #require(createInput == noErr && defaultInput != 0 && defaultSource.registeredEndpoint != 0)
    defer { MIDIPortDispose(defaultInput) }
    try #require(MIDIPortConnectSource(defaultInput,defaultSource.registeredEndpoint,nil) == noErr)
    room.testNote()
    let defaultDeadline = ContinuousClock.now.advanced(by:.seconds(4))
    while defaultWire.words().count < 2 && ContinuousClock.now < defaultDeadline { try await Task.sleep(for:.milliseconds(15)) }
    #expect(defaultWire.words() == [0x20903c60,0x20803c00])
    // Switching to an external output during a default-source test releases
    // only the original source/channel. The new destination receives no note.
    room.testNote()
    room.output.refresh()
    try #require(room.output.destinations.contains(where: { $0.id == id }))
    room.select(id,channel:8)
    let switched = ContinuousClock.now.advanced(by:.seconds(4))
    while defaultWire.words().count < 4 && ContinuousClock.now < switched { try await Task.sleep(for:.milliseconds(15)) }
    #expect(defaultWire.words() == [0x20903c60,0x20803c00,0x20903c60,0x20803c00])
    #expect(wire.words() == [0x20933c60,0x20833c00])
    #expect(pocketDAWText("Send test note",language:"de") == "Testnote senden")
    #expect(pocketDAWText("Send test note",language:"tr") == "Test notas\u{0131} g\u{00F6}nder")
    room.testNote()
    let released = ContinuousClock.now.advanced(by:.seconds(4))
    while wire.words().count < 4 && ContinuousClock.now < released { try await Task.sleep(for:.milliseconds(15)) }
    #expect(Array(wire.words().suffix(2)) == [0x20973c60,0x20873c00])
    room.mirror(.init(.init(.note,channel:0,number:65),value:109))
    room.stop()
    let silenced = ContinuousClock.now.advanced(by:.seconds(4))
    while wire.words().count < 6 && ContinuousClock.now < silenced { try await Task.sleep(for:.milliseconds(15)) }
    #expect(Array(wire.words().suffix(2)) == [0x2097416d,0x20874100])
    _ = try await studioBool(view,"document.querySelector('#mixer-close').click();true")
}

@MainActor private func studioBool(_ view: WKWebView, _ script: String) async throws -> Bool {
    try await withCheckedThrowingContinuation { continuation in
        view.evaluateJavaScript(script) { value, error in
            if let error { continuation.resume(throwing: error) }
            else { continuation.resume(returning: value as? Bool ?? false) }
        }
    }
}

@MainActor private func waitForStudio(_ view: WKWebView, _ condition: String) async throws {
    let deadline = ContinuousClock.now.advanced(by: .seconds(40))
    while ContinuousClock.now < deadline {
        if try await studioBool(view, condition) { return }
        try await Task.sleep(for: .milliseconds(90))
    }
    throw NSError(domain: "Tihulu.PackagedStudioFixture", code: 1, userInfo: [
        NSLocalizedDescriptionKey: "Timed out waiting for \(condition) at \(view.url?.absoluteString ?? "(unloaded)")"
    ])
}
#endif
