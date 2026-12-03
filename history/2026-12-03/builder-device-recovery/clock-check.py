"""Run the actual clock cleanup method in isolation with a deterministic MIDI sink."""
import pathlib, subprocess, sys, tempfile
repo, rev = sys.argv[1:]
src = subprocess.check_output(['git','-C',repo,'show',rev+':studio/Sources/NoSpeakerStudio/StudioController.swift'],text=True)
start = src.index('    private func clearEnsembleClockDebt()')
end = src.index('\n    }',start)+6
method = src[start:end].replace('private func','func',1)
wrapper = """
enum Message { case stop }
final class Sink {
    var ok=false, sends=0
    func sendRealtime(_ message:Message)->Bool { sends += 1; return ok }
}
final class Host {
    var ensembleClockStopDebt=true, ensembleClockStatus="running"
    let ensembleClockMIDI=Sink()
""" + method + """
}
let host=Host()
let failed = !host.clearEnsembleClockDebt() && host.ensembleClockStopDebt && host.ensembleClockStatus.contains("Stop delivery failed")
host.ensembleClockMIDI.ok=true
let recovered = host.clearEnsembleClockDebt() && !host.ensembleClockStopDebt && host.ensembleClockStatus == "Clock idle"
let settled = host.clearEnsembleClockDebt() && host.ensembleClockMIDI.sends == 2
print("failed Stop retained:",failed,"successful retry clears notice:",recovered,"settled retry silent:",settled)
if !(failed && recovered && settled) { fatalError("clock retry state mismatch") }
"""
with tempfile.TemporaryDirectory() as d:
    p=pathlib.Path(d)/'clock.swift';p.write_text(wrapper.replace('fatalError("clock retry state mismatch")','exit(1)'))
    p.write_text('import Foundation\n'+p.read_text())
    sys.exit(subprocess.run(['swift',str(p)]).returncode)
