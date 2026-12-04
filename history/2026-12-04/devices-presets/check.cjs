const fs=require('node:fs');
const check=(builder, shell) => {
 const chooser = builder.split("private var instrumentChooser:")[1].split("private func jumpToInstrument")[0];
 const menu = chooser.split('Menu("Devices & Presets") {')[1]?.split('.background(StudioLayoutMarker')[0] || '';
 const route = (label, anchor, expand = '') => {
   const body = menu.split('Button("' + label + '") {')[1]?.split('}')[0]?.trim().replace(/\s+/g,' ');
   return body === (expand + 'jumpToInstrument("' + anchor + '")') && builder.split('.id("' + anchor + '")').length === 2;
 };
 return {
   connect: route('Connect a device', 'builder-device-setup'),
   saved: route('Saved instrument', 'builder-saved-instrument') && builder.includes('Button("Revert draft") { replaceDraft(with: studio.savedInstrumentPatch) }') && builder.includes('if dirty {\n            pendingReplacement = replacement'),
   templates: route('Instrument templates','builder-templates','templatesExpanded = true ') && builder.includes('DisclosureGroup("Instrument templates", isExpanded: $templatesExpanded)'),
   geometry: chooser.includes('StudioLayoutMarker("play-setup-devices-presets")') && shell.includes('("play-setup-devices-presets", "DEVICES_PRESETS_ENTRY")')
 };
};
const results=check(...["studio/Sources/NoSpeakerStudio/InstrumentBuilderView.swift","studio/Sources/NoSpeakerStudio/ContentView.swift"].map(p=>fs.readFileSync(p,'utf8')));
console.log(results);
if (!Object.values(results).every(Boolean)) process.exitCode=1;
