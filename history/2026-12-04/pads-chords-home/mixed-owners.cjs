// Append to an exact copy of studio/scripts/test-remote-browser.cjs in the same directory.
// This uses its existing paired WebSocket, event and clock harness.
for (const firstLift of ["pointercancel", "lostpointercapture", "keyup", "blur"]) {
  for (const delayAck of [false, true]) {
    test("two performers: " + firstLift + ", delayed acknowledgement " + delayAck, () => {
      const phone = setup(), tablet = setup();
      for (const player of [phone, tablet]) player.elements.pianoEnable.emit("click");
      const pad = phone.elements.piano0;
      const touch = drumEvent(21), key = { code: "Space", key: " ", preventDefault() {} };
      const peer = tablet.elements.piano4;
      peer.emit("pointerdown", drumEvent(33));
      tablet.step(25);
      assert.equal(tablet.socket.frames.at(-1).mask, 16);
      tablet.ack();
      const heldFrames = tablet.socket.frames.length;
      pad.emit("pointerdown", touch);
      phone.step(25);
      assert.equal(phone.socket.frames.at(-1).mask, 1);
      phone.ack();
      const beforeOverlap = phone.socket.frames.length;
      pad.emit("keydown", key);
      const pointerFirst = firstLift === "pointercancel" || firstLift === "lostpointercapture";
      pad.emit(firstLift, pointerFirst ? touch : key);
      phone.step(25);
      assert.equal(phone.socket.frames.at(-1).mask, 1, "other input still holds the note");
      const awaitingAck = phone.socket.frames.length > beforeOverlap;
      assert.ok(awaitingAck, "overlap produced an intermediate frame");
      if (!delayAck) phone.ack();
      pad.emit(pointerFirst ? "keyup" : "pointerup", pointerFirst ? key : touch);
      phone.step(25);
      if (delayAck) {
        assert.equal(phone.socket.frames.at(-1).mask, 1, "intermediate frame still awaiting acknowledgement");
        phone.ack();
        phone.step(25);
      }
      assert.equal(phone.socket.frames.at(-1).mask, 0, "last owner reached neutral");
      phone.ack();
      assert.equal(tablet.socket.frames.length, heldFrames);
      assert.equal(tablet.socket.frames.at(-1).mask, 16);
      peer.emit("pointerup", drumEvent(33));
      tablet.step(25);
      assert.equal(tablet.socket.frames.at(-1).mask, 0);
      tablet.ack();
      for (const player of [phone, tablet]) assert.notEqual(player.socket.closed, true);
    });
  }
}
