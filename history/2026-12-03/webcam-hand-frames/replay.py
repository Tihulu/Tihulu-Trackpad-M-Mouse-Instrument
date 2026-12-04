"""Compare the production webcam Helper frame conversion with instrumented synthetic Vision observations."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import tempfile


def replay(repo, rev, binary_dir, folder):
    name = 'studio/Sources/NoSpeakerStudio/BuilderCameraSource.swift'
    if rev == 'worktree':
        source = (repo / name).read_text()
    else:
        source = subprocess.check_output(['git', '-C', repo, 'show', f'{rev}:{name}'], text=True)
    start = source.index('            if helperMode {', source.index('.perform([request])'))
    end = source.index('            if dualMode {\n                guard let hands', start)
    template = Path(__file__).with_name('replay.swift').read_text()
    assert template.count('// INSERT_PRODUCTION_TRANSLATOR') == 1
    main = folder / 'main.swift'
    main.write_text(template.replace('// INSERT_PRODUCTION_TRANSLATOR', source[start:end]))
    binary = folder / 'replay'
    objects = sorted((binary_dir / 'NoSpeakerCore.build').glob('*.o'))
    assert objects
    subprocess.run(['swiftc', '-O', '-I', binary_dir / 'Modules', main, *objects, '-o', binary], check=True)
    trace_path = folder / 'trace'
    values = json.loads(subprocess.check_output([binary, trace_path], text=True))
    trace = trace_path.read_bytes()
    values['trace_sha256'] = hashlib.sha256(trace).hexdigest()
    print(json.dumps({'revision': rev, **values}), flush=True)
    assert len(trace.splitlines()) == values['frames'] == 980
    return values, trace


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('repo', type=Path)
    parser.add_argument('binary_dir', type=Path, help='SwiftPM NoSpeakerCore build directory')
    parser.add_argument('before')
    parser.add_argument('after', nargs='?')
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as temp:
        before, first = replay(args.repo, args.before, args.binary_dir, Path(temp))
        if args.after:
            after, second = replay(args.repo, args.after, args.binary_dir, Path(temp))
            assert first == second, 'Production sample, chord, confidence or timestamp changed'
            assert before['maxReadsPerHand'] == 2 and after['maxReadsPerHand'] == 1
            assert after['redundantReads'] == 0 and after['fullPairReads'] == after['fullPairFrames'] * 2
