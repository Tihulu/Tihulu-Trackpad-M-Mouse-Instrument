import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import test from 'node:test';

test('the published Pocket import map and styles match their current content', () => {
  const script = new URL('../../tools/refresh-pocket-assets.py', import.meta.url);
  execFileSync('python3', [fileURLToPath(script), '--check'], {stdio:'pipe'});
});
