"""Check the view wiring of the persistent Builder session action, independently of navigation."""
import re
import sys
from pathlib import Path
src = Path(sys.argv[1]).read_text()
bar = src.partition('private var builderSessionBar: some View {')[2].partition('private var instrumentChooser')[0]
checks = {
    'attached outside scrolling content': '.safeAreaInset(edge: .bottom, spacing: 0) { builderSessionBar }' in src,
    'only running Builder exposes Stop': 'if studio.patchRunning && !studio.groupGamepadsRunning {' in bar,
    'stale Stop checks current owner': bool(re.search(r'guard studio.patchRunning, !studio.groupGamepadsRunning else \{ return \}\s*studio.stopInstrumentPatch\(\)',bar)),
    'no unguarded Stop in other Play Setup sections': src.replace('else { studio.stopInstrumentPatch() }','',1).count('studio.stopInstrumentPatch()') == bar.count('studio.stopInstrumentPatch()') == 1,
    'failed release exposes existing retry and reason': 'else if let notice = studio.builderDeviceRecoveryNotice' in bar and 'Text(notice)' in bar and 'studio.retryStoppedBuilderOutput()' in bar,
}
for name, passed in checks.items():
    print('PASS' if passed else 'FAIL', name)
assert all(checks.values())
