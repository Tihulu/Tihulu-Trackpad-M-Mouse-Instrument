const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// Match the normal host layout so Hand Studio keeps its real ../shared imports.
// The tests still choose and override their own gesture modules and tracker.
function gestureFixture(prefix) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  const directory = path.join(root, 'gesture');
  fs.mkdirSync(directory);
  const resources = path.join(__dirname, '../Resources');
  fs.mkdirSync(path.join(root, 'shared'));
  for (const name of ['song-import.mjs', 'song-import-core.mjs', 'song-import.css', 'song-search.mjs', 'world-scales.js']) {
    fs.copyFileSync(path.join(resources, 'shared', name), path.join(root, 'shared', name));
  }
  fs.mkdirSync(path.join(root, 'camera'));
  fs.copyFileSync(path.join(resources, 'gesture-player/scale-catalog.mjs'), path.join(root, 'camera/scale-catalog.mjs'));
  return {root, directory};
}

function gestureFixtureFiles(root) {
  const files = new Map();
  for (const folder of ['gesture', 'shared', 'camera']) {
    for (const name of fs.readdirSync(path.join(root, folder))) {
      const file = path.join(root, folder, name);
      if (fs.statSync(file).isFile()) files.set('/' + folder + '/' + name, file);
    }
  }
  return files;
}

module.exports = {gestureFixture, gestureFixtureFiles};
