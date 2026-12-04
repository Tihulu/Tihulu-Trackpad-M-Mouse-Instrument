const fs=require('node:fs');
const check=(m,c)=>{const a=m.split('Menu("Advanced Builder") {')[1]?.split('.background(StudioLayoutMarker')[0]||'';return [
 /Button\("Edit routes"\)\s*\{\s*jumpToInstrument\("builder-route-editor"\)\s*\}/.test(a)&&m.split('.id("builder-route-editor")').length===2,
 /Button\("Performance diagnostics"\)\s*\{\s*performanceDiagnosticsExpanded = true\s+jumpToInstrument\("builder-performance-diagnostics"\)\s*\}/.test(a)&&m.includes('isExpanded: $performanceDiagnosticsExpanded')&&m.split('.id("builder-performance-diagnostics")').length===2,
 a.length>0&&m.includes('Button("Refresh timing") { performanceReport = studio.builderPerformanceReport() }')&&m.includes('.safeAreaInset(edge: .bottom, spacing: 0) { builderSessionBar }')&&!a.includes('studio.'),
 m.includes('StudioLayoutMarker("play-setup-advanced-builder")')&&c.includes('("play-setup-advanced-builder", "ADVANCED_BUILDER_ENTRY")')
]};
const results=check(...["studio/Sources/NoSpeakerStudio/InstrumentBuilderView.swift","studio/Sources/NoSpeakerStudio/ContentView.swift"].map(p=>fs.readFileSync(p,'utf8')));
console.log(results);
if (!results.every(Boolean)) process.exitCode=1;
