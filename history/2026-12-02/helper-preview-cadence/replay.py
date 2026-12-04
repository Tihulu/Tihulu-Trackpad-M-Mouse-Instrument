"""Run from the product checkout. Requires git, Python 3 and swiftc on PATH."""
import pathlib
import subprocess
import tempfile

old = "823a04bb935327ba867b5dc3fb9159db3761a67b"
new = "de27e7e3c6dc015cc002c66a243c47410b35a5ab"
def source(ref, path):
    return subprocess.check_output(["git","show",ref+":studio/Sources/"+path],text=True)

def predicate(ref):
    s = source(ref,"NoSpeakerStudio/StudioController.swift").split("if helperPreviewRequested, states != helperDisplay.value,",1)[1]
    return s.split("contactEdge:",1)[1].split(") {\n                helperDisplay.value = states",1)[0].replace("helperDisplay.value","before").strip()

structure = source(new,"NoSpeakerMac/HapticTrackpadDriver.swift").split("public enum TouchSurfaceKind:",1)[1].split("\n}",1)[0]
contact = source(new,"NoSpeakerMac/TouchInstrumentService.swift").split("public struct HelperSurfaceContact:",1)[1].split("    public init?",1)[0]
code = "import Foundation\npublic enum TouchSurfaceKind:"+structure+"\n}\npublic struct HelperSurfaceContact:"+contact+"}\n"
code += source(new,"NoSpeakerCore/TouchPreviewCadence.swift")
for label,rev in [("prior",old),("draft",new)]:
    code += "@inline(never) func "+label+"(_ before:[HelperSurfaceContact],_ states:[HelperSurfaceContact])->Bool { "+predicate(rev)+" }\n"
code += r"""
typealias Contacts = [HelperSurfaceContact]
func touch(_ id:Int, _ surface:TouchSurfaceKind = .trackpad, _ x:Double = 0.3) -> HelperSurfaceContact {
    .init(contactID:id,surface:surface,x:x,y:0.5,pressure:0.7)
}
let stages: [(Contacts,Contacts)] = (1...32).flatMap { count -> [(Contacts,Contacts)] in
    let a=(0..<count).map { touch($0, $0 % 2 == 0 ? .trackpad : .magicMouse) }
    var motion=a, surface=a, replace=a
    motion[count-1]=touch(a.last!.contactID,a.last!.surface,0.8)
    surface[count-1]=touch(a.last!.contactID,a.last!.surface == .trackpad ? .magicMouse : .trackpad)
    replace[count-1]=touch(-123,a.last!.surface)
    return [(a,motion),(a,surface),(a,replace),(a,Array(a.dropLast())),([],a),(a,[]),(a,Array(a.reversed())),(a,a)]
}
func rehearsal(_ check:(Contacts,Contacts)->Bool, timed: Bool) -> (Int,UInt64) {
    var sum=0
    let start=DispatchTime.now().uptimeNanoseconds
    for _ in 0..<(timed ? 128 : 1) {
        for (i,pair) in stages.enumerated() {
            let edge=check(pair.0,pair.1)
            if edge { sum += 1 }
            if !timed {
                let scenario=i%8
                let expected = [1,2,3,4,5].contains(scenario) || (scenario==6 && pair.0.count>1)
                precondition(edge==expected)
                var cadence=TouchPreviewCadence()
                _=cadence.permits(now:1,cleared:false)
                precondition(cadence.permits(now:1.001,cleared:pair.1.isEmpty,contactEdge:edge)==expected)
            }
        }
    }
    return (sum,DispatchTime.now().uptimeNanoseconds-start)
}
let a=rehearsal(prior,timed:false), b=rehearsal(draft,timed:false)
precondition(a.0==b.0)
var oldTimes=[UInt64](), newTimes=[UInt64]()
for round in 0..<7 {
    let order = round%2==0 ? [0,1] : [1,0]
    for version in order {
        let result=rehearsal(version==0 ? prior : draft,timed:true)
        precondition(result.0==a.0*128)
        if version==0 { oldTimes.append(result.1) } else { newTimes.append(result.1) }
    }
}
print("256/256 ordered-contact and display cadence cases passed on each revision")
print("median ns/32768 comparisons: prior",oldTimes.sorted()[3],"draft",newTimes.sorted()[3])
"""
with tempfile.TemporaryDirectory() as d:
    p=pathlib.Path(d)
    (p/"main.swift").write_text(code)
    subprocess.run(["swiftc","-O",str(p/"main.swift"),"-o",str(p/"check")],check=True)
    subprocess.run([p/"check"],check=True)
    # Instrument separately so the counter does not affect the timed executable.
    hook = 'public var id:String { "'
    assert code.count(hook) == 1
    trace = code.split("let a=rehearsal",1)[0].replace(hook,'public var id:String { identityReads += 1; return "')
    trace += """
var identityReads = 0
_=rehearsal(prior,timed:false)
let baseline=identityReads
identityReads=0
_=rehearsal(draft,timed:false)
precondition(baseline>0 && identityReads==0)
print("Formatted IDs across 256 predicate calls: prior", baseline, "draft",identityReads)
"""
    (p/"main.swift").write_text(trace)
    subprocess.run(["swiftc","-O",str(p/"main.swift"),"-o",str(p/"trace")],check=True)
    subprocess.run([p/"trace"],check=True)
