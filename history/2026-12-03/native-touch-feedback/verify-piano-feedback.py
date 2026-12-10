"""Replay the specified revision's native publish method with the built NoSpeakerCore lease.
Run from the product root after building the Swift package in studio.
"""
from pathlib import Path
import subprocess, sys, tempfile

revision = sys.argv[1]
file = 'studio/Sources/NoSpeakerMobileCapture/MobileTouchPianoPreview.swift'
source = subprocess.check_output(['git', 'show', revision + ':' + file], text=True)
fragment = source[source.index('    private func publish('):source.index('    override func touchesBegan')]
debug = Path(subprocess.check_output(['swift', 'build', '--package-path', 'studio', '--show-bin-path'], text=True).strip())
program = '''
import Foundation
import NoSpeakerCore
enum MobileLANSocket { static var nowNS: Int64 = 10 }
struct Touch {
    var x: CGFloat
    func location(in view: Probe) -> CGPoint { CGPoint(x: x, y: 0.5) }
}
final class Probe {
    var owner = MobileTouchLiveLease(authorized: 5, armedAt: 0)
    var ownerActive = true
    let bounds = CGRect(x: 0, y: 0, width: 1, height: 1)
    var contacts: [Int:(Int,Touch)] = [:]
    var live: ((MobileTouchLiveLease.Snapshot) -> Bool)?
    var changed: ((MobileAirOutput,Bool) -> Void)?
    var paints = 0, retirements = 0
    func retire() { owner = nil; retirements += 1 }
    func setNeedsDisplay() { paints += 1 }
    func fire(_ change: MobileTouchOwnership.Change, _ xs: [CGFloat]) {
        contacts = Dictionary(uniqueKeysWithValues: xs.enumerated().map { i, x in (i, (i, Touch(x:x))) })
        MobileLANSocket.nowNS += 1_000_000
        publish(change)
    }
''' + fragment + '''
}
let p = Probe()
var offers = 0, updates = 0, lastTime: Int64 = 0, latestMask = 0
p.live = { sample in
    precondition(sample.ownerAt > lastTime)
    lastTime = sample.ownerAt; latestMask = sample.output.keys; offers += 1
    return true
}
p.changed = { output, armed in precondition(armed && latestMask == output.keys); updates += 1 }
func check(_ event: MobileTouchOwnership.Change, _ xs: [CGFloat], _ mask: Int) {
    let count = offers
    p.fire(event, xs)
    precondition(offers == count + 1 && latestMask == mask && p.owner != nil)
}
check(.began,[0.1],1)
for i in 0..<4096 { check(.moved,[i.isMultiple(of:2) ? 0.2 : 0.3],1) }
check(.began,[0.3,0.1],1) // second finger on same zone
check(.moved,[0.8,0.1],5) // split chord
check(.ended,[0.8],4)
check(.ended,[],0)
precondition(updates == p.paints)
print("accepted",offers,"visual updates",updates,"unchanged updates",updates-4)
check(.began,[0.1],1)
p.live = { _ in offers += 1; return false }
let prior = updates, sent = offers
p.fire(.moved,[0.15])
precondition(offers == sent+1 && p.retirements == 1 && updates == prior && p.owner == nil)
print("failed same-zone send retired once")
'''
with tempfile.TemporaryDirectory() as tmp:
    path = Path(tmp)/'main.swift'
    path.write_text(program)
    exe = Path(tmp)/'replay'
    objects = sorted((debug/'NoSpeakerCore.build').glob('*.swift.o'))
    assert objects
    subprocess.run(['swiftc','-I',str(debug/'Modules'),str(path),*map(str,objects),'-o',str(exe)],check=True)
    subprocess.run([exe], check=True)
