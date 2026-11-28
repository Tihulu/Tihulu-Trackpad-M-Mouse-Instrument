#if os(macOS)
import Foundation
import Darwin
import AVFoundation
import NoSpeakerCore

public enum VoiceHapticError: LocalizedError {
    case voiceRenderFailed
    case audioReadFailed
    case speechTimedOut
    case piperNotInstalled
    case piperModelMissing
    case piperTimedOut
    case piperTextTooLong
    case piperModelExists

    public var errorDescription: String? {
        switch self {
        case .voiceRenderFailed: return "macOS could not render the selected voice."
        case .audioReadFailed: return "The rendered speech audio could not be read."
        case .speechTimedOut: return "Apple Speech could not finish rendering this voice. Try a different installed voice."
        case .piperNotInstalled: return "Local Piper speech engine not found. Install Piper from its official release or Python environment, then reopen the app."
        case .piperModelMissing: return "The selected Piper model pair is missing or invalid. Choose a trusted .onnx with its matching .onnx.json."
        case .piperTimedOut: return "Piper did not finish in 90 seconds. Check its installation and try a shorter phrase."
        case .piperTextTooLong: return "Voice rendering supports up to 16 KiB of text per render. Split longer text into shorter phrases."
        case .piperModelExists: return "A file with this model name already exists. Existing files were not replaced."
        }
    }
}

public struct VoiceLanguage: Hashable, CaseIterable, Identifiable, Sendable {
    public let localePrefix: String
    private init(code: String) { localePrefix = code }
    public init?(locale: String) {
        guard let code = VoiceLanguageCode.primary(locale) else { return nil }
        self.init(code: code)
    }

    public static let english = Self(code: "en")
    public static let turkish = Self(code: "tr")
    public static let german = Self(code: "de")
    public static let allCases: [Self] = [.english, .turkish, .german]

    public var id: String { localePrefix }
    public var rawValue: String {
        Locale(identifier: "en").localizedString(forLanguageCode: localePrefix) ?? localePrefix
    }

    public static func available(in voices: [VoiceOption]) -> [Self] {
        Array(Set(allCases + voices.compactMap { Self(locale: $0.language) })).sorted {
            if $0.rawValue == $1.rawValue { return $0.id < $1.id }
            return $0.rawValue < $1.rawValue
        }
    }
}

public enum VoiceBackend: String, Sendable {
    case say
    case avSpeech
    case piper
}

public struct VoiceOption: Identifiable, Equatable, Sendable {
    public var id: String
    public var title: String
    public var language: String
    public var backend: VoiceBackend

    public init(id: String, title: String, language: String, backend: VoiceBackend) {
        self.id = id
        self.title = title
        self.language = language
        self.backend = backend
    }
}

/// AVFoundation may expose higher-quality installed voices (including
/// enhanced/premium variants) that /usr/bin/say does not list. No voices
/// are invented or downloaded by this app.
private final class VoicePCMCollector: @unchecked Sendable {
    private let lock = NSLock()
    let finished = DispatchSemaphore(value: 0)
    private var values: [Float] = []
    private var inputRate: Double = 16_000
    private var invalid = false

    func append(_ buffer: AVAudioBuffer) {
        guard let pcm = buffer as? AVAudioPCMBuffer else { return }
        guard pcm.frameLength > 0 else {
            finished.signal()
            return
        }
        let n = Int(pcm.frameLength)
        let rate = pcm.format.sampleRate
        guard rate.isFinite, (8000...96000).contains(rate), n <= Int(rate)*240 else {
            lock.lock(); invalid = true; lock.unlock()
            finished.signal()
            return
        }
        var samples: [Float] = []
        if let channels = pcm.floatChannelData {
            samples = Array(UnsafeBufferPointer(start: channels[0], count: n))
        } else if let channels = pcm.int16ChannelData {
            samples = (0..<n).map { Float(channels[0][$0]) / 32_768 }
        } else if let channels = pcm.int32ChannelData {
            samples = (0..<n).map { Float(channels[0][$0]) / 2_147_483_648 }
        }
        guard !samples.isEmpty else { return }
        lock.lock()
        guard !invalid, values.count <= Int(rate)*240-samples.count,
              values.isEmpty || abs(inputRate-rate) < 1 else {
            invalid = true
            lock.unlock()
            finished.signal()
            return
        }
        inputRate = rate
        values.append(contentsOf:samples)
        lock.unlock()
    }

    func samples16kHz(cancellation:VoiceRenderCancellation) throws -> [Float] {
        try cancellation.check()
        lock.lock()
        let input = values
        let rate = inputRate
        let valid = !invalid
        lock.unlock()
        guard valid, rate > 0, rate.isFinite, !input.isEmpty else { return [] }
        if abs(rate - 16_000) < 1 { return input }
        let newCount = Int(Double(input.count) * 16_000 / rate)
        guard newCount > 0 else { return [] }
        let step = rate / 16_000
        var output = [Float]()
        output.reserveCapacity(newCount)
        for i in 0..<newCount {
            if i % 4096 == 0 { try cancellation.check() }
            let pos = Double(i) * step
            let lo = min(input.count - 1, Int(pos))
            let hi = min(input.count - 1, lo + 1)
            let fract = Float(pos - Double(lo))
            output.append(input[lo] * (1 - fract) + input[hi] * fract)
        }
        return output
    }
}

public enum VoiceHapticService {
    /// Models are user-supplied and stay local. Do not download, redistribute,
    /// or presume commercial rights to any third-party voice automatically.
    public static func piperVoiceLibraryDirectory() -> URL {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        return base.appendingPathComponent("Tihulu Trackpad & M. Mouse Instrument", isDirectory: true)
            .appendingPathComponent("Voices", isDirectory: true)
    }

    public static func piperVoiceDirectory() -> URL {
        piperVoiceLibraryDirectory().appendingPathComponent("tr_TR", isDirectory: true)
    }

    private static let piperExecutablePreference = "Tihulu.PiperExecutablePath"

    /// Explicit user choice only. Discovery never launches the executable.
    @discardableResult
    public static func selectPiperExecutable(_ url: URL) -> Bool {
        guard url.isFileURL, PiperExecutableDiscovery.executable(at: url.path) != nil else { return false }
        UserDefaults.standard.set(url.path, forKey: piperExecutablePreference)
        return true
    }

    public static func resetPiperExecutableSelection() {
        UserDefaults.standard.removeObject(forKey: piperExecutablePreference)
    }

    private static func localPiperExecutable() -> URL? {
        PiperExecutableDiscovery.resolve(
            selectedPath: UserDefaults.standard.string(forKey: piperExecutablePreference),
            environmentPath: ProcessInfo.processInfo.environment["TIHULU_PIPER_BINARY"],
            defaultPaths: [
                "/opt/homebrew/bin/piper",
                "/opt/homebrew/opt/piper/bin/piper",
                "/usr/local/bin/piper",
                "/usr/local/opt/piper/bin/piper",
                FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent(".local/bin/piper").path
            ])
    }

    public static func piperIsInstalled() -> Bool { localPiperExecutable() != nil }

    private static func localPiperVoices() -> [VoiceOption] {
        PiperVoiceLocation.discover(in: piperVoiceLibraryDirectory()).map { entry in
            VoiceOption(id: entry.identifier,
                        title: entry.filename + " · " + entry.locale + " · Piper (local)",
                        language: entry.locale, backend: .piper)
        }
    }

    public static func piperModelCount() -> Int { localPiperVoices().count }

    /// Explicit import only. Never execute or download a model during import.
    public static func importPiperModel(_ model: URL, allowLegacyTurkishName: Bool = true) throws {
        guard LocalVoiceModel.validPair(model) else { throw VoiceHapticError.piperModelMissing }
        let fm = FileManager.default
        guard let locale = PiperVoiceLocation.declaredLocale(filename: model.lastPathComponent) ?? (allowLegacyTurkishName ? "tr_TR" : nil),
              let entry = PiperVoiceLocation(locale: locale, filename: model.lastPathComponent) else {
            throw VoiceHapticError.piperModelMissing
        }
        let root = piperVoiceLibraryDirectory()
        try fm.createDirectory(at: root, withIntermediateDirectories: true)
        guard PiperVoiceLocation.isDirectoryWithoutSymlink(root) else { throw VoiceHapticError.piperModelMissing }
        let directory = entry.directory(in: root)
        if !fm.fileExists(atPath: directory.path) {
            try fm.createDirectory(at: directory, withIntermediateDirectories: false)
        }
        guard PiperVoiceLocation.isDirectoryWithoutSymlink(directory) else { throw VoiceHapticError.piperModelMissing }
        let dest = entry.model(in: root)
        let config = URL(fileURLWithPath:model.path+".json")
        let destConfig = URL(fileURLWithPath:dest.path+".json")
        guard !fm.fileExists(atPath:dest.path), !fm.fileExists(atPath:destConfig.path) else {
            throw VoiceHapticError.piperModelExists
        }
        let staging = directory.appendingPathComponent(".import-"+UUID().uuidString,isDirectory:true)
        try fm.createDirectory(at:staging,withIntermediateDirectories:false)
        defer { try? fm.removeItem(at:staging) }
        let stagedModel = staging.appendingPathComponent(model.lastPathComponent)
        let stagedConfig = URL(fileURLWithPath:stagedModel.path+".json")
        try fm.copyItem(at:config,to:stagedConfig)
        try fm.copyItem(at:model,to:stagedModel)
        guard LocalVoiceModel.validPair(stagedModel) else { throw VoiceHapticError.piperModelMissing }
        // Publish the complete model last. FileManager.moveItem refuses
        // existing destinations; never overwrite a preexisting voice.
        try fm.moveItem(at:stagedConfig,to:destConfig)
        do { try fm.moveItem(at:stagedModel,to:dest) }
        catch {
            try? fm.removeItem(at:destConfig)
            throw error
        }
    }

    private static func renderLocalPiper(text: String, identifier: String, cancellation: VoiceRenderCancellation) throws -> [ScheduledHapticEvent] {
        let root = piperVoiceLibraryDirectory()
        guard let entry = PiperVoiceLocation(identifier: identifier), entry.isAvailable(in: root) else {
            throw VoiceHapticError.piperModelMissing
        }
        let modelURL = entry.model(in: root)
        guard let executable = localPiperExecutable() else {
            throw VoiceHapticError.piperNotInstalled
        }
        guard text.utf8.count <= 16*1024 else { throw VoiceHapticError.piperTextTooLong }
        let temporary = FileManager.default.temporaryDirectory
            .appendingPathComponent("tihulu-voice-" + UUID().uuidString,isDirectory:true)
        try FileManager.default.createDirectory(at:temporary,withIntermediateDirectories:false,
            attributes:[.posixPermissions:0o700])
        defer { try? FileManager.default.removeItem(at:temporary) }
        let output = temporary.appendingPathComponent("voice.wav")
        let inputURL = temporary.appendingPathComponent("input.txt")
        try Data((text+"\n").utf8).write(to:inputURL)
        let input = try FileHandle(forReadingFrom:inputURL)
        defer { try? input.close() }

        let process = Process()
        process.executableURL = executable
        // Short flags are supported by the legacy and current Piper CLI.
        process.arguments = ["-m", modelURL.path, "-f", output.path]
        process.standardInput = input
        process.standardOutput = FileHandle.nullDevice
        process.standardError = FileHandle.nullDevice
        try VoiceProcessRunner.run(process,cancellation:cancellation)
        guard process.terminationStatus == 0,
              FileManager.default.fileExists(atPath: output.path) else {
            throw VoiceHapticError.voiceRenderFailed
        }

        let audioFile = try AVAudioFile(forReading: output)
        guard audioFile.length > 0, audioFile.length < 22_050 * 240,
              let buffer = AVAudioPCMBuffer(
                  pcmFormat: audioFile.processingFormat,
                  frameCapacity: AVAudioFrameCount(audioFile.length)
              ) else { throw VoiceHapticError.audioReadFailed }
        try audioFile.read(into: buffer)
        let collector = VoicePCMCollector()
        collector.append(buffer)
        let samples = try collector.samples16kHz(cancellation:cancellation)
        guard !samples.isEmpty else { throw VoiceHapticError.audioReadFailed }
        try cancellation.check()
        let frames = try HapticVoiceAnalyzer.analyze(samples,cancellation:cancellation)
        try cancellation.check()
        return HapticVoiceAnalyzer.hapticEvents(frames:frames)
    }

    private static func installedVoiceRecords() -> [(name: String, locale: String)] {
        let process = Process()
        // File-backed stdout avoids pipe backpressure during bounded waits.
        let directory = FileManager.default.temporaryDirectory
            .appendingPathComponent("tihulu-voice-list-"+UUID().uuidString,isDirectory:true)
        let fm = FileManager.default
        do {
            try fm.createDirectory(at:directory,withIntermediateDirectories:false,attributes:[.posixPermissions:0o700])
        } catch { return [] }
        defer { try? fm.removeItem(at:directory) }
        let output = directory.appendingPathComponent("voices.txt")
        guard fm.createFile(atPath:output.path,contents:nil),
              let handle = try? FileHandle(forWritingTo:output) else { return [] }
        defer { try? handle.close() }
        process.executableURL = URL(fileURLWithPath:"/usr/bin/say")
        process.arguments = ["-v","?"]
        process.standardOutput = handle
        process.standardError = FileHandle.nullDevice
        do { try VoiceProcessRunner.run(process,cancellation:.init(),timeout:10) }
        catch { return [] }
        guard process.terminationStatus == 0,
              let size = (try? fm.attributesOfItem(atPath:output.path))?[.size] as? NSNumber,
              size.int64Value <= 1024*1024,
              let data = try? Data(contentsOf:output) else { return [] }
        let text = String(data:data,encoding:.utf8) ?? ""

        return text.split(separator: "\n").compactMap { rawLine in
            let spokenPart = rawLine.split(separator: "#", maxSplits: 1, omittingEmptySubsequences: false).first ?? rawLine
            let fields = spokenPart.split(whereSeparator: { $0 == " " || $0 == "\t" })
            guard fields.count >= 2 else { return nil }
            let locale = String(fields.last!)
            let name = fields.dropLast().joined(separator: " ")
            guard !name.isEmpty else { return nil }
            return (name, locale)
        }
    }

    public static func installedVoices() -> [String] {
        Array(Set(installedVoiceRecords().map(\.name))).sorted()
    }

    public static func installedVoices(language: VoiceLanguage) -> [String] {
        return Array(Set(
            installedVoiceRecords()
                .filter { VoiceLanguageCode.matches($0.locale, language: language.localePrefix) }
                .map(\.name)
        )).sorted()
    }

    public static func voiceOptions(language: VoiceLanguage) -> [VoiceOption] {
        allVoiceOptions().filter { VoiceLanguageCode.matches($0.language, language: language.localePrefix) }
    }

    /// One discovery snapshot for both the language and the voice picker.
    public static func allVoiceOptions() -> [VoiceOption] {
        let say = installedVoiceRecords().filter { VoiceLanguageCode.primary($0.locale) != nil }
        var options: [VoiceOption] = say.map {
            VoiceOption(id: "say:" + $0.name,
                        title: (VoiceLanguageCode.matches($0.locale, language: "tr") && $0.name.lowercased() == "yelda" ? "Tihulu" : $0.name) + " · macOS say",
                        language: $0.locale, backend: .say)
        }
        for av in AVSpeechSynthesisVoice.speechVoices() where VoiceLanguageCode.primary(av.language) != nil {
            let qualityLabel: String
            switch av.quality {
            case .premium: qualityLabel = " · Premium"
            case .enhanced: qualityLabel = " · Enhanced"
            default: qualityLabel = ""
            }
            // Distinct backends remain selectable even for the same voice name.
            options.append(VoiceOption(
                id: "av:" + av.identifier,
                title: (VoiceLanguageCode.matches(av.language, language: "tr") && av.name.lowercased() == "yelda" ? "Tihulu" : av.name) + qualityLabel + " · Apple Speech",
                language: av.language, backend: .avSpeech
            ))
        }
        if piperIsInstalled() { options.append(contentsOf: localPiperVoices()) }
        var seen = Set<String>()
        return options.filter { seen.insert((VoiceLanguageCode.primary($0.language) ?? "") + "|" + $0.id).inserted }
            .sorted {
                if $0.title == $1.title { return ($0.language + $0.id) < ($1.language + $1.id) }
                return $0.title.localizedStandardCompare($1.title) == .orderedAscending
            }
    }

    private static func renderAVSpeech(text: String, identifier: String, cancellation: VoiceRenderCancellation) throws -> [ScheduledHapticEvent] {
        guard let voice = AVSpeechSynthesisVoice(identifier: identifier) else {
            throw VoiceHapticError.voiceRenderFailed
        }
        let utterance = AVSpeechUtterance(string: text)
        utterance.voice = voice
        let collector = VoicePCMCollector()
        let synthesizer = AVSpeechSynthesizer()
        synthesizer.write(utterance) { buffer in collector.append(buffer) }
        let deadline = ProcessInfo.processInfo.systemUptime+90
        while collector.finished.wait(timeout:.now()+0.05) != .success {
            if cancellation.isCancelled || ProcessInfo.processInfo.systemUptime >= deadline {
                synthesizer.stopSpeaking(at:.immediate)
                try cancellation.check()
                throw VoiceHapticError.speechTimedOut
            }
        }
        try cancellation.check()
        let samples = try collector.samples16kHz(cancellation:cancellation)
        guard !samples.isEmpty else {
            synthesizer.stopSpeaking(at:.immediate)
            throw VoiceHapticError.audioReadFailed
        }
        try cancellation.check()
        let frames = try HapticVoiceAnalyzer.analyze(samples,cancellation:cancellation)
        try cancellation.check()
        return HapticVoiceAnalyzer.hapticEvents(frames:frames)
    }

    public static func render(text: String, voice: String? = nil,
                              cancellation:VoiceRenderCancellation = VoiceRenderCancellation()) throws -> [ScheduledHapticEvent] {
        try cancellation.check()
        guard text.utf8.count <= 16*1024 else { throw VoiceHapticError.piperTextTooLong }
        if let voice, voice.hasPrefix("piper:") {
            return try renderLocalPiper(text:text,identifier:voice,cancellation:cancellation)
        }
        if let voice, voice.hasPrefix("av:") {
            return try renderAVSpeech(text:text,identifier:String(voice.dropFirst(3)),cancellation:cancellation)
        }
        let sayVoice: String? = voice?.hasPrefix("say:") == true
            ? String(voice!.dropFirst(4)) : voice
        let directory = FileManager.default.temporaryDirectory
            .appendingPathComponent("tihulu-say-"+UUID().uuidString,isDirectory:true)
        try FileManager.default.createDirectory(at:directory,withIntermediateDirectories:false,
            attributes:[.posixPermissions:0o700])
        defer { try? FileManager.default.removeItem(at:directory) }
        let url = directory.appendingPathComponent("voice.wav")
        let textFile = directory.appendingPathComponent("input.txt")
        try Data(text.utf8).write(to:textFile)

        let process = Process()
        process.executableURL = URL(fileURLWithPath: "/usr/bin/say")
        process.arguments = ["-o", url.path, "--file-format=WAVE", "--data-format=LEF32@16000"]
            + (sayVoice.map { ["-v", $0] } ?? []) + ["-f",textFile.path]
        process.standardOutput = FileHandle.nullDevice
        process.standardError = FileHandle.nullDevice
        try VoiceProcessRunner.run(process,cancellation:cancellation)
        guard process.terminationStatus == 0 else { throw VoiceHapticError.voiceRenderFailed }

        let file = try AVAudioFile(forReading: url)
        guard file.length > 0, file.length <= 16_000*240,
              let buffer = AVAudioPCMBuffer(
            pcmFormat: file.processingFormat,
            frameCapacity: AVAudioFrameCount(file.length)
        ) else { throw VoiceHapticError.audioReadFailed }
        try file.read(into: buffer)
        guard let channel = buffer.floatChannelData?[0] else { throw VoiceHapticError.audioReadFailed }
        let samples = Array(UnsafeBufferPointer(start: channel, count: Int(buffer.frameLength)))
        try cancellation.check()
        let frames = try HapticVoiceAnalyzer.analyze(samples,cancellation:cancellation)
        try cancellation.check()
        return HapticVoiceAnalyzer.hapticEvents(frames: frames)
    }
}
#endif
