# Editable MIDI, Helper and CHIMERA diagrams

These Mermaid sources reconstruct the technical diagrams shown in the conversation. They describe intended routes and verified source-level candidates, not a claim of physical delivery or audio quality. Use the actual named ports, and never route a track to both the raw keyboard and translated World output.

## Physical keyboard + surface Helper (Logic Scripter receiver)

```mermaid
flowchart TD
  K["Physical MIDI keyboard: notes, wheel, CC1, pedal"] --> W["Tihulu World session: member tuning + master ownership"]
  H["Trackpad / Magic Mouse: bend, vibrato, expression, sustain"] --> W
  G["Gamepad Helper: separate owner"] --> W
  W --> L["Tihulu World Keyboard Logic Out"]
  L --> S["Logic Scripter: World Live"]
  S --> I["Receiving Logic instrument"]
```

Notes/tuning metadata and master performance are separate. Existing Logic native-sustain behavior preserves independent pedal ownership. Physical listening and control tests remain required.

## One-controller drum + Helper hybrid

```mermaid
flowchart TD
  X["Xbox controller"] --> D["Buttons: 8 drum notes, CH 10"]
  X --> H["Sticks and triggers: Helper"]
  D --> B["TIHULU Instrument Builder"]
  B --> DR["Logic drum kit"]
  H --> O["Original active World session, master CH 1"]
  O --> R["Selected World performance port"]
  R --> M["Melodic receiver"]
```

| Xbox control | Default action |
|---|---|
| A/B/X/Y | Kick/snare/closed hat/open hat (MIDI 36/38/42/46) |
| LB/RB | Clap/tom (39/47) |
| D-pad up/down | Crash/ride (49/51) |
| Left stick X | Pitch bend |
| Right stick Y | Modulation CC1 |
| LT | Filter CC74 |
| RT | Sustain CC64 intent |

Hybrid drum channel is 10; Helper channel is separately selectable and cannot equal 10. For direct World attachment, prepare single controller, master CH1, MIDI only, and original active session. #477 adds the Logic attachment; #481 extends it to the explicit raw native MPE performance mode. No fallback on keyboard loss. Local Trackpad haptic sound is not a sampled drum kit.

## Three explicit World receiver choices

```mermaid
flowchart TD
  K["Physical keys + World scale / cent edits"] --> R{"Receiver selected before Start"}
  R --> L["Legacy Native MPE"]
  R --> S["Logic Scripter + Native Sustain"]
  R --> N["Native MPE + Helpers"]
  L --> LP["World Keyboard MPE Out: member bends / notes; local sustain"]
  S --> SP["World Keyboard Logic Out: master controls and receiver CC64"]
  SP --> SC["World Live Scripter / note detune"]
  N --> NP["World Keyboard MPE Out: member notes + independent master controls"]
  NP --> AU["CHIMERA Preview or native MPE receiver, ±2"]
  H["Keyboard wheel / Surface Helper / Gamepad"] --> N
  H --> S
```

The same raw MPE port is used for legacy and performance choices, but session capability is frozen at Start. Native MPE + Helpers keeps local pedal owners in Tihulu; last owner release sends delayed member Note Off. No external CC64 in that mode. Member channels 2–16 carry tuning; CH1 carries master bend/CC. No Scripter on the CHIMERA native MPE track.

## CHIMERA multilingual and microtonal voice

```mermaid
flowchart TD
  T["Per-instance lyrics / EN TR FI"] --> P["Off-audio-thread native phonetic preparation"]
  K["Makam / custom cents / keyboard notes"] --> M["Native MPE ±2, member tuning"]
  H["Surface / Gamepad / physical wheel"] --> C["Master bend, CC1 / 7 / 11 / 74"]
  P --> V["Monophonic voice engine"]
  M --> V
  C --> V
  V --> A["Logic software-instrument track"]
  A --> Q["Independent instances for choir"]
```

Upstream standard member range ±48 remains available. Tihulu ±2 matches the raw tuning sender. CC1 smoothed live vibrato, CC7×CC11 gain and CC74 brightness are #482 additions; they do not replace the tuning ratio. CC4 wah, channel-aware same-anchor overlaps, Relative Helper and actual voice/cents measurement are not accepted yet.

## Window structure target (#483)

```mermaid
flowchart TD
  W["NSWindow"] --> S["Unobscured contentLayoutRect intersected with parent"]
  S --> L["Stable native child hosting controller"]
  L --> SB["Sidebar: pinned Home, scroll list, pinned density/footer"]
  L --> TB["Pinned safety transport: Stop / Panic"]
  L --> DE["Bounded scrollable secondary transport"]
  L --> CH["Optional bounded chord strip"]
  L --> PG["Remaining page viewport: independent scroll"]
```

This is the proposed shell structure, not a captured image or proof that the original physical defect is resolved.
