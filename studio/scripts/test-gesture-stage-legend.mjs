import test from "node:test";
import assert from "node:assert/strict";
import {containedImage,createStageLegend} from "../Resources/gesture-player/legend.mjs";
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
