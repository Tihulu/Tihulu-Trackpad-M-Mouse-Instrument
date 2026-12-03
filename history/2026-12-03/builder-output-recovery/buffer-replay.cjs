// Append to a temporary sibling of studio/scripts/test-remote-browser.cjs.
for (const family of ["drum","piano"]) for (const queued of [255,256,257,512]) {
  test("two performers: "+family+" release with "+queued+" buffered bytes",()=>{
    const player=setup(), other=setup();
    function strike(client,kind,down) {
      client.elements[kind+"0"].emit(down?"pointerdown":"pointerup",drumEvent(1));
    }
    for (const [client,kind] of [[player,family],[other,"drum"]]) {
      client.elements[kind+"Enable"].emit("click");
      strike(client,kind,true);client.ack();
    }
    player.socket.bufferedAmount=queued;
    strike(player,family,false);player.step(30);
    if (queued>256) {
      assert.equal(player.socket.closed,true);
      assert.match(player.elements.status.textContent,/release unconfirmed/i);
      assert.deepEqual(player.socket.frames.map(f=>f.mask),[1]);
    } else {
      assert.equal(player.socket.closed,undefined);player.ack();
      assert.deepEqual(player.socket.frames.map(f=>f.mask),[1,0]);
      assert.doesNotMatch(player.elements.status.textContent,/release unconfirmed/i);
    }
    strike(other,"drum",false);other.step(30);other.ack();
    assert.deepEqual(other.socket.frames.map(f=>f.mask),[1,0]);
    assert.equal(other.socket.closed,undefined);
  });
}
test("loss before pairing offers a new invitation without suggesting a played note",()=>{
  const a=setup("granted",fullManifest,true,true,false,new Map(),true);
  a.elements.secret.value="aa".repeat(32);
  a.elements.connect.emit("click");
  const socket=a.getSocket();
  socket.onclose();
  assert.match(a.elements.status.textContent,/new invitation/i);
  assert.doesNotMatch(a.elements.status.textContent,/MIDI release/i);
  assert.equal(socket.closed,true);
  assert.equal(a.elements.connect.disabled,false);
});
