// Run with CHIMERA_BROWSER_TESTS=1 and Playwright's Chromium installed.
// Set CHIMERA_REHEARSAL_PAGE to exercise an extracted kit directly.
const { describe, test, before, after, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { execFileSync } = require('node:child_process');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const enabled = process.env.CHIMERA_BROWSER_TESTS === '1' || Boolean(process.env.CHIMERA_CHROMIUM || process.env.CHIMERA_REHEARSAL_PAGE);

describe('switching rehearsal audio', { skip: !enabled }, () => {
  let browser, directory, entry, page;
  before(async () => {
    directory = await fs.mkdtemp(path.join(os.tmpdir(), 'chimera-playback-'));
    entry = process.env.CHIMERA_REHEARSAL_PAGE || path.join(directory, 'START-HERE.html');
    if (!process.env.CHIMERA_REHEARSAL_PAGE) {
      // The short metadata fixture ends before the keyboard can pause it.
      const fixture = [
        'import io, wave, hashlib',
        'from test_build import fixture, build',
        'def longer(report, members):',
        '    out = io.BytesIO()',
        '    with wave.open(out, "wb") as w:',
        '        w.setparams((1,2,48000,0,"NONE","Uncompressed"))',
        '        w.writeframes(bytes(48000 * 2 * 3))',
        '    data = out.getvalue()',
        '    for row in report["cases"]: row["drySHA256"] = hashlib.sha256(data).hexdigest()',
        '    members[:] = [(name, data) for name, _ in members]',
        'print(build(fixture(longer)))'
      ].join('\n');
      await fs.writeFile(entry, execFileSync('python3', ['-c', fixture], { cwd: __dirname, maxBuffer: 4 * 1024 * 1024 }));
    }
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
