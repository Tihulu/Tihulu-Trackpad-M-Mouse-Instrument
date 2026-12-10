# Two players sharing a remapped note

On exact #517, the additional [portable host replay](paired-owners.swift) configured a phone's first key and a tablet's last key to the same MIDI destination. It issued two source-specific invitations, checked both negotiated address rows, then sent v5 piano frames through the shipping PhysicalPatchRuntime. The first player held the note; the second joined. Disconnecting the first player had to preserve the second player's hold. The remaining peer lifted and disconnected.

The replay checked both phone-first and tablet-first order for all 128 note numbers, cycling channels 1–16. All 256 cases produced a single attack, zero premature releases and exactly one release on the advertised channel and note. All 512 host mapping rows matched. At the end both peer reservations were gone. These are portable host commands and negotiated rows. A connected CoreMIDI receiver and audible output were outside this fixture.

From the product checkout, using the repository-compatible Swift toolchain:

```sh
cd studio
swift build -c debug --build-tests
bin=$(swift build --show-bin-path)
swiftc -I "$bin/Modules" /path/to/paired-owners.swift "$bin"/NoSpeakerCore.build/*.swift.o -o /tmp/tihulu-paired-owners
/tmp/tihulu-paired-owners
```

This revision also passed the full local portable verification (1,538 Swift Testing + 133 XCTest), external SDK consumer, and 16 repository-index tests. The exact-head retrieval matrix found the expected files for all ten lexical cases. The new two-owner exercise has no previous comparable recorded percentage.
