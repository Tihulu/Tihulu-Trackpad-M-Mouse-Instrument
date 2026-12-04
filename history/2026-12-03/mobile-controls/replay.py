"""Replay a quick dial or kit drag against both revisions with a local Chromium."""
import argparse
import json
from pathlib import Path
import subprocess

from playwright.sync_api import sync_playwright

PARENT = "de27e7e3c6dc015cc002c66a243c47410b35a5ab"
CANDIDATE = "cc7f4903ec6c23556ec6d133c684b877feca75e7"
SOURCE = "studio/Sources/NoSpeakerMac/RemoteLoopbackPageServer.swift"
ORIGIN = "https://fixture.test"

# Browser-owned pointer capture and rendering run normally. Only the Mac
# transport is replaced, with the three assignments used by the replay.
MOCK_SOCKET = """
window.sentFrames = [];
window.WebSocket = class {
    static OPEN = 1;
    readyState = 1;
    bufferedAmount = 0;
    protocol = "tihulu-touch-v1";
    constructor() { setTimeout(() => this.onopen?.(), 0); }
    send(data) {
        let reply = "admitted";
        if (typeof data === "string") {
            const frame = JSON.parse(data);
            window.sentFrames.push(frame);
            if (frame.kind === "capabilities") {
                reply = JSON.stringify({kind: "capabilities", version: 7,
                    touch: false, tilt: false, acceleration: false, rotation: false,
                    airDrums: false, drums: 130, piano: 1, pedals: 1});
            } else if (frame.kind === "mapping") {
                reply = JSON.stringify({kind: "mapping", version: 8,
                    sequence: frame.sequence, page: 0, pages: 1,
                    total: 0, detail: false, rows: []});
            } else {
                reply = "accepted";
            }
        }
        setTimeout(() => this.onmessage?.({data: reply}), 14);
    }
    close() { this.readyState = 3; }
};
"""


def page_sources(repo, revision):
    source = subprocess.check_output(
        ["git", "-C", str(repo), "show", f"{revision}:{SOURCE}"], text=True
    )

    def literal(name):
        return source.split(f'private static let {name} = #"""', 1)[1].split('"""#', 1)[0]

    script = (literal("script").replace("__REMOTE_ORIGIN__", ORIGIN)
              .replace("__REMOTE_SOCKET__", "wss://fixture.test")
              .replace("__GROUP_NEUTRAL__", "disabled"))
    return literal("page"), script


def paired_page(browser, repo, revision, width, height, keys=1):
    html, script = page_sources(repo, revision)
    page = browser.new_page(viewport={"width": width, "height": height}, has_touch=True)
    page.add_init_script(MOCK_SOCKET.replace("piano: 1", f"piano: {keys}"))

    def serve(route):
        if route.request.url == ORIGIN + "/control.js":
            route.fulfill(body=script, content_type="text/javascript")
        elif route.request.url == ORIGIN + "/":
            route.fulfill(body=html, content_type="text/html")
        else:
            route.abort()

    page.route("**/*", serve)
    page.goto(ORIGIN)
    page.locator("#secret").fill("aa" * 32)
    page.locator("#connect").click()
    return page


def replay(browser, repo, revision, kind, width, height):
    page = paired_page(browser, repo, revision, width, height)
    page.locator("#playMode").select_option("piano" if kind == "dial" else "stick")
    if kind == "dial":
        for name in ("pianoSynth", "pedalEnable", "pedalToggle0"):
            page.locator("#" + name).click()
        target = page.locator("#pedalValue0")
    else:
        page.locator("#kitEdit").click()
        target = page.locator("#kitBoard button").nth(7)

    target.scroll_into_view_if_needed()
    box = target.bounding_box()
    x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
    session = page.context.new_cdp_session(page)
    for event, pos_x, pos_y, buttons in (
        ("mousePressed", x, y, 1),
        ("mouseReleased", x - (20 if kind == "kit" else 0), y + 25, 0),
    ):
        session.send("Input.dispatchMouseEvent", {
            "type": event, "x": pos_x, "y": pos_y, "button": "left",
            "buttons": buttons, "clickCount": 1,
        })
    if kind == "dial":
        expected = 1 if revision == PARENT else .75
        page.wait_for_function(
            "level => window.sentFrames.some(f => f.kind === 'pedalboard' && f.mask === 1 && f.levels[0] === level)",
            arg=expected,
        )
        result = int(page.locator("#pedalLevel0").input_value())
        assert result == round(100 * expected)
    else:
        result = [int(page.locator(i).input_value()) for i in ("#kitX", "#kitY")]
        assert (result == [77, 15] if revision == PARENT else result[0] < 77 and result[1] > 15)
        assert not page.evaluate("sentFrames.some(f => ['drumPads','pianoKeys','pedalboard'].includes(f.kind))")
    print(json.dumps(dict(commit=revision, viewport=[width, height], control=kind, result=result)))
    page.close()


def play_chord_and_expression(browser, repo, width, height):
    page = paired_page(browser, repo, CANDIDATE, width, height, keys=5)
    page.locator("#playMode").select_option("piano")
    for name in ("navSetup", "workloadMode", "navPlay", "pianoSynth", "pianoEnable",
                 "pedalEnable", "pedalToggle0"):
        page.locator("#" + name).click()
    controls = ("piano0", "piano2", "pedalValue0")
    page.locator("#pedalValue0").scroll_into_view_if_needed()

    def point(name):
        box = page.locator("#" + name).bounding_box()
        fraction = .15 if name == "pedalValue0" else .94
        return {"x": round(box["x"] + box["width"] / 2),
                "y": round(box["y"] + box["height"] * fraction)}

    low = min(point(name)["y"] for name in controls)
    top = page.locator("#remoteBar").bounding_box()["height"] + 4
    page.evaluate("dy => window.scrollBy(0, dy)", low - top)
    session = page.context.new_cdp_session(page)
    contacts = []
    for index, name in enumerate(controls):
        location = point(name)
        assert page.evaluate("p => document.elementFromPoint(p.x, p.y)?.id", location) == name
        contacts.append(dict(location, id=index + 1))
        session.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": contacts})
        if index < 2:
            page.wait_for_function(
                "mask => sentFrames.filter(f => f.kind === 'pianoKeys').at(-1)?.mask === mask",
                arg=(1, 5)[index],
            )
    contacts[-1]["y"] += 22
    session.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": contacts})
    page.wait_for_function(
        "() => sentFrames.some(f => f.kind === 'pedalboard' && f.levels[0] === .78)"
    )
    assert page.evaluate("sentFrames.filter(f => f.kind === 'pianoKeys').at(-1).mask === 5")
    session.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    page.wait_for_function("() => sentFrames.filter(f => f.kind === 'pianoKeys').at(-1)?.mask === 0")
    print(json.dumps(dict(commit=CANDIDATE, viewport=[width, height], control="chord-and-dial",
                          held_mask=5, expression=.78, released_mask=0)))
    page.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("repo", type=Path, help="Checkout containing both Git revisions")
    parser.add_argument("--chromium", help="Path to a local Chromium executable")
    args = parser.parse_args()
    with sync_playwright() as playwright:
        with playwright.chromium.launch(executable_path=args.chromium) as browser:
            for revision in (PARENT, CANDIDATE):
                for width, height in ((390, 844), (1024, 768)):
                    for kind in ("dial", "kit"):
                        replay(browser, args.repo, revision, kind, width, height)
            for width, height in ((390, 844), (1024, 768)):
                play_chord_and_expression(browser, args.repo, width, height)


if __name__ == "__main__":
    main()
