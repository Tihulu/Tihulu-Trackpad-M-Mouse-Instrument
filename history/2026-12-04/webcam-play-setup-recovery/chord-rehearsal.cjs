
test("rehearsal: two-zone Helper with three sustained keyboard notes and another Jam player", async () => {
  const keys = webcamPlayer({ solo: true });
  const helper = webcamPlayer({ solo: true });
  const other = webcamPlayer();

  keys.e.wmRole.value = "synth";
  keys.e.wmRole.emit("change");
  await keys.e.wmFindInput.emit("click");
  keys.e.wmInput.value = "keys-A";
  keys.e.wmInput.emit("change");
  keys.e.wmInputPlay.emit("click");

  const sendToKeys = (...data) => keys.api.k1.emit("midimessage", { data });
  const chord = [60, 64, 67];
  for (const note of chord) sendToKeys(0x91, note, 99);
  const voices = keys.api.notes.slice();
  assert.equal(voices.length, chord.length);
  sendToKeys(0xb1, 1, 127);
  assert.ok(voices.every(voice => voice.detune.source.gain.target === 45));

  await other.arm("notes");
  other.frame([4, 8]);
  other.frame([4, 8]);
  const heldMask = other.socket.frames.at(-1).mask;
  assert.ok(heldMask > 0);

  await helper.e.wmFindInput.emit("click");
  helper.e.wmChannel.value = "2";
  helper.e.wmOutput.value = "bus-B";
  helper.e.wmLane.value = "3";
  helper.e.wmSecond.value = "4";
  await helper.arm("helper", 2);
  helper.frame([4, 4], [22, 3]);
  helper.frame([4, 4], [22, 3]);

  const controls = helper.api.messages.slice();
  assert.ok(controls.some(([, status]) => status === 0xe1));
  assert.ok(controls.some(([, status, cc, value]) => status === 0xb1 && cc === 64 && value === 127));
  for (const [port, ...bytes] of controls) {
    assert.equal(port, "bus-B");
    sendToKeys(...bytes);
  }
  for (const note of chord) sendToKeys(0x81, note, 0);
  assert.ok(voices.every(voice => !voice.stopped));

  helper.camera.track.events.get("ended")();
  const cleanup = helper.api.messages.slice(controls.length);
  assert.deepEqual(cleanup, [
    ["bus-B", 0xe1, 0, 64],
    ["bus-B", 0xb1, 64, 0],
  ]);
  for (const [, ...bytes] of cleanup) sendToKeys(...bytes);
  assert.ok(voices.every(voice => voice.stopped));
  assert.equal(keys.camera.requests, 0);
  assert.equal(other.camera.track.stops, 0);
  assert.equal(other.socket.frames.at(-1).mask, heldMask);
});
