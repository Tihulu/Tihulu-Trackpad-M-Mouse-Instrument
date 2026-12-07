# Touch Bar and Lid Pedal

Place **Tihulu Touch Bar** and **Tihulu Lid Pedal** before **Tihulu Scale Piano** on a REAPER track. Monitor the track when using an external MIDI input. The first two plug-ins send MIDI and pass audio through. Scale Piano plays the resulting notes. Any downstream instrument that accepts the selected channel can also receive the controllers. In Logic Pro, insert the Audio Unit versions of Touch Bar and Lid Pedal in the instrument channel strip’s **MIDI FX** slots, with Scale Piano in its **Instrument** slot.

## Play the Touch Bar

- Press or drag across the eight on-screen keys. **Bottom note** sets the lowest MIDI note and defaults to 60 (C4). The eight keys follow a major scale up to the octave.
- On a Mac with a physical Touch Bar, open the editor and click **Use physical Touch Bar**. Keep the editor in focus. Play the eight keys on the strip. Multiple fingers can hold notes.
- Tap **Controls** on the strip for **Ribbon**, **Hold** and **Latch**. The ribbon sends the destination selected under **Controller**. **Hold** engages CC64 while touched. **Latch** toggles it. Tap **Keys** to return. Switching pages or moving focus away releases the physical notes and restores the underlying control values. A DAW’s window and Touch Bar settings can affect which contextual bar macOS displays.
- The on-screen **Position**, **Hold sustain** and **Latch sustain** work with a mouse. Set **Channel** for locally generated MIDI. Existing incoming MIDI retains its channel. **Release** ends this instance’s local performance.

## Play the lid pedal

- Choose a destination under **Controller**. Lid Pedal defaults to expression (CC11). **Manual angle** simulates a hinge between 5° and 175°. **Closed angle** and **Open angle** set the ends of its travel. The open angle must exceed the closed angle. **Reverse lid direction** swaps the two ends.
- On a compatible MacBook, click **Start lid sensor** in the editor. It queries the matching Apple HID sensor and enables it only after a valid angle report. The editor samples it ten times per second. **Stop lid sensor**, closing the editor or a loss of valid readings ends the hardware session. **Manual angle** and the host-automatable **Position** work independently of a physical sensor. The project’s development model Mac14,7 did not report this continuous angle sensor in its hardware inventory. [Hardware acceptance](../../docs/PRODUCT_ACCEPTANCE.md)
- Move **Position** to send the selected control directly, or automate the parameter in the DAW. The available destinations are modulation (CC1), expression (CC11), filter (CC74), wah (CC4), sustain (CC64) and 14-bit pitch bend. Sustain switches at the midpoint. Notes come from a keyboard, Touch Bar or a MIDI clip. To hear a wah or filter change, map its CC in the receiving instrument or effect.

## Use the Swift app’s saved layouts

For custom Touch Bar zones, chord banks, saved layouts, the Builder ribbon or the app’s haptic routes, generate the performance in the existing Mac app. In **Play Setup → Mac controls**, choose **Touch Bar** or **Lid pedal**. Set **Piano and controller output** or **Pedal output** to **MIDI**, then click **Enable MIDI output** if shown. In the DAW enable **NoSpeaker Touch MIDI Out** as a MIDI input, select it on the track and turn on monitoring. For a Touch Bar setup already using **Both**, arm the Touch Bar output in the Mac app and select **TIHULU Touch Bar** in the DAW. Select one source for a given performance to avoid doubling notes.

The plug-ins pass the incoming MIDI through. Set the app’s MIDI channel and mapping in the app. **Channel** and **Controller** in the plug-in affect gestures generated in that instance. The standalone app can stay in focus for its physical Touch Bar layout while the DAW records the virtual MIDI port. The direct plug-in workflow uses the focused plug-in editor.

## Implementation notes

The VST3 versions have matching mono/stereo input and output buses and an event input/output. A host must forward MIDI or VST3 controller events between inserts. The AU versions register as MIDI processors. Incoming notes keep their sample offsets. UI and physical events enter at the first sample of the next processed block. DAW sessions store the chosen parameters. Reopening a project requires a new click to start direct lid access.

The read-only lid adapter follows the native app’s Apple HID signature and report layout, based on independent research published by Sam Gold in LidAngleSensor (Apache-2.0). [Native adapter notes](../../studio/docs/MULTISURFACE_TOUCHBAR_TILT.md) · [Upstream sensor research](https://github.com/samhenrigold/LidAngleSensor)

For a physical acceptance check, monitor MIDI output and test both Touch Bar pages, two overlapping notes, hold and latch across a page change, lid minimum/maximum, changing the active editor, and closing the editor while playing. The standalone routing tests exercise source ownership and cleanup. Host tests check the compiled plug-ins’ MIDI/audio behavior separately from device acceptance.
