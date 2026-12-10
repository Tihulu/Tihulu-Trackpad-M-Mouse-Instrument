// Set CHIMERA_BROWSER_TESTS=1 or CHIMERA_CHROMIUM to exercise the packaged UI.
const { after, afterEach, before, beforeEach, describe, test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const enabled = process.env.CHIMERA_BROWSER_TESTS === '1' || Boolean(process.env.CHIMERA_CHROMIUM || process.env.CHIMERA_REHEARSAL_PAGE);
describe('next vocal excerpt', { skip: !enabled }, () => {
  let browser, directory, entry, context, page, samples, vocal;
  const rate = 44100;
  before(async () => {
    directory = await fs.mkdtemp(path.join(os.tmpdir(), 'chimera-next-'));
    entry = process.env.CHIMERA_REHEARSAL_PAGE || path.join(directory, 'START-HERE.html');
    if (!process.env.CHIMERA_REHEARSAL_PAGE) {
      execFileSync('python3', ['-c', [
        'import hashlib, io, sys, wave, zipfile',
        'from unittest.mock import patch',
        'from build import H5_SONG_DIGESTS',
        'from test_build import fixture',
        'from test_kit import RehearsalKitTests, build_kit',
        'kit = RehearsalKitTests()',
        'kit.setUp()',
        'try:',
        '    def add_songs(report, members):',
        '        for i, row in enumerate(report["cases"]):',
        '            if row["mode"] != "song": continue',
        '            raw = io.BytesIO()',
        '            with wave.open(raw, "wb") as w:',
        '                w.setparams((1, 2, 48000, 0, "NONE", "not compressed"))',
        '                w.writeframes(bytes([i + 1, 0]) * (3 * 48000))',
        '            data = raw.getvalue()',
        '            row["drySHA256"] = H5_SONG_DIGESTS[row["language"]] = hashlib.sha256(data).hexdigest()',
        '            members[i] = (members[i][0], data)',
        '    kit.vocals.write_bytes(fixture(add_songs).getvalue())',
        '    with patch("build_kit.H5_SHA", hashlib.sha256(kit.vocals.read_bytes()).hexdigest()):',
        '        build_kit(kit.vocals, kit.preview, kit.output)',
        '    with zipfile.ZipFile(kit.output) as archive: archive.extractall(sys.argv[1])',
        'finally: kit.doCleanups()'
      ].join('\n'), directory], { cwd: __dirname });
    }
    // A one-second mono ramp lets each downloaded frame identify its source position.
    vocal = path.join(directory, 'ramp.wav');
    execFileSync('python3', ['-c', [
      'import struct, sys, wave',
      'rate = int(sys.argv[2])',
      'with wave.open(sys.argv[1], "wb") as wav:',
      '    wav.setparams((1, 2, rate, 0, "NONE", "not compressed"))',
      '    wav.writeframes(b"".join(struct.pack("<h", i - 22050) for i in range(rate)))'
    ].join('\n'), vocal, String(rate)]);
    samples = (await fs.readFile(vocal)).subarray(44);
    browser = await require('playwright').chromium.launch({ executablePath: process.env.CHIMERA_CHROMIUM });
  });
  after(async () => {
    await browser?.close();
    if (directory) await fs.rm(directory, { recursive: true, force: true });
  });
  beforeEach(async () => { context = await browser.newContext(); });
  afterEach(async () => { await context?.close(); });

  async function openExcerpt(language = 'tr') {
    const guide = await context.newPage();
    await guide.goto(pathToFileURL(path.resolve(entry)).href);
    await guide.locator('#language').selectOption(language);
    const opened = context.waitForEvent('page');
    await guide.locator('#open-excerpt').click();
    page = await opened;
    await page.locator('#file').setInputFiles(vocal);
    await page.waitForFunction(() => !document.querySelector('#mark-end').disabled);
  }

  async function mark(time, control) {
    await page.locator('#source').evaluate((audio, position) => new Promise(resolve => {
      audio.addEventListener('seeked', resolve, { once: true });
      audio.currentTime = position;
    }), time);
    await page.locator(control).click();
  }
  async function prepare() {
    await page.locator('#prepare-excerpt').click();
    await page.locator('#download').waitFor();
  }
  async function downloadSamples(expectedName) {
    const downloaded = page.waitForEvent('download');
    await page.locator('#download').click();
    const file = await downloaded;
    if (expectedName) assert.equal(file.suggestedFilename(), expectedName);
    const wav = await fs.readFile(await file.path());
    return wav.subarray(44, 44 + wav.readUInt32LE(40));
  }

  async function openPersonalForm() {
    const details = page.locator('#personal-trial');
    if (!await details.evaluate(element => element.open)) await details.locator('summary').click();
    return page.locator('#personal-note');
  }

  for (const [language, label] of [['tr', 'Kaynağı kesitin başından çal'], ['en', 'Play source from excerpt start']]) {
    test(language + ' replays the original from the prepared cut and continues beyond it', async () => {
      await openExcerpt(language);
      await mark(0.315, '#mark-start');
      await mark(0.400, '#mark-end');
      await prepare();
      const replay = page.getByRole('button', { name: label, exact: true });
      assert.equal(await replay.count(), 1);
      const note = await openPersonalForm();
      await note.locator('[name=profile]').fill('Singing Voice');
      await page.locator('#repeat-excerpt').check();
      await page.locator('#excerpt-player').evaluate(audio => audio.play());
      await page.locator('#source').evaluate(audio => {
        audio.playbackRate = 0.5;
        audio.addEventListener('seeking', () => { audio.dataset.replayedAt = audio.currentTime; }, { once: true });
      });
      await replay.focus();
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => {
        const audio = document.querySelector('#source');
        return !audio.paused && audio.currentTime > 0.400;
      });
      const expected = Math.round(0.315 * rate) / rate;
      assert.ok(Math.abs(Number(await page.locator('#source').getAttribute('data-replayed-at')) - expected) < 0.01);
      assert.equal(await page.locator('#excerpt-player').evaluate(audio => audio.paused), true);
      assert.equal(await page.locator('#repeat-excerpt').isChecked(), true);
      assert.equal(await note.locator('[name=profile]').inputValue(), 'Singing Voice');
      await page.locator('#next-phrase').click();
      assert.equal(await replay.count(), 0);
    });
  }

  for (const [language, field, observation] of [
    ['tr', 'felt', 'Sentetik titreşim gözlemi'],
    ['en', 'afterStop', 'Synthetic observation after stopping']
  ]) {
    test(language + ' binds a personal trial note to the exact downloaded WAV', async () => {
      await openExcerpt(language);
      await page.locator('#length').fill('0.100');
      await prepare();
      const wavDownload = page.waitForEvent('download');
      await page.locator('#download').click();
      const wav = await wavDownload;
      const wavSHA256 = createHash('sha256').update(await fs.readFile(await wav.path())).digest('hex');
      const form = await openPersonalForm();
      const save = form.locator('#personal-save');
      for (const name of ['output', 'profile', 'heard', 'felt', 'afterStop']) {
        assert.equal(await form.locator('[name=' + name + ']').inputValue(), '');
      }
      await form.locator('[name=output]').fill('Synthetic trackpad');
      await form.locator('[name=profile]').fill('Singing Voice');
      await form.locator('[name=' + field + ']').fill('   ');
      assert.equal(await save.isDisabled(), true);
      await form.locator('[name=' + field + ']').fill(observation);
      for (const [name, value] of [['output', 'Synthetic trackpad'], ['profile', 'Singing Voice']]) {
        await form.locator('[name=' + name + ']').fill('');
        assert.equal(await save.isDisabled(), true);
        await form.locator('[name=' + name + ']').fill(value);
      }
      for (let attempt = 0; attempt < 2; attempt++) {
        const exported = page.waitForEvent('download');
        await save.click();
        const file = await exported;
        assert.equal(file.suggestedFilename(), 'ramp-excerpt-trackpad-note.json');
        assert.deepEqual(JSON.parse(await fs.readFile(await file.path(), 'utf8')), {
          schemaVersion: 1, evidence: 'personal-excerpt-trackpad-user-observation',
          wavName: wav.suggestedFilename(), wavSHA256,
          output: 'Synthetic trackpad', profile: 'Singing Voice', [field]: observation
        });
        const validated = JSON.parse(execFileSync('python3', [
          'validate_session.py', await wav.path(), await file.path()
        ], { cwd: __dirname, encoding: 'utf8' }));
        assert.equal(validated.status, 'PASS');
        assert.equal(validated.wavSHA256, wavSHA256);
        assert.deepEqual(validated.recordedFields, [field]);
      }
      await page.locator('#next-phrase').click();
      await prepare();
      await openPersonalForm();
      assert.equal(await form.locator('[name=' + field + ']').inputValue(), '');
      assert.equal(await save.isDisabled(), true);
      await page.locator('#start').fill('0');
      await prepare();
      await openPersonalForm();
      assert.equal(await form.locator('[name=' + field + ']').inputValue(), observation);
      // A replacement may have the same filename and frame count as its predecessor.
      const replacement = await fs.readFile(vocal);
      replacement.writeInt16LE(7, 44);
      await page.locator('#file').setInputFiles({ name: 'ramp.wav', mimeType: 'audio/wav', buffer: replacement });
      await page.locator('#length').fill('0.100');
      await prepare();
      await openPersonalForm();
      assert.equal(await form.locator('[name=' + field + ']').inputValue(), '');
      assert.equal(await save.isDisabled(), true);
    });
  }

  async function downloadFile(selector) {
    const download = page.waitForEvent('download');
    await page.locator(selector).click();
    return download;
  }

  async function savedPersonalNote() {
    const form = await openPersonalForm();
    await form.locator('[name=output]').fill('Synthetic output');
    await form.locator('[name=profile]').fill('Singing Voice');
    await form.locator('[name=heard]').fill('Sentetik kayıt / synthetic take');
    const file = await downloadFile('#personal-save');
    return JSON.parse(await fs.readFile(await file.path(), 'utf8'));
  }

  async function loadPersonal(note) {
    await page.locator('#personal-load').setInputFiles({
      name: 'trial.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(note))
    });
  }

  for (const [ui, song] of [['en', 'tr'], ['tr', 'en']]) {
    test(ui + ' opens the ' + song + ' short WAV directly for a personal trial', async () => {
      const guide = await context.newPage();
      await guide.goto(pathToFileURL(path.resolve(entry)).href);
      await guide.selectOption('#language', ui);
      const card = guide.locator('article[data-clip="' + song + '-song"]');
      const draft = card.locator('textarea[id]');
      await draft.fill('Synthetic listening draft');
      await card.locator('.opening-control input').check();
      const cutRequest = guide.waitForEvent('download');
      await card.locator('.opening-download').click();
      const cut = await cutRequest;
      const expected = await fs.readFile(await cut.path());
      assert.equal(cut.suggestedFilename(), song + '-song-first-two.wav');

      await card.locator('.restart-reference').click();
      await guide.waitForFunction(id => !document.getElementById(id).paused, song + '-song-player');
      const popup = guide.waitForEvent('popup');
      await card.locator('.opening-trial-link').click();
      page = await popup;
      await page.locator('#download').waitFor();
      assert.equal(new URL(page.url()).searchParams.get('lang'), ui);
      assert.equal(await draft.inputValue(), 'Synthetic listening draft');
      assert.equal(await card.locator('audio').evaluate(a => a.paused), true);
      assert.equal(await guide.locator('#physical-save').isDisabled(), true);
      await page.waitForFunction(() => document.querySelector('#result audio').duration === 2.3);
      assert.equal(await page.locator('audio').evaluateAll(players => players.every(a => a.paused)), true);
      assert.equal(await page.locator('#personal-save').isDisabled(), true);
      const file = await downloadFile('#download');
      assert.equal(file.suggestedFilename(), cut.suggestedFilename());
      assert.deepEqual(await fs.readFile(await file.path()), expected);
      const note = await savedPersonalNote();
      assert.equal(note.evidence, 'personal-excerpt-trackpad-user-observation');
      assert.equal(note.wavSHA256, createHash('sha256').update(expected).digest('hex'));
      assert.equal(note.wavName, file.suggestedFilename());

      await page.locator('#file').setInputFiles(vocal);
      await prepare();
      const form = await openPersonalForm();
      assert.equal(await form.locator('[name=heard]').inputValue(), '');
      assert.equal(await form.locator('#personal-save').isDisabled(), true);
      const replacement = await downloadFile('#download');
      assert.deepEqual((await fs.readFile(await replacement.path())).subarray(44), samples);
    });
  }

  test('an unknown opening leaves the manual excerpt workflow available', async () => {
    const target = new URL('Vocal-Excerpt.html', pathToFileURL(path.resolve(entry)));
    target.searchParams.set('lang', 'en');
    target.searchParams.set('opening', 'other');
    page = await context.newPage();
    await page.goto(target.href);
    assert.equal(await page.locator('#result').isHidden(), true);
    assert.equal(await page.locator('#personal-save').isDisabled(), true);
    await page.locator('#file').setInputFiles(vocal);
    await prepare();
    assert.deepEqual(await downloadSamples('ramp-excerpt.wav'), samples);
  });

  for (const ui of ['tr', 'en']) {
    test(ui + ' reopens an exported trial after closing the page and renaming the WAV', async () => {
      await openExcerpt(ui);
      await page.locator('#length').fill('0.100');
      await prepare();
      const cut = await downloadFile('#download');
      const wav = await fs.readFile(await cut.path());
      const note = await savedPersonalNote();
      await page.close();

      await openExcerpt(ui);
      await page.locator('#file').setInputFiles({ name: 'renamed.wav', mimeType: 'audio/wav', buffer: wav });
      await prepare();
      const form = await openPersonalForm();
      await form.locator('[name=felt]').fill('An earlier draft');
      await loadPersonal(note);
      await page.locator('#personal-undo').waitFor();
      assert.equal(await form.locator('[name=felt]').inputValue(), '');
      const reopened = await downloadFile('#personal-save');
      const currentName = await page.locator('#download').getAttribute('download');
      assert.deepEqual(JSON.parse(await fs.readFile(await reopened.path(), 'utf8')), {...note, wavName: currentName});
      await page.locator('#personal-undo').click();
      assert.equal(await form.locator('[name=felt]').inputValue(), 'An earlier draft');
      assert.equal(await form.locator('[name=heard]').inputValue(), '');
    });
  }

  test('mismatched and malformed personal trial files leave an unfinished draft intact', async () => {
    await openExcerpt('en');
    await page.locator('#length').fill('0.100');
    await prepare();
    const note = await savedPersonalNote();
    await page.locator('#next-phrase').click();
    await prepare();
    const form = await openPersonalForm();
    const felt = form.locator('[name=felt]');
    const nextWav = await downloadFile('#download');
    const nextNote = {...note, wavSHA256: createHash('sha256').update(await fs.readFile(await nextWav.path())).digest('hex')};
    for (const [label, invalid] of [
      ['wrong WAV', note], ['wrong record type', {...nextNote, evidence: 'physical-trackpad-user-observation'}],
      ['unknown field', {...nextNote, clip: 'tr-song'}], ['oversized file', {...nextNote, heard: 'a'.repeat(200000)}]
    ]) {
      await felt.fill('Unfinished: ' + label);
      await loadPersonal(invalid);
      await page.waitForFunction(() => document.querySelector('#personal-status').textContent.trim().length > 0);
      assert.match(await page.locator('#personal-status').textContent(),
        label === 'wrong WAV' ? /different WAV/i : /could not open/i);
      assert.equal(await felt.inputValue(), 'Unfinished: ' + label);
      assert.equal(await form.locator('[name=output]').inputValue(), '');
      assert.equal(await form.locator('#personal-save').isDisabled(), true);
    }
  });

  for (const change of ['draft', 'cut']) {
    test('a later ' + change + ' change wins over a delayed personal note import', async () => {
      await openExcerpt('en');
      await page.locator('#length').fill('0.100');
      await prepare();
      const note = await savedPersonalNote();
      const form = await openPersonalForm();
      const heard = form.locator('[name=heard]');
      await heard.fill('Draft before read');
      await page.evaluate(() => {
        const read = File.prototype.arrayBuffer;
        File.prototype.arrayBuffer = async function () {
          const data = await read.call(this);
          if (this.name === 'trial.json') await new Promise(resolve => { window.finishRead = resolve; });
          return data;
        };
      });
      await loadPersonal(note);
      await page.waitForFunction(() => typeof window.finishRead === 'function');
      if (change === 'draft') {
        await heard.fill('Later draft');
      } else {
        await page.locator('#next-phrase').click();
        await prepare();
        await openPersonalForm();
      }
      await page.evaluate(async () => {
        window.finishRead();
        await new Promise(resolve => setTimeout(resolve, 0));
      });
      assert.equal(await heard.inputValue(), change === 'draft' ? 'Later draft' : '');
      assert.equal(await page.locator('#personal-undo').isVisible(), false);
    });
  }

  for (const changed of ['observation', 'excerpt']) {
    test('changing the ' + changed + ' during hashing cancels an outdated download', async () => {
      await openExcerpt('en');
      await page.locator('#length').fill('0.1');
      await prepare();
      const form = await openPersonalForm();
      await form.locator('[name=output]').fill('Synthetic output');
      await form.locator('[name=profile]').fill('Voice');
      await form.locator('[name=heard]').fill('Earlier synthetic observation');
      await page.evaluate(() => {
        const digest = crypto.subtle.digest.bind(crypto.subtle);
        crypto.subtle.digest = async (...args) => {
          const hash = await digest(...args);
          await new Promise(resolve => { window.completeWavDigest = resolve; });
          return hash;
        };
        // Observe the actual download request without relying on a timeout for absent events.
        window.noteDownloads = 0;
        const click = HTMLAnchorElement.prototype.click;
        HTMLAnchorElement.prototype.click = function () {
          if (this.download.endsWith('.json')) window.noteDownloads++;
          return click.call(this);
        };
      });
      await form.locator('#personal-save').click();
      await page.waitForFunction(() => typeof window.completeWavDigest === 'function');
      if (changed === 'observation') {
        await form.locator('[name=heard]').fill('Revised synthetic observation');
      } else {
        await page.locator('#next-phrase').click();
        await prepare();
        await openPersonalForm();
      }
      await page.evaluate(async () => {
        window.completeWavDigest();
        await new Promise(resolve => setTimeout(resolve, 0));
      });
      assert.equal(await page.evaluate(() => window.noteDownloads), 0);
      assert.equal(await form.locator('#personal-save').isEnabled(), changed === 'observation');
    });
  }

  for (const [language, warning] of [['tr', 'ses örnekleri sıfır'], ['en', 'sample in this excerpt is zero']]) {
    test(language + ' distinguishes a silent cut from a one-bit signal in the same bounce', async () => {
      await openExcerpt(language);
      const bounce = await fs.readFile(vocal);
      bounce.fill(0, 44);
      bounce.writeInt16LE(1, bounce.length - 2);
      await page.locator('#file').setInputFiles({ name: 'quiet.wav', mimeType: 'audio/wav', buffer: bounce });
      await page.locator('#length').fill('0.5');
      await prepare();
      assert.ok((await page.locator('#status').textContent()).includes(warning));
      assert.deepEqual(await downloadSamples(), bounce.subarray(44, 44 + rate));
      await page.locator('#next-phrase').click();
      await prepare();
      assert.ok(!(await page.locator('#status').textContent()).includes(warning));
      assert.deepEqual(await downloadSamples(), bounce.subarray(44 + rate));
    });
  }

  for (const [language, last] of [['tr', '#result audio'], ['en', '#source']]) {
    test(language + ' keeps the last requested player running during a rapid audition switch', async () => {
      await openExcerpt(language);
      await prepare();
      const state = await page.evaluate(async last => {
        const source = document.querySelector('#source');
        const preview = document.querySelector('#result audio');
        const recent = document.querySelector(last);
        const first = recent === source ? preview : source;
        // Two quick requests can precede delivery of the first player's play event.
        const playing = new Promise(resolve => recent.addEventListener('play', resolve, { once: true }));
        first.play().catch(() => {});
        recent.play().catch(() => {});
        await playing;
        return [first.paused, recent.paused];
      }, last);
      assert.deepEqual(state, [true, false]);
      await page.waitForFunction(selector => {
        const audio = document.querySelector(selector);
        return !audio.paused && audio.currentTime > 0;
      }, last, { timeout: 1500 });
    });
  }

  for (const [language, label] of [['tr', 'Kesiti tekrarla'], ['en', 'Repeat excerpt']]) {
    test(language + ' keeps the excerpt checkbox in sync with native loop changes', async () => {
      await openExcerpt(language);
      await page.locator('#length').fill('0.300');
      await prepare();
      const repeat = page.getByRole('checkbox', { name: label, exact: true });
      const preview = page.locator('#result audio');
      await preview.evaluate(audio => { audio.loop = true; });
      assert.equal(await repeat.isChecked(), true);
      await repeat.focus();
      await repeat.press('Space');
      assert.deepEqual(await preview.evaluate(audio => [audio.loop, audio.paused]), [false, true]);

      await repeat.check();
      await preview.evaluate(audio => { audio.loop = false; });
      assert.equal(await repeat.isChecked(), false);
      // A pending native update must not carry repeat over to a newly prepared cut.
      await preview.evaluate(audio => {
        audio.loop = true;
        document.querySelector('#next-phrase').click();
      });
      await prepare();
      assert.equal(await repeat.isChecked(), false);
      assert.deepEqual(await preview.evaluate(audio => [audio.loop, audio.paused]), [false, true]);
    });

    test(language + ' repeats only the prepared excerpt and leaves the next cut paused', async () => {
      await openExcerpt(language);
      await page.locator('#length').fill('0.300');
      await prepare();
      const repeat = page.getByRole('checkbox', { name: label, exact: true });
      const preview = page.locator('#result audio');
      assert.equal(await repeat.count(), 1);
      assert.equal(await repeat.isChecked(), false);
      await repeat.check();
      assert.deepEqual(await preview.evaluate(a => [a.loop, a.paused]), [true, true]);
      assert.equal(await page.locator('#source').evaluate(a => a.loop), false);
      // The browser seeks to the beginning itself when the excerpt reaches its end.
      await preview.evaluate(async a => {
        a.addEventListener('seeked', () => { a.dataset.wrapped = 'true'; }, { once: true });
        await a.play();
      });
      await page.waitForFunction(() => {
        const a = document.querySelector('#result audio');
        return a.dataset.wrapped === 'true' && !a.paused;
      });
      await repeat.uncheck();
      assert.equal(await preview.evaluate(a => a.loop), false);
      await repeat.check();
      await page.locator('#next-phrase').click();
      await prepare();
      assert.equal(await repeat.isChecked(), false);
      assert.deepEqual(await preview.evaluate(a => [a.loop, a.paused]), [false, true]);
    });

    test(language + ' pauses browser audio at each physical trial handoff', async () => {
      await openExcerpt(language);
      await prepare();
      const preview = page.locator('#result audio');
      const source = page.locator('#source');
      async function audition(player) {
        assert.equal(await player.evaluate(async audio => {
          audio.playbackRate = 0.25;
          await audio.play();
          return audio.paused;
        }), false);
      }
      async function bothPaused() {
        assert.deepEqual(await page.locator('audio').evaluateAll(players => players.map(a => a.paused)), [true, true]);
      }

      await audition(preview);
      assert.deepEqual(await downloadSamples('ramp-excerpt.wav'), samples);
      await bothPaused();

      await audition(source);
      const form = await openPersonalForm();
      await bothPaused();
      await audition(preview);
      await form.locator('[name=output]').focus();
      await bothPaused();
      assert.equal(await form.locator('#personal-save').isDisabled(), true);

      // A musician can close the notes while continuing an intentional replay.
      await audition(preview);
      await page.locator('#personal-trial summary').click();
      assert.equal(await preview.evaluate(a => a.paused), false);
    });
  }

  for (const language of ['tr', 'en']) {
    test(language + ' marks exactly thirty seconds through EOF and rejects one additional frame', async () => {
      await openExcerpt(language);
      const header = (await fs.readFile(vocal)).subarray(0, 44);
      const firstFrame = Math.round(0.005 * rate);
      const selectedFrames = 30 * rate;

      for (const extra of [1, 0]) {
        const frames = firstFrame + selectedFrames + extra;
        const wav = Buffer.alloc(44 + 2 * frames);
        header.copy(wav);
        wav.writeUInt32LE(wav.length - 8, 4);
        wav.writeUInt32LE(frames * 2, 40);
        for (let frame = 0; frame < frames; frame++) wav.writeUInt16LE(frame % 65536, 44 + 2 * frame);
        await page.locator('#file').setInputFiles({ name: 'tail.wav', mimeType: 'audio/wav', buffer: wav });
        await page.waitForFunction(() => document.querySelector('#source').duration > 30 &&
          !document.querySelector('#mark-end').disabled);
        await page.locator('#start').fill('0.005');
        await page.locator('#length').fill('1');
        const end = await page.locator('#source').evaluate(audio => audio.duration);
        await mark(end, '#mark-end');
        await page.waitForFunction(() => document.querySelector('#length').valueAsNumber === 30 ||
          document.querySelector('#status').textContent.includes('30'));
        if (extra) {
          assert.equal(await page.locator('#length').inputValue(), '1');
          assert.match(await page.locator('#status').textContent(), /30/);
          continue;
        }
        assert.equal(await page.locator('#length').inputValue(), '30');
        await prepare();
        const pcm = await downloadSamples('tail-excerpt.wav');
        assert.equal(pcm.length / 2, selectedFrames);
        assert.equal(pcm.equals(wav.subarray(44 + 2 * firstFrame)), true);
        assert.equal(await page.locator('#next-phrase').isVisible(), false);
      }
    });
  }

  test('two marked phrases export adjacent source frames at a half-frame boundary', async () => {
    await openExcerpt();
    await mark(0.005, '#mark-start');
    await mark(0.015, '#mark-end');
    await prepare();
    const first = await downloadSamples();
    await page.locator('#next-phrase').click();
    assert.equal(await page.locator('#start').inputValue(), '0.015');
    assert.equal(await page.locator('#length').inputValue(), '0.01');
    assert.equal(await page.locator('#result').isHidden(), true);
    assert.equal(await page.locator('#start').evaluate(input => input === document.activeElement), true);
    // Re-marking the current start is valid only if the previous phrase's end was released.
    await page.locator('#mark-start').click();
    assert.equal(await page.locator('#status').textContent(), '');
    await mark(0.025, '#mark-end');
    await prepare();
    const second = await downloadSamples();
    assert.deepEqual(first, samples.subarray(2 * Math.round(5 * rate / 1000), 2 * Math.round(15 * rate / 1000)));
    assert.deepEqual(Buffer.concat([first, second]), samples.subarray(2 * Math.round(5 * rate / 1000), 2 * Math.round(25 * rate / 1000)));
  });

  test('a cut clipped at the end keeps the last WAV available', async () => {
    await openExcerpt();
    await page.locator('#start').fill('0.990');
    await page.locator('#length').fill('0.030');
    await prepare();
    assert.equal(await page.locator('#next-phrase').isVisible(), false);
    assert.deepEqual(await downloadSamples(), samples.subarray(2 * Math.round(0.990 * rate)));
  });

  test('consecutive downloads identify the actual sample boundaries of the clipped last phrase', async () => {
    await openExcerpt('en');
    await page.locator('#start').fill('0.985');
    await page.locator('#length').fill('0.010');
    await prepare();
    assert.deepEqual(await downloadSamples('ramp-excerpt.wav'), samples.subarray(2 * 43439, 2 * 43880));
    await page.locator('#next-phrase').click();
    await prepare();
    const finalName = 'ramp-excerpt-0.995011s-1.000s.wav';
    assert.deepEqual(await downloadSamples(finalName), samples.subarray(2 * 43880));
    assert.equal(await page.locator('#next-phrase').isVisible(), false);
    // A longer requested duration selects precisely the same frames at EOF.
    await page.locator('#length').fill('0.030');
    await prepare();
    assert.deepEqual(await downloadSamples(finalName), samples.subarray(2 * 43880));
  });

  test('only an exported range reserves the short name for its source', async () => {
    await openExcerpt('tr');
    await page.locator('#length').fill('0.100');
    await prepare();
    await page.locator('#next-phrase').click();
    await prepare();
    assert.deepEqual(await downloadSamples('ramp-excerpt.wav'), samples.subarray(2 * 4410, 2 * 8820));
    await page.locator('#start').fill('0.000');
    await prepare();
    assert.deepEqual(await downloadSamples('ramp-excerpt-0.000s-0.100s.wav'), samples.subarray(0, 2 * 4410));
    await page.locator('#start').fill('0.100');
    await prepare();
    assert.deepEqual(await downloadSamples('ramp-excerpt.wav'), samples.subarray(2 * 4410, 2 * 8820));
    await page.locator('#file').setInputFiles({ name: 'vokal.WAVE', mimeType: 'audio/wav', buffer: await fs.readFile(vocal) });
    await page.locator('#length').fill('0.100');
    await prepare();
    assert.deepEqual(await downloadSamples('vokal-excerpt.wav'), samples.subarray(0, 2 * 4410));
  });

  test('editing times or replacing the source invalidates the previous next-phrase action', async () => {
    await openExcerpt();
    await page.locator('#length').fill('0.01');
    await prepare();
    assert.equal(await page.locator('#next-phrase').isVisible(), true);
    await page.locator('#start').fill('0.200');
    assert.equal(await page.locator('#next-phrase').isVisible(), false);
    await prepare();
    assert.equal(await page.locator('#next-phrase').isVisible(), true);
    await page.locator('#file').setInputFiles({ name: 'new.wav', mimeType: 'audio/wav', buffer: await fs.readFile(vocal) });
    assert.equal(await page.locator('#next-phrase').isVisible(), false);
    assert.equal(await page.locator('#start').inputValue(), '0');
  });

  for (const [language, nextLabel, rangeError] of [
    ['tr', 'Sonraki kesite geç', 'Başlangıcı ve süreyi denetle'],
    ['en', 'Start next excerpt', 'Check start time and duration']
  ]) {
    test(language + ' carries through to the next action and range feedback', async () => {
      await openExcerpt(language);
      assert.equal(await page.locator('html').getAttribute('lang'), language);
      await page.locator('#length').fill('0.100');
      await prepare();
      assert.equal(await page.getByRole('button', { name: nextLabel, exact: true }).count(), 1);
      await page.locator('#start').fill('2');
      await page.locator('#prepare-excerpt').click();
      await page.getByText(rangeError, { exact: true }).waitFor();
      assert.equal(await page.locator('#result').isHidden(), true);
    });
  }
});
