# TIHULU Unified Desktop — first Electron integration

This is a **working cross-platform host** for the existing TIHULU web instruments, not a rewrite or a claim that the native Mac sensors have already been ported.

## Start

Install Node.js and npm, then run:

```sh
cd electron
npm install
npm run check
npm start
```

The dashboard supports English (default), Turkish and German. Stage, Performance, Pocket, Hand, Air Drums, Gamepad and Scale Piano open in separate reusable windows, so you can perform in several at the same time. The existing remote pages require a network connection. This version does not ship an offline sample bank or a packaged installer.

## macOS integration

The Electron Touch Bar shows navigation controls on supported Touch Bar Macs. **Musical Touch Bar note generation is not yet wired into the Swift MIDI engine.** The dashboard can open an already installed `/Applications/Tihulu Trackpad & M. Mouse Instrument.app` as a separate companion.

Force Touch trackpad multitouch/haptics, Magic Mouse touch data, lid angle, global capture and virtual CoreMIDI ports require a native Swift/XPC helper. They are **not implemented in this Electron host**; their capability states are explicit. Unsupported Macs and Windows/Linux will not show functioning sensors they do not have. Actual lid-angle support depends on Mac model; Touch Bar requires Touch Bar hardware.

## Next bridge contract

Implement a separately signed macOS helper with a versioned, authenticated local IPC protocol:
- `capabilities` — report available hardware, authorization and permission failures.
- `input.subscribe` — typed MIDI note, pitch bend, CC, touch and sensor events with monotonic timestamps.
- `output.midi` — virtual CoreMIDI destinations, channel routing and MPE voice allocation.
- `output.haptic` — trackpad haptic events; require explicit opt-in and hardware availability.
- `sensor.calibrate` — lid neutral/limits, touch calibration and graceful hardware fallback.
- `panic` — all notes off, sustain reset and pitch center across active destinations.

The existing Swift standalone app remains separately installable until this helper is ready. Pairing between Pocket and a DAW is handled by the existing web instrument and MIDI receiver, **not automatically added by Electron**. OS-level Bluetooth MIDI pairing is a distinct capability.

## Security / packaging

The local dashboard uses context isolation, a sandboxed renderer, a narrow preload API and an allowlist for TIHULU URLs. No arbitrary URL, command, file path or Node API is accepted from a remote studio page. Camera/microphone and MIDI permission decisions remain subject to Chromium and OS permission behavior. Before publishing installers, add platform-specific hardened-runtime signing/notarization (macOS), Windows signing, Linux packaging, dependency pinning, provenance and automated runtime tests.
