const fs=require('node:fs');
const check=(v,c)=>[v.includes('GamepadFrame.slotLabel(preview.source)) to \\(GamepadFrame.slotLabel(preview.target))')&&v.includes('presenting: pendingCopy'),v.includes('preview.replacedRouteCount). \\(channel)')&&v.includes('Keep the source MIDI channels.'),v.includes('guard let next = preview.result(for: patch)')&&c.includes('current == original ? copied : nil'),v.includes('Button("Cancel", role: .cancel) { pendingCopy = nil }')&&v.includes('if preview.replacedRouteCount > 0 {')];
const results=check(...["studio/Sources/NoSpeakerStudio/GamepadMappingPanel.swift","studio/Sources/NoSpeakerCore/GamepadMappingEditor.swift"].map(p=>fs.readFileSync(p,'utf8')));
console.log(results);
if (!results.every(Boolean)) process.exitCode=1;
