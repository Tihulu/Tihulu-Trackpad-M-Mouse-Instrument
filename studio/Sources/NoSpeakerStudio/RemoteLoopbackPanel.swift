#if os(macOS)
import SwiftUI
import AppKit
import CoreImage.CIFilterBuiltins
import NoSpeakerCore
import NoSpeakerMac

struct RemoteLoopbackPanel: View {
    @EnvironmentObject private var studio: StudioController
    @AppStorage("macStudioLanguage") private var language = "en"
    let patch: InstrumentPatch
    @Binding var sendMIDI: Bool
    var syntheticSource: SensorSource? = nil
    @Binding var separatePlayerMIDI: Bool
    @Binding var source: SensorSource
    var pocketPreset: StudioInstrumentPreset? = nil
    @State private var identities: [RemoteTLSIdentityChoice] = []
    @State private var selected: UUID?
    @State private var showCertificateSetup = false
    @State private var message = ""
    @State private var invitation = ""
    @State private var invitationSource: SensorSource?
    @State private var shareMappingDetails = false
    @State private var shareMappingLabels = false
    @State private var invitationSharesLabels = false
    @State private var invitationSharesMapping = false
    @State private var lan = false
    @State private var lanChoices: [RemoteLANChoice] = []
    @State private var selectedLAN: String?
    @State private var confirmedLAN = false
    private var endpoint: RemoteEndpoint? {
        lan ? lanChoices.first(where: { $0.id == selectedLAN })?.endpoint : .loopback
    }
    @State private var clearTask: Task<Void, Never>?
    private var sources: [SensorSource] {
        [.phone,.tablet].filter { kind in patch.routes.contains { $0.source == kind } }
    }

    private var canSplitPlayers: Bool {
        sendMIDI && syntheticSource == nil && RemotePlayerMIDIPlan(patch: patch) != nil
    }

    private var startBlocker: String? {
        if separatePlayerMIDI && !canSplitPlayers {
            return "Separate inputs need MIDI output and distinct Phone and Tablet channels. Update the routes or turn off separate inputs."
        }
        guard !studio.groupGamepadsRunning else { return "Stop group MIDI before starting this listener." }
        guard sources.contains(source) else { return "Assign a phone or tablet input in the draft first." }
        let supported = syntheticSource.map { PhysicalPatchRuntime.supportsHybrid(patch, synthetic: $0, allowRemote: true) }
            ?? PhysicalPatchRuntime.supports(patch, allowRemote: true)
        guard supported else { return "Edit the draft to use input signals supported by the live listener." }
        if lan {
            guard studio.remoteLoopbackVerified else { return "Complete the Mac connection check first." }
            guard endpoint != nil else { return "Refresh local addresses and choose the Mac address on the device’s private network." }
            guard confirmedLAN else { return "Confirm the private network and matching certificate trust." }
        }
        guard selected != nil else { return "Load Keychain identities and choose a trusted TLS identity for this address." }
        return nil
    }

    private var connectionStatus: String {
        guard studio.patchRunning else {
            if lan { return "Set up the private network listener" }
            return studio.remoteLoopbackVerified ? "Mac connection check passed" : "Check the connection on this Mac"
        }
        guard let active = studio.patchRemoteEndpoint else { return "This instrument is running without a phone or tablet listener." }
        if active.isLoopback { return "Connection test on this Mac" }
        guard studio.patchRemoteReady && studio.patchRemotePageReady else { return "Starting the private network listener…" }
        let peers = studio.patchRemotePeers.count
        if peers == 0 { return "Ready to connect a phone or tablet" }
        return peers == 1 ? "1 browser paired" : "\(peers) browsers paired"
    }

    var body: some View {
        GroupBox("Phone & Tablet Connection") {
            VStack(alignment: .leading, spacing: 7) {
                Text(connectionStatus).font(.headline)
                Text("Use the camera or touch controls on your phone or tablet. Keep both devices on the same private network and Tihulu Instrument open on the Mac.")
                    .font(.caption)
                if sources.count == 1, let player = sources.first {
                    Text("Player mapping: " + player.rawValue.capitalized + ". Either a phone or a tablet can use this invitation.").font(.caption)
                } else {
                    Picker("Player for this invitation", selection: $source) {
                        ForEach(sources, id: \.self) { Text($0.rawValue.capitalized).tag($0) }
                    }.disabled(studio.patchRemoteProbeRunning)
                }
                if !studio.patchRunning {
                    let blocker = startBlocker
                    Toggle("Send paired controls to the DAW", isOn: $sendMIDI)
                    if (sources.count == 2 && sendMIDI) || separatePlayerMIDI {
                        Toggle("Separate DAW MIDI inputs for these players", isOn: $separatePlayerMIDI)
                            .disabled(!canSplitPlayers && !separatePlayerMIDI)
                        if !canSplitPlayers {
                            Text("Use only Phone and Tablet mappings with distinct MIDI channels for separate DAW inputs.")
                                .font(.caption)
                        } else if separatePlayerMIDI {
                            Text("Choose TIHULU Jam Phone and TIHULU Jam Tablet on two instrument tracks.")
                                .font(.caption)
                        }
                    }
                    Toggle("Connect over a private LAN", isOn: $lan)
                        .disabled(!studio.remoteLoopbackVerified)
                    if !studio.remoteLoopbackVerified {
                        Text("Start the Mac-only listener, then run its TLS and pairing check. A successful check unlocks the private LAN listener.").font(.caption)
                    } else if !lan {
                        Text("Enable the private LAN to pair a phone or tablet. Leave it off to repeat the Mac-only check.").font(.caption)
                    }
                    if lan {
                        HStack {
                            Button("Refresh local addresses") {
                                refreshAddresses()
                            }
                            Picker("Bind address", selection: $selectedLAN) {
                                Text("Choose interface").tag(String?.none)
                                ForEach(lanChoices) { choice in
                                    Text(choice.interface + " · " + choice.endpoint.host).tag(Optional(choice.id))
                                }
                            }.onChange(of: selectedLAN) { _ in confirmedLAN = false }
                        }
                        Toggle("I trust this network and the phone trusts the matching TLS certificate", isOn: $confirmedLAN)
                        Text("Do not forward ports or ignore certificate warnings. Phone trust must be provisioned separately. Only the selected private IPv4 address is bound.").font(.caption)
                    }
                    Button("Prepare camera certificates…") { showCertificateSetup = true }
                    Text("First time on this network? Create the Mac identity and public certificate here, or load an existing trusted identity.").font(.caption)
                    HStack {
                        Button("Load Keychain identities") {
                            do {
                                identities = try RemoteTLSIdentityChoice.available()
                                selected = nil
                                message = identities.isEmpty ? "No TLS identity was found. Choose Prepare camera certificates, follow the import steps, then load identities again." : "Select a dedicated local TLS identity that matches this address."
                            } catch { message = error.localizedDescription }
                        }
                        Picker("TLS identity", selection: $selected) {
                            Text("Choose identity").tag(UUID?.none)
                            ForEach(identities) { choice in Text(choice.name).tag(Optional(choice.id)) }
                        }
                    }
                    Button(lan ? "Start private LAN listener" : "Start Mac-only listener") {
                        guard let choice = identities.first(where: { $0.id == selected }), let endpoint else { return }
                        if lan && (!studio.remoteLoopbackVerified || !confirmedLAN || !RemoteLANChoice.available().contains(where: { $0.id == selectedLAN && $0.endpoint == endpoint })) {
                            message = "Select and confirm a current private LAN address."; return
                        }
                        do {
                            let transport = try choice.makeLoopbackTransport(endpoint: endpoint)
                            let page = try choice.makeLoopbackPageServer(endpoint: endpoint,
                                                                         pocketInvitationQR: pocketPreset != nil)
                            studio.startInstrumentPatch(sendMIDI: sendMIDI, physical: true, remoteTransport: transport,
                                                        remotePage: page, remoteDraft: patch, synthetic: syntheticSource,
                                                        separateRemoteMIDI: separatePlayerMIDI,
                                                        nativePreset: pocketPreset.map { .init(preset:$0, patch:patch, root:60, channel:0) })
                            message = studio.patchRunning ? "" : studio.patchStatus
                        } catch { message = error.localizedDescription }
                    }.disabled(blocker != nil)
                    if let blocker {
                        Text(blocker).font(.caption).foregroundStyle(.secondary)
                    }
                    Text("The listener uses this draft for the current session. Choose Save changes in the instrument editor to keep it.")
                        .font(.caption).foregroundStyle(.secondary)
                    Text(sendMIDI ? "MIDI ON: if XY is mapped, diagnostic touch may sound notes. Use a separate DAW instrument." :
                         "MIDI OFF: mapped diagnostic touch commands appear in the monitor without sending to DAW. Non-XY sources use an idle heartbeat.")
                        .font(.caption)
                } else {
                    if studio.patchRemoteEndpoint != nil {
                        if !studio.patchMIDIEnabled {
                            Text("Monitor only. To hear the paired controls in your DAW, stop this session, turn on Send paired controls to the DAW, then restart and pair again.")
                                .font(.caption)
                        } else if studio.remotePlayerMIDIPlan != nil {
                            Text("Arm two instrument tracks. Choose TIHULU Jam Phone on one and TIHULU Jam Tablet on the other.")
                                .font(.caption)
                        } else {
                            Text("Arm a software instrument track receiving TIHULU Instrument Builder on the mapped MIDI channel.")
                                .font(.caption)
                        }
                    }
                    if studio.patchRemoteEndpoint?.isLoopback == true {
                        Button("Run TLS + source diagnostic") {
                            clearInvitation()
                            studio.runBuilderRemoteProbe(source: source)
                        }.disabled(!studio.patchRemoteReady || studio.patchRemoteProbeRunning || !sources.contains(source))
                        Text(studio.patchRemoteProbeStatus).font(.caption)
                        if studio.remoteLoopbackVerified {
                            Button("Stop diagnostic instrument and set up LAN") {
                                clearInvitation()
                                studio.stopInstrumentPatch()
                                lan = true
                                confirmedLAN = false
                                message = ""
                            }.disabled(studio.patchRemoteProbeRunning)
                        }
                        Text("Start the private LAN listener to display the QR code for your phone or tablet.").font(.caption)
                    }
                    if let endpoint = studio.patchRemoteEndpoint {
                        if endpoint.isLoopback {
                            DisclosureGroup("Manual browser test on this Mac") {
                                browserPairing(for: endpoint)
                            }
                        } else {
                            browserPairing(for: endpoint)
                        }
                    }
                    if studio.patchRemoteEndpoint?.isLoopback == false && !studio.patchRemotePeers.isEmpty {
                        Text("On the paired browser, open Play and enable a mapped control. Check its events in the Mac monitor before testing motion or sound.").font(.caption)
                    }
                    ForEach(Array(studio.patchRemotePeers).sorted(by: { $0.uuidString < $1.uuidString }), id: \.self) { id in
                        HStack {
                            Text("Peer " + String(id.uuidString.prefix(8))).font(.caption.monospacedDigit())
                            Button("Disconnect") { studio.revokeBuilderRemote(id) }
                        }
                    }
                }
                if !message.isEmpty { Text(message).font(.caption).foregroundStyle(.secondary) }
            }.padding(6)
        }.sheet(isPresented: $showCertificateSetup) { RemoteCertificateSetup() }
        .onDisappear {
            clearInvitation()
            separatePlayerMIDI = false
        }
        .onChange(of: lan) { enabled in
            confirmedLAN = false
            message = ""
            if enabled { refreshAddresses() }
        }
        .onChange(of: studio.patchRunning) { running in if !running { clearInvitation() } }
        .onChange(of: studio.patchRemotePeers) { _ in if !invitation.isEmpty { clearInvitation() } }
        .onChange(of: source) { _ in clearInvitation() }
        .onChange(of: shareMappingDetails) { enabled in if !enabled { shareMappingLabels = false } }
        .onAppear {
            if !sources.contains(source), let first = sources.first { source = first }
        }.onChange(of: sources) { available in
            if !available.contains(source), let first = available.first { source = first }
        }
    }

    private func pocketText(_ text: String) -> String {
        pocketDAWText(text, language: language)
    }

    private func browserPairing(for endpoint: RemoteEndpoint) -> some View {
        let pocketQR = pocketPreset != nil && !endpoint.isLoopback
        return VStack(alignment: .leading, spacing: 7) {
            Text(studio.patchRemotePageReady ? "HTTPS controller ready" : "HTTPS controller not ready").font(.caption)
            if studio.patchRemotePageReady && !pocketQR {
                Text(endpoint.isLoopback ? "Test address for this Mac" : "Scan or open this address on the phone or tablet")
                    .font(.subheadline.bold())
                Text(endpoint.pageURL).font(.caption.monospacedDigit()).textSelection(.enabled)
                if !endpoint.isLoopback {
                    RemoteAddressCode(address: endpoint.pageURL)
                    Text("Open the full HTTPS address on your device, including its port. To play through the Mac, create an invitation below and enter it on the device.").font(.caption)
                }
                Button("Copy web address (no secret)") {
                    NSPasteboard.general.clearContents()
                    NSPasteboard.general.setString(endpoint.pageURL, forType: .string)
                }
                Button(endpoint.isLoopback ? "Open test page on this Mac" : "Test this address on this Mac") {
                    if let url = URL(string: endpoint.pageURL) { NSWorkspace.shared.open(url) }
                }
            }
            DisclosureGroup(shareMappingDetails ? "Invitation shares mapping details" : "Optional mapping details") {
                Toggle("Share MIDI destination details with this invitation", isOn: $shareMappingDetails)
                    .disabled(!invitation.isEmpty || !studio.patchRemoteReady || !studio.patchRemotePageReady || studio.patchRemoteProbeRunning || !sources.contains(source))
                Toggle("Also share custom control labels", isOn: $shareMappingLabels)
                    .disabled(!shareMappingDetails || !invitation.isEmpty)
                Text("Custom labels can contain user-entered text. Only share with a trusted paired device.").font(.caption)
                Text("Off by default. If enabled, the paired device can read its mapped MIDI channels, notes and controls. Other device mappings and patch names are not shared. Disconnect the peer to withdraw access; already disclosed information cannot be recalled.")
                    .font(.caption).foregroundStyle(.secondary)
            }
            Button(pocketQR ? pocketText("Show phone pairing QR") : "Create one-time browser invitation") {
                let consent = shareMappingDetails
                let labels = consent && shareMappingLabels
                clearInvitation()
                do {
                    invitation = try studio.issueBuilderRemoteInvitation(source: source, mappingDetails: consent, mappingLabels: labels)
                        .map { String(format: "%02x", $0) }.joined()
                    invitationSource = source
                    invitationSharesMapping = consent
                    invitationSharesLabels = labels
                    clearTask = Task {
                        do { try await Task.sleep(for: .seconds(60)) } catch { return }
                        clearInvitation()
                    }
                } catch { message = "Could not create invitation." }
            }.disabled(!studio.patchRemoteReady || !studio.patchRemotePageReady || studio.patchRemoteProbeRunning || !sources.contains(source))
            if !invitation.isEmpty && invitationSource == source {
                Text(invitationSharesMapping ? "This invitation shares MIDI destination details." : "This invitation keeps MIDI destination details hidden.")
                    .font(.caption)
                Text(invitationSharesLabels ? "Custom labels shared." : "Custom labels hidden.").font(.caption)
                if pocketQR {
                    Text(pocketText("Scan with the phone camera and open the link within 60 seconds. This private QR works once."))
                        .font(.callout)
                    RemoteAddressCode(address: endpoint.pageURL + "#pocket=" + invitation, isInvitation: true)
                        .id(invitation)
                        .privacySensitive()
                    DisclosureGroup(pocketText("Pair manually")) {
                        VStack(alignment: .leading, spacing: 7) {
                            RemoteAddressCode(address: endpoint.pageURL)
                            Text(endpoint.pageURL).font(.caption.monospacedDigit()).textSelection(.enabled)
                            Button(pocketText("Copy address only")) {
                                NSPasteboard.general.clearContents()
                                NSPasteboard.general.setString(endpoint.pageURL, forType: .string)
                            }
                            Button(pocketText("Test this address on this Mac")) {
                                if let url = URL(string: endpoint.pageURL) { NSWorkspace.shared.open(url) }
                            }
                            Text(pocketText("Open this address and enter the one-time invitation on the phone."))
                                .font(.caption)
                            Text(invitation).font(.system(.caption, design: .monospaced))
                                .textSelection(.enabled).privacySensitive()
                        }
                    }
                } else {
                    Text(invitation).font(.system(.caption, design: .monospaced)).textSelection(.enabled)
                    Text("Enter into the controller page within 60 seconds. Treat this invitation as a password.")
                        .font(.caption).foregroundStyle(.secondary)
                }
                Button(pocketQR ? pocketText("Cancel invitation") : "Cancel invitation") { clearInvitation() }
            }
        }
    }

    private func refreshAddresses() {
        lanChoices = RemoteLANChoice.available()
        if !lanChoices.contains(where: { $0.id == selectedLAN }) {
            selectedLAN = lanChoices.count == 1 ? lanChoices[0].id : nil
        }
        confirmedLAN = false
    }

    private func clearInvitation() {
        if !invitation.isEmpty && !studio.patchRemoteProbeRunning { studio.cancelBuilderRemoteInvitation() }
        clearTask?.cancel(); clearTask = nil
        invitation = ""
        invitationSource = nil
        shareMappingDetails = false
        shareMappingLabels = false
        invitationSharesMapping = false
        invitationSharesLabels = false
    }
}

private struct RemoteAddressCode: View {
    let address: String
    var isInvitation = false
    @State private var image: NSImage?

    var body: some View {
        Group {
            if let image {
                Image(nsImage: image).interpolation(.none).resizable()
                    .frame(width: isInvitation ? 200 : 160, height: isInvitation ? 200 : 160)
                    .padding(isInvitation ? 20 : 0).background(Color.white)
                    .accessibilityLabel(isInvitation ? "One-time Pocket pairing QR code" : "QR code for controller page address")
            } else {
                Color.clear.frame(width: 0, height: 0).accessibilityHidden(true)
            }
        }
        .task(id: address) {
            let filter = CIFilter.qrCodeGenerator()
            filter.message = Data(address.utf8)
            guard let output = filter.outputImage else { image = nil; return }
            let scaled = output.transformed(by: CGAffineTransform(scaleX: 8, y: 8))
            guard let cg = CIContext().createCGImage(scaled, from: scaled.extent) else { image = nil; return }
            image = NSImage(cgImage: cg, size: scaled.extent.size)
        }
    }
}
#endif
