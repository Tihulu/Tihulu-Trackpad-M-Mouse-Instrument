// Run with CHIMERA_BROWSER_TESTS=1 and Playwright's Chromium installed.
// CHIMERA_REHEARSAL_PAGE may point to a complete extracted START-HERE.html.
const { describe, test, before, after, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { execFileSync } = require('node:child_process');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const enabled = process.env.CHIMERA_BROWSER_TESTS === '1' || Boolean(process.env.CHIMERA_CHROMIUM || process.env.CHIMERA_REHEARSAL_PAGE);

describe('resume dry listening notes', { skip: !enabled }, () => {
  let browser, directory, entry, page, song;
  before(async () => {
    directory = await fs.mkdtemp(path.join(os.tmpdir(), 'chimera-listening-'));
    entry = process.env.CHIMERA_REHEARSAL_PAGE || path.join(directory, 'START-HERE.html');
    if (!process.env.CHIMERA_REHEARSAL_PAGE) {
      const fixture = [
        'from test_build import fixture, pcm, hashlib, build, CASES',
        'from build import REFERENCES',
        'digest = hashlib.sha256(pcm()).hexdigest()',
        'REFERENCES.update({(lang, mode, digest): "Synthetic" for lang, mode, *_ in CASES})',
        'print(build(fixture()))'
      ].join('\n');
      await fs.writeFile(entry, execFileSync('python3', ['-c', fixture], { cwd: __dirname }));
    }
    browser = await require('playwright').chromium.launch({ executablePath: process.env.CHIMERA_CHROMIUM });
  });
  after(async () => {
    await browser?.close();
    if (directory) await fs.rm(directory, { recursive: true, force: true });
  });
  beforeEach(async () => {
    page = await browser.newPage();
    await page.goto(pathToFileURL(path.resolve(entry)).href);
    song = page.locator('article[data-clip=en-song]');
  });
  afterEach(async () => { await page?.close(); });
  async function save() {
    const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
    return JSON.parse(await fs.readFile(await download.path(), 'utf8'));
  }
  async function load(record) {
    await page.locator('#listening-load').setInputFiles({
      name: 'chimera-listening-notes.json', mimeType: 'application/json',
      buffer: Buffer.isBuffer(record) ? record : Buffer.from(JSON.stringify(record))
    });
    await page.waitForFunction(() => !document.querySelector('#listening-load').files.length);
  }
  for (const [language, message] of [
    ['tr', 'Bu kaydın kaynak metni daha önce açıldı.'],
    ['en', 'The source text for this recording was previously opened.']
  ]) {
    test(language + ' shows previous source exposure on the affected recording after import and undo', async () => {
      await page.locator('#language').selectOption(language);
      const cue = song.getByText(message, { exact: true });
      const reference = song.locator('.reference summary');
      assert.equal(await cue.isVisible(), false);
      await reference.click();
      await reference.click();
      await cue.waitFor({ state: 'visible' });
      await song.locator('textarea[id]').fill('synthetic');
      const record = await save();

      await page.reload();
      await page.locator('#language').selectOption(language);
      assert.equal(await cue.isVisible(), false);
      await load(record);
      assert.equal(await cue.isVisible(), true);
      assert.equal(await song.locator('.reference').getAttribute('open'), null);
      await page.locator('#listening-undo').click();
      assert.equal(await cue.isVisible(), true);
      assert.equal(await page.locator('.source-status:visible').count(), 1);
    });
  }
  test('pitch-only answers and revealed source survive reopening across languages', async () => {
    await song.locator('[data-pitch=tr]').selectOption('unsure');
    await song.locator('.reference summary').click();
    await song.locator('.reference summary').click();
    const record = await save();
    assert.equal(record.observations[0].sourceTextOpened, true);
    await page.reload();
    await page.locator('#language').selectOption('en');
    await load(record);
    assert.equal(await song.locator('[data-pitch=en]').inputValue(), 'unsure');
    assert.equal(await song.locator('.reference').getAttribute('open'), null);
    assert.deepEqual(await save(), record);
  });
  test('an earlier note retains subsequent reveal, omitted answers and physical drafts', async () => {
    await page.locator('#en-song-note').fill('synthetic');
    const record = await save();
    assert.equal(record.observations[0].sourceTextOpened, false);
    await page.locator('#tr-song-note').fill('different draft');
    await song.locator('.physical summary').click();
    await song.locator('[name=heard]').fill('physical draft');
    await song.locator('.reference summary').click();
    await song.locator('.reference summary').click();
    await page.locator('#en-song-note').fill('later text');
    await load(record);
    assert.equal(await page.locator('#en-song-note').inputValue(), 'synthetic');
    assert.equal(await page.locator('#tr-song-note').inputValue(), 'different draft');
    assert.equal(await song.locator('[name=heard]').inputValue(), 'physical draft');
    assert.equal((await save()).observations.find(row => row.clip === 'en-song').sourceTextOpened, true);
  });
  for (const language of ['tr', 'en']) {
    test(language + ' recovers the prior transcription and pitch without erasing source exposure', async () => {
      await page.locator('#language').selectOption(language);
      const note = page.locator('#en-song-note');
      const pitch = song.locator('[data-pitch=' + language + ']');
      await note.fill('Saved response');
      await pitch.selectOption('unsure');
      await song.locator('.reference summary').click();
      const saved = await save();
      await page.reload();
      await page.locator('#language').selectOption(language);
      const original = '  Current draft\nSecond line  ';
      await note.fill(original);
      await pitch.selectOption('down');
      await load(saved);
      await load(saved);
      await page.locator('#tr-speech-note').fill('Different unfinished trial');
      assert.equal(await page.locator('#listening-undo').count(), 1);
      await page.locator('#listening-undo').click();
      assert.equal(await note.inputValue(), original);
      assert.equal(await pitch.inputValue(), 'down');
      assert.equal(await page.locator('#tr-speech-note').inputValue(), 'Different unfinished trial');
      const restored = (await save()).observations.find(row => row.clip === 'en-song');
      assert.equal(restored.sourceTextOpened, true);
    });
  }

  test('a malformed import preserves the recovery step and an edit to the target retires it', async () => {
    const field = page.locator('#en-song-note');
    await field.fill('Saved response');
    const saved = await save();
    await field.fill('Later response');
    await load(saved);
    const invalid = structuredClone(saved);
    invalid.observations[0].note = 'unrepresentable\r\nline ending';
    await load(invalid);
    assert.equal(await field.inputValue(), 'Saved response');
    const undo = page.locator('#listening-undo');
    await undo.click();
    assert.equal(await field.inputValue(), 'Later response');
    await load(saved);
    await field.fill('New local edit');
    assert.equal(await undo.isVisible() && await undo.isEnabled(), false);
    assert.equal((await save()).observations[0].note, 'New local edit');
  });

  test('accepts UTF-8 BOM and rejects a corrupted listening note without losing undo', async () => {
    const field = page.locator('#en-song-note');
    await field.fill('Önceki kayıt');
    const saved = await save();
    const bytes = Buffer.from(JSON.stringify(saved));
    await field.fill('Local draft');
    await load(Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), bytes]));
    assert.equal(await field.inputValue(), 'Önceki kayıt');
    const offset = bytes.indexOf(Buffer.from('Önceki kayıt'));
    assert.notEqual(offset, -1);
    bytes[offset] = 0xff;
    await load(bytes);
    assert.match(await page.locator('#listening-status').innerText(), /eşleşmiyor/);
    assert.equal(await field.inputValue(), 'Önceki kayıt');
    await page.locator('#listening-undo').click();
    assert.equal(await field.inputValue(), 'Local draft');
  });

  test('invalid records leave every card intact', async () => {
    await page.locator('#en-song-note').fill('current answer');
    const baseline = await save();
    for (const change of [
      r => { r.tihuluCommit = 'other'; },
      r => { r.evidence = 'physical-trackpad-user-observation'; },
      r => { r.observations[0].wavSHA256 = 'wrong'; },
      r => { r.observations[0].firstToSecondPitch = 'invalid'; },
      r => { r.observations[0].sourceTextOpened = 'false'; },
      r => { r.observations[0].other = true; },
      r => { r.observations.push(r.observations[0]); },
      r => { r.observations[0].note = 'x'.repeat(2001); },
      r => { r.observations.push(null); }
    ]) {
      const changed = structuredClone(baseline);
      changed.observations[0].note = 'would overwrite';
      change(changed);
      await load(changed);
      assert.match(await page.locator('#listening-status').innerText(), /eşleşmiyor/);
      assert.deepEqual(await save(), baseline);
    }
  });
  test('a local edit wins over a slow import', async () => {
    await page.locator('#en-song-note').fill('first');
    const record = await save();
    await page.evaluate(() => {
      const readBytes = File.prototype.arrayBuffer;
      File.prototype.arrayBuffer = async function () {
        await new Promise(resolve => { window.completeRead = resolve; });
        return readBytes.call(this);
      };
    });
    await page.locator('#listening-load').setInputFiles({
      name: 'notes.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(record))
    });
    await page.waitForFunction(() => !!window.completeRead);
    await page.locator('#en-song-note').fill('new edit');
    await page.evaluate(() => window.completeRead());
    assert.match(await page.locator('#listening-status').innerText(), /korundu/);
    assert.equal((await save()).observations[0].note, 'new edit');
  });
});
