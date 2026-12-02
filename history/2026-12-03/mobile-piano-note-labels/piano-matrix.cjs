// Run: node piano-matrix.cjs <repository> <revision>
// Evaluate the shipped page script using its repository's socket and DOM fixture.
const {execFileSync} = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const [repo, revision] = process.argv.slice(2);
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "tihulu-piano-"));
const testFile = "studio/scripts/test-remote-browser.cjs";
const pageFile = "studio/Sources/NoSpeakerMac/RemoteLoopbackPageServer.swift";
const matrix = () => {
  const names = ["C","C♯","D","D♯","E","F","F♯","G","G♯","A","A♯","B"];
  const counts = {piano:0, strips:0, target:0, edges:0, aliases:0};
  for (const index of [0,24]) {
    const mask = 1 << index;
    const manifest = {...touchOnly, touch:false, piano:mask};
    for (let note = 0; note < 128; note++) {
      const session = setup("granted", manifest, false, false);
      const channel = note % 16;
      mappingResponse(session, [[17+index,0,channel,note,1]]);
      assert.ok(!session.socket.closed);
      const expected = names[note%12] + (Math.floor(note/12)-1);
      const key = session.elements[index === 0 ? "piano0" : "piano12"];
      session.elements.pianoEnable.emit("click");
      for (const layout of ["piano","strips"]) {
        if (layout === "strips") session.elements.pianoStrips.emit("click");
        if (key.textContent === expected) counts[layout]++;
        if (key.attributes["aria-label"].includes("Ch "+(channel+1)+" · Note "+note)) counts.target++;
        key.emit("pointerdown",drumEvent(1)); session.step(25);
        assert.equal(session.socket.frames.at(-1).mask,mask); session.ack();
        key.emit("pointerup",drumEvent(1)); session.step(25);
        assert.equal(session.socket.frames.at(-1).mask,0); session.ack();
        counts.edges++;
      }
    }
    const group = setup("granted", manifest, false, false, true);
    group.withheld();
    labelResponse(group, [[17+index,Buffer.from("Lead").toString("base64url")]]);
    group.ack();
    for (const strips of [false,true]) {
      if (strips) group.elements.pianoStrips.emit("click");
      assert.equal(group.elements[index === 0 ? "piano0" : "piano12"].textContent,"Lead");
      counts.aliases++;
    }
  }
  console.log("MATRIX", JSON.stringify(counts));
};
try {
  for (const file of [testFile,pageFile]) {
    const bytes = execFileSync("git",["-C",repo,"show",revision+":"+file]);
    fs.mkdirSync(path.dirname(path.join(temp,file)),{recursive:true});
    fs.writeFileSync(path.join(temp,file),bytes);
  }
  fs.appendFileSync(path.join(temp,testFile),"\ntest('mapped pitch matrix',"+matrix.toString()+");\n");
  const report = execFileSync(process.execPath,["--test","--test-name-pattern=mapped pitch matrix",path.join(temp,testFile)],{encoding:"utf8"});
  console.log(revision, report.split("\n").find(line=>line.includes("MATRIX")));
} catch (error) {
  console.error(error.stdout?.toString().split("not ok").at(-1).slice(0,2000) || error.message);
  process.exitCode = 1;
} finally {
  fs.rmSync(temp,{recursive:true,force:true});
}
