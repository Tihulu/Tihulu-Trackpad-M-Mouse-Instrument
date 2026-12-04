import NoSpeakerCore

// Link against the candidate's compiled NoSpeakerCore module.
for mask in 0..<16 {
    var notes = PatchOutputLedger(), selectors = MIDISelectorCleanup()
    var clockPending = true
    let notesOut = [3, 5].map { SensorDestination(.note, channel: $0, number: 60) }
    for target in notesOut {
        precondition(notes.deliver(.init(target, value: 100), send: { _ in true }))
    }
    let selector = SensorDestination(.controlChange, channel: 7, number: 101)
    let setup = [SensorCommand(selector, value: 0),
                 SensorCommand(.init(.controlChange, channel: 7, number: 100), value: 0)]
    precondition(!selectors.configure(setup, send: { $0.destination.number == 101 }))
    precondition(!selectors.isEmpty)
    var sent: [SensorDestination] = [], clockSends = 0
    func retry(_ failures: Int) -> BuilderStopSequence.Result {
        BuilderStopSequence.release(notes: {
            let released = notes.releaseAll { command in
                precondition(command.value == 0)
                sent.append(command.destination)
                let i = notesOut.firstIndex(of: command.destination)!
                return failures & (1 << i) == 0
            }
            let cleared = selectors.releaseAll { command in
                precondition(command.value == 127 && command.destination.channel == 7)
                sent.append(command.destination)
                return failures & 4 == 0
            }
            return released && cleared
        }, clock: {
            if clockPending { clockSends += 1; clockPending = failures & 8 != 0 }
            return !clockPending
        })
    }
    let first = retry(mask)
    precondition((first.pendingRecoveryNotice == nil) == (mask == 0))
    sent.removeAll(); clockSends = 0
    precondition(retry(0).complete)
    let expectedNotes = notesOut.enumerated().filter { mask & (1 << $0.offset) != 0 }.map { $0.element }
    let expectedSelectors = mask & 4 == 0 ? [] : [101,100].map { SensorDestination(.controlChange, channel: 7, number: $0) }
    precondition(sent == expectedNotes + expectedSelectors)
    precondition(clockSends == (mask & 8 == 0 ? 0 : 1))
    sent.removeAll(); clockSends = 0
    precondition(retry(0).complete && sent.isEmpty && clockSends == 0)
}
print("PASS: 16/16 note, selector and clock failure combinations; no redundant successful destination on retry.")
