// Run with Playwright and its Chromium installed: CHIMERA_BROWSER_TESTS=1 node --test test_receipt_resume.cjs
// CHIMERA_REHEARSAL_PAGE can point to an extracted kit's START-HERE.html.
const { before, after, beforeEach, afterEach, describe, test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const os = require('node:os');
const { pathToFileURL } = require('node:url');

const enabled = process.env.CHIMERA_BROWSER_TESTS === '1' || Boolean(process.env.CHIMERA_CHROMIUM || process.env.CHIMERA_REHEARSAL_PAGE);
describe('physical rehearsal receipts', { skip: enabled ? false : 'Set CHIMERA_BROWSER_TESTS=1 to run Playwright' }, () => {
  let browser, directory, entry, page, forms, receipt;

  before(async () => {
    directory = await fs.mkdtemp(path.join(os.tmpdir(), 'chimera-receipt-'));
    entry = process.env.CHIMERA_REHEARSAL_PAGE || path.join(directory, 'START-HERE.html');
    if (!process.env.CHIMERA_REHEARSAL_PAGE) {
      const html = execFileSync('python3', ['-c', 'from test_build import build, fixture; print(build(fixture()))'], { cwd: __dirname });
      await fs.writeFile(entry, html);
    }
    browser = await require('playwright').chromium.launch({ executablePath: process.env.CHIMERA_CHROMIUM });
  });

  after(async () => {
    await browser?.close();
    if (directory) await fs.rm(directory, { recursive: true, force: true });
  });

  async function download(button) {
    const [file] = await Promise.all([page.waitForEvent('download'), button.click()]);
    return JSON.parse(await fs.readFile(await file.path(), 'utf8'));
  }

  async function resume(record) {
    const file = page.locator('#physical-load');
    await file.setInputFiles({
      name: 'rehearsal-note.json', mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(record))
    });
    // The change handler clears the input once asynchronous validation finishes.
    await page.waitForFunction(() => document.querySelector('#physical-load').files.length === 0);
  }

  const field = (form, name) => form.locator('[name="' + name + '"]');

  beforeEach(async () => {
    page = await browser.newPage();
    await page.goto(pathToFileURL(path.resolve(entry)).href);
    await page.locator('#language').selectOption('en');
    forms = page.locator('.physical form');
    for (const index of [0, 1]) await page.locator('.physical > summary').nth(index).click();
    const first = forms.nth(0);
    await field(first, 'output').fill('Synthetic output');
    await field(first, 'profile').fill('Voice');
    await field(first, 'felt').fill('Sentetik kayıt · synthetic note');
    receipt = await download(first.locator('button[type=submit]'));
    assert.equal(receipt.evidence, 'physical-trackpad-user-observation');
    await field(first, 'felt').fill('Edited after export');
    await field(forms.nth(1), 'heard').fill('Unfinished second card');
  });

  afterEach(async () => { await page?.close(); });

  async function counts() {
    const progress = page.locator('#physical-progress');
    return Promise.all(['records', 'heard', 'felt', 'afterStop'].map(
      key => progress.locator('[data-count="' + key + '"]').innerText({ timeout: 2000 })
    ));
  }

  for (const [language, title, output, profile, observation] of [
    ['tr', 'İngilizce konuşma', 'Çıkış aygıtını gir', 'Studio profilini gir', 'Ses, titreşim veya Stop sonrası gözlemini gir'],
    ['en', 'English speech', 'Enter the output device', 'Enter the Studio profile', 'Enter a sound, vibration or Stop observation']
  ]) {
    test(language + ' resumes an incomplete physical note at its missing field', async () => {
      await page.locator('#language').selectOption(language);
      const draft = forms.nth(1);
      const details = page.locator('.physical').nth(1);
      const footer = page.locator('#physical-drafts');
      const firstSession = await download(page.locator('#physical-save'));
      assert.deepEqual(firstSession.observations.map(row => row.clip), [receipt.clip]);
      await details.locator('summary').click();

      async function repair(caption, name) {
        const button = footer.getByRole('button', { name: title + ' · ' + caption, exact: true });
        await button.focus();
        await page.keyboard.press('Enter');
        assert.equal(await details.evaluate(el => el.open), true);
        assert.equal(await field(draft, name).evaluate(el => el === document.activeElement), true);
      }
      await repair(output, 'output');
      assert.equal(await field(draft, 'heard').inputValue(), 'Unfinished second card');
      await field(draft, 'output').fill('Synthetic device');
      await repair(profile, 'profile');
      await field(draft, 'heard').fill('   ');
      await field(draft, 'profile').fill('Voice');
      await repair(observation, 'heard');
      await field(draft, 'afterStop').fill('Synthetic Stop response');
      assert.equal(await footer.isHidden(), true);
      assert.deepEqual(await counts(), ['2 / 4', '0 / 4', '1 / 4', '1 / 4']);
      const saved = await download(page.locator('#physical-save'));
      assert.deepEqual(saved.observations.map(row => row.clip), [receipt.clip, 'en-speech']);
      assert.equal(saved.observations[1].afterStop, 'Synthetic Stop response');
    });
  }

  test('empty and whitespace-only physical notes stay out of unfinished notes', async () => {
    const draft = forms.nth(1);
    const footer = page.locator('#physical-drafts');
    await field(draft, 'heard').fill('   ');
    assert.equal(await footer.isHidden(), true);
    await field(draft, 'studioBuild').fill('Synthetic build');
    assert.equal(await footer.getByRole('button', { name: 'English speech · Enter the output device' }).count(), 1);
    await page.locator('#language').selectOption('tr');
    assert.equal(await footer.getByRole('button', { name: 'İngilizce konuşma · Çıkış aygıtını gir' }).count(), 1);
    assert.deepEqual(await counts(), ['1 / 4', '0 / 4', '1 / 4', '0 / 4']);
  });

  test('four heard records leave vibration and Stop available to rehearse', async () => {
    await field(forms.first(), 'felt').fill('');
    for (let i = 0; i < 4; i++) {
      if (i >= 2) await page.locator('.physical > summary').nth(i).click();
      await field(forms.nth(i), 'heard').fill('Synthetic: silence');
      await field(forms.nth(i), 'output').fill('Synthetic output');
      await field(forms.nth(i), 'profile').fill('Synthetic profile');
    }
    assert.deepEqual(await counts(), ['4 / 4', '4 / 4', '0 / 4', '0 / 4']);
    await page.locator('#language').selectOption('tr');
    await field(forms.last(), 'felt').fill('Sentetik: titreşim yok');
    await field(forms.first(), 'afterStop').fill('Sentetik: ses sürdü');
    const saved = await download(page.locator('#physical-save'));
    await field(forms.last(), 'profile').fill('');
    assert.deepEqual(await counts(), ['3 / 4', '3 / 4', '0 / 4', '1 / 4']);
    await resume(saved);
    assert.deepEqual(await counts(), ['4 / 4', '4 / 4', '1 / 4', '1 / 4']);
  });

  const undo = () => page.locator('#physical-undo');

  for (const [language, label] of [['tr', 'Fiziksel içe aktarmayı geri al'], ['en', 'Undo physical import']]) {
    test(language + ' can recover unfinished work after opening a physical session', async () => {
      await page.locator('#language').selectOption(language);
      const session = await download(page.locator('#physical-save'));
      const original = '  Synthetic draft with spacing  ';
      await field(forms.nth(1), 'heard').fill(original);
      await page.locator('.physical > summary').first().click();
      const listening = page.locator('article textarea[id]').first();
      await listening.fill('Independent listening draft');
      await resume(session);
      assert.equal(await field(forms.nth(1), 'heard').inputValue(), '');
      assert.equal(await page.locator('.physical').first().getAttribute('open'), '');
      assert.equal(await page.getByRole('button', { name: label, exact: true }).count(), 1);
      await undo().click();
      assert.equal(await field(forms.nth(1), 'heard').inputValue(), original);
      assert.equal(await page.locator('.physical').first().getAttribute('open'), null);
      assert.equal(await listening.inputValue(), 'Independent listening draft');
      assert.deepEqual(await counts(), ['1 / 4', '0 / 4', '1 / 4', '0 / 4']);
      assert.deepEqual(await download(page.locator('#physical-save')), session);
    });
  }

  test('invalid imports preserve undo while newer edits retire it', async () => {
    await resume(receipt);
    await resume({ ...receipt, wavSHA256: '0'.repeat(64) });
    await undo().click();
    assert.equal(await field(forms.first(), 'felt').inputValue(), 'Edited after export');
    await resume(receipt);
    await field(forms.first(), 'felt').fill('Newer physical note');
    assert.equal(await undo().isVisible() && await undo().isEnabled(), false);
    assert.equal((await download(page.locator('#physical-save'))).observations[0].felt, 'Newer physical note');
  });

  async function beginDelayedImport(record) {
    await page.evaluate(() => {
      const original = File.prototype.arrayBuffer;
      File.prototype.arrayBuffer = async function () {
        const payload = await original.call(this);
        await new Promise(resolve => { window.finishRead = resolve; });
        return payload;
      };
    });
    await page.locator('#physical-load').setInputFiles({
      name: 'delayed.json', mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(record))
    });
    await page.waitForFunction(() => typeof window.finishRead === 'function');
  }

  test('editing another card keeps single-clip recovery while cancelling a delayed import', async () => {
    await resume(receipt);
    await beginDelayedImport({ ...receipt, felt: 'Late synthetic note' });
    await field(forms.nth(1), 'heard').fill('Revised second card');
    await page.evaluate(() => window.finishRead());
    assert.equal(await field(forms.first(), 'felt').inputValue(), receipt.felt);
    assert.equal(await undo().isVisible(), true);
    await undo().click();
    assert.equal(await field(forms.first(), 'felt').inputValue(), 'Edited after export');
    assert.equal(await field(forms.nth(1), 'heard').inputValue(), 'Revised second card');
  });

  for (const edited of [0, 1]) {
    test('session undo preserves newer input on ' + (edited ? 'a cleared card' : 'an imported card'), async () => {
      const session = await download(page.locator('#physical-save'));
      const originalFirst = '  First draft after export  ';
      const originalSecond = '  Unfinished second draft  ';
      await field(forms.first(), 'felt').fill(originalFirst);
      await field(forms.nth(1), 'heard').fill(originalSecond);
      // The session has one ready card and leaves the other one empty.
      await resume(session);
      assert.equal(await field(forms.nth(1), 'heard').inputValue(), '');
      const changed = field(forms.nth(edited), edited ? 'heard' : 'felt');
      await changed.fill('New observation after import');
      assert.equal(await undo().isVisible(), true);
      await undo().click();
      assert.equal(await changed.inputValue(), 'New observation after import');
      assert.equal(await field(forms.nth(1 - edited), edited ? 'felt' : 'heard').inputValue(),
        edited ? originalFirst : originalSecond);
      assert.equal(await undo().isVisible(), false);
      const exported = await download(page.locator('#physical-save'));
      assert.deepEqual(exported.observations.map(row => row.clip), [receipt.clip]);
      assert.equal(exported.observations[0].felt, edited ? originalFirst.trim() : 'New observation after import');
    });
  }

  test('editing every card changed by the session retires its recovery step', async () => {
    const session = await download(page.locator('#physical-save'));
    await field(forms.first(), 'felt').fill('First draft');
    await resume(session);
    await field(forms.nth(1), 'felt').fill('Later second draft');
    assert.equal(await undo().isVisible(), true);
    await field(forms.first(), 'felt').fill('Later first draft');
    assert.equal(await undo().isVisible(), false);
    assert.equal(await field(forms.nth(1), 'felt').inputValue(), 'Later second draft');
  });

  test('reopening the same clip keeps undo, and undo cancels an in-flight import', async () => {
    await resume(receipt);
    await resume(receipt);
    await beginDelayedImport({ ...receipt, felt: 'Late synthetic note' });
    await undo().click();
    await page.evaluate(() => window.finishRead());
    assert.equal(await field(forms.first(), 'felt').inputValue(), 'Edited after export');
    assert.equal(await field(forms.nth(1), 'heard').inputValue(), 'Unfinished second card');
  });

  test('an exported clip reopens and exports identically while another draft survives', async () => {
    await resume(receipt);
    assert.equal(await field(forms.nth(0), 'felt').inputValue(), receipt.felt);
    assert.equal(await field(forms.nth(1), 'heard').inputValue(), 'Unfinished second card');
    assert.deepEqual(await download(forms.nth(0).locator('button[type=submit]')), receipt);
  });

  for (const [label, change] of [
    ['foreign revision', note => { note.tihuluCommit = '0'.repeat(40); }],
    ['different WAV', note => { note.wavSHA256 = '0'.repeat(64); }],
    ['nested observation', note => { note.felt = { felt: 'invalid' }; }],
    ['unknown field', note => { note.unexpected = 1; }]
  ]) {
    test('invalid clip preserves both cards: ' + label, async () => {
      change(receipt);
      await resume(receipt);
      assert.match(await page.locator('#physical-status').innerText(), /does not match/i);
      assert.equal(await field(forms.nth(0), 'felt').inputValue(), 'Edited after export');
      assert.equal(await field(forms.nth(1), 'heard').inputValue(), 'Unfinished second card');
    });
  }

  test('resuming a full session restores its observations and clears omitted drafts', async () => {
    const session = await download(page.locator('#physical-save'));
    assert.equal(session.observations.length, 1);
    await field(forms.nth(0), 'felt').fill('Another edit');
    await resume(session);
    assert.equal(await field(forms.nth(0), 'felt').inputValue(), 'Edited after export');
    assert.equal(await field(forms.nth(1), 'heard').inputValue(), '');
  });
});
