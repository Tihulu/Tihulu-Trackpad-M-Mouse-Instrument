#if os(macOS)
import SwiftUI
import Combine
import AppKit
import UniformTypeIdentifiers
import NoSpeakerCore
import NoSpeakerMac

/// User-selected, externally reviewed catalog. Structural validation is not
/// a signature, and no catalog or model is downloaded without explicit action.
struct VoiceMarketPanel: View {
    @Binding var busy: Bool
    let manualImportBusy: Bool
    let onInstalled: () -> Void
    @State private var catalog: VoiceMarketCatalog?
    @State private var catalogToken = UUID()
    @State private var loadingCatalog = false
    @State private var selection = ""
    @State private var status = ""
    @State private var approval: VoiceMarketManifest?
    @State private var confirming = false
    @State private var installTask: Task<Void, Never>?
    @StateObject private var transfer = MarketTransferPresentation()

    private var selected: VoiceMarketManifest? {
        catalog?.entries.first { $0.model.url.absoluteString == selection }
    }

    var body: some View {
        GroupBox("Voice Market · Optional Piper Models") {
            VStack(alignment: .leading, spacing: 10) {
                Text("Load a reviewed catalog JSON. This build has no bundled verified catalog. Catalog hashes and license summaries are supplied by its author; check the original model card before trusting them.")
                    .font(.caption).foregroundStyle(.secondary)
                Button("Load Reviewed Catalog…") { chooseCatalog() }
                    .disabled(busy || manualImportBusy || loadingCatalog)
                if loadingCatalog { ProgressView("Reading catalog…").controlSize(.small) }
                if let catalog {
                    Text("\(catalog.entries.count) model(s) in catalog").font(.caption)
                    if !catalog.entries.isEmpty {
                        Picker("Model", selection: $selection) {
                            ForEach(catalog.entries, id: \.model.url) { entry in
                                Text(entry.model.url.lastPathComponent).tag(entry.model.url.absoluteString)
                            }
                        }.disabled(busy || manualImportBusy || loadingCatalog)
                    }
                }
                if let entry = selected {
                    Text("Language: \(entry.language) · \(ByteCountFormatter.string(fromByteCount: Int64(entry.model.byteCount + entry.configuration.byteCount + entry.modelCard.byteCount), countStyle: .file))")
                        .font(.caption)
                    Text(entry.licenseSummary).font(.caption).textSelection(.enabled)
                    Link("Review pinned model card", destination: entry.modelCard.url)
                    Button("Review and Download…") {
                        approval = entry
                        confirming = true
                    }.disabled(busy || manualImportBusy || loadingCatalog)
                }
                if busy {
                    HStack {
                        if let update = transfer.value, update.phase != .installing {
                            VStack(alignment: .leading) {
                                ProgressView(value: Double(update.receivedBytes), total: Double(update.totalBytes))
                                Text("Downloading / verifying \(update.phase.rawValue) · \(update.receivedBytes * 100 / update.totalBytes)% of bytes")
                                    .font(.caption)
                            }
                        } else {
                            ProgressView(transfer.value?.phase == .installing ? "Installing verified files…" : "Connecting…")
                                .controlSize(.small)
                        }
                        Button("Cancel") { installTask?.cancel() }
                            .disabled(installTask == nil)
                    }
                }
                if !status.isEmpty { Text(status).font(.caption).foregroundStyle(.secondary) }
            }.padding(8).frame(maxWidth: .infinity, alignment: .leading)
        }
        .confirmationDialog("Download and install this optional model?", isPresented: $confirming, titleVisibility: .visible) {
            Button("I Reviewed the Source and License — Download") {
                if let entry = approval { startInstall(entry) }
                approval = nil
            }
            Button("Cancel", role: .cancel) { approval = nil }
        } message: {
            Text("This contacts Hugging Face and its permitted asset hosts, downloads the pinned model, configuration and card, verifies them, and installs locally. It does not install or run Piper. Only continue if you trust the catalog and have reviewed the individual model terms.")
        }
        .onDisappear {
            installTask?.cancel()
            catalogToken = UUID()
            loadingCatalog = false
        }
    }

    private func chooseCatalog() {
        let panel = NSOpenPanel()
        panel.canChooseFiles = true
        panel.canChooseDirectories = false
        panel.allowsMultipleSelection = false
        panel.allowedContentTypes = [.json]
        guard panel.runModal() == .OK, let url = panel.url else { return }
        let token = UUID()
        catalogToken = token
        loadingCatalog = true
        Task { @MainActor in
            defer { if catalogToken == token { loadingCatalog = false } }
            do {
                let parsed = try await Task.detached(priority: .utility) {
                    try VoiceMarketCatalogFile.load(url)
                }.value
                guard catalogToken == token else { return }
                catalog = parsed
                selection = parsed.entries.first?.model.url.absoluteString ?? ""
                status = "Catalog structure accepted. Model provenance and license still require your review."
            } catch {
                guard catalogToken == token else { return }
                status = "Catalog rejected; previous catalog unchanged: \(error)"
            }
        }
    }

    private func startInstall(_ entry: VoiceMarketManifest) {
        guard !busy, !manualImportBusy, !loadingCatalog, installTask == nil else { return }
        busy = true
        status = ""
        let token = transfer.begin()
        let presentation = transfer
        installTask = Task { @MainActor in
            defer { presentation.end(token); busy = false; installTask = nil }
            do {
                let id = try await VoiceMarketInstaller.shared.install(manifest: entry, approved: true, progress: { update in
                    await presentation.accept(update, token: token)
                })
                status = "Installed \(id). Refreshing local voices; select a voice explicitly to test it."
                onInstalled()
            } catch is CancellationError {
                status = "Download or installation cancelled."
            } catch {
                status = "Installation did not complete: \(error.localizedDescription)"
            }
        }
    }
}

@MainActor
private final class MarketTransferPresentation: ObservableObject {
    @Published private(set) var value: VoiceMarketDownloadProgress?
    private var token: UUID?

    func begin() -> UUID {
        let next = UUID()
        token = next
        value = nil
        return next
    }

    func accept(_ update: VoiceMarketDownloadProgress, token: UUID) {
        guard self.token == token else { return }
        value = update
    }

    func end(_ token: UUID) {
        guard self.token == token else { return }
        self.token = nil
        value = nil
    }
}
#endif
