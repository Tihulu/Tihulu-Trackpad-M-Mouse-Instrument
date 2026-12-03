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
        'import sys, zipfile',
        'from test_kit import RehearsalKitTests',
        'kit = RehearsalKitTests()',
        'kit.setUp()',
        'try:',
        '    kit.build_logic_kit()',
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
  test('the three Logic downloads pause active reference playback and preserve file bytes', async () => {
    const page = await browser.newPage();
    try {
      await page.goto(pathToFileURL(path.resolve(entry)).href);
      const links = page.locator('[data-component] a[download]');
      assert.equal(await links.count(), 3);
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

  for (const language of ['tr', 'en']) {
    test(language + ' exports independent load and playback reports for the packaged files', async () => {
      const page = await browser.newPage();
      try {
        await page.goto(pathToFileURL(path.resolve(entry)).href);
        await page.locator('#language').selectOption(language);
        const forms = page.locator('form.logic-note');
        assert.equal(await forms.count(), 2);
        for (const form of await forms.all()) {
          await form.evaluate(el => {
            const region = el.closest('details');
            if (!region.open) region.querySelector('summary').click();
          });
          await form.locator('summary').click();
          assert.equal(await form.locator('button[type=submit]').isDisabled(), true);
        }
        const midis = ['CHIMERA-MPE-Rehearsal.mid', 'CHIMERA-Master-Expression.mid'];
        const observations = ['Synthetic: plug-in did not load', 'Sentetik: bölgeden ses gelmedi'];
        for (const [i, midi] of midis.entries()) {
          const note = page.locator('form.logic-note[data-midi="' + midi + '"]');
          await note.locator('[name=hostVersion]').fill('Synthetic Logic version');
          await note.locator('[name=observation]').fill(observations[i]);
          if (i === 1) await note.locator('[name=output]').fill('Synthetic output');
        }
        for (const [i, midi] of midis.entries()) {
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
