import Foundation

let cents = (0..<107).map { $0 * 22 }
let layout = StringSurfaceLayout(frets: 24, customOpenNotes: [76, 69, 62, 55, 48, 41, 34, 27], customFretCents: cents)
let plain = StringSurfaceLayout(frets: 24, customOpenNotes: layout.openNotes)
var points: [(Double, Double)] = []
for frame in 0..<4096 {
    for finger in 0..<8 {
        let x = Double((frame * 11 + finger * 31) % 1025) / 1024
        let y = 1 - (Double(finger) + 0.5) / 8
        points.append((x, y))
    }
}

// Keep trace generation outside the timed interval. Compare every field across revisions.
var trace = ""
for (x, y) in points {
    guard let cell = layout.continuousCell(x: x, y: y), cell == plain.continuousCell(x: x, y: y) else { fatalError() }
    trace += "\(cell.string) \(cell.pitch.bitPattern) \(cell.anchor) \(cell.bendRange) \(cell.bend)\n"
}
try trace.write(toFile: CommandLine.arguments[1], atomically: true, encoding: .utf8)

func run(_ map: StringSurfaceLayout, _ samples: [(Double, Double)]) -> (Int, Double) {
    var checksum = 0
    let start = DispatchTime.now().uptimeNanoseconds
    for (x, y) in samples {
        guard let cell = map.continuousCell(x: x, y: y) else { fatalError() }
        checksum += cell.bend + 17 * cell.anchor + 31 * cell.string
    }
    return (checksum, Double(DispatchTime.now().uptimeNanoseconds - start) / 1e6)
}
let runs = (0..<9).map { _ in run(layout, points) }
precondition(Set(runs.map { $0.0 }).count == 1)
let report: [String: Any] = ["points": points.count, "checksum": runs[0].0,
    "median_ms": runs.map { $0.1 }.sorted()[4], "samples_ms": runs.map { $0.1 }]
print(String(decoding: try JSONSerialization.data(withJSONObject: report, options: [.sortedKeys]), as: UTF8.self))
