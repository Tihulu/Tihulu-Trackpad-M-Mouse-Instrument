import Foundation
import NoSpeakerCore

struct VNRecognizedPoint {
    let location: CGPoint
    let confidence: Double
}

final class VNHumanHandPoseObservation {
    enum Chirality { case left, right, unknown }
    enum Group { case all }
    enum JointName: CaseIterable {
        case wrist, thumbCMC, thumbMP, thumbTip, indexMCP, indexPIP, indexTip
        case middleMCP, middlePIP, middleTip, ringMCP, ringPIP, ringTip
        case littleMCP, littlePIP, littleTip
    }
    enum ReadError: Error { case unavailable }

    let chirality: Chirality
    let points: [JointName: VNRecognizedPoint]
    let fails: Bool
    var reads = 0

    init(_ chirality: Chirality, variant: Int) {
        self.chirality = chirality
        self.fails = variant == 5
        var built: [JointName: VNRecognizedPoint] = [:]
        let origin = chirality == .right ? 0.53 : 0.25
        for (i, name) in JointName.allCases.enumerated() {
            if variant == 3 && name == .wrist || variant == 4 && name == .ringTip { continue }
            let finger = Double(max(0, i - 1) / 3)
            let joint = Double(max(0, i - 1) % 3)
            let x = origin + finger * 0.035
            var y = 0.48 + joint * 0.08
            if name == .wrist { y = 0.3 }
            if variant == 1 && joint == 2 { y = 0.5 }
            let confidence = variant == 2 && name == .indexTip ? 0.20 : 0.91
            built[name] = VNRecognizedPoint(location: CGPoint(x: x, y: y), confidence: confidence)
        }
        self.points = built
    }

    func recognizedPoints(_ group: Group) throws -> [JointName: VNRecognizedPoint] {
        reads += 1
        if fails { throw ReadError.unavailable }
        return points
    }
}

struct Request { let results: [VNHumanHandPoseObservation]? }
enum Frame {
    case combinedFrame(Int?, Double, AirHandSample?, AirHandSample?, Double)
    case helperFrame(AirHandSample?, AirHandSample?, Double)
}

func capture(_ request: Request, dualMode: Bool, swapRoles: Bool, captured: Double) -> Frame {
    var events: [Frame] = []
    func push(_ event: Frame) { events.append(event) }
    func translate() {
        let helperMode = true
        // INSERT_PRODUCTION_TRANSLATOR
    }
    translate()
    precondition(events.count == 1)
    return events[0]
}

func sampleText(_ sample: AirHandSample?) -> String {
    guard let sample else { return "missing" }
    return [sample.x, sample.y, sample.aperture].map { String($0.bitPattern, radix: 16) }.joined(separator: ",")
}

func encode(_ frame: Frame) -> String {
    switch frame {
    case let .combinedFrame(chord, confidence, left, right, time):
        return ["combined", chord.map(String.init) ?? "missing", String(confidence.bitPattern),
                sampleText(left), sampleText(right), String(time.bitPattern)].joined(separator: "/")
    case let .helperFrame(left, right, time):
        return ["helper", sampleText(left), sampleText(right), String(time.bitPattern)].joined(separator: "/")
    }
}

var cases = 0, reads = 0, repeated = 0, maximum = 0
var completeReads = 0, completeHands = 0, trace = ""
for dual in [false, true] {
    for swap in [false, true] {
        for left in -1...5 {
            for right in -1...5 {
                for arrangement in 0..<5 {
                    let l = left < 0 ? nil : VNHumanHandPoseObservation(.left, variant: left)
                    let r = right < 0 ? nil : VNHumanHandPoseObservation(.right, variant: right)
                    var hands = [l,r].compactMap { $0 }
                    switch arrangement {
                    case 1: hands.reverse()
                    case 2: hands = [l, l.map { _ in VNHumanHandPoseObservation(.left, variant: left) }].compactMap { $0 }
                    case 3: hands = [r, r.map { _ in VNHumanHandPoseObservation(.right, variant: right) }].compactMap { $0 }
                    case 4: hands = [VNHumanHandPoseObservation(.unknown, variant: 0)] + [l ?? r].compactMap { $0 }
                    default: break
                    }
                    let request = Request(results: hands.isEmpty && arrangement == 1 ? nil : hands)
                    let event = capture(request, dualMode: dual, swapRoles: swap, captured: Double(cases) / 15)
                    let sum = hands.map(\.reads).reduce(0,+)
                    reads += sum
                    repeated += hands.map { max(0, $0.reads - 1) }.reduce(0,+)
                    if let m = hands.map(\.reads).max() { maximum = max(maximum, m) }
                    if dual && arrangement == 0 && left == 0 && right == 0 {
                        completeReads += sum
                        completeHands += 1
                        if case let .combinedFrame(chord, _, left, right, _) = event {
                            precondition(chord != nil && left != nil && right != nil)
                        } else { preconditionFailure("Missing combined event") }
                    }
                    trace += encode(event) + "\n"
                    cases += 1
                }
            }
        }
    }
}
try trace.write(toFile: CommandLine.arguments[1], atomically: true, encoding: .utf8)
let report: [String: Int] = ["frames": cases, "pointMapReads": reads, "redundantReads": repeated,
                              "maxReadsPerHand": maximum, "fullPairFrames": completeHands,
                              "fullPairReads": completeReads]
print(String(decoding: try JSONSerialization.data(withJSONObject: report, options: [.sortedKeys]), as: UTF8.self))
