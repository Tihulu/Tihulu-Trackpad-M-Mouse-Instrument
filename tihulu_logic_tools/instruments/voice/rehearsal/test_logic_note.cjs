// Run with CHIMERA_CHROMIUM or CHIMERA_BROWSER_TESTS=1.
// CHIMERA_REHEARSAL_PAGE may point to a complete extracted Logic kit.
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');

const enabled = process.env.CHIMERA_BROWSER_TESTS === '1' || Boolean(process.env.CHIMERA_CHROMIUM || process.env.CHIMERA_REHEARSAL_PAGE);
describe('Logic rehearsal observation', { skip: !enabled }, () => {
  let browser, directory, entry;
  before(async () => {
    directory = await fs.mkdtemp(path.join(os.tmpdir(), 'chimera-logic-'));
    entry = process.env.CHIMERA_REHEARSAL_PAGE || path.join(directory, 'START-HERE.html');
    if (!process.env.CHIMERA_REHEARSAL_PAGE) {
      execFileSync('python3', ['-c', [
        'import hashlib, sys, zipfile',
        'from unittest.mock import patch',
        'from build import H5_SONG_DIGESTS',
        'from test_kit import RehearsalKitTests',
        'kit = RehearsalKitTests()',
        'kit.setUp()',
        'try:',
        '    with zipfile.ZipFile(kit.vocals) as vocals:',
        '        pins = {lang: hashlib.sha256(vocals.read(f"{lang}-song.wav")).hexdigest() for lang in ("tr", "en")}',
        '    with patch.dict(H5_SONG_DIGESTS, pins): kit.build_logic_kit()',
        '    with zipfile.ZipFile(kit.output) as archive: archive.extractall(sys.argv[1])',
        'finally: kit.doCleanups()'
      ].join('\n'), directory], { cwd: __dirname });
    }
    browser = await require('playwright').chromium.launch({ executablePath: process.env.CHIMERA_CHROMIUM });
  });
  after(async () => {
    await browser?.close();
    if (directory) await fs.rm(directory, { recursive: true, force: true });
  });

  async function digest(filename) {
    const data = await fs.readFile(path.join(path.dirname(entry), 'Logic', filename));
    return createHash('sha256').update(data).digest('hex');
  }
  test('the Logic downloads pause active reference playback and preserve file bytes', async () => {
    const page = await browser.newPage();
    try {
      await page.goto(pathToFileURL(path.resolve(entry)).href);
      const links = page.locator('[data-component] a[download]');
      assert.equal(await links.count(), 1 + regions.length + 2);
      for (const link of await links.all()) {
        const name = path.basename(await link.getAttribute('href'));
        const download = page.waitForEvent('download');
        const paused = await link.evaluate(async el => {
          const audio = document.querySelector('article audio');
          audio.loop = true;
          await audio.play();
          el.click();
          return audio.paused;
        });
        const file = await download;
        assert.equal(paused, true);
        assert.equal(file.suggestedFilename(), name);
        const data = await fs.readFile(await file.path());
        assert.equal(createHash('sha256').update(data).digest('hex'), await digest(name));
      }
    } finally { await page.close(); }
  });

  const melody = 'CHIMERA-Reference-Melody.mid';
  const opening = 'CHIMERA-Reference-Opening.mid';
  const instrumentalRegions = ['CHIMERA-MPE-Rehearsal.mid', 'CHIMERA-Master-Expression.mid'];
  const regions = [...instrumentalRegions, melody, opening];
  function regionForm(page, midi) {
    return page.locator('form.logic-note[data-midi="' + midi + '"]');
  }
  async function loadNote(page, receipt) {
    await page.locator('#logic-load').setInputFiles({
      name: 'rehearsal.json', mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(receipt))
    });
    await page.waitForFunction(() => document.querySelector('#logic-load').files.length === 0);
  }
  async function downloadNote(page, form, expectedFilename) {
    const download = page.waitForEvent('download');
    await form.locator('button[type=submit]').click();
    const file = await download;
    if (expectedFilename) assert.equal(file.suggestedFilename(), expectedFilename);
    return JSON.parse(await fs.readFile(await file.path(), 'utf8'));
  }
  async function openNote(form) {
    await form.evaluate(el => {
      for (const details of [el.closest('details'), el.querySelector('details')]) {
        if (!details.open) details.querySelector('summary').click();
      }
    });
  }
  for (const [language, label] of [['tr', 'H5 referans melodisini Logic’te çal'], ['en', 'Play the H5 reference melody in Logic']]) {
    test(language + ' keeps the H5 score targets behind a deliberate reveal and exports a matching Logic note', async () => {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
      try {
        await page.goto(pathToFileURL(path.resolve(entry)).href);
        await page.selectOption('#language', language);
        const region = page.locator('#reference-melody');
        const target = region.locator('.score-target p[data-ui="' + language + '"]');
        assert.equal(await target.isVisible(), false);
        await region.getByText(label, { exact: true }).click();
        const instructions = region.locator('ol[lang="' + language + '"]');
        assert.equal(await instructions.isVisible(), true);
        assert.match(await instructions.innerText(), /120 BPM/);
        assert.match(await instructions.innerText(), /MPE/);
        assert.equal(await target.isVisible(), false);
        assert.doesNotMatch(await region.innerText(), /MIDI 57|MIDI 69|1\/53|22[.,]6|Küçük kuş|Little bird/i);
        const reveal = region.locator('.score-target summary');
        await reveal.click();
        assert.equal(await target.isVisible(), true);
        assert.match(await target.innerText(), /MIDI 57/);
        assert.match(await target.innerText(), /MIDI 69/);
        assert.match(await target.innerText(), /1\/53/);
        const waiting = page.waitForEvent('download');
        await region.locator('a[download]').click();
        const file = await waiting;
        assert.equal(file.suggestedFilename(), melody);
        const bytes = await fs.readFile(await file.path());
        const form = regionForm(page, melody);
        await openNote(form);
        await form.locator('[name=mode]').selectOption('Sing');
        const songLanguage = form.locator('[name=songLanguage]');
        assert.equal(await songLanguage.inputValue(), '');
        await songLanguage.selectOption(language);
        await form.locator('[name=hostVersion]').fill('Synthetic host');
        await form.locator('[name=observation]').fill('Synthetic ' + language + ' score rehearsal');
        const note = await downloadNote(page, form, 'CHIMERA-Reference-Melody-Sing-' + language + '-logic-note.json');
        assert.equal(note.songLanguage, language);
        assert.equal(note.evidence, 'logic-host-user-observation');
        assert.equal(note.midi, melody);
        assert.equal(note.midiSHA256, createHash('sha256').update(bytes).digest('hex'));
        await page.reload();
        await loadNote(page, note);
        assert.equal(await target.isVisible(), false);
        assert.equal(await songLanguage.inputValue(), language);
        assert.equal(await form.locator('[name=observation]').inputValue(), note.observation);
        assert.equal(await page.locator('#physical-save').isDisabled(), true);
      } finally { await page.close(); }
    });
  }
  for (const [ui, sung] of [['tr', 'en'], ['en', 'tr']]) {
    test(ui + ' downloads the opening and keeps its sung trial distinct from the full score', async () => {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
      try {
        await page.goto(pathToFileURL(path.resolve(entry)).href);
        await page.selectOption('#language', ui);
        const region = page.locator('#reference-opening');
        await region.locator(':scope > summary').click();
        assert.match(await region.innerText(), /120 BPM/);
        assert.doesNotMatch(await region.innerText(), /MIDI 57|1\/53|22[.,]6|Küçük kuş|Little bird/i);
        const [midi] = await Promise.all([
          page.waitForEvent('download'), region.locator('a[href="Logic/' + opening + '"]').click()
        ]);
        assert.equal(midi.suggestedFilename(), opening);
        assert.equal(await page.locator('#referenceMidiRequested').isVisible(), true);
        assert.equal(await page.locator('#referenceScoreOpened').isVisible(), false);
        assert.equal(await page.locator('#save').isDisabled(), true);
        assert.equal(await page.locator('#physical-save').isDisabled(), true);

        const form = regionForm(page, opening);
        await openNote(form);
        await form.locator('[name=mode]').selectOption('Sing');
        await form.locator('[name=songLanguage]').selectOption(sung);
        await form.locator('[name=hostVersion]').fill('Synthetic host');
        await form.locator('[name=observation]').fill('Synthetic short take');
        const receipt = await downloadNote(page, form, 'CHIMERA-Reference-Opening-Sing-' + sung + '-logic-note.json');
        assert.equal(receipt.midi, opening);
        assert.equal(receipt.songLanguage, sung);
        assert.equal(receipt.midiSHA256, createHash('sha256').update(await fs.readFile(await midi.path())).digest('hex'));
        assert.notEqual(receipt.midiSHA256, await digest(melody));

        const full = regionForm(page, melody);
        await openNote(full);
        await full.locator('[name=observation]').fill('Synthetic full take');
        await loadNote(page, { ...receipt, midi: melody });
        assert.equal(await full.locator('[name=observation]').inputValue(), 'Synthetic full take');
        await form.locator('[name=observation]').fill('Edited short take');
        await loadNote(page, receipt);
        assert.equal(await form.locator('[name=observation]').inputValue(), receipt.observation);
        assert.equal(await full.locator('[name=observation]').inputValue(), 'Synthetic full take');
      } finally { await page.close(); }
    });
  }
  for (const [ui, song] of [['en', 'tr'], ['tr', 'en']]) {
    test(ui + ' downloads the ' + song + ' opening WAV and its MIDI together', async () => {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
      try {
        await page.goto(pathToFileURL(path.resolve(entry)).href);
        await page.selectOption('#language', ui);
        const card = page.locator('article[data-clip="' + song + '-song"]');
        await card.locator('.opening-control input').check();
        const [cut] = await Promise.all([
          page.waitForEvent('download'), card.locator('.opening-download').click()
        ]);
        const region = page.locator('#reference-opening');
        await region.locator(':scope > summary').click();
        const form = regionForm(page, opening);
        await openNote(form);
        await form.locator('[name=hostVersion]').fill('Synthetic setup');
        await card.locator('audio').evaluate(async audio => { audio.loop = true; await audio.play(); });
        const filename = 'CHIMERA-Opening-' + song + '.zip';
        const link = region.locator('.opening-pair[href="Logic/' + filename + '"]');
        assert.equal(await region.locator('.opening-pair:visible').count(), 2);
        const [pair] = await Promise.all([page.waitForEvent('download'), link.click()]);
        assert.equal(pair.suggestedFilename(), filename);
        const wavName = song + '-song-first-two.wav';
        const members = JSON.parse(execFileSync('python3', ['-c', [
          'import hashlib, json, sys, zipfile',
          'with zipfile.ZipFile(sys.argv[1]) as archive:',
          '    print(json.dumps([[name, hashlib.sha256(archive.read(name)).hexdigest()]',
          '                      for name in sorted(archive.namelist())]))'
        ].join('\n'), await pair.path()], { encoding: 'utf8' }));
        assert.deepEqual(members, [
          [opening, await digest(opening)],
          [wavName, createHash('sha256').update(await fs.readFile(await cut.path())).digest('hex')]
        ]);
        assert.equal(await card.locator('audio').evaluate(audio => audio.paused), true);
        assert.equal(await page.locator('#referenceMidiRequested').isVisible(), true);
        assert.equal(await page.locator('#referenceScoreOpened').isVisible(), false);
        assert.equal(await form.locator('[name=songLanguage]').inputValue(), '');
        assert.equal(await form.locator('[name=hostVersion]').inputValue(), 'Synthetic setup');
        assert.equal(await form.locator('button[type=submit]').isDisabled(), true);
        assert.equal(await page.locator('#save').isDisabled(), true);
        assert.equal(await page.locator('#physical-save').isDisabled(), true);
      } finally { await page.close(); }
    });
  }
  for (const [language, label] of [['tr', 'Logic WAV’ından kesit hazırla (yeni sekme)'], ['en', 'Prepare an excerpt from the Logic WAV (new tab)']]) {
    test(language + ' opens a personal Logic bounce for a haptic trial while retaining the host draft', async () => {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
      try {
        await page.goto(pathToFileURL(path.resolve(entry)).href);
        await page.selectOption('#language', language);
        const form = regionForm(page, regions[0]);
        await openNote(form);
        await form.locator('[name=observation]').fill('Synthetic host draft');
        const handoff = page.locator('#logic-to-trackpad');
        await handoff.locator('summary').click();
        await page.locator('article audio').first().evaluate(async audio => {
          audio.loop = true;
          await audio.play();
        });
        const popup = page.waitForEvent('popup');
        await handoff.getByRole('link', { name: label }).click();
        const excerpt = await popup;
        assert.equal(await page.locator('article audio').first().evaluate(audio => audio.paused), true);
        assert.equal(await excerpt.locator('html').getAttribute('lang'), language);
        const wav = await fs.readFile(path.join(path.dirname(entry), 'WAV', language + '-song.wav'));
        await excerpt.locator('#file').setInputFiles({ name: 'Logic-take.wav', mimeType: 'audio/wav', buffer: wav });
        await excerpt.locator('#prepare-excerpt').click();
        const download = excerpt.waitForEvent('download');
        await excerpt.locator('#download').click();
        const file = await download;
        assert.equal(file.suggestedFilename(), 'Logic-take-excerpt.wav');
        const cut = await fs.readFile(await file.path());
        assert.deepEqual(cut.subarray(cut.indexOf('data') + 8), wav.subarray(wav.indexOf('data') + 8));
        await excerpt.close();
        assert.equal(await form.locator('[name=observation]').inputValue(), 'Synthetic host draft');
        assert.equal(await page.locator('#physical-save').isDisabled(), true);
      } finally { await page.context().close(); }
    });
  }
  for (const language of ['tr', 'en']) {
    test(language + ' reopens each saved region after reload without disturbing the other draft', async () => {
      const page = await browser.newPage();
      try {
        for (const [index, midi] of regions.entries()) {
          await page.goto(pathToFileURL(path.resolve(entry)).href);
          await page.locator('#language').selectOption(language);
          const target = regionForm(page, midi);
          await openNote(target);
          await target.locator('[name=hostVersion]').fill('Synthetic host');
          await target.locator('[name=observation]').fill('Synthetic: could not load AU');
          if (index) await target.locator('[name=output]').fill('Synthetic output');
          const note = await downloadNote(page, target);
          await page.reload();
          await page.locator('#language').selectOption(language);
          const other = regionForm(page, regions[(index + 1) % regions.length]);
          await openNote(other);
          await other.locator('[name=observation]').fill('Unfinished other trial');
          assert.equal(await page.locator('#logic-load').count(), 1);
          await loadNote(page, note);
          assert.equal(await target.locator('[name=observation]').isVisible(), true);
          assert.deepEqual(await downloadNote(page, target), note);
          await target.locator('[name=observation]').fill('Updated synthetic report');
          assert.deepEqual(await downloadNote(page, target), { ...note, observation: 'Updated synthetic report' });
          assert.equal(await other.locator('[name=observation]').inputValue(), 'Unfinished other trial');
          assert.equal(await page.locator('#physical-save').isDisabled(), true);
        }
      } finally { await page.close(); }
    });
  }
  for (const language of ['tr', 'en']) {
    test(language + ' distinguishes Sing and Play for each region without assuming a mode', async () => {
      const page = await browser.newPage();
      try {
        await page.goto(pathToFileURL(path.resolve(entry)).href);
        await page.locator('#language').selectOption(language);
        for (const midi of regions) {
          const form = regionForm(page, midi);
          await openNote(form);
          const selector = form.locator('select[name=mode]');
          assert.equal(await selector.count(), 1);
          assert.equal(await selector.inputValue(), '');
          await form.locator('[name=hostVersion]').fill('Synthetic host');
          await form.locator('[name=observation]').fill('Synthetic: could not load AU');
          const basename = midi.replace(/\.mid$/, '');
          const legacy = await downloadNote(page, form, basename + '-logic-note.json');
          assert.equal(Object.hasOwn(legacy, 'mode'), false);
          for (const mode of ['Sing', 'Play']) {
            await selector.selectOption(mode);
            if (mode === 'Sing') {
              assert.equal(await form.locator('[name=observation]').inputValue(), legacy.observation);
            }
            await form.locator('[name=observation]').fill('Synthetic ' + mode + ' trial');
            const note = await downloadNote(page, form, basename + '-' + mode + '-logic-note.json');
            assert.deepEqual(note, { ...legacy, mode, observation: 'Synthetic ' + mode + ' trial' });
            await loadNote(page, legacy);
            assert.equal(await selector.inputValue(), '');
            await page.locator('#logic-undo').click();
            assert.equal(await selector.inputValue(), mode);
            await selector.selectOption('');
            await loadNote(page, note);
            assert.equal(await selector.inputValue(), mode);
          }
        }
      } finally { await page.close(); }
    });
  }

  for (const language of ['tr', 'en']) {
    test(language + ' keeps the trials separate even after a detour through unspecified mode', async () => {
      const page = await browser.newPage();
      try {
        await page.goto(pathToFileURL(path.resolve(entry)).href);
        await page.locator('#language').selectOption(language);
        for (const [i, midi] of regions.entries()) {
          const form = regionForm(page, midi);
          await openNote(form);
          const selector = form.locator('[name=mode]');
          const observation = form.locator('[name=observation]');
          const submit = form.locator('button[type=submit]');
          const first = i === 0 ? 'Sing' : 'Play';
          const second = i === 0 ? 'Play' : 'Sing';
          await selector.selectOption(first);
          await form.locator('[name=hostVersion]').fill('Synthetic host');
          const firstDraft = '  Synthetic ' + first + ' response: ' + midi + '  ';
          await observation.fill(firstDraft);
          await selector.selectOption(second);
          assert.equal(await observation.inputValue(), '');
          assert.equal(await submit.isDisabled(), true);
          const secondDraft = 'Synthetic ' + second + ' response: ' + midi;
          await observation.fill(secondDraft);
          const receipt = await downloadNote(page, form);
          assert.equal(receipt.mode, second);
          assert.equal(receipt.observation, secondDraft);
          await selector.selectOption('');
          assert.equal(await observation.inputValue(), '');
          assert.equal(await submit.isDisabled(), true);
          await selector.selectOption(first);
          assert.equal(await observation.inputValue(), firstDraft);
          await selector.selectOption(second);
          assert.equal(await observation.inputValue(), secondDraft);
        }
      } finally { await page.close(); }
    });
  }

  for (const [index, language] of ['tr', 'en'].entries()) {
    test(language + ' starts a fresh trial after reopening a note without a known mode', async () => {
      const page = await browser.newPage();
      try {
        await page.goto(pathToFileURL(path.resolve(entry)).href);
        await page.locator('#language').selectOption(language);
        const form = regionForm(page, regions[index]);
        await openNote(form);
        await form.locator('[name=hostVersion]').fill('Synthetic host');
        await form.locator('[name=output]').fill('Synthetic output');
        const observation = form.locator('[name=observation]');
        await observation.fill('Synthetic: could not load AU');
        const original = await downloadNote(page, form);
        await page.reload();
        await page.locator('#language').selectOption(language);
        await loadNote(page, original);
        const mode = index ? 'Play' : 'Sing';
        await form.locator('[name=mode]').selectOption(mode);
        assert.equal(await observation.inputValue(), '');
        assert.equal(await form.locator('button[type=submit]').isDisabled(), true);
        await observation.fill('Synthetic new trial');
        assert.deepEqual(await downloadNote(page, form), { ...original, mode, observation: 'Synthetic new trial' });
        await form.locator('[name=mode]').selectOption('');
        assert.deepEqual(await downloadNote(page, form), original);
      } finally { await page.close(); }
    });
  }

  test('the melody keeps language and mode drafts independent of the interface language', async () => {
    const page = await browser.newPage();
    try {
      await page.goto(pathToFileURL(path.resolve(entry)).href);
      const form = regionForm(page, melody);
      await openNote(form);
      const mode = form.locator('[name=mode]');
      const song = form.locator('[name=songLanguage]');
      const observation = form.locator('[name=observation]');
      const submit = form.locator('button[type=submit]');
      await mode.selectOption('Sing');
      await song.selectOption('tr');
      await form.locator('[name=hostVersion]').fill('Synthetic host');
      await observation.fill('  Synthetic Turkish Sing draft  ');
      const tr = await downloadNote(page, form, 'CHIMERA-Reference-Melody-Sing-tr-logic-note.json');
      await page.locator('#language').selectOption('en');
      assert.equal(await song.inputValue(), 'tr');
      assert.deepEqual(await downloadNote(page, form), tr);

      await song.selectOption('en');
      assert.equal(await observation.inputValue(), '');
      assert.equal(await submit.isDisabled(), true);
      await observation.fill('Synthetic English Sing draft');
      const en = await downloadNote(page, form, 'CHIMERA-Reference-Melody-Sing-en-logic-note.json');
      assert.deepEqual(en, { ...tr, songLanguage: 'en', observation: 'Synthetic English Sing draft' });
      await mode.selectOption('Play');
      assert.equal(await song.inputValue(), 'en');
      assert.equal(await observation.inputValue(), '');
      assert.equal(await submit.isDisabled(), true);
      await observation.fill('Synthetic English Play draft');
      const play = await downloadNote(page, form, 'CHIMERA-Reference-Melody-Play-en-logic-note.json');
      assert.deepEqual(play, { ...en, mode: 'Play', observation: 'Synthetic English Play draft' });

      await mode.selectOption('Sing');
      assert.equal(await observation.inputValue(), en.observation);
      await song.selectOption('tr');
      assert.equal(await observation.inputValue(), '  Synthetic Turkish Sing draft  ');
      await loadNote(page, { ...play, observation: 'Incoming English Play note' });
      assert.equal(await song.inputValue(), 'en');
      assert.equal(await mode.inputValue(), 'Play');
      assert.equal(await observation.inputValue(), 'Incoming English Play note');
      await page.locator('#logic-undo').click();
      assert.equal(await song.inputValue(), 'tr');
      assert.equal(await mode.inputValue(), 'Sing');
      assert.equal(await observation.inputValue(), '  Synthetic Turkish Sing draft  ');
      await song.selectOption('en');
      assert.equal(await observation.inputValue(), en.observation);
      await mode.selectOption('Play');
      assert.equal(await observation.inputValue(), play.observation);
      assert.equal(await page.locator('#physical-save').isDisabled(), true);
    } finally { await page.close(); }
  });

  test('a legacy H5 note can coexist with a language-only trial and invalid imports preserve both', async () => {
    const page = await browser.newPage();
    try {
      await page.goto(pathToFileURL(path.resolve(entry)).href);
      const form = regionForm(page, melody);
      await openNote(form);
      const song = form.locator('[name=songLanguage]');
      const observation = form.locator('[name=observation]');
      await form.locator('[name=hostVersion]').fill('Synthetic host');
      await observation.fill('Earlier note with unknown language');
      const legacy = await downloadNote(page, form, 'CHIMERA-Reference-Melody-logic-note.json');
      assert.equal(Object.hasOwn(legacy, 'songLanguage'), false);
      await page.reload();
      await loadNote(page, legacy);
      await song.selectOption('en');
      assert.equal(await observation.inputValue(), '');
      await observation.fill('My English trial');
      const english = await downloadNote(page, form, 'CHIMERA-Reference-Melody-en-logic-note.json');
      assert.deepEqual(english, { ...legacy, songLanguage: 'en', observation: 'My English trial' });

      for (const songLanguage of ['TR', 'de', '', null]) {
        await loadNote(page, { ...english, songLanguage, observation: 'Invalid language' });
        assert.equal(await song.inputValue(), 'en');
        assert.equal(await observation.inputValue(), english.observation);
      }
      for (const midi of instrumentalRegions) {
        const other = regionForm(page, midi);
        await openNote(other);
        assert.equal(await other.locator('[name=songLanguage]').count(), 0);
        await other.locator('[name=hostVersion]').fill('Synthetic host');
        await other.locator('[name=observation]').fill('Other region draft');
        const otherNote = await downloadNote(page, other);
        await loadNote(page, { ...otherNote, songLanguage: 'tr', observation: 'Invalid region' });
        assert.equal(await other.locator('[name=observation]').inputValue(), 'Other region draft');
        assert.equal(await song.inputValue(), 'en');
        assert.equal(await observation.inputValue(), english.observation);
      }
      await song.selectOption('');
      assert.deepEqual(await downloadNote(page, form), legacy);
    } finally { await page.close(); }
  });

  test('undoing a cross-mode import restores the active trial and its inactive sibling', async () => {
    const page = await browser.newPage();
    try {
      await page.goto(pathToFileURL(path.resolve(entry)).href);
      const form = regionForm(page, regions[0]);
      await openNote(form);
      const selector = form.locator('[name=mode]');
      const observation = form.locator('[name=observation]');
      await selector.selectOption('Sing');
      await form.locator('[name=hostVersion]').fill('Synthetic host');
      await observation.fill('  Unfinished Sing draft  ');
      await selector.selectOption('Play');
      await observation.fill('  Earlier Play draft  ');
      const incoming = { ...await downloadNote(page, form), observation: 'Imported Play result' };
      await selector.selectOption('Sing');
      await loadNote(page, incoming);
      assert.equal(await selector.inputValue(), 'Play');
      assert.equal(await observation.inputValue(), incoming.observation);
      await page.locator('#logic-undo').click();
      assert.equal(await selector.inputValue(), 'Sing');
      assert.equal(await observation.inputValue(), '  Unfinished Sing draft  ');
      await selector.selectOption('Play');
      assert.equal(await observation.inputValue(), '  Earlier Play draft  ');
    } finally { await page.close(); }
  });

  test('undo restores the target draft without losing a later edit to the other region', async () => {
    const page = await browser.newPage();
    try {
      await page.goto(pathToFileURL(path.resolve(entry)).href);
      const target = regionForm(page, regions[0]);
      const other = regionForm(page, regions[1]);
      await openNote(target);
      await openNote(other);
      await target.locator('[name=hostVersion]').fill('Synthetic host');
      await target.locator('[name=observation]').fill('Original report');
      const saved = await downloadNote(page, target);
      await target.locator('[name=observation]').fill('  Unfinished draft  ');
      await loadNote(page, saved);
      await loadNote(page, saved);
      await other.locator('[name=output]').fill('Unrelated new routing note');
      await page.locator('#logic-undo').click();
      assert.equal(await target.locator('[name=observation]').inputValue(), '  Unfinished draft  ');
      assert.equal(await other.locator('[name=output]').inputValue(), 'Unrelated new routing note');
    } finally { await page.close(); }
  });

  test('a later edit survives a delayed Logic file read', async () => {
    const page = await browser.newPage();
    try {
      await page.goto(pathToFileURL(path.resolve(entry)).href);
      const target = regionForm(page, regions[0]);
      await openNote(target);
      await target.locator('[name=hostVersion]').fill('Synthetic host');
      await target.locator('[name=observation]').fill('Earlier report');
      const saved = await downloadNote(page, target);
      await page.evaluate(() => {
        const original = File.prototype.arrayBuffer;
        File.prototype.arrayBuffer = async function () {
          const payload = await original.call(this);
          await new Promise(resolve => { window.finishRead = resolve; });
          return payload;
        };
      });
      await page.locator('#logic-load').setInputFiles({
        name: 'delayed.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(saved))
      });
      await page.waitForFunction(() => typeof window.finishRead === 'function');
      await target.locator('[name=observation]').fill('Newer report');
      await page.evaluate(() => window.finishRead());
      assert.equal((await downloadNote(page, target)).observation, 'Newer report');
    } finally { await page.close(); }
  });

  test('a mismatched Logic receipt preserves all region drafts', async () => {
    const page = await browser.newPage();
    try {
      await page.goto(pathToFileURL(path.resolve(entry)).href);
      for (const midi of regions) {
        const form = regionForm(page, midi);
        await openNote(form);
        await form.locator('[name=hostVersion]').fill('Test');
        await form.locator('[name=observation]').fill(midi);
      }
      const note = await downloadNote(page, regionForm(page, regions[0]));
      for (const change of [{ componentSHA256: '0'.repeat(64) }, { midi: regions[1] },
                            { evidence: 'physical-trackpad-user-observation' }, { extra: 'unexpected' },
                            { mode: 'sing' }, { mode: '' }, { mode: null }]) {
        await loadNote(page, { ...note, observation: 'Wrong trial', ...change });
        for (const midi of regions) {
          assert.equal(await regionForm(page, midi).locator('[name=observation]').inputValue(), midi);
        }
      }
    } finally { await page.close(); }
  });

  for (const language of ['tr', 'en']) {
    test(language + ' exports independent load and playback reports for the packaged files', async () => {
      const page = await browser.newPage();
      try {
        await page.goto(pathToFileURL(path.resolve(entry)).href);
        await page.locator('#language').selectOption(language);
        const forms = page.locator('form.logic-note');
        assert.equal(await forms.count(), regions.length);
        for (const form of await forms.all()) {
          await form.evaluate(el => {
            const region = el.closest('details');
            if (!region.open) region.querySelector('summary').click();
          });
          await form.locator('summary').click();
          assert.equal(await form.locator('button[type=submit]').isDisabled(), true);
        }
        const observations = ['Synthetic: plug-in did not load', 'Sentetik: bölgeden ses gelmedi', 'Synthetic score trial', 'Synthetic opening trial'];
        for (const [i, midi] of regions.entries()) {
          const note = page.locator('form.logic-note[data-midi="' + midi + '"]');
          await note.locator('[name=hostVersion]').fill('Synthetic Logic version');
          await note.locator('[name=observation]').fill(observations[i]);
          if (i === 1) await note.locator('[name=output]').fill('Synthetic output');
        }
        for (const [i, midi] of regions.entries()) {
          const note = page.locator('form.logic-note[data-midi="' + midi + '"]');
          const downloaded = page.waitForEvent('download');
          await note.locator('button[type=submit]').click();
          const receipt = JSON.parse(await fs.readFile(await (await downloaded).path(), 'utf8'));
          assert.equal(receipt.evidence, 'logic-host-user-observation');
          assert.equal(receipt.schemaVersion, 1);
          assert.equal(receipt.hostVersion, 'Synthetic Logic version');
          assert.equal(receipt.observation, observations[i]);
          assert.equal(receipt.output, i === 1 ? 'Synthetic output' : undefined);
          assert.equal(receipt.midi, midi);
          assert.equal(receipt.midiSHA256, await digest(midi));
          assert.equal(receipt.component, 'Tihulu-CHIMERA-Preview-arm64.zip');
          assert.equal(receipt.componentSHA256, await digest(receipt.component));
        }
        assert.equal(await page.locator('#physical-save').isDisabled(), true);
      } finally {
        await page.close();
      }
    });
  }
});
