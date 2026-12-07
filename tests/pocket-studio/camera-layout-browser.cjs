// SPDX-License-Identifier: AGPL-3.0-or-later
// node tests/pocket-studio/camera-layout-browser.cjs http://localhost:8000/mobile-studio/
const assert = require('node:assert/strict');
const {chromium} = require('playwright');

function installCamera() {
  const canvas = document.createElement('canvas');
  canvas.width = 480;
  canvas.height = 640;
  window.cameraFixture = {canvas, handVisible:true};
  navigator.mediaDevices.getUserMedia = async () => {
    const ctx = canvas.getContext('2d');
    const draw = () => ctx.fillRect(0, 0, canvas.width, canvas.height);
    draw();
    const timer = setInterval(draw, 50);
    const stream = canvas.captureStream(20);
    stream.addEventListener('inactive', () => clearInterval(timer), {once:true});
    return stream;
  };
}

// A stationary palm at (0.2, 0.32) in the unmirrored video frame.
const trackerModule = `
  export function loadPlayerTracker() {
    return {
      detect() {
        const points = Array.from({length:21}, () => ({x:.2, y:.32}));
        points[0].y += .06; points[9].y -= .06;
        return {landmarks: window.cameraFixture.handVisible ? [points] : []};
      },
      close() {},
    };
  }
`;

async function verifyAlignment(page, width, height) {
  await page.waitForFunction(([w,h]) => {
    const video = document.querySelector('#camera');
    return video.videoWidth === w && video.videoHeight === h && document.querySelector('#surface.active');
  }, [width,height]);
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const {surface, grid, cursor} = await page.evaluate(() => {
    const box = selector => document.querySelector(selector).getBoundingClientRect().toJSON();
    return {surface:box('#surface'), grid:box('#surface .cross'), cursor:box('#surface-dot')};
  });
  const scale = Math.min((surface.width-2)/width, (surface.height-2)/height);
  const fitW = width*scale, fitH = height*scale;
  const left = surface.x + (surface.width-fitW)/2, top = surface.y + (surface.height-fitH)/2;
  function near(actual, expected, label) {
    assert.ok(Math.abs(actual-expected) < 2, label + ': ' + actual + ' vs ' + expected);
  }
  near(grid.width, fitW, 'grid width'); near(grid.height, fitH, 'grid height');
  near(grid.x, left, 'grid left'); near(grid.y, top, 'grid top');
  near(cursor.x + cursor.width/2, left + fitW*.8, 'front camera palm X');
  near(cursor.y + cursor.height/2, top + fitH*.32, 'palm Y');
}

async function check(url) {
  const browser = await chromium.launch({executablePath:process.env.CHROME_BIN});
  try {
    const page = await browser.newPage({viewport:{width:393,height:852}});
    await page.addInitScript(installCamera);
    await page.route('**/standalone-tracker.*.mjs', route => route.fulfill({
      contentType:'application/javascript', body:trackerModule,
    }));
    await page.goto(url);
    await page.click('[data-tab="helper"]');
    await page.selectOption('#source', 'camera');
    await page.click('#sensor-start');
    await verifyAlignment(page, 480, 640);
    await page.check('#helper-mirror-x');
    await page.click('#sensor-calibrate');
    await page.waitForFunction(() => document.querySelector('#note-readout').textContent === '50 / 50');
    await verifyAlignment(page, 480, 640);

    await page.setViewportSize({width:852,height:393});
    await page.evaluate(() => {
      cameraFixture.canvas.width = 1280;
      cameraFixture.canvas.height = 720;
    });
    await verifyAlignment(page, 1280, 720);
    await page.evaluate(() => {cameraFixture.handVisible = false;});
    await page.waitForSelector('#surface-dot', {state:'hidden'});
    await page.evaluate(() => {cameraFixture.handVisible = true;});
    await verifyAlignment(page, 1280, 720);

    await page.click('#table-toggle');
    await page.locator('.table-layout summary').click();
    await page.check('[data-table-visible="air"]');
    await page.selectOption('[data-table-angle="air"]', '90');
    await page.locator('.table-layout summary').click();
    await page.click('#table-setup');
    await page.click('#sensor-start');
    await page.click('#table-setup');
    await verifyAlignment(page, 1280, 720);
    console.log('Camera grid and palm cursor align in portrait, landscape and a quarter-turned Tabletop seat.');
  } finally {
    await browser.close();
  }
}
check(process.argv[2]).catch(error => {console.error(error);process.exitCode = 1;});
