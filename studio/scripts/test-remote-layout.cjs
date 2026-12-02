const { test } = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

// Run in a real layout engine. The socket and MIDI lifecycle have a separate
// suite. This fixture uses the exact markup and styles served by the Mac.
function measure(page, sizes) {
  const frame = document.createElement("iframe");
  frame.style.border = "0";
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  doc.open();
  doc.write(page);
  doc.close();
  const get = id => doc.getElementById(id);
  get("connectionView").hidden = true;
  get("playView").hidden = false;
  for (const id of ["touchSection", "drumSection", "pianoSection"]) get(id).hidden = false;
  for (const id of ["touchSection", "drumSection"]) get(id).dataset.wide = "false";
  get("pianoSection").dataset.wide = "true";
  get("status").textContent = "Connected. Only mapped controls are available.";
  get("playWorkloadStatus").textContent = "Conservative combinations. Enabled streams: 2.";
  get("navStatus").textContent = "Release and disable controls before changing views.";
  get("releaseAll").disabled = false;
  const measurements = sizes.map(([width, height]) => {
    frame.style.width = width + "px";
    frame.style.height = height + "px";
    frame.getBoundingClientRect();
    frame.contentWindow.scrollTo(0, 900);
    const rect = id => get(id).getBoundingClientRect();
    const bar = rect("remoteBar"), release = rect("releaseAll");
    const buttons = ["navPlay", "navSetup", "navConnection", "releaseAll", "disconnect"].map(rect);
    return {
      width, height, stickyHeight: Math.ceil(bar.height),
      overflow: doc.documentElement.scrollWidth > doc.documentElement.clientWidth,
      reachable: buttons.every(b => b.height >= 44 && b.width >= 44 && b.top >= 0 &&
        b.bottom <= height && b.left >= 0 && b.right <= doc.documentElement.clientWidth + 1),
      hit: doc.elementFromPoint(release.x + release.width / 2, release.y + release.height / 2)?.id,
      sideBySide: Math.abs(rect("touchSection").y - rect("drumSection").y) < 1,
      wide: Math.abs(rect("pianoSection").width - rect("playView").width) < 1
    };
  });
  document.body.replaceChildren();
  document.body.textContent = JSON.stringify(measurements);
}

test("phone and tablet retain playable space, reachable release and saved panel widths after resize", () => {
  const source = fs.readFileSync(path.join(__dirname, "../Sources/NoSpeakerMac/RemoteLoopbackPageServer.swift"), "utf8");
  const page = source.split('private static let page = #"""')[1].split('"""#')[0]
    .replace('<script src="/control.js" defer></script>', "");
  const sizes = [[320, 568], [390, 844], [667, 375], [768, 1024], [1024, 768], [390, 844]];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tihulu-remote-layout-"));
  try {
    const executable = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium",
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find(p => p && fs.existsSync(p));
    assert.ok(executable, "A Chrome or Chromium executable is required (or set CHROME_BIN).");
    const file = path.join(dir, "geometry.html");
    const input = JSON.stringify(page).replaceAll("<", "\\u003c");
    fs.writeFileSync(file, '<!doctype html><body><script>(' + measure + ')(' + input + ',' + JSON.stringify(sizes) + ')</script></body>');
    const args = ["--headless", "--disable-gpu", "--disable-dev-shm-usage", "--disable-background-networking",
      "--no-first-run", "--user-data-dir=" + path.join(dir, "profile"), "--dump-dom", pathToFileURL(file).href];
    if (process.getuid?.() === 0 || process.env.CHROME_NO_SANDBOX === "1") args.unshift("--no-sandbox");
    const output = execFileSync(executable, args, { encoding: "utf8", timeout: 30000, stdio: ["ignore", "pipe", "pipe"] });
    const rows = JSON.parse(output.match(/<body>(\[.*\])<\/body>/s)?.[1] ?? "null");
    assert.equal(rows?.length, sizes.length);
    for (const row of rows) {
      const detail = JSON.stringify(row);
      console.log(detail);
      assert.equal(row.overflow, false, detail);
      assert.equal(row.reachable, true, detail);
      assert.equal(row.hit, "releaseAll", detail);
      assert.ok(row.stickyHeight <= 108 && row.stickyHeight < row.height / 3, detail);
      assert.equal(row.sideBySide, row.width >= 720, detail);
      assert.equal(row.wide, true, detail);
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
