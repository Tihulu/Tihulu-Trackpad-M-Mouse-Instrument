// Run: node duet.cjs /path/to/checkout
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const scripts = path.resolve(process.argv[2], "studio/scripts");
const fixture = fs.readFileSync(path.join(scripts, "test-remote-browser.cjs"), "utf8").split('\ntest("permission denial')[0];
function rehearsal() {
  const manifest = {...fullManifest, piano: 17};
  let cycles = 0;
  for (const mode of ["seq", "arp"]) {
    for (const key of [0, 4]) {
      const held = setup("granted", manifest, false);
      const loop = setup("granted", manifest, false);
      for (const [client, id] of [[held, "piano"], [loop, mode]]) {
        client.elements.playMode.value = id;
        client.elements.playMode.emit("change");
        client.elements.pianoEnable.emit("click");
      }
      const finger = {button: 0, pointerId: 31, preventDefault() {}};
      const button = "piano" + key;
      const mask = 1 << key;
      held.elements[button].emit("pointerdown", finger);
      held.step(25); held.ack();
      if (mode === "seq") {
        loop.elements.phraseStep0.value = String(key);
        loop.elements.phraseStep0.emit("change");
      } else {
        loop.elements[button].emit("pointerdown", finger);
        loop.elements[button].emit("pointerup", finger);
      }
      loop.elements.phraseTempo.value = "120";
      assert.equal(loop.socket.frames.length, 0);
      for (let round = 0; round < 64; round++) {
        const before = loop.socket.frames.length;
        loop.elements.phraseStart.emit("click"); loop.step(25); loop.ack();
        loop.elements.phraseStop.emit("click"); loop.step(25); loop.ack();
        assert.deepEqual(loop.socket.frames.slice(before).map(f => f.mask), [mask, 0]);
        held.step(65); assert.equal(held.socket.frames.at(-1).mask, mask); held.ack();
        cycles++;
      }
      assert.ok(held.socket.frames.every(f => f.kind === "pianoKeys" && f.mask === mask));
      held.elements[button].emit("pointerup", finger); held.step(25); held.ack();
      assert.equal(held.socket.frames.at(-1).mask, 0);
      assert.ok(!held.socket.closed && !loop.socket.closed);
    }
  }
  console.log(cycles + "/256 independent browser loop starts/stops retained the other client's held key");
}
vm.runInNewContext(fixture + "\n(" + rehearsal.toString() + ")()", {require, __dirname:scripts, console});
