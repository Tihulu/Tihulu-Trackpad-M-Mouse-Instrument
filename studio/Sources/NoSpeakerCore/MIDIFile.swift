import Foundation

public enum MIDIFileError: Error, Equatable {
    case invalidHeader
    case unsupportedTiming
    case truncated
    case malformed(String)
}

public struct MIDIFileNote: Sendable, Equatable {
    public var startSeconds: Double
    public var durationSeconds: Double
    public var channel: Int
    public var note: Int
    public var velocity: Int

    public init(startSeconds: Double, durationSeconds: Double, channel: Int, note: Int, velocity: Int) {
        self.startSeconds = startSeconds
        self.durationSeconds = durationSeconds
        self.channel = channel
        self.note = note
        self.velocity = velocity
    }
}

public struct ParsedMIDIFile: Sendable, Equatable {
    public var notes: [MIDIFileNote]
    public var durationSeconds: Double
}

private struct MIDITrackEvent {
    var tick: Int
    var order: Int
    var kind: Kind

    enum Kind {
        case noteOn(channel: Int, note: Int, velocity: Int)
        case noteOff(channel: Int, note: Int)
        case tempo(microsecondsPerQuarter: Int)
    }
}

public enum MIDIFileParser {
    public static func parse(_ data: Data) throws -> ParsedMIDIFile {
        let bytes = [UInt8](data)
        var cursor = 0

        func read(_ count: Int) throws -> [UInt8] {
            guard cursor + count <= bytes.count else { throw MIDIFileError.truncated }
            defer { cursor += count }
            return Array(bytes[cursor..<(cursor + count)])
        }
        func u16(_ b: [UInt8]) -> Int { (Int(b[0]) << 8) | Int(b[1]) }
        func u32(_ b: [UInt8]) -> Int { (Int(b[0]) << 24) | (Int(b[1]) << 16) | (Int(b[2]) << 8) | Int(b[3]) }

        guard String(bytes: try read(4), encoding: .ascii) == "MThd" else { throw MIDIFileError.invalidHeader }
        let headerLength = u32(try read(4))
        guard headerLength >= 6 else { throw MIDIFileError.invalidHeader }
        let format = u16(try read(2))
        let trackCount = u16(try read(2))
        let division = u16(try read(2))
        if headerLength > 6 { _ = try read(headerLength - 6) }
        guard format == 0 || format == 1 else { throw MIDIFileError.malformed("Only MIDI formats 0 and 1 are supported") }
        guard trackCount > 0, format != 0 || trackCount == 1 else { throw MIDIFileError.invalidHeader }
        guard division > 0, division & 0x8000 == 0 else { throw MIDIFileError.unsupportedTiming }
        let ticksPerQuarter = division

        var allEvents: [MIDITrackEvent] = []
        var eventOrder = 0
        var lastTrackTick = 0

        var tracksRead = 0
        while tracksRead < trackCount {
            guard let chunkType = String(bytes: try read(4), encoding: .ascii), chunkType != "MThd" else {
                throw MIDIFileError.malformed("Missing MTrk chunk")
            }
            let length = u32(try read(4))
            guard length <= bytes.count - cursor else { throw MIDIFileError.truncated }
            let trackEnd = cursor + length
            // SMF extensions may insert unknown chunks between declared tracks.
            // Skip only their bounded payload; they are not MTrk chunks.
            if chunkType != "MTrk" {
                cursor = trackEnd
                continue
            }
            tracksRead += 1
            var tick = 0
            var runningStatus: UInt8?

            func readVariableLength() throws -> Int {
                var value = 0
                for _ in 0..<4 {
                    guard cursor < trackEnd else { throw MIDIFileError.truncated }
                    let byte = bytes[cursor]; cursor += 1
                    value = (value << 7) | Int(byte & 0x7F)
                    if byte & 0x80 == 0 { return value }
                }
                throw MIDIFileError.malformed("Invalid variable-length quantity")
            }

            while cursor < trackEnd {
                tick += try readVariableLength()
                guard cursor < trackEnd else { throw MIDIFileError.truncated }
                var status = bytes[cursor]
                if status < 0x80 {
                    guard let runningStatus else { throw MIDIFileError.malformed("Running status without status byte") }
                    status = runningStatus
                } else {
                    cursor += 1
                    if status < 0xF0 { runningStatus = status }
                    else { runningStatus = nil }
                }

                if status == 0xFF {
                    guard cursor < trackEnd else { throw MIDIFileError.truncated }
                    let type = bytes[cursor]; cursor += 1
                    let metaLength = try readVariableLength()
                    guard cursor + metaLength <= trackEnd else { throw MIDIFileError.truncated }
                    if type == 0x2F {
                        guard metaLength == 0 else {
                            throw MIDIFileError.malformed("End of Track must have zero length")
                        }
                        guard cursor == trackEnd else {
                            throw MIDIFileError.malformed("Events after End of Track")
                        }
                    }
                    if type == 0x51, metaLength == 3 {
                        let tempo = (Int(bytes[cursor]) << 16) | (Int(bytes[cursor + 1]) << 8) | Int(bytes[cursor + 2])
                        guard tempo > 0 else { throw MIDIFileError.malformed("Tempo must be positive") }
                        allEvents.append(.init(tick: tick, order: eventOrder, kind: .tempo(microsecondsPerQuarter: tempo)))
                        eventOrder += 1
                    }
                    cursor += metaLength
                    continue
                }
                if status == 0xF0 || status == 0xF7 {
                    let sysexLength = try readVariableLength()
                    guard cursor + sysexLength <= trackEnd else { throw MIDIFileError.truncated }
                    cursor += sysexLength
                    continue
                }

                guard (0x80...0xEF).contains(status) else {
                    throw MIDIFileError.malformed("Unsupported MIDI status byte")
                }
                let command = status & 0xF0
                let channel = Int(status & 0x0F)
                let dataLength = (command == 0xC0 || command == 0xD0) ? 1 : 2
                guard cursor + dataLength <= trackEnd else { throw MIDIFileError.truncated }
                guard bytes[cursor..<(cursor + dataLength)].allSatisfy({ $0 < 0x80 }) else {
                    throw MIDIFileError.malformed("Invalid MIDI channel data byte")
                }
                let d1 = Int(bytes[cursor]); cursor += 1
                let d2 = dataLength == 2 ? Int(bytes[cursor]) : 0
                if dataLength == 2 { cursor += 1 }

                switch command {
                case 0x80:
                    allEvents.append(.init(tick: tick, order: eventOrder, kind: .noteOff(channel: channel, note: d1)))
                    eventOrder += 1
                case 0x90 where d2 == 0:
                    allEvents.append(.init(tick: tick, order: eventOrder, kind: .noteOff(channel: channel, note: d1)))
                    eventOrder += 1
                case 0x90:
                    allEvents.append(.init(tick: tick, order: eventOrder, kind: .noteOn(channel: channel, note: d1, velocity: d2)))
                    eventOrder += 1
                default:
                    break
                }
            }
            lastTrackTick = max(lastTrackTick, tick)
            cursor = trackEnd
        }

        allEvents.sort { $0.tick == $1.tick ? $0.order < $1.order : $0.tick < $1.tick }
        var tempo = 500_000
        var lastTick = 0
        var currentSeconds = 0.0
        var active: [Int: ArraySlice<(start: Double, velocity: Int)>] = [:]
        var notes: [MIDIFileNote] = []

        func advance(to tick: Int) {
            let deltaTicks = max(0, tick - lastTick)
            currentSeconds += Double(deltaTicks) * Double(tempo) / 1_000_000.0 / Double(ticksPerQuarter)
            lastTick = tick
        }

        for event in allEvents {
            advance(to: event.tick)
            switch event.kind {
            case .tempo(let value):
                tempo = max(1, value)
            case .noteOn(let channel, let note, let velocity):
                // Preserve overlapping onsets; pair note-offs in FIFO order.
                active[channel * 128 + note, default: []].append((currentSeconds, velocity))
            case .noteOff(let channel, let note):
                let key = channel * 128 + note
                if let start = active[key]?.popFirst() {
                    if active[key]?.isEmpty == true { active.removeValue(forKey: key) }
                    notes.append(MIDIFileNote(
                        startSeconds: start.start,
                        durationSeconds: max(0.01, currentSeconds - start.start),
                        channel: channel,
                        note: note,
                        velocity: start.velocity
                    ))
                }
            }
        }

        notes.sort { $0.startSeconds < $1.startSeconds }
        // The last track event (including End of Track) can follow the final note.
        advance(to: lastTrackTick)
        let duration = max(currentSeconds, notes.map { $0.startSeconds + $0.durationSeconds }.max() ?? 0)
        return ParsedMIDIFile(notes: notes, durationSeconds: duration)
    }

    /// Preflight a replacement before the caller retires the current player.
    public static func playableHapticEvents(from midi: ParsedMIDIFile) -> [ScheduledHapticEvent]? {
        let events = hapticEvents(from: midi)
        return events.contains(where: PlaybackTimeline.accepts) ? events : nil
    }

    public static func hapticEvents(from midi: ParsedMIDIFile, safety: HapticSafetyPolicy = .init()) -> [ScheduledHapticEvent] {
        var events: [ScheduledHapticEvent] = []
        for note in midi.notes {
            // Parsed notes are public mutable values; reject invalid projection input.
            guard note.startSeconds.isFinite, note.startSeconds >= 0,
                  note.durationSeconds.isFinite, note.durationSeconds > 0,
                  (0...15).contains(note.channel), (0...127).contains(note.note),
                  (1...127).contains(note.velocity) else { continue }
            let level = Double(note.velocity) / 127.0
            if note.channel == 9 {
                // Use the same GM pad profiles as live Touch drums. Unsupported
                // percussion stays in parsed MIDI but has no local haptic voice.
                guard let frame = HapticPatternRenderer.drumFrame(midiNote: note.note, velocity: level) else { continue }
                events.append(.init(time: note.startSeconds, frame: safety.clamp(frame)))
            } else if let frequency = try? MusicTheory.frequency(midi: note.note) {
                let durationMS = min(120, max(4, note.durationSeconds * 1_000))
                events.append(.init(
                    time: note.startSeconds,
                    frame: safety.clamp(.init(tones: [.init(frequencyHz: frequency)], durationMS: durationMS, level: level))
                ))
            }
        }
        return events.sorted { $0.time < $1.time }
    }
}
