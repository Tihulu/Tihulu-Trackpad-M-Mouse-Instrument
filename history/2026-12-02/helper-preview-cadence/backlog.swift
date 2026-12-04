import NoSpeakerCore
import Foundation

struct Receipt: Sendable { let time: Double; let sequence: Int }
var totals = [String:Int]()
for devices in 1...2 {
    for rate in [60,120,240] {
        for stall in [0.010,0.050,0.149,0.150,0.200,0.772] {
            let inbox = OrderedTouchInbox<Receipt>()
            var count = 0
            var wakes = 0
            for tick in 0...Int(floor(stall * Double(rate))) {
                for _ in 0..<devices {
                    if inbox.submit(.init(time:Double(tick)/Double(rate),sequence:count)) { wakes += 1 }
                    count += 1
                }
            }
            precondition(wakes == 1)
            var seen = 0
            var outcome = "delivered"
            drain: while true {
                let batch = inbox.take()
                if batch.overflow {
                    precondition(batch.samples.isEmpty && !batch.more)
                    outcome = "overflow"
                    break
                }
                precondition(batch.samples.count <= 16 && inbox.permits(batch))
                for sample in batch.samples {
                    guard TouchPublicationAdmission.permits(queuedAt:sample.time,now:stall) else {
                        outcome = "expired"
                        break drain
                    }
                    precondition(sample.sequence == seen)
                    seen += 1
                }
                if !batch.more { break }
            }
            let expected = count > 64 ? "overflow" : stall >= 0.15 ? "expired" : "delivered"
            precondition(outcome == expected)
            precondition(seen == (outcome == "delivered" ? count : 0))
            totals[outcome,default:0] += 1
            if stall == 0.772 { print("772 ms:",devices,"sources at",rate,"Hz,",count,"submitted,",outcome) }
        }
    }
}
print("36/36 synthetic dispatch scenarios",totals)
