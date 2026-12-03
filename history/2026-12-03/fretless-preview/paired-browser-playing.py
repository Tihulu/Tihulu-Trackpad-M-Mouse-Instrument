"""Rehearse two paired mobile performers on real headless Chromium event loops."""
import argparse
import asyncio
import json
import os
import statistics
import subprocess
import tempfile
from pathlib import Path

from playwright.async_api import async_playwright


HOST = """
window.wire = [];
window.touches = [];
window.closes = 0;
window.longTasks = [];
if (PerformanceObserver.supportedEntryTypes.includes('longtask')) {
    new PerformanceObserver(list => {
        window.longTasks.push(...list.getEntries().map(entry => entry.duration));
    }).observe({type: 'longtask'});
}

window.WebSocket = class {
    static OPEN = 1;
    constructor() {
        this.readyState = 1;
        this.bufferedAmount = 0;
        this.protocol = 'tihulu-touch-v1';
        setTimeout(() => this.onopen(), 1);
    }
    close() {
        this.readyState = 3;
        window.closes++;
    }
    send(data) {
        let reply = 'admitted';
        if (typeof data === 'string') {
            const frame = JSON.parse(data);
            if (frame.kind === 'capabilities') {
                reply = {kind: 'capabilities', version: 7, touch: false, tilt: false,
                    acceleration: false, rotation: false, airDrums: false,
                    drums: DRUM_MASK, piano: PIANO_MASK, pedals: 0};
            } else if (frame.kind === 'mapping') {
                reply = {kind: 'mapping', version: 8, sequence: frame.sequence,
                    page: 0, pages: 1, total: 0, detail: false, rows: []};
            } else {
                if (frame.kind === 'pianoKeys' || frame.kind === 'drumPads')
                    window.wire.push([frame.mask, performance.now()]);
                reply = 'accepted';
            }
        }
        const payload = typeof reply === 'string' ? reply : JSON.stringify(reply);
        setTimeout(() => this.onmessage?.({data: payload}), 13);
    }
};
document.addEventListener('pointerdown', event => {
    window.touches.push([event.target.id, performance.now()]);
}, true);
"""


def product_page(repo, revision, mode):
    path = 'studio/Sources/NoSpeakerMac/RemoteLoopbackPageServer.swift'
    source = subprocess.check_output(['git', '-C', repo, 'show', f'{revision}:{path}'], text=True)

    def section(name):
        return source.split(f'private static let {name} = #"""')[1].split('"""#')[0]

    page = section('page').replace('<script src="/control.js" defer></script>', '')
    app = (section('script')
           .replace('"__REMOTE_ORIGIN__"', 'location.origin')
           .replace('__REMOTE_SOCKET__', 'wss://fixture.invalid')
           .replace('__GROUP_NEUTRAL__', 'disabled'))
    host = (HOST.replace('DRUM_MASK', '255' if mode == 'drums' else '0')
            .replace('PIANO_MASK', '67108863' if mode == 'piano' else '0'))
    return page.replace('</body>', f'<script>{host}</script><script>{app}</script></body>')


async def rehearse(runner, repo, revision, folder, mode, viewport, count):
    page_path = folder / f'{mode}.html'
    page_path.write_text(product_page(repo, revision, mode))
    browser = await runner.chromium.launch(
        executable_path=os.environ['CHROME_BIN'],
        args=['--no-sandbox', '--disable-dev-shm-usage', '--disable-background-networking'],
    )
    try:
        page = await browser.new_page(viewport=viewport, has_touch=True)
        await page.goto(page_path.as_uri())
        await page.locator('#secret').fill('00' * 32)
        await page.locator('#connect').click()
        await page.locator('#navPlay').click()
        await page.locator('#playMode').select_option(mode)

        stem = 'drum' if mode == 'drums' else 'piano'
        ids = [0, 1, 2] if mode == 'drums' else [0, 2, 4]
        await page.locator(f'#{stem}Enable').click()
        points = []
        for index in ids:
            element = await page.locator(f'#{stem}{index}').bounding_box()
            assert element is not None
            point = [element['x'] + element['width'] * .5, element['y'] + element['height'] * .8]
            hit = await page.evaluate('([x,y]) => document.elementFromPoint(x,y)?.closest("button")?.id', point)
            assert hit == f'{stem}{index}', (mode, index, hit, point)
            points.append(point)

        await page.wait_for_timeout(250)
        assert not await page.evaluate('window.wire.some(row => row[0] > 0)')
        await page.evaluate('window.wire=[]; window.touches=[]; window.longTasks=[]')
        await page.wait_for_timeout(1500)
        assert not await page.evaluate('window.wire.some(row => row[0] > 0)')
        expected = []
        for tap in range(count):
            index = tap % len(ids)
            await page.touchscreen.tap(*points[index])
            expected.extend((1 << ids[index], 0))
            await asyncio.sleep(.088)

        await page.wait_for_timeout(450)
        values = await page.evaluate('({wire,touches,closes,longTasks,visibility:document.visibilityState})')
        masks = [row[0] for row in values['wire']]
        assert masks == expected, (mode, len(masks), len(expected), masks[:24], values['closes'])
        assert values['closes'] == 0 and values['visibility'] == 'visible'
        assert [row[0] for row in values['touches']] == [f'{stem}{ids[i % len(ids)]}' for i in range(count)]
        lags = [values['wire'][2 * i][1] - touch[1] for i, touch in enumerate(values['touches'])]
        assert all(lag >= 0 for lag in lags)
        return {
            'mode': mode, 'viewport': viewport, 'taps': count, 'frames': len(masks),
            'final_mask': masks[-1], 'disconnects': values['closes'], 'long_tasks': len(values['longTasks']),
            'touch_to_browser_send_median_ms': round(statistics.median(lags), 2),
            'touch_to_browser_send_p95_ms': round(sorted(lags)[int(.95 * (len(lags) - 1))], 2),
        }
    finally:
        await browser.close()


async def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('repo')
    parser.add_argument('revision')
    parser.add_argument('--taps', type=int, default=128)
    args = parser.parse_args()
    if args.taps < 1:
        parser.error('--taps must be positive')
    with tempfile.TemporaryDirectory() as tmp:
        folder = Path(tmp)
        async with async_playwright() as runner:
            rows = await asyncio.gather(
                rehearse(runner, args.repo, args.revision, folder, 'drums', {'width': 390, 'height': 844}, args.taps),
                rehearse(runner, args.repo, args.revision, folder, 'piano', {'width': 1024, 'height': 768}, args.taps),
            )
            print(json.dumps({'revision': args.revision, 'receipts': rows}))


if __name__ == '__main__':
    asyncio.run(main())
