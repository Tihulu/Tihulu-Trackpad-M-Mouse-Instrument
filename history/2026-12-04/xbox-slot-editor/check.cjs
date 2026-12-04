const fs=require('node:fs');
const check=(m,c,g)=>[m.includes('slot: $selectedGamepadSlot')&&m.includes('selection:$selectedGamepadSlot')&&c.includes('@Binding var slot: SensorSource'),m.includes('Button(GamepadFrame.slotLabel(source)) { openGamepadAssignments(for: source) }')&&m.includes('selectedGamepadSlot = source\n        jumpToInstrument("builder-gamepad-map")'),g.includes('slot: $slot')&&g.includes('_slot = State(initialValue: GamepadMapPresentation.initialSlot(in: group.patch))'),c.includes('        .onAppear {\n            repairCopyTarget()\n            loadSelection()')&&c.includes('.onChange(of:slot) { _ in repairCopyTarget(); loadSelection() }')];
const results=check(...["studio/Sources/NoSpeakerStudio/InstrumentBuilderView.swift","studio/Sources/NoSpeakerStudio/GamepadMappingPanel.swift","studio/Sources/NoSpeakerStudio/PerformanceGroupEditorView.swift"].map(p=>fs.readFileSync(p,'utf8')));
console.log(results);
if (!results.every(Boolean)) process.exitCode=1;
