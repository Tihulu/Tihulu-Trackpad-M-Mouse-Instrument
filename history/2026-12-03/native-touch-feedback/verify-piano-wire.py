"""Feed the native publish body into the real Swift admission/packet stages with a deterministic ACK schedule."""
from pathlib import Path
import subprocess, sys, tempfile, hashlib
revision=sys.argv[1]
file='studio/Sources/NoSpeakerMobileCapture/MobileTouchPianoPreview.swift'
source=subprocess.check_output(['git','show',revision+':'+file],text=True)
part=source[source.index('    private func publish('):source.index('    override func touchesBegan')]
debug=Path(subprocess.check_output(['swift','build','--package-path','studio','--show-bin-path'],text=True).strip())
program='''
import Foundation
import NoSpeakerCore
enum MobileLANSocket { static var nowNS:Int64=20_000_000 }
struct Finger {
    let x:CGFloat
    func location(in view:Player)->CGPoint { CGPoint(x:x,y:0.6) }
}
final class Player {
    var gate=MobileAirSendGate(lane:.keys(authorized:5),initialSequence:0)!
    var owner=MobileTouchLiveLease(authorized:5,armedAt:20_000_000)
    var ownerActive=true, frames=0, offers=0, paints=0
    var prev=0, attacks=0, releases=0
    var stream=Data()
    let bounds=CGRect(x:0,y:0,width:1,height:1)
    var contacts:[Int:(Int,Finger)]=[:]
    var live:((MobileTouchLiveLease.Snapshot)->Bool)?
    var changed:((MobileAirOutput,Bool)->Void)?
    func retire(){ owner=nil }
    func setNeedsDisplay(){ paints += 1 }
    func observe(_ action:MobileAirSendGate.Action) {
        switch action {
        case .wait:break
        case .close(let reason):fatalError(reason)
        case .send(let data):
            let f=try! RemoteTouchFrame.read(data)
            let mask=f.mask!
            precondition(f.sequence==UInt64(frames+1))
            attacks+=(mask & ~prev).nonzeroBitCount
            releases+=(prev & ~mask).nonzeroBitCount
            frames+=1; prev=mask
            stream.append(data); stream.append(10)
            precondition(gate.acknowledge("accepted",now:MobileLANSocket.nowNS) == .wait)
        }
    }
    func connect(){
        let initial=gate.begin(now:0)
        observe(initial)
        live={ [unowned self] s in
            offers+=1
            let a=gate.offer(s.output,observedAt:s.ownerAt,now:s.ownerAt)
            observe(a)
            return true
        }
    }
    func send(_ change:MobileTouchOwnership.Change,_ xs:[CGFloat],after ticks:Int64,expect mask:Int){
        MobileLANSocket.nowNS += ticks*1_000_000
        contacts=Dictionary(uniqueKeysWithValues:xs.enumerated().map { n,x in (n,(n,Finger(x:x))) })
        let before=offers
        publish(change)
        precondition(owner != nil && offers==before+1 && prev==mask)
    }
''' + part + '''
}
let a=Player();a.connect()
for _ in 0..<32 {
    a.send(.began,[0.25],after:20,expect:1)
    for i in 0..<128 { a.send(.moved,[i.isMultiple(of:2) ? 0.1 : 0.3],after:1,expect:1) }
    a.send(.began,[0.2,0.3],after:20,expect:1)
    a.send(.moved,[0.8,0.2],after:20,expect:5)
    a.send(.ended,[0.8],after:20,expect:4)
    a.send(.ended,[],after:20,expect:0)
}
precondition(a.attacks==64 && a.releases==64)
try a.stream.write(to:URL(fileURLWithPath:CommandLine.arguments[1]))
print("offers",a.offers,"frames",a.frames,"attacks",a.attacks,"releases",a.releases,"final mask",a.prev,"visual updates",a.paints)
'''
with tempfile.TemporaryDirectory() as d:
    p=Path(d)/'main.swift';p.write_text(program)
    exe=Path(d)/'replay';wire=Path(d)/'frames.ndjson'
    subprocess.run(['swiftc','-I',str(debug/'Modules'),str(p),*map(str,sorted((debug/'NoSpeakerCore.build').glob('*.swift.o'))),'-o',str(exe)],check=True)
    subprocess.run([exe,wire],check=True)
    print('wire SHA-256',hashlib.sha256(wire.read_bytes()).hexdigest())
