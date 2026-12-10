"""Replay both shipped Air timer attachment expressions at the specified Git revision."""
import pathlib, re, subprocess, sys, tempfile
rev=sys.argv[1]
src='studio/Sources/NoSpeakerMobileCapture/'
program='''import Foundation
var subscribed = false, delivered = 0
struct Probe {
    static var clear: Probe { Probe() }
    func allowsHitTesting(_ value: Bool) -> Probe { self }
    func accessibilityHidden(_ value: Bool) -> Probe { self }
    func onReceive(_ ticks: Int, perform: (Int) -> Void) {
        subscribed = true
        for i in 0..<ticks { perform(i) }
    }
}
typealias Color = Probe
func poll() { delivered += 1 }
'''
for label,name,timer,sensor in [('Air','MobileAirPreviewView','timer','source'),('XYZ','MobileDepthXYZStage','tick','sensor')]:
    code=subprocess.check_output(['git','show',rev+':'+src+name+'.swift'],text=True)
    matches=list(re.finditer(r'\.onReceive\('+timer+r'\)\s*\{\s*_ in poll\(\)\s*\}',code))
    assert len(matches)==1
    match=matches[0]
    start=code.rfind('.background {',0,match.start())
    if start>=0 and 'if '+sensor+' != nil' in code[start:match.start()]:
        fragment=code[start+len('.background {'):code.index('\n        }',match.end())]
    else:
        fragment='Probe()'+match.group(0)
    # Check every combination, including socket-only pairing and capture-only retirement.
    program+='\nfunc test'+label+'() {\nvar correct=0, idle=0, active=0\nfor mask in 0..<8 {\n'
    program+=f'let {sensor}: Int? = mask & 1 == 0 ? nil : 1\n'
    program+='let socket: Int? = mask & 2 == 0 ? nil : 2\nlet retiring: Int? = mask & 4 == 0 ? nil : 4\n'
    program+=f'let {timer}=1000\nsubscribed=false; delivered=0\n'+fragment+'\n'
    program+='if subscribed == (mask != 0) { correct += 1 }\n'
    program+='if mask == 0 { idle += delivered } else { active += delivered }\n}\n'
    program+=f'print("{label}",correct,"/ 8, injected ticks delivered: idle",idle,"active",active)\n}}\ntest{label}()\n'
with tempfile.TemporaryDirectory() as tmp:
    path=pathlib.Path(tmp)/'main.swift'; path.write_text(program)
    subprocess.run(['swift',path],check=True)
