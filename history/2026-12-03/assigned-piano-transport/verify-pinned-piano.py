"""Compile the native transport's actual selection and enablement expressions against named performer states."""
import pathlib, re, subprocess, sys, tempfile
revision = sys.argv[1]
src = subprocess.check_output(['git', 'show', revision+':studio/Sources/NoSpeakerMobileCapture/MobileAirPreviewView.swift'],text=True)
panel = src.split('private var transport: some View',1)[1]
action = re.search(r'Button\(action: (.*?)\) \{',panel)[1]
disabled = re.search(r'accessibilityIdentifier\("air-start"\)\s*\.disabled\((.*?)\)\s*Button',panel,re.S)[1]
def flag(name):
    m = re.search(r'private var '+name+r': Bool \{(.*?)\n    \}',src,re.S)
    return 'var '+name+': Bool {'+m[1]+'\n}' if m else ''
program = '''enum Phase {case active, inactive}
struct Assignment {var piano:Int}
struct Case {
  let name:String, mac:Bool, touch:Bool, linked:Bool, keys:Int, open:Bool
  let sensorBusy:Bool, scanning:Bool, asking:Bool, active:Bool, valid:Bool, sensorPlayable:Bool
  let expectPiano:Bool, expectEnabled:Bool
}
func agrees(_ c:Case)->Bool {
 let useMac=c.mac, touchOnlyPairing=c.touch, liveTouchID:Int?=c.open ? 1:nil
 let socket:Int?=c.linked ? 1:nil, assignment:Assignment?=c.linked ? Assignment(piano:c.keys):nil
 let scenePhase:Phase=c.active ? .active:.inactive
 let busy=c.open || c.sensorBusy, scanning=c.scanning, askingPermission=c.asking
 let valid=c.valid, playableAssignment=c.sensorPlayable
 let openTouchPiano=1, start=0
''' + flag('touchPianoTransport')+'\n'+flag('canOpenTouchPiano')+'''
 let action = '''+action+'''
 let disabled = '''+disabled+'''
 return (action == 1) == c.expectPiano && !disabled == c.expectEnabled
}
'''
cases=[]
def case(name, *, mac=True,touch=True,linked=True,keys=5,opened=False,busy=False,scanning=False,asking=False,active=True,valid=False,playable=False,piano=True,enabled=False):
    vs=[name,mac,touch,linked,keys,opened,busy,scanning,asking,active,valid,playable,piano,enabled]
    labels='name mac touch linked keys open sensorBusy scanning asking active valid sensorPlayable expectPiano expectEnabled'.split()
    args=', '.join(k+': '+('"'+x+'"' if isinstance(x,str) else str(x).lower()) for k,x in zip(labels,vs))
    cases.append('Case('+args+')')
case('manual without socket',linked=False)
case('awaiting key grant',keys=0)
case('key grant without camera',enabled=True)
case('valid camera present',valid=True,enabled=True)
case('inactive',active=False)
case('scanner open',scanning=True)
case('permission outstanding',asking=True)
case('retiring owner',busy=True)
case('touch piano open',opened=True)
case('piano opened from Air assignment',touch=False,opened=True,valid=True,playable=True)
case('local camera',mac=False,touch=False,linked=False,valid=True,playable=True,piano=False,enabled=True)
case('local camera with saved touch selection',mac=False,linked=False,valid=True,playable=True,piano=False,enabled=True)
case('local camera missing',mac=False,touch=False,linked=False,playable=True,piano=False)
case('Mac camera waiting',touch=False,linked=False,valid=True,piano=False)
case('Mac camera ready',touch=False,valid=True,playable=True,piano=False,enabled=True)
case('Mac camera active',touch=False,busy=True,valid=True,playable=True,piano=False)
program+='let cases=[\n'+',\n'.join(cases)+'\n]\nlet pass=cases.filter(agrees)\nprint("action and enablement",pass.count,"/",cases.count)\nfor c in cases where !agrees(c) { print("mismatch",c.name) }\n'
with tempfile.TemporaryDirectory() as tmp:
    path=pathlib.Path(tmp)/'main.swift'; path.write_text(program)
    subprocess.run(['swift',path],check=True)
