// Run from the product root with Node.
const fs = require('node:fs');
const paths = [
  "studio/Sources/NoSpeakerMac/BuilderGamepadSource.swift",
  "studio/Sources/NoSpeakerStudio/StudioController.swift",
  "studio/Sources/NoSpeakerStudio/InstrumentBuilderView.swift"
];
const check = (a,s,b)=>[a.includes('self.eventToken == token, self.isBound(source)')&&a.includes('guard bound.isEmpty, eventToken == nil'),s.includes('if !builderGamepads.isBound(source) { detached.append(source) }')&&s.includes('patchGamepadPollSources.removeAll { detached.contains($0) }')&&s.includes('releaseGamepads(departing,now:'),s.includes('disconnectedBuilderGamepads.append(contentsOf: detached)')&&s.includes('patchGamepadPollSources = []\n        disconnectedBuilderGamepads = []'),b.includes('studio.disconnectedBuilderGamepads.map')&&b.includes('Stop Builder to bind a replacement.')];
const results = check(...paths.map(p => fs.readFileSync(p, 'utf8')));
console.log(results);
if (results.includes(false)) process.exitCode = 1;
