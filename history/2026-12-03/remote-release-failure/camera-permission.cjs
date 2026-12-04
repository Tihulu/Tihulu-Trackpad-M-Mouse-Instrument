// Append to studio/scripts/test-remote-browser.cjs in a temporary sibling file.
// Run with node --test --test-name-pattern='paired camera permission' <temporary-file>.
for (const end of ["grant", "deny"]) {
  test("paired camera permission " + end + " after host closure leaves a second player active", async () => {
    const camera = mockCamera();
    let settle, requests = 0;
    const a = setup("granted", fullManifest, true, true, false, new Map(), false, {
      getUserMedia(options) {
        assert.equal(options.audio, false);
        requests++;
        return new Promise((resolve, reject) => {
          settle = end === "grant" ? () => resolve(camera.stream) : () => reject(Error("denied"));
        });
      }
    });
    const b = setup();
    b.elements.drumEnable.emit("click");
    b.elements.drum0.emit("pointerdown", drumEvent(1));
    b.ack();

    a.elements.playMode.value = "camera";
    a.elements.playMode.emit("change");
    const pending = a.elements.webCameraStart.emit("click");
    assert.equal(requests, 1);
    a.socket.onclose();
    settle();
    await pending;
    a.video(0, 1); a.step(25); a.video(255, 2);
    assert.equal(camera.track.stops, end === "grant" ? 1 : 0);
    assert.equal(a.elements.webCameraVideo.srcObject, null);
    assert.equal(a.socket.closed, true);
    assert.match(a.elements.status.textContent, /new invitation/i);
    assert.ok(a.socket.frames.every(frame => frame.kind !== "pedalboard"));

    b.elements.drum0.emit("pointerup", drumEvent(1));
    b.step(25);
    b.ack();
    assert.deepEqual(b.socket.frames.filter(frame => frame.kind === "drumPads").map(frame => frame.mask), [1, 0]);
    assert.equal(b.socket.closed, undefined);
  });
}
