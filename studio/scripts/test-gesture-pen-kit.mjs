import test from "node:test";
import assert from "node:assert/strict";
import {defaultPenLayout,fitPenZone,rawPenZones,restorePenLayout} from "../Resources/gesture-player/pen-kit.mjs";

test("the pen kit retains separately positioned copies of a sound, including an intentionally empty kit",()=>{
  const rack=[{id:"snare-left",sound:"snare",x:.1,y:.4,width:.2,height:.14},
    {id:"snare-right",sound:"snare",x:.7,y:.4,width:.2,height:.14}];
  assert.deepEqual(restorePenLayout({version:1,mirror:false,zones:rack}),{zones:rack,mirror:false});
  assert.deepEqual(restorePenLayout({version:1,mirror:true,zones:[]}),{zones:[],mirror:true});
});
test("mirrored strike lines use the displayed rectangle's right edge in raw video space",()=>{
  const zone={id:"test",sound:"kick",x:.15,y:.61,width:.23,height:.18};
  assert.deepEqual(rawPenZones([zone],true),[{...zone,x:.62}]);
  assert.deepEqual(rawPenZones([zone],false),[zone]);
  assert.equal(zone.x,.15);
});
test("editing cannot move a strike region outside the frame, including very small and edge-to-edge regions",()=>{
  const zone={id:"test",sound:"hat",x:1.6,y:-.5,width:.25,height:0};
  assert.deepEqual(fitPenZone(zone),{...zone,x:.75,y:0,width:.25,height:.04});
  assert.deepEqual(fitPenZone({...zone,width:1.8}),{...zone,x:0,y:0,width:1,height:.04});
});
test("a damaged local layout preserves its valid pieces and can recover the starter kit",()=>{
  const original=defaultPenLayout(),first=original[0];
  assert.deepEqual(restorePenLayout({version:1,zones:[first,first,null,{...first,id:"bad",height:NaN},{...first,id:"retired",sound:"unknown"}]}).zones,[first]);
  assert.deepEqual(restorePenLayout({version:1,zones:[null]}).zones,original);
  assert.deepEqual(restorePenLayout({version:0,zones:[]}).zones,original);
  assert.equal(new Set(original.map(z=>z.id)).size,original.length);
  for(const z of original) assert.deepEqual(fitPenZone(z),z);
});
