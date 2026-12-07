import test from "node:test";
import assert from "node:assert/strict";
import {containedImage,createStageLegend,effectGesture,effectNames,effectReadout} from "../Resources/gesture-player/legend.mjs";
import {layouts} from "../Resources/gesture-player/music.mjs";

class Element {
  children=[];
  style={};
  dataset={};
  textContent="";
  hidden=false;
  classList={toggle(){}};
  setAttribute(){}
  append(...children){this.children.push(...children);}
  replaceChildren(...children){this.children=children;}
  addEventListener(){}
}

test("camera field uses the actual contained image in either orientation",()=>{
  assert.deepEqual(containedImage(800,600,1600,900),{x:0,y:75,width:800,height:450});
  assert.deepEqual(containedImage(400,300,900,1600),{x:115.625,y:0,width:168.75,height:300});
});

test("every layout has on-camera instructions, responsive pitch targets and honest live states",()=>{
  globalThis.document={createElement:()=>new Element()};
  globalThis.window={addEventListener(){}};
  try {
    const ui=Object.fromEntries(["stage","cameraViewport","video","guideField","guideHints","guideLanes","guidePointers","fingerLegend"].map(id=>[id,new Element()]));
    Object.assign(ui.cameraViewport,{clientWidth:400,clientHeight:300});
    const guide=createStageLegend(ui);
    for(const [layout,definition] of Object.entries(layouts)){
      guide.configure({layout,scale:"major",root:60,chord:"auto",helperA:"pitch",helperB:"filter"});
      assert.equal(ui.guideHints.children.length,definition.roles.length);
      assert.ok(ui.guideHints.children.every(h=>h.children[1].textContent.length>0));
      const pitched=definition.roles.filter(r=>r==="note"||r==="chord").length;
      assert.equal(ui.guideLanes.children.flatMap(col=>col.children).length,pitched*8);
      assert.equal(ui.fingerLegend.hidden,!definition.roles.includes("fingerChord"));
    }

    guide.configure({layout:"note",root:60});
    const melody={slot:0,role:"note",x:.7,y:.25,armed:true,degree:1,pitchLabel:"D4",pitches:[]};
    const band=ui.guideLanes.children[0].children[1];
    guide.render({hands:[melody]});
    assert.equal(band.dataset.state,"preview");
    assert.equal(ui.guidePointers.children[0].style.left,"70%");
    assert.equal(ui.guidePointers.children[0].style.top,"75%");
    melody.pitches=[62];
    guide.render({hands:[melody]});
    assert.equal(band.dataset.state,"playing");
    guide.render({hands:[{slot:0,landmarks:[]}]});
    assert.equal(ui.guidePointers.children[0].hidden,true);
    assert.equal(band.dataset.state,undefined);

    guide.configure({layout:"fingerChords",root:60});
    assert.deepEqual(ui.fingerLegend.children.map(li=>li.children[1].textContent),["C","Dm","Em","F","G"]);
    const hand={slot:0,role:"fingerChord",x:.5,y:.5,stableCount:3,count:3,pitches:[64,67,71],chordLabel:"Em"};
    guide.render({hands:[hand]});
    assert.equal(ui.fingerLegend.children[2].dataset.state,"playing");
    assert.equal(ui.guidePointers.children[0].children[1].children[0].textContent,"3 fingers · Em");
    guide.render({hands:[]});
    assert.ok(ui.fingerLegend.children.every(chip=>!chip.dataset.state));
    guide.configure({layout:"fingerChords",scale:"major",root:62});
    assert.deepEqual(ui.fingerLegend.children.map(li=>li.children[1].textContent),["D","Em","F♯m","G","A"]);
  } finally {delete globalThis.document;delete globalThis.window;}
});

test("each Helper bank shows its selected gestures and same-hand chord effects identify the held chord",()=>{
  globalThis.document={createElement:()=>new Element()};
  globalThis.window={addEventListener(){}};
  try {
    const ui=Object.fromEntries(["stage","cameraViewport","video","guideField","guideHints","guideLanes","guidePointers","fingerLegend"].map(id=>[id,new Element()]));
    Object.assign(ui.cameraViewport,{clientWidth:400,clientHeight:300});
    const guide=createStageLegend(ui),all=Object.keys(effectNames);
    for (const layout of ["helper","multiHelper","noteHelper","chordHelper","fingerChordHelper"]) {
      for (const swap of [false,true]) {
        const roles=swap?[...layouts[layout].roles].reverse():layouts[layout].roles;
        const slot=roles.findIndex(role=>["helper","multiHelper"].includes(role));
        guide.configure({layout,swap,root:60,helperAssignments:[{slot,mode:"keyboard",controllers:all}]});
        const hint=ui.guideHints.children[slot].children;
        assert.ok(hint[0].textContent.includes("Helpers"),layout);
        for (const word of ["vibrato","expression","volume","filter","bend","sustain","portamento","wah","modulation"])
          assert.ok(hint[1].textContent.includes(word),layout+" "+word);
      }
    }
    guide.configure({layout:"twoHelpers",root:60,helperAssignments:[
      {slot:0,mode:"keyboard",controllers:["expression","filter"]},
      {slot:1,mode:"keyboard",controllers:["pitch","sustain"]}
    ]});
    assert.ok(!ui.guideHints.children[0].children[1].textContent.includes("bend"));
    assert.ok(ui.guideHints.children[1].children[1].textContent.includes("bend"));
    guide.render({hands:[{slot:1,role:"helper",x:.8,y:.5,pitches:[],controls:{pitch:.75,sustain:1}}]});
    assert.equal(ui.guidePointers.children[1].children[1].children[0].textContent,"Bend 50% · Sustain on");
    guide.configure({layout:"expressiveChords",root:60,helperAssignments:[{slot:0,mode:"chord",controllers:all,sustainMode:"latch"}]});
    assert.ok(ui.guideHints.children[0].children[1].textContent.includes("middle finger to toggle"));
    guide.render({hands:[{slot:0,role:"fingerChord",x:.5,y:.5,count:1,stableCount:4,chordFrozen:true,
      pitches:[65,69,72],chordLabel:"F",controls:{pitch:.7,sustain:1}}]});
    const detail=ui.guidePointers.children[0].children[1].children[1].textContent;
    assert.ok(detail.includes("Chord held for effect gesture"));
    assert.ok(detail.includes("Sustain on") && detail.includes("Bend 40%"));
    assert.ok(effectGesture("chord","sustain",all,false).includes("middle finger"));
    assert.equal(effectGesture("keyboard","sustain",all,false),"Hold a fist");
  } finally {delete globalThis.document;delete globalThis.window;}
});

test("the nine effects have distinct names, explicit shared movements and separate live values",()=>{
  assert.equal(Object.keys(effectNames).length,9);
  assert.equal(effectNames.modulation,"Modulation · CC1");
  assert.equal(effectNames.vibrato,"Vibrato · CC76/77");
  assert.equal(effectGesture("chord","vibrato",[],false),"Move your palm closer to the camera");
  assert.equal(effectGesture("chord","volume",[],false),"Raise your palm");
  assert.equal(effectGesture("keyboard","wah",[],false),"Move your palm sideways");
  assert.match(effectGesture("chord","portamento",[],false),/thumb \+ index.*fist turns glide off/);
  assert.deepEqual(effectReadout({vibrato:.2,modulation:.8,volume:.7,portamento:0,wah:.4},
    ["vibrato","modulation","volume","portamento","wah"]),
    ["Vibrato 20%","Modulation 80%","Volume 70%","Portamento 0%","Wah 40%"]);
});
