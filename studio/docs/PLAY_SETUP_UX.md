# Play Setup follows device, role, connection and sound

This draft reorganizes the native setup screen around a player's next action.
It uses the existing Builder, Instrument Groups, pairing and output controllers.
Selecting a card changes the visible setup guidance. Prepare, Connect and Start
remain explicit actions at their relevant steps.

## The first screen

Four adaptive device cards lead to Phone, Tablet, Xbox / gamepad and LiDAR.
Each card states its connection method. The selected card has a checkmark and
accent border. Four secondary menus retain Webcam Music, other instruments,
Jam/groups, and editing/presets. Their editors open on demand.

The next section explains the selected device's musical role and its immediate
action. Connection and sound appear before raw MIDI routes and preset editors.
Templates, assignments, shared routing, simulation options and diagnostics expand
when requested. Menu navigation opens the relevant disclosure before scrolling.

| Device | Role and first action | Connection | Sound |
| --- | --- | --- | --- |
| Phone / Tablet | Prepare note strips, drum pads or an effects pedalboard, or continue with the current assignment. | Private browser invitation on the Mac's network with certificate trust and a Mac connection check. | DAW MIDI or an explicitly labelled silent input check. Camera and Air Drums also offer browser sound modes. |
| Xbox / gamepad | Prepare melody, drums, Helper, combined drums/Helper or a controller duo. Find and bind the actual controller. | USB or macOS Bluetooth with one distinct controller per mapped slot. | DAW instrument and/or supported Force Touch trackpad output, including per-controller choices. |
| LiDAR | Choose or create an instrument group, then edit distance-controlled notes, effects or both. | Supported depth hardware and the native companion. Live Group Remote follows the build gate. | The group's receiving DAW instrument. Near/far calibration happens on the device. |

Phone and tablet role presets call the existing note-strip, drum-pad and
pedalboard factories. Phone note strips use channel 1, tablet note strips use
channel 2, drum pads use channel 10, and pedalboard controls use channel 1.
Endpoint creation belongs to the explicit connection flow. Replacing an unsaved
Builder draft uses the existing confirmation.

## State and recovery

The connection label derives from actual listener readiness, paired browser
count or available/selected gamepads. The LiDAR card reports the native companion
requirement or design-only availability of the current build.

The sound summary uses the selected output and, when split output is requested,
the validated `GamepadOutputPlan`. A running session uses its frozen output
selection. An invalid split plan asks for review. Selecting MIDI states that a
receiving DAW instrument must be armed.

`RemoteLoopbackPanel` stays in the session view under its existing input-source
conditions, outside editing disclosures and selected-device branches. Its mounted
view owns the invitation and split-player selection throughout navigation. Group
remote pairing also sits outside the group catalogue disclosure. Active group
Stop and cleanup controls stay visible when that catalogue is collapsed.

The native pairing button retains its identity when recovery becomes available
or its next-action label changes. Cleanup retry and pairing each have explicit
actions. The Builder Stop bar, group Stop/retry controls and global Escape provide
session cleanup. Panic Stop is also visible at the top of Play Setup.

## Verification

- Portable role tests verify the two supported Builder mobile sources, note
  pitches/channels, drum targets, control-only Helper mappings, and rejection of
  sources belonging to other setup flows.
- The native window audit measures all four device cards and all four secondary
  menus in the actual Basic/Pro scene at its three supported window sizes and
  two window styles. The measured frames belong to visible menu controls.
- The native pairing-focus fixture exercises cleanup retry, explicit pairing,
  and a contextual label change while retaining the same focused native button.
- Native compilation and window execution run in macOS CI. Physical phone,
  controller and depth hardware checks require device acceptance.
