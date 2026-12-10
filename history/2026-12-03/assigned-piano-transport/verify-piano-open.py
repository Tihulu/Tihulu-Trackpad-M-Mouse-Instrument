"""Invoke the native open handler against a changing socket assignment, without device or network access."""
from pathlib import Path
import re, subprocess, sys, tempfile
revision=sys.argv[1]
src=subprocess.check_output(['git','show',revision+':studio/Sources/NoSpeakerMobileCapture/MobileAirPreviewView.swift'],text=True)
flag=re.search(r'private var canOpenTouchPiano: Bool \{.*?\n    \}',src,re.S)[0]
handler=src[src.index('    private func openTouchPiano()'):src.index('    private func start()')]
swift='''
import Foundation
enum Phase {case active, inactive}
struct Assignment {var piano:Int}
struct Socket {
    var grant:Assignment?
    func status()->(assignment:Assignment?, ready:Bool) { (grant,grant != nil) }
}
final class ViewState {
    var useMac=true, busy=false, scanning=false, askingPermission=false
    var scenePhase=Phase.active
    var assignment:Assignment?=Assignment(piano:5)
    var socket:Socket?=Socket(grant:Assignment(piano:5))
    var liveTouchMask:Int?,liveTouchID:UUID?,status="before"
'''+flag+'\n'+handler+'''
    func tap() { openTouchPiano() }
}
func check(_ name:String,_ expected:Int?,_ configure:(ViewState)->Void) {
    let v=ViewState()
    configure(v)
    v.tap()
    precondition(v.liveTouchMask==expected && (v.liveTouchID != nil)==(expected != nil),name)
    precondition((v.status=="before")==(expected==nil),name)
    print("PASS",name)
}
check("fresh assignment",5){_ in}
check("grant changed after render",1<<24){$0.socket=Socket(grant:Assignment(piano:1<<24))}
check("session closed since render",nil){$0.socket=Socket(grant:nil)}
check("pedal grant since render",nil){$0.socket=Socket(grant:Assignment(piano:0))}
check("no cached grant",nil){$0.assignment=nil}
check("socket disappeared",nil){$0.socket=nil}
check("inactive owner",nil){$0.scenePhase = .inactive}
check("busy performer",nil){$0.busy=true}
check("scanner on top",nil){$0.scanning=true}
check("permission dialog",nil){$0.askingPermission=true}
check("local output",nil){$0.useMac=false}
'''
with tempfile.TemporaryDirectory() as d:
    p=Path(d)/'main.swift';p.write_text(swift);subprocess.run(['swift',p],check=True)
