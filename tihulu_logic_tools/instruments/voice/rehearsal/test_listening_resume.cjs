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
        'import sys, zipfile',
        'from test_kit import RehearsalKitTests',
        'from test_build import pcm, hashlib, CASES',
        'from build import REFERENCES',
        'digest = hashlib.sha256(pcm()).hexdigest()',
        'REFERENCES.update({(lang, mode, digest): "Synthetic" for lang, mode, *_ in CASES})',
        'kit = RehearsalKitTests()',
        'kit.setUp()',
        'try:',
        '    kit.build_logic_kit()',
        '    with zipfile.ZipFile(kit.output) as archive: archive.extractall(sys.argv[1])',
        'finally: kit.doCleanups()'
      ].join('\n');
      execFileSync('python3', ['-c', fixture, directory], { cwd: __dirname });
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
  test('the listening summary names exactly the exported cards in both languages', async () => {
    const selection = page.locator('#listening-selection');
    const words = page.locator('#tr-speech-note');
    await words.fill('  ');
    await song.locator('.reference summary').click();
    await song.locator('.physical summary').click();
    await song.locator('[name=heard]').fill('Separate physical trial');
    assert.equal(await selection.textContent(), '0 / 4');
    assert.equal(await page.locator('#save').isDisabled(), true);

    await song.locator('[data-pitch=tr]').selectOption('unsure');
    assert.equal(await selection.textContent(), '1 / 4 · İngilizce şarkı');
    await words.fill('Synthetic words');
    await song.locator('textarea[id]').fill('Synthetic song');
    assert.equal(await selection.textContent(), '2 / 4 · Türkçe konuşma, İngilizce şarkı');
    await page.locator('#language').selectOption('en');
    assert.equal(await selection.textContent(), '2 / 4 · Turkish speech, English song');
    assert.deepEqual((await save()).observations.map(row => row.clip), ['tr-speech', 'en-song']);
  });

  test('the listening selection updates after opening a note, undo and clearing the last answer', async () => {
    const selection = page.locator('#listening-selection');
    await song.locator('[data-pitch=tr]').selectOption('unsure');
    const record = await save();
    await page.reload();
    await page.locator('#en-speech-note').fill('Other trial');
    await load(record);
    assert.equal(await selection.textContent(), '2 / 4 · İngilizce konuşma, İngilizce şarkı');
    await page.locator('#listening-undo').click();
    assert.equal(await selection.textContent(), '1 / 4 · İngilizce konuşma');
    await page.locator('#en-speech-note').fill('');
    assert.equal(await selection.textContent(), '0 / 4');
    assert.equal(await page.locator('#save').isDisabled(), true);
  });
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
  for (const language of ['tr', 'en']) {
    test(language + ' retains brief lyric disclosure on a partial listening export', async () => {
      await page.selectOption('#language', language);
      const card = page.locator('article[data-clip="' + language + '-song"]');
      const other = page.locator('#' + language + '-speech-note');
      await other.fill('Synthetic listening answer');
      // Keep native disclosure activations in one task to reproduce a coalesced toggle.
      await card.locator('.reference summary').evaluate(summary => {
        summary.click();
        summary.click();
      });
      const partial = await save();
      assert.equal(await card.locator('.reference').getAttribute('open'), null);
      assert.deepEqual((partial.openedSources || []).map(row => row.clip), [language + '-song']);
      assert.deepEqual(partial.observations.map(row => row.sourceTextOpened), [false]);

      await card.locator('textarea[id]').fill('Synthetic after disclosure');
      await card.locator('.reference summary').click();
      const answered = await save();
      assert.equal(answered.observations.find(row => row.clip === language + '-song').sourceTextOpened, true);
      assert.equal(answered.openedSources, undefined);
    });
  }
  test('partial download keeps unanswered source disclosure across import and undo', async () => {
    const answered = page.locator('#tr-speech-note');
    const source = song.locator('.reference summary');
    await source.click();
    await source.click();
    assert.equal(await page.locator('#save').isDisabled(), true);
    await answered.fill('Synthetic observation');
    const partial = await save();
    assert.deepEqual(partial.observations.map(row => row.clip), ['tr-speech']);
    assert.deepEqual(partial.openedSources, [{ clip: 'en-song', wavSHA256: await song.getAttribute('data-sha') }]);
    await page.reload();
    await load(partial);
    assert.deepEqual(await save(), partial);
    await page.locator('#listening-undo').click();
    assert.equal(await page.locator('#save').isDisabled(), true);
    assert.equal(await song.locator('.source-status').isVisible(), true);
    await song.locator('[data-pitch=tr]').selectOption('unsure');
    const continued = await save();
    assert.equal(continued.observations[0].sourceTextOpened, true);
    assert.equal(Object.hasOwn(continued, 'openedSources'), false);
  });

  for (const [ui, field] of [['tr', 'referenceScoreOpened'], ['en', 'referenceMidiRequested']]) {
    test(ui + ' records ' + field + ' independently of lyrics, answers and undo', async () => {
      await page.selectOption('#language', ui);
      const region = page.locator('#reference-melody');
      const target = region.locator('.score-target');
      await region.locator(':scope > summary').click();
      if (field === 'referenceScoreOpened') {
        await target.locator('summary').click();
        await target.locator('summary').click();
      } else {
        const [file] = await Promise.all([
          page.waitForEvent('download'), region.locator('a[download]').click()
        ]);
        assert.equal(file.suggestedFilename(), 'CHIMERA-Reference-Melody.mid');
      }
      assert.equal(await page.locator('#save').isDisabled(), true);
      assert.equal(await page.locator('#physical-save').isDisabled(), true);
      const pitch = song.locator('[data-pitch=' + ui + ']');
      await pitch.selectOption('unsure');
      const marked = await save();
      const other = field === 'referenceScoreOpened' ? 'referenceMidiRequested' : 'referenceScoreOpened';
      assert.equal(marked[field], true);
      assert.equal(Object.hasOwn(marked, other), false);
      assert.equal(marked.observations.length, 1);
      assert.equal(marked.observations[0].sourceTextOpened, false);

      await page.reload();
      await page.selectOption('#language', ui);
      await pitch.selectOption('down');
      const older = await save();
      assert.equal(Object.hasOwn(older, field), false);
      await load(marked);
      assert.equal(await pitch.inputValue(), 'unsure');
      assert.equal(await target.getAttribute('open'), null);
      await page.locator('#listening-undo').click();
      assert.equal(await pitch.inputValue(), 'down');
      await load(older);
      assert.deepEqual(await save(), { ...older, [field]: true });
    });
  }

  test('invalid cue metadata cannot change listening answers or introduce exposure', async () => {
    await song.locator('[data-pitch=tr]').selectOption('unsure');
    const original = await save();
    for (const fields of [
      { referenceScoreOpened: false }, { referenceMidiRequested: 'true' },
      { referenceScoreOpened: true, referenceMidiRequested: 1 },
      { referenceMidiRequested: true, unknownField: true }
    ]) {
      const bad = structuredClone(original);
      bad.observations[0].firstToSecondPitch = 'up';
      await load({ ...bad, ...fields });
      assert.match(await page.locator('#listening-status').innerText(), /eşleşmiyor/);
      assert.deepEqual(await save(), original);
    }
  });

  test('invalid unanswered disclosure leaves all responses and source flags untouched', async () => {
    const answered = page.locator('#tr-speech-note');
    await answered.fill('Earlier answer');
    const record = await save();
    const source = { clip: 'en-song', wavSHA256: await song.getAttribute('data-sha') };
    await answered.fill('Current draft');
    for (const openedSources of [[source, source], [{ ...source, wavSHA256: '0'.repeat(64) }],
      [{ clip: 'tr-speech', wavSHA256: record.observations[0].wavSHA256 }]]) {
      await load({ ...record, openedSources });
      assert.equal(await answered.inputValue(), 'Current draft');
      assert.equal(await song.locator('.source-status').isVisible(), false);
    }
  });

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

  async function importTwoSongs(language) {
    await page.locator('#language').selectOption(language);
    const turkish = page.locator('article[data-clip=tr-song]');
    const words = turkish.locator('textarea[id]');
    const pitch = song.locator('[data-pitch=' + language + ']');
    const original = '  Earlier draft\nSecond line  ';
    await words.fill('Saved words');
    await pitch.selectOption('unsure');
    await song.locator('.reference summary').click();
    const saved = await save();
    await page.reload();
    await page.locator('#language').selectOption(language);
    await words.fill(original);
    await pitch.selectOption('down');
    await load(saved);
    return { words, pitch, original };
  }

  for (const [language, edit] of [['tr', 'words'], ['en', 'pitch']]) {
    test(language + ' keeps the newer ' + edit + ' while undo restores the other song', async () => {
      const { words, pitch, original } = await importTwoSongs(language);
      if (edit === 'words') await words.fill('Later words');
      else await pitch.selectOption('up');
      const undo = page.locator('#listening-undo');
      assert.equal(await undo.isVisible(), true);
      await undo.click();
      const direction = edit === 'words' ? 'down' : 'up';
      assert.equal(await words.inputValue(), edit === 'words' ? 'Later words' : original);
      for (const ui of ['tr', 'en']) assert.equal(await song.locator('[data-pitch=' + ui + ']').inputValue(), direction);
      assert.equal(await song.locator('.source-status').isVisible(), true);
      assert.equal(await song.locator('.reference').getAttribute('open'), null);
      const exported = await save();
      assert.deepEqual(exported.observations.map(row => row.clip), ['tr-song', 'en-song']);
      assert.equal(exported.observations[0].note, edit === 'words' ? 'Later words' : original.trim());
      const english = exported.observations[1];
      assert.equal(english.note, '');
      assert.equal(english.firstToSecondPitch, direction);
      assert.equal(english.sourceTextOpened, true);
    });
  }

  test('editing all changed songs retires the final listening undo step', async () => {
    const { words, pitch } = await importTwoSongs('tr');
    const undo = page.locator('#listening-undo');
    await words.fill('New words');
    assert.equal(await undo.isVisible(), true);
    await pitch.selectOption('same');
    assert.equal(await undo.isVisible(), false);
    const exported = await save();
    assert.equal(exported.observations[0].note, 'New words');
    assert.equal(exported.observations[1].firstToSecondPitch, 'same');
  });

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
