/// Program feedback from the musician's explicitly selected Pocket MIDI input.
/// Bank selection becomes effective with the next program change.
public struct PocketMIDIProgramContext: Sendable {
    public struct Program: Equatable, Sendable {
        public let channel: Int
        public let program: Int
        public let bankMSB: Int
        public let bankLSB: Int
    }
    public private(set) var source: String?
    private var banks: [Int: (msb: Int, lsb: Int)] = [:]
    private var active: [Int: Program] = [:]
    public var programs: [Program] { active.keys.sorted().compactMap { active[$0] } }

    public init() {}

    public mutating func select(_ next: String?) {
        guard source != next else { return }
        source = next
        banks.removeAll()
        active.removeAll()
    }

    public mutating func receive(_ bytes: [UInt8], from input: String) {
        guard source == input, bytes.count >= 2, bytes[0] >= 0x80,
              bytes.dropFirst().allSatisfy({ $0 < 128 }) else { return }
        let kind = bytes[0] & 0xf0, channel = Int(bytes[0] & 15) + 1
        var bank = banks[channel] ?? (msb: 0, lsb: 0)
        if kind == 0xb0, bytes.count == 3 {
            if bytes[1] == 0 { bank.msb = Int(bytes[2]) }
            else if bytes[1] == 32 { bank.lsb = Int(bytes[2]) }
            else { return }
            banks[channel] = bank
        } else if kind == 0xc0, bytes.count == 2 {
            active[channel] = .init(channel: channel, program: Int(bytes[1]), bankMSB: bank.msb, bankLSB: bank.lsb)
        }
    }
}
