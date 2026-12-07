// SPDX-License-Identifier: AGPL-3.0-or-later
import Foundation

@main
struct HapticMixerCheck {
    static func main() {
        let mixer = StudioHapticMixer()
        func voice(_ owner: String, _ notes: [Double], _ kind: String = "note") {
            mixer.update(["owner":owner,"notes":notes,"velocity":100,"kind":kind] as NSDictionary)
        }
        func tones() -> [[String: Any]] {
            guard let result = mixer.frame(gain:0.4), let shape = result["shape"] as? NSDictionary,
                  let tones = shape["Tones"] as? [[String:Any]] else { return [] }
            precondition(((result["level"] as? NSNumber)?.doubleValue ?? 2) <= 0.4)
            return tones
        }
        func hasFrequency(_ hz: Double) -> Bool {
            tones().contains { abs((($0["FrequencykHz"] as? NSNumber)?.doubleValue ?? 0) * 1000 - hz) < 0.01 }
        }
        voice("a",[69]); voice("b",[69.5])
        precondition(hasFrequency(440) && hasFrequency(440 * pow(2, 0.5/12)))
        voice("a",[]); precondition(!hasFrequency(440) && tones().count == 1)
        voice("b",[]); precondition(tones().isEmpty)
        voice("chord",[24,36,48,55,60,64,67,71,74,81,88])
        precondition((1...6).contains(tones().count)); mixer.clear()
        voice("kick",[36],"drum")
        precondition(!tones().isEmpty)
        Thread.sleep(forTimeInterval:0.14)
        precondition(tones().isEmpty)
        print("Native pitch following, fractional polyphony, owned releases, motor bounds and finite drum envelope passed.")
    }
}
