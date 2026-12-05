import Foundation

/// A frozen keyboard map for the MIDI FX slot before a Logic software instrument.
public struct LogicWorldSet {
    public struct Key: Codable, Equatable {
        public let pitch: Int
        public let cents: Double
        public let lane: Int
        public let group: Int
    }

    public let keys: [Key?]
    public let inputChannel: Int
    public let offsets: [Double]

    public enum ExportError: Error, LocalizedError {
        case invalidSettings, tooManyUnisons
        public var errorDescription: String? {
            switch self {
            case .invalidSettings: "Could not read the key settings for this tuning and tonic."
            case .tooManyUnisons: "These edits require more than 16 independent MIDI channels for coincident pitches."
            }
        }
    }

    public init(preset: WorldTuningPreset, root: Int, channel: Int,
                permissions: [Int: Bool], cents: [Int: Double]) throws {
        guard (0...127).contains(root), (1...16).contains(channel),
              permissions.keys.allSatisfy((0...127).contains),
              cents.allSatisfy({ (0...127).contains($0.key) && (-200...200).contains($0.value) })
        else { throw ExportError.invalidSettings }
        guard let filter = PhysicalKeyboardScaleLock(world: preset, root: root, channel: channel - 1,
                                                     mode: .locked, keyPermissions: permissions, centOverrides: cents,
                                                     includeFiniteSpan: true) else { throw ExportError.invalidSettings }
        try self.init(channel: channel) { note in
            guard let key = filter.worldKeyTuning(note) else { return nil }
            return Double(key.anchor) + key.cents / 100
        }
    }

    /// Freeze the authorized input note numbers for one paired camera player's Logic track.
    /// The phone sends logical keys. This map lives on that player's DAW track.
    public init(cameraNotes: [Int], channel: Int, degrees: [Double], periodic: Bool, root: Int, firstDegree: Int = 0) throws {
        guard (1...16).contains(channel), (1...25).contains(cameraNotes.count),
              Set(cameraNotes).count == cameraNotes.count, cameraNotes.allSatisfy((0...127).contains),
              degrees.indices.contains(firstDegree),
              let tuning = MicrotonalKeyboardTuning(degrees: degrees, rootMIDI: root,
                                                       referenceA4: 440, repeatsAtOctave: periodic)
        else { throw ExportError.invalidSettings }
        var targets: [Int: Double] = [:]
        for (index, note) in cameraNotes.enumerated() {
            let step = firstDegree + index
            if !periodic && step >= degrees.count { break }
            guard let pitch = tuning.pitch(step: step) else { throw ExportError.invalidSettings }
            targets[note] = Double(root) + pitch.centsFromRoot / 100
        }
        try self.init(channel: channel) { targets[$0] }
    }

    private init(channel: Int, targetForNote: (Int) -> Double?) throws {
        var result = [Key?](repeating: nil, count: 128)
        var groups = [Double]()
        var used = [Int](repeating: 0, count: 128)
        for note in result.indices {
            guard let target = targetForNote(note), (0...127).contains(target) else { continue }
            // Use the nearest semitone for both the MIDI and audio FX routes.
            // For dense scales and manual edits allocate
            // different lanes for overlapping destination notes.
            let pitch = Int(target.rounded())
            let lane = used[pitch]
            guard lane < 16 else { throw ExportError.tooManyUnisons }
            used[pitch] += 1
            let residual = ((target - Double(pitch)) * 100_000_000).rounded() / 1_000_000
            let group = groups.firstIndex(of: residual) ?? groups.count
            if group == groups.count { groups.append(residual) }
            result[note] = Key(pitch: pitch, cents: residual, lane: lane, group: group + 1)
        }
        offsets = groups
        keys = result
        inputChannel = channel
    }

    /// The standalone set has one menu, Track tuning, defaulting to per-note detune.
    public func scripterPreset() throws -> Data {
        try LogicScripterPreset.encode(script: scripter(), parameterDefaults: [0])
    }

    public func scripter() throws -> String {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.sortedKeys]
        let data = try encoder.encode(keys)
        let map = String(decoding: data, as: UTF8.self)
        let lanes = (keys.compactMap { $0?.lane }.max() ?? 0) + 1
        let labels = ["Per-note detune"] + offsets.map { "Audio FX: " + String($0) + " cents" }
        let menu = String(decoding: try encoder.encode(labels), as: UTF8.self)
        return """
        // Tihulu Instrument - World keyboard set. Use the original keyboard input.
        var keys = \(map);
        var inputChannel = \(inputChannel);
        var lanes = \(lanes);
        var PluginParameters = [{name: "Track tuning", type: "menu", valueStrings: \(menu), defaultValue: 0}];
        var held = [];
        var pedal = false;
        function channelFor(lane) { return 1 + (inputChannel - 1 + lane) % 16; }
        function HandleMIDI(event) {
            if (event.channel !== inputChannel) return;
            if (event instanceof NoteOn || event instanceof NoteOff || event instanceof PolyPressure) {
                var key = keys[event.pitch];
                if (!key) return;
                var group = GetParameter("Track tuning");
                var attack = event instanceof NoteOn && event.velocity > 0;
                if (group && group !== key.group && (attack || event instanceof PolyPressure)) return;
                var source = event.pitch;
                if (attack) held[source] = (held[source] || 0) + 1;
                else if (!(event instanceof PolyPressure)) {
                    if (!held[source]) return;
                    held[source]--;
                }
                event.channel = channelFor(key.lane);
                event.pitch = key.pitch;
                if (attack) event.detune = group ? 0 : key.cents;
                event.send();
                return;
            }
            if (event instanceof ControlChange && event.number === 64) pedal = event.value >= 64;
            // Send pedal, wheel and other channel messages to each used lane.
            for (var lane = 0; lane < lanes; lane++) {
                event.channel = channelFor(lane);
                event.send();
            }
        }
        function Reset() {
            for (var n = 0; n < held.length; n++) {
                while (held[n] > 0) {
                    var off = new NoteOff();
                    off.pitch = keys[n].pitch;
                    off.channel = channelFor(keys[n].lane);
                    off.send();
                    held[n]--;
                }
            }
            if (pedal) {
                for (var lane = 0; lane < lanes; lane++) {
                    var up = new ControlChange();
                    up.channel = channelFor(lane);
                    up.number = 64;
                    up.value = 0;
                    up.send();
                }
            }
            pedal = false;
        }
        """
    }
}
