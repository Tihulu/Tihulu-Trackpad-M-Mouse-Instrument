"""Replay the selected revision's Swift connect action with a recording socket.
Usage: python3 replay-pairing.py PATH_TO_CHECKOUT SHA [SHA...]
Requires Swift on PATH. The socket spy makes no network calls.
"""
from pathlib import Path
import subprocess
import sys
import tempfile

repo = Path(sys.argv[1]).resolve()
source = 'studio/Sources/NoSpeakerMobileCapture/MobileDepthXYZStage.swift'

def member(stage, name):
    lines = stage.splitlines()
    start = next(i for i, line in enumerate(lines) if line.startswith('    private ' + name))
    end = next(i for i in range(start + 1, len(lines)) if lines[i] == '    }')
    return '\n'.join(lines[start:end+1])

prefix = """
import Foundation
import NoSpeakerCore
enum Scene { case active, inactive }
enum Role: CaseIterable { case helper, instrument, hybrid }
enum MobileAirSensorSource { static var hasLiDAR = true }
final class MobileLANSocket {
    let selection: MobileLANSession.Selection
    init(endpoint: MobileLANEndpoint, selection: MobileLANSession.Selection) { self.selection = selection }
    func connect(invitation: String) -> Bool { MobileLANEndpoint.invitationBytes(invitation) != nil }
    func stop() {}
}
final class Stage {
    var scene = Scene.active
    var role = Role.helper
    var usesControls: Bool { role != .instrument }
    var volume = DepthXYZVolume()
    var axes = 7
    var socket: MobileLANSocket?
    var locked: Bool { socket != nil }
    var address = "https://192.168.1.2:9444/"
    var invitation = String(repeating: "a", count: 64)
    var status = ""
"""
suffix = """
    func attempt() { connect() }
}
var passed = 0
var count = 0
for role in Role.allCases {
    for name in ["ready", "near/far", "left/right", "no depth", "no axes", "inactive"] {
        let stage = Stage()
        let input = stage.invitation
        MobileAirSensorSource.hasLiDAR = name != "no depth"
        stage.role = role
        if name == "near/far" { stage.volume.farMeters = stage.volume.nearMeters + 0.05 }
        if name == "left/right" { stage.volume.right = 0.2; stage.volume.left = 0.8 }
        stage.axes = name == "no axes" ? 0 : 5
        if name == "inactive" { stage.scene = .inactive }
        stage.attempt()
        let expected = name == "ready" || (name == "no axes" && role == .instrument)
        var correct = expected ? stage.invitation.isEmpty && stage.locked : stage.invitation == input && !stage.locked
        if expected {
            switch (role, stage.socket?.selection) {
            case (.helper, .xyz(mask: 5)?), (.instrument, .keys?), (.hybrid, .hybrid(mask: 5)?): break
            default: correct = false
            }
        }
        count += 1
        if correct { passed += 1 } else { print("FAIL", role, name) }
    }
}
print("Connect action:", passed, "/", count)
if passed != count { exit(1) }
"""

def run(*args, **kwargs):
    return subprocess.check_output(args, cwd=repo, text=True, **kwargs).strip()

failure = False
for revision in sys.argv[2:]:
    sha = run('git', 'rev-parse', '--verify', revision+'^{commit}')
    # Build the actual core at the same revision as the extracted action.
    with tempfile.TemporaryDirectory() as work:
        root = Path(work)
        stage = run('git', 'show', sha+':'+source)
        # Reuse an existing checkout when possible; keep other revisions isolated.
        own = sha != run('git', 'rev-parse', 'HEAD')
        checkout = root / 'checkout' if own else repo
        if own:
            run('git', 'worktree', 'add', '--detach', str(checkout), sha)
        try:
            pkg = str(checkout / 'studio')
            subprocess.run(['swift', 'build', '--package-path', pkg, '-j', '4', '--target', 'NoSpeakerCore'], check=True, stdout=subprocess.DEVNULL)
            out = Path(run('swift', 'build', '--package-path', pkg, '--show-bin-path'))
            fixture = root / 'main.swift'
            setup = member(stage, 'var canPrepare:') if '    private var canPrepare:' in stage else ''
            fixture.write_text(prefix + setup + '\n' + member(stage, 'func connect()') + suffix)
            subprocess.run(['swiftc','-I',str(out/'Modules'),str(fixture),*sorted((out/'NoSpeakerCore.build').glob('*.o')),'-o',str(root/'test')],check=True)
            print(sha, flush=True)
            failure |= subprocess.run([root/'test']).returncode != 0
        finally:
            if own:
                run('git','worktree','remove','--force',str(checkout))
sys.exit(int(failure))
