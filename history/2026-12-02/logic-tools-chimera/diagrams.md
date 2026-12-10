# Logic Tools and CHIMERA — editable routing concepts

These are reconstructions of the chat diagrams, not proof of implemented or accepted routing.

## V1 — shared engine and optional modules

```mermaid
flowchart TD
  A["TIHULU Instrument / Basic and Pro / standalone"] <--> C["Shared Core: MIDI, MPE, scales, mapping, DSP"]
  C --> M["MIDI FX"]
  C --> I["Instruments"]
  C --> F["Audio FX"]
  C --> B["Optional Device Bridge: single hardware owner"]
  M --> L["Logic Pro"]
  I --> L
  F --> L
  B --> L
```

## V2 — combined families, host types and processing order

```mermaid
flowchart LR
  K["Keyboard / mapped device / MIDI region"] --> C["Composer (optional)"]
  C --> P["Performance: scale + tuning + helpers + MPE"]
  P --> I["Logic instrument or TIHULU Instruments / Voice"]
  I --> F["Optional audio FX"]
  F --> O["Audio output"]
  D["Drum pad / gamepad / phone"] --> R["Drums MIDI mapper or instrument"]
  R --> O
  B["Device Bridge: pair and assign"] --> K
  B --> D
```

Native aumi discovery and MIDI output require actual Logic verification. Scripter alternative must be labeled. Instrument and drum MIDI routes may need separate wrappers. Do not double-tune.

## Single pitch compositor

```mermaid
flowchart LR
  T["Note tuning offset"] --> S["Pitch composition in cents"]
  B["Per-note bend / shared keyboard wheel"] --> S
  V["Vibrato relative to tuned center"] --> S
  S --> R{"One tuning owner / known range"}
  R --> M["MPE member + verified separate master"]
  R --> N["Native independent voice tuning"]
  R --> W["Non-MPE: warning or compatible fallback"]
```

Shared master bend may be emitted separately only if receiver semantics and ranges are verified; never count it twice. Returning vibrato to zero preserves tuned offset.

## Six-player Jam

```mermaid
flowchart LR
  G1["Xbox 1"] --> A["Jam A / Bass"]
  G2["Xbox 2"] --> B["Jam B / Lead"]
  K["USB keyboard"] --> C["Direct or Jam C / Piano"]
  T["Trackpad drum pads"] --> D["Jam D / Drums I"]
  P["Phone 1 + optional Phone 2"] --> E["Jam E / Air Drums II"]
  TB["Touch Bar / alternate controller"] --> F["Jam F / Percussion or explicit Helper"]
  A --> L["Logic: separately filtered ports and tracks"]
  B --> L
  C --> L
  D --> L
  E --> L
  F --> L
```

Distinct source/port ownership; each MPE zone can use its own master/member channels, subject to physical host verification. Same note on different tracks, disconnect and scoped Stop must not affect other players. No duplicate direct+merged keyboard routing.

## Air Drums

```mermaid
flowchart TD
  P1["Phone 1: calibrated left/solo stick"] --> B["Authenticated LAN pairing and timestamped device slots"]
  P2["Optional phone 2: independent right stick"] --> B
  X["Optional kick / hat pedal, gamepad or Touch Bar"] --> B
  B --> G["Gesture zones / velocity / hysteresis / rearm"]
  G --> D["Drums mapping: kit, choke and ownership"]
  D --> I["Internal kit"]
  D --> E["External MIDI drum instrument"]
```

IMU motion/orientation is not absolute 3D tracking. No camera/mic required for motion mode; actual rates, latency and false triggers remain gated.

## CHIMERA voice output concept and current candidate distinction

```mermaid
flowchart TD
  M["Keyboard / Trackpad / Gamepad"] --> P["Performance: MPE / tuning / expression"]
  P --> V["CHIMERA: independent TR/EN voice instance"]
  V --> A["Logic normal audio"]
  V --> W["Offline dry WAV"]
  W --> S["H1/H2 speech analyzer or H3 Singing Voice"]
  A --> C["H4 opt-in Logic app capture; not per-track"]
  C --> S
  S --> G["Existing bounded scheduler and actuator safety"]
  G --> H["Force Touch trackpad"]
  V -. future per-track send .-> F["Haptic Send AU / selectable routes / choir"]
  F -.-> G
```

Normal audio remains enabled in H4. Haptic-only, per-track Haptic Send, simultaneous MIDI/haptic ownership and choir are future work. Real source fixture H5 is offline; it cannot prove an actuator or human intelligibility.
