// Run with CHIMERA_BROWSER_TESTS=1 and Playwright's Chromium installed.
// Set CHIMERA_REHEARSAL_PAGE to exercise an extracted kit directly.
const { describe, test, before, after, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const enabled = process.env.CHIMERA_BROWSER_TESTS === '1' || Boolean(process.env.CHIMERA_CHROMIUM || process.env.CHIMERA_REHEARSAL_PAGE);

describe('switching rehearsal audio', { skip: !enabled }, () => {
  let browser, directory, entry, standalone, page;
  before(async () => {
    directory = await fs.mkdtemp(path.join(os.tmpdir(), 'chimera-playback-'));
    entry = process.env.CHIMERA_REHEARSAL_PAGE || path.join(directory, 'START-HERE.html');
    standalone = path.join(directory, 'standalone.html');
    // Keep a standalone page to exercise the no-Logic path. Use the same
    // longer fixture to build an AU kit when no packaged page was supplied.
    const fixture = [
      'import io, wave, hashlib, sys, zipfile',
      'from pathlib import Path',
      'from unittest.mock import patch',
      'from test_build import fixture, build',
      'from test_kit import RehearsalKitTests',
      'from build import H5_SONG_DIGESTS, REFERENCES',
      'def longer(report, members):',
      '    out = io.BytesIO()',
      '    with wave.open(out, "wb") as w:',
      '        w.setparams((1,2,48000,0,"NONE","Uncompressed"))',
      '        w.writeframes(bytes(48000 * 2 * 3))',
      '    data = out.getvalue()',
      '    digest = hashlib.sha256(data).hexdigest()',
      '    for row in report["cases"]: row["drySHA256"] = digest',
      '    for language in ("tr", "en"):',
      '        H5_SONG_DIGESTS[language] = digest',
      '        REFERENCES[language, "song", digest] = "Synthetic"',
      '    members[:] = [(name, data) for name, _ in members]',
      'vocals = fixture(longer)',
      'Path(sys.argv[1]).write_text(build(vocals), encoding="utf-8")',
      'if len(sys.argv) > 2:',
      '    kit = RehearsalKitTests()',
      '    kit.setUp()',
      '    try:',
      '        kit.vocals.write_bytes(vocals.getvalue())',
      '        with patch("build_kit.H5_SHA", hashlib.sha256(vocals.getvalue()).hexdigest()): kit.build_logic_kit()',
      '        with zipfile.ZipFile(kit.output) as archive: archive.extractall(sys.argv[2])',
      '    finally: kit.doCleanups()'
    ].join('\n');
    const inputs = process.env.CHIMERA_REHEARSAL_PAGE ? [standalone] : [standalone, directory];
    execFileSync('python3', ['-c', fixture, ...inputs], { cwd: __dirname });
    browser = await require('playwright').chromium.launch({ executablePath: process.env.CHIMERA_CHROMIUM });
  });
  after(async () => {
    await browser?.close();
    if (directory) await fs.rm(directory, { recursive: true, force: true });
  });
  beforeEach(async () => {
    page = await browser.newPage({ viewport: { width: 1360, height: 1000 } });
    await page.goto(pathToFileURL(path.resolve(entry)).href);
    await page.waitForFunction(() => [...document.querySelectorAll('audio')].every(a => a.readyState >= 1));
  });
  afterEach(async () => { await page?.close(); });

  for (const [ui, labels] of [
    ['tr', ['Türkçe şarkıya git', 'İngilizce şarkıya git']],
    ['en', ['Go to the Turkish song', 'Go to the English song']]
  ]) {
    test(ui + ' song shortcuts focus the matching player before a blind listen', async () => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.selectOption('#language', ui);
      for (const [index, recording] of ['tr', 'en'].entries()) {
        const link = page.getByRole('link', { name: labels[index], exact: true });
        await link.focus();
        await page.keyboard.press('Enter');
        const player = page.locator('#' + recording + '-song-player');
        assert.equal(await player.evaluate(a => document.activeElement === a && a.paused), true);
        assert.equal(await page.locator('article .reference[open]').count(), 0);
        await page.keyboard.press('Space');
        await page.waitForFunction(id => document.getElementById(id).currentTime > 0, await player.getAttribute('id'));
        await page.keyboard.press('Space');
      }
    });
  }

  for (const [ui, song, label] of [
    ['en', 'tr', 'Compare this cut in Logic'], ['tr', 'en', 'Bu kesiti Logic’te karşılaştır']
  ]) {
    test(ui + ' shortcut focuses the ' + song + ' pair without requesting a cue', async () => {
      await page.selectOption('#language', ui);
      const card = page.locator('article[data-clip="' + song + '-song"]');
      const shortcut = card.getByRole('link', {name: label});
      assert.equal(await shortcut.isVisible(), false);
      await card.locator('.opening-control input').check();
      const draft = card.locator('textarea[id]');
      await draft.fill('Synthetic draft');
      await card.locator('.restart-reference').click();
      await page.waitForFunction(id => !document.getElementById(id).paused, song + '-song-player');
      await shortcut.focus();
      await page.keyboard.press('Enter');
      const pair = page.locator('#reference-opening .opening-pair[href$="-' + song + '.zip"]');
      assert.equal(await pair.evaluate(el => document.activeElement === el), true);
      assert.equal(await card.locator('audio').evaluate(a => a.paused), true);
      assert.equal(await draft.inputValue(), 'Synthetic draft');
      assert.equal(await page.locator('#reference-opening select[name=songLanguage]').inputValue(), '');
      assert.equal(await page.locator('#referenceMidiRequested').isVisible(), false);
      assert.equal(await page.locator('#referenceScoreOpened').isVisible(), false);
      assert.equal(await page.locator('.reference[open]').count(), 0);
    });
  }
  for (const [ui, from, to, short, label] of [
    ['tr', 'tr', 'en', true, 'Aynı bölümü İngilizce dinle'],
    ['en', 'en', 'tr', false, 'Hear this part in Turkish']
  ]) {
    test(ui + ' compares the same song range in the other language from its start', async () => {
      await page.selectOption('#language', ui);
      const song = page.locator('article[data-clip="' + from + '-song"]');
      const other = page.locator('article[data-clip="' + to + '-song"]');
      await song.locator('.opening-control input').setChecked(short);
      await other.locator('.opening-control input').setChecked(!short);
      await other.locator('.loop-control input').check();
      await other.locator('textarea[id]').fill('Synthetic listening draft');
      await song.locator('.restart-reference').click();
      const compare = song.getByRole('button', { name: label, exact: true });
      assert.equal(await compare.count(), 1);
      await compare.focus();
      await page.keyboard.press('Enter');
      await page.waitForFunction(id => {
        const a = document.getElementById(id);
        return document.activeElement === a && !a.paused && a.currentTime > 0;
      }, to + '-song-player');
      const state = await other.locator('audio').evaluate(a => [a.duration, a.loop, a.currentTime]);
      assert.equal(state[0] === 2.3, short);
      assert.equal(state[1], true);
      assert.ok(state[2] < 1);
      assert.equal(await song.locator('audio').evaluate(a => a.paused && !a.loop), true);
      assert.equal(await other.locator('.opening-control input').isChecked(), short);
      assert.equal(await other.locator('.opening-download').isVisible(), short);
      assert.equal(await other.locator('textarea[id]').inputValue(), 'Synthetic listening draft');
      assert.equal(await page.locator('article .reference[open], article[data-revealed="true"]').count(), 0);
      assert.equal(await page.locator('#referenceMidiRequested').isVisible(), false);
    });
  }
  test('short mode in a standalone page has no Logic kit shortcut', async () => {
    await page.goto(pathToFileURL(standalone).href);
    const card = page.locator('article[data-clip="tr-song"]');
    await card.locator('.opening-control input').check();
    assert.equal(await card.locator('.opening-download').isVisible(), true);
    assert.equal(await card.locator('.opening-logic-link').count(), 0);
  });

  for (const [ui, label] of [['tr', 'Kaydı tekrarla'], ['en', 'Loop recording']]) {
    test(ui + ' repeats the selected song and stops at the end after loop is cleared', async () => {
      await page.selectOption('#language', ui);
      const card = page.locator('article[data-clip="' + ui + '-song"]');
      const audio = card.locator('audio');
      const loop = card.getByRole('checkbox', {name: label});
      const note = card.locator('textarea[id]');
      await note.fill('Test draft');
      assert.equal(await loop.isChecked(), false);
      await loop.focus();
      await page.keyboard.press('Space');
      assert.equal(await audio.evaluate(a => a.loop && a.paused && a.currentTime === 0), true);
      assert.equal(await page.locator('audio[loop]').count(), 1);
      await audio.evaluate(a => { a.currentTime = a.duration - 0.1; });
      await audio.focus();
      await page.keyboard.press('Space');
      await page.waitForFunction(id => {
        const a = document.getElementById(id);
        return !a.paused && a.currentTime > 0 && a.currentTime < a.duration / 2;
      }, await audio.getAttribute('id'), { timeout: 3000 });
      await loop.focus();
      await page.keyboard.press('Space');
      assert.equal(await audio.evaluate(a => !a.loop && !a.paused), true);
      await audio.evaluate(a => { a.currentTime = a.duration - 0.1; });
      await page.waitForFunction(id => document.getElementById(id).ended, await audio.getAttribute('id'), { timeout: 3000 });
      assert.equal(await note.inputValue(), 'Test draft');
      assert.equal(await card.locator('.reference[open]').count(), 0);
    });
  }
  for (const [ui, focusLabel, loopLabel] of [
    ['tr', 'Yalnızca ilk iki hece', 'Kaydı tekrarla'],
    ['en', 'First two syllables only', 'Loop recording']
  ]) {
    test(ui + ' auditions the first two syllables, loops their range and downloads the complete WAV', async () => {
      await page.selectOption('#language', ui);
      const card = page.locator('article[data-clip="' + ui + '-song"]');
      const audio = card.locator('audio');
      const id = await audio.getAttribute('id');
      const fullDuration = await audio.evaluate(a => a.duration);
      const focus = card.getByRole('checkbox', { name: focusLabel, exact: true });
      const loop = card.getByRole('checkbox', { name: loopLabel, exact: true });
      const note = card.locator('textarea[id]');
      assert.equal(await page.getByRole('checkbox', { name: focusLabel, exact: true }).count(), 2);
      assert.equal(await focus.isChecked(), false);
      assert.ok(fullDuration > 2.3);
      await note.fill('Synthetic draft');
      await loop.check();
      await card.locator('.restart-reference').click();
      await expectPlaying(ui === 'tr' ? 2 : 3);
      await focus.check();
      await page.waitForFunction(id => document.getElementById(id).duration === 2.3, id);
      assert.equal(await audio.evaluate(a => a.paused && a.currentTime === 0 && a.loop), true);
      await card.locator('.restart-reference').click();
      await expectPlaying(ui === 'tr' ? 2 : 3);
      await audio.evaluate(a => { a.currentTime = a.duration - 0.1; });
      await page.waitForFunction(id => {
        const a = document.getElementById(id);
        return !a.paused && a.currentTime > 0 && a.currentTime < 1;
      }, id);
      const [wav] = await Promise.all([page.waitForEvent('download'), card.locator('a[download="' + ui + '-song.wav"]').click()]);
      assert.equal(wav.suggestedFilename(), ui + '-song.wav');
      assert.equal(createHash('sha256').update(await fs.readFile(await wav.path())).digest('hex'),
        await card.getAttribute('data-sha'));
      const [cut] = await Promise.all([page.waitForEvent('download'), card.locator('.opening-download').click()]);
      assert.equal(cut.suggestedFilename(), ui + '-song-first-two.wav');
      const selected = await audio.evaluate(async player => {
        const response = await fetch(player.src);
        const hash = await crypto.subtle.digest('SHA-256', await response.arrayBuffer());
        return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
      });
      assert.equal(createHash('sha256').update(await fs.readFile(await cut.path())).digest('hex'), selected);
      await focus.uncheck();
      await page.waitForFunction(([id, duration]) => document.getElementById(id).duration === duration, [id, fullDuration]);
      assert.equal(await audio.evaluate(a => a.paused && a.currentTime === 0 && a.loop), true);
      const [receipt] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
      const record = JSON.parse(await fs.readFile(await receipt.path(), 'utf8'));
      assert.deepEqual(record.observations, [{
        clip: ui + '-song', wavSHA256: await card.getAttribute('data-sha'),
        note: 'Synthetic draft', sourceTextOpened: false
      }]);
      assert.equal(Object.hasOwn(record, 'referenceMidiRequested'), false);
      assert.equal(Object.hasOwn(record, 'referenceScoreOpened'), false);
    });
  }
  test('native loop changes stay local to the card across language and player switches', async () => {
    const first = page.locator('article').first();
    await first.locator('audio').evaluate(a => { a.loop = true; });
    await page.selectOption('#language', 'en');
    const loop = first.getByRole('checkbox', {name: 'Loop recording'});
    assert.equal(await loop.isChecked(), true);
    await startFirstReference();
    await page.locator('.restart-reference').nth(1).click();
    await expectPlaying(1);
    assert.equal(await first.locator('audio').evaluate(a => a.loop && a.paused), true);
    assert.equal(await page.locator('article').nth(1).getByRole('checkbox').isChecked(), false);
    await first.locator('audio').evaluate(a => { a.loop = false; });
    assert.equal(await loop.isChecked(), false);
  });

  async function expectPlaying(index) {
    await page.waitForFunction(expected => [...document.querySelectorAll('audio')].every(
      (audio, i) => expected === i ? !audio.paused && audio.currentTime > 0 : audio.paused
    ), index, { timeout: 1500 });
  }
  test('rapid clicks on two native play buttons keep the last card playing', async () => {
    await page.locator('audio').first().scrollIntoViewIfNeeded();
    const [first, second] = await page.locator('audio').evaluateAll(players => players.slice(0, 2).map(audio => {
      const box = audio.getBoundingClientRect();
      // Chromium places the native play/pause button at the left of the controls.
      return { x: box.left + 25, y: box.top + box.height / 2 };
    }));
    await page.mouse.click(first.x, first.y);
    await page.mouse.click(second.x, second.y);
    await expectPlaying(1);
    await page.mouse.click(second.x, second.y);
    await expectPlaying(-1);
  });
  test('queued play events do not cancel the newest request', async () => {
    // Unlock browser media using the normal language selector first.
    await page.locator('#language').click();
    await page.keyboard.press('Escape');
    await page.evaluate(async () => {
      const [first, second] = document.querySelectorAll('audio');
      await Promise.allSettled([first.play(), second.play()]);
    });
    await expectPlaying(1);
  });
  for (const [language, caption] of [['tr', 'Baştan çal'], ['en', 'Play from start']]) {
    test(language + ' restarts a reference from the keyboard, preserving other cards and answers', async () => {
      await page.selectOption('#language', language);
      const target = page.locator('article').last();
      const audio = target.locator('audio');
      const draft = target.locator('textarea[id]');
      await draft.fill('Draft');
      await audio.evaluate(a => { a.currentTime = a.duration / 2; });
      await startFirstReference();
      const first = page.locator('audio').first();
      const previousTime = await first.evaluate(a => a.currentTime);
      const restart = target.getByRole('button', {name: caption});
      await restart.focus();
      await page.keyboard.press('Enter');
      await expectPlaying(3);
      assert.ok(await audio.evaluate(a => a.currentTime < a.duration / 2));
      assert.ok(await first.evaluate((a, at) => a.paused && a.currentTime >= at, previousTime));
      assert.equal(await draft.inputValue(), 'Draft');
      assert.equal(await target.locator('.reference[open]').count(), 0);
    });
  }
  test('rapid restarts leave only the last recording playing', async () => {
    await startFirstReference();
    await page.locator('.restart-reference').evaluateAll(([first, second]) => {
      second.click();
      first.click();
      first.click();
    });
    await expectPlaying(0);
  });
  async function startFirstReference() {
    await page.locator('audio').first().focus();
    await page.keyboard.press('Space');
    await expectPlaying(0);
  }
  async function assertReferencePaused() {
    const state = await page.locator('audio').first().evaluate(audio => ({
      paused: audio.paused, position: audio.currentTime, duration: audio.duration
    }));
    assert.equal(state.paused, true);
    assert.ok(state.position > 0 && state.position < state.duration);
  }
  test('downloading another card’s WAV pauses the reference at its current position', async () => {
    await page.locator('#language').selectOption('en');
    await startFirstReference();
    const card = page.locator('article').nth(1);
    const downloaded = page.waitForEvent('download');
    await card.getByRole('link', { name: 'Download WAV' }).click();
    assert.equal((await downloaded).suggestedFilename(), await card.getAttribute('data-clip') + '.wav');
    await assertReferencePaused();
  });
  test('opening a physical note from the keyboard pauses playback; closing it keeps playback going', async () => {
    await startFirstReference();
    const details = page.locator('article').nth(1).locator('.physical');
    const summary = details.locator('summary');
    await summary.focus();
    await page.keyboard.press('Enter');
    assert.equal(await details.evaluate(el => el.open), true);
    await assertReferencePaused();
    await startFirstReference();
    await summary.focus();
    await page.keyboard.press('Enter');
    assert.equal(await details.evaluate(el => el.open), false);
    await expectPlaying(0);
  });
  for (const [ui, selector, field] of [
    ['tr', 'article .physical', 'heard'],
    ['en', '#reference-melody form.logic-note', 'observation']
  ]) {
    test(ui + ' returning to an open rehearsal note pauses a loop while the listening answer permits playback', async () => {
      await page.selectOption('#language', ui);
      const trial = page.locator(selector).first();
      const card = page.locator('article').first();
      if (field === 'observation') await page.locator('#reference-melody > summary').click();
      await trial.locator('summary').click();
      await card.locator('.loop-control input').check();
      await startFirstReference();
      const answer = card.locator('textarea[id]');
      await answer.fill('Draft listening response');
      await expectPlaying(0);
      await trial.locator('[name=' + field + ']').click();
      await assertReferencePaused();
      assert.equal(await card.locator('audio').evaluate(audio => audio.loop), true);
      assert.equal(await answer.inputValue(), 'Draft listening response');
      assert.equal(await trial.locator('[name=' + field + ']').inputValue(), '');
    });
  }
  for (const kind of ['clip', 'session']) {
    test('only a validated physical ' + kind + ' pauses the reference for rehearsal', async () => {
      const card = page.locator('article').nth(1);
      const physical = card.locator('.physical');
      const heard = physical.locator('[name=heard]');
      await physical.locator('summary').click();
      await physical.locator('[name=output]').fill('Synthetic output');
      await physical.locator('[name=profile]').fill('Voice');
      await heard.fill('First\nSecond');
      const [file] = await Promise.all([page.waitForEvent('download'), (
        kind === 'clip' ? physical.locator('button[type=submit]') : page.locator('#physical-save')
      ).click()]);
      const record = JSON.parse(await fs.readFile(await file.path(), 'utf8'));
      await heard.fill('Draft');
      await physical.locator('summary').click();
      const row = kind === 'clip' ? record : record.observations[0];
      async function openReceipt() {
        await page.locator('#physical-load').setInputFiles({
          name: 'rehearsal.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(record))
        });
        await page.waitForFunction(() => !document.querySelector('#physical-load').files.length);
      }
      await startFirstReference();
      row.heard = 'First\r\nSecond';
      await openReceipt();
      assert.equal(await physical.evaluate(el => el.open), false);
      assert.equal(await heard.inputValue(), 'Draft');
      await expectPlaying(0);
      row.heard = 'First\nSecond';
      await openReceipt();
      await assertReferencePaused();
      assert.equal(await physical.evaluate(el => el.open), true);
      assert.equal(await heard.inputValue(), row.heard);
    });
  }
  test('keyboard language switching, playback, seeking and stopping', async () => {
    await page.locator('#language').focus();
    await page.keyboard.press('ArrowDown');
    assert.equal(await page.locator('html').getAttribute('lang'), 'en');
    const audio = page.locator('audio').first();
    await audio.focus();
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction(() => document.querySelector('audio').currentTime > 0, null, { timeout: 1500 });
    assert.equal(await audio.evaluate(a => a.paused), true);
    await page.keyboard.press('Space');
    await expectPlaying(0);
    await page.keyboard.press('Space');
    await expectPlaying(-1);
  });
});
