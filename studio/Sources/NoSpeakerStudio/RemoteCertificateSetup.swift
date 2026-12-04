#if os(macOS)
import AppKit
import CryptoKit
import NoSpeakerCore
import NoSpeakerMac
import SwiftUI

/// Explicit local provisioning. Trust and identity import stay in the device's own UI.
struct RemoteCertificateSetup: View {
    @Environment(\.dismiss) private var dismiss
    @State private var choices = [RemoteLANChoice]()
    @State private var choiceID: String?
    @State private var password = ""
    @State private var working = false
    @State private var errorMessage = ""
    @State private var files: URL?
    @State private var fingerprint = ""

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                Text("Camera certificates for your private LAN").font(.title2)
                if let files {
                    Text("1. On this Mac, open Camera-Root.cer and add it to your login keychain. In Keychain Access, open that root, expand Trust and set Secure Sockets Layer (SSL) to Always Trust. Then open Mac-Identity.p12 and enter the password you chose.")
                    Text("2. Send only Camera-Root.cer to your phone or tablet. Keep Mac-Identity.p12 on this Mac. Verify the root's SHA-256 fingerprint before trusting it.")
                    Text(fingerprint).font(.caption.monospaced()).textSelection(.enabled)
                    Text("iPhone / iPad: install the certificate profile in Settings, then enable this root in General → About → Certificate Trust Settings. Android: in security settings search for Install a certificate, choose CA certificate and select this root. Managed devices may require your administrator.")
                    Text("3. Return to Phone & Tablet Connection, load Keychain identities and choose Tihulu Webcam for this address. Run the Mac connection check, then start the private LAN listener and scan its HTTPS address on your device.")
                    Text("The server certificate lasts 89 days. Prepare a new pair if the Mac address changes. You can remove the root from your devices when you finish using it.").font(.caption)
                    Button("Show certificate files in Finder") {
                        NSWorkspace.shared.activateFileViewerSelecting([files.appendingPathComponent("Camera-Root.cer"), files.appendingPathComponent("Mac-Identity.p12")])
                    }
                } else {
                    Text("Choose the Mac address on the same network as your phone or tablet. After the connection check and LAN startup, the Mac will show the HTTPS address to open on your device.")
                    Picker("Mac address", selection: $choiceID) {
                        Text("Choose an interface").tag(String?.none)
                        ForEach(choices) { choice in
                            Text(choice.interface + " · " + choice.endpoint.host).tag(Optional(choice.id))
                        }
                    }.disabled(working)
                    Button("Refresh addresses", action: refresh).disabled(working)
                    if choices.isEmpty {
                        Text("Connect this Mac to a private network, then refresh addresses.").font(.caption)
                    }
                    SecureField("Create a password for this identity", text: $password)
                        .textFieldStyle(.roundedBorder).disabled(working)
                    Text("Choose 12–128 printable ASCII characters. You’ll enter this new password again when importing Mac-Identity.p12 on this Mac.").font(.caption)
                    Button(working ? "Preparing certificate files…" : "Create certificate files on this Mac", action: prepare)
                        .disabled(working || choiceID == nil || !validPassword)
                }
                if !errorMessage.isEmpty { Text(errorMessage).foregroundStyle(.red) }
                Button("Done") { dismiss() }.disabled(working)
            }.padding(20).frame(maxWidth: .infinity, alignment: .leading)
        }.frame(width: 480, height: 510)
        .interactiveDismissDisabled(working)
        .onAppear(perform: refresh)
    }

    private var validPassword: Bool {
        (12...128).contains(password.utf8.count) && password.utf8.allSatisfy { (32...126).contains($0) }
    }

    private func refresh() {
        choices = RemoteLANChoice.available()
        if !choices.contains(where: { $0.id == choiceID }) {
            choiceID = choices.count == 1 ? choices[0].id : nil
        }
    }

    private func prepare() {
        guard !working, validPassword,
              let endpoint = RemoteLANChoice.available().first(where: { $0.id == choiceID })?.endpoint,
              let script = Bundle.main.url(forResource: "prepare-webcam-lan", withExtension: "sh") else {
            errorMessage = "Refresh the network addresses and check that you are using the packaged Preview."
            return
        }
        working = true
        errorMessage = ""
        let passphrase = password
        Task { @MainActor in
            do {
                let result = try await Task.detached(priority: .userInitiated) {
                    try Self.createFiles(script: script, endpoint: endpoint, password: passphrase)
                }.value
                files = result.0
                fingerprint = result.1
                password = ""
            } catch { errorMessage = error.localizedDescription }
            working = false
        }
    }

    nonisolated private static func createFiles(script: URL, endpoint: RemoteEndpoint, password: String) throws -> (URL, String) {
        let manager = FileManager.default
        let support = try manager.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
        let directory = support.appendingPathComponent("Tihulu Instrument/Webcam LAN", isDirectory: true)
        try manager.createDirectory(at: directory, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        let files = directory.appendingPathComponent(endpoint.host + "-" + UUID().uuidString, isDirectory: true)
        let process = Process()
        process.executableURL = URL(fileURLWithPath: "/bin/sh")
        process.arguments = [script.path, endpoint.host, files.path]
        let input = Pipe()
        process.standardInput = input
        process.standardOutput = FileHandle.nullDevice
        process.standardError = FileHandle.nullDevice
        try process.run()
        try input.fileHandleForWriting.write(contentsOf: Data((password + "\n").utf8))
        try input.fileHandleForWriting.close()
        process.waitUntilExit()
        guard process.terminationStatus == 0 else {
            throw NSError(domain: "TihuluWebcamLAN", code: 1, userInfo: [NSLocalizedDescriptionKey: "Certificate creation failed. Check that this Mac has /usr/bin/openssl and space in Application Support."])
        }
        let root = try Data(contentsOf: files.appendingPathComponent("Camera-Root.cer"))
        return (files, SHA256.hash(data: root).map { String(format: "%02X", $0) }.joined(separator: ":"))
    }
}
#endif
