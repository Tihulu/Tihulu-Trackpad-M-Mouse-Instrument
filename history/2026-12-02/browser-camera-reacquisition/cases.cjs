
for (const loss of ["mute", "ended"]) {
  for (const acknowledged of [false, true]) {
    test(`reacquired camera ignores retired callbacks; current ${loss} with ACK=${acknowledged}`, async () => {
      const first = mockCamera(), second = mockCamera();
      const streams = [first.stream, second.stream];
      const a = setup("granted", fullManifest, true, true, false, new Map(), false,
        {getUserMedia: async () => streams.shift()});
      const ui = a.elements;
      ui.playMode.value = "camera";
      ui.playMode.emit("change");
      ui.webCameraTarget.value = "0";
      ui.webCameraExtra1.value = "1";
      ui.webCameraExtra2.value = "2";
      ui.webCameraExtraMetric1.value = "x";
      ui.webCameraExtraMetric2.value = "y";

      const schedule = ui.webCameraVideo.requestVideoFrameCallback;
      let lastCallback;
      ui.webCameraVideo.requestVideoFrameCallback = callback => {
        lastCallback = callback;
        return schedule(callback);
      };
      const masks = () => a.socket.frames.filter(f => f.kind === "pedalboard").map(f => f.mask);
      await ui.webCameraStart.emit("click");
      a.video(0, 1); a.step(); a.video(255, 2);
      assert.deepEqual(masks(), [7]);
      const retired = lastCallback;
      a.ack(); a.step();
      ui.webCameraStop.emit("click");
      assert.deepEqual(masks(), [7, 0]);
      assert.equal(first.track.stops, 1);
      a.ack(); a.step();
      await ui.webCameraStart.emit("click");
      assert.equal(ui.webCameraVideo.srcObject, second.stream);

      // Media timestamps restart on a replacement stream.
      a.video(255, 0.1);
      assert.deepEqual(masks(), [7, 0]);
      const freshCallback = lastCallback;
      retired(0, {mediaTime: 999, width: 1, height: 1});
      first.track.events.get("ended")();
      first.track.events.get("mute")();
      assert.equal(lastCallback, freshCallback);
      assert.equal(a.socket.closed, undefined);
      assert.equal(second.track.stops, 0);
      a.step(); a.video(0, 0.2);
      assert.deepEqual(masks(), [7, 0, 7]);

      if (acknowledged) a.ack();
      const currentCallback = lastCallback;
      second.track.events.get(loss)();
      assert.equal(a.socket.closed, true);
      assert.equal(ui.webCameraVideo.srcObject, null);
      assert.equal(second.track.stops, 1);
      assert.equal(a.socket.onmessage, null);
      currentCallback(0, {mediaTime: 1});
      a.step(500);
      assert.deepEqual(masks(), [7, 0, 7]);
    });
  }
}
