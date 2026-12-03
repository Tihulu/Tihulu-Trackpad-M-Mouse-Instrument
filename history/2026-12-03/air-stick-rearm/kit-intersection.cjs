// Append this fixture to studio/scripts/test-remote-browser.cjs in a temporary
// checkout and run node --test --test-name-pattern="kit intersection".
test("kit intersection keeps all eight imported slots inside host admission",async()=>{
  let playable=0,blocked=0;
  for(let visible=0;visible<8;visible++)for(let mapped=0;mapped<8;mapped++){
    const kit=macKitFixture();
    kit.parts.forEach(part=>part.visible=part.slot===visible);
    const stored=new Map();
    importFixture(stored,kit);
    assert.ok(stored.has(macKitStorageKey));
    const a=pairedKit(stored,1<<mapped),e=a.elements;
    assert.equal(e.airStickStart.disabled,visible!==mapped);
    assert.equal(e.airStickPad.value,visible===mapped?String(mapped):"");
    await e.airStickStart.emit("click");
    const motion=x=>a.window.emit("devicemotion",{acceleration:{x,y:0,z:0}});
    motion(0);motion(10);a.step(25);
    if(visible!==mapped){
      assert.equal(a.socket.frames.length,0);
      assert.equal(a.window.events.has("devicemotion"),false);
      blocked++;continue;
    }
    assert.equal(a.socket.frames.at(-1).mask,1<<mapped);a.ack();
    a.step(80);assert.equal(a.socket.frames.at(-1).mask,0);a.ack();
    e.airStickStop.emit("click");assert.notEqual(a.socket.closed,true);
    playable++;
  }
  assert.equal(playable,8);assert.equal(blocked,56);
  console.log("8/8 authorized strikes and releases, 56/56 disjoint layouts stayed idle");
});
