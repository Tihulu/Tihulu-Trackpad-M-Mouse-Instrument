"""Publish the Hand module graph with immutable names, preserving Air Drums."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import re

DIRECTORY = Path(__file__).resolve().parents[1] / 'docs' / 'camera'
VERSION = re.compile(r'\.[0-9a-f]{40}(?=\.(?:mjs|js|css)$)')
REFERENCE = re.compile(r'''(["'])(\./[^"'\n]+?\.(?:mjs|js|css))(\?[^"'\n]*)?\1''')


def publish(revision=None, check=False):
    metadata_path = DIRECTORY / 'source.json'
    metadata = json.loads(metadata_path.read_text())
    previous = metadata['sourceRevision']
    revision = revision or previous
    if not re.fullmatch('[0-9a-f]{40}', revision):
        raise ValueError('Use the full source commit SHA for --revision.')
    independent = {name: target for name, target in metadata['versionedAssets'].items()
                   if f'.{previous}.' not in target}
    sources = {p.name: p.read_text() for p in DIRECTORY.iterdir()
               if p.is_file() and p.suffix in ('.mjs', '.js', '.css')
               and not VERSION.search(p.name)}
    names = {name: str(Path(name).with_suffix(f'.{revision}{Path(name).suffix}'))
             for name in sources}

    def replace(match):
        quote, url, query = match.groups()
        name = VERSION.sub('', url[2:])
        return quote + './' + names[name] + (query or '') + quote if name in names else match[0]

    updates = {}
    for name, source in sources.items():
        compiled = REFERENCE.sub(replace, source)
        updates[names[name]] = compiled.encode()
        # Air Drums retains its independent, previously published entry graph.
        updates[name] = ((DIRECTORY / independent[name]).read_bytes()
                         if name in independent else compiled.encode())
    updates['index.html'] = REFERENCE.sub(replace, (DIRECTORY / 'index.html').read_text()).encode()
    if revision != previous:
        metadata['upstreamSourceRevision'] = previous
    metadata['sourceRevision'] = revision
    metadata['sourceURL'] = ('https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/tree/'
                             + revision + '/docs/camera')
    metadata['versionedAssets'] = {**names, **independent}
    files = {str(p.relative_to(DIRECTORY)): p.read_bytes() for p in DIRECTORY.rglob('*')
             if p.is_file() and p != metadata_path}
    files.update(updates)
    metadata['files'] = {name: sha256(value).hexdigest() for name, value in sorted(files.items())}
    updates['source.json'] = (json.dumps(metadata, indent=2, sort_keys=True) + '\n').encode()
    changes = [name for name, value in updates.items()
               if not (DIRECTORY / name).exists() or (DIRECTORY / name).read_bytes() != value]
    if check and changes:
        raise SystemExit('Hand asset graph needs refresh: ' + ', '.join(changes[:8]))
    if not check:
        for name in changes:
            (DIRECTORY / name).write_bytes(updates[name])
    return changes


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--revision', help='Source commit to use for immutable filenames')
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    changed = publish(args.revision, args.check)
    if changed:
        print(f'Refreshed {len(changed)} Hand assets.')
