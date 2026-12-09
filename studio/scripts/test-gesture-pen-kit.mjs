import test from "node:test";
import assert from "node:assert/strict";
import {createPenTagEstimates,createPenMoveGesture,defaultPenLayout,fitPenZone,rawPenZones,restorePenLayout,arrangePenLayout,swapPenPositions,validatePenPreset} from "../Resources/gesture-player/pen-kit.mjs";

test("layout presets preserve stable identities and sound edits for both starter and large custom kits",()=>{
  const starter=defaultPenLayout().map(zone=>zone.id==="snare"?{...zone,sound:"cowbell"}:zone);
  for(const zones of [starter,Array.from({length:32},(_unused,i)=>({...starter[i%7],id:"custom-"+i}))]) {
    const before=JSON.stringify(zones);
    for(const layout of ["standard","compact","left","grid"]) {
      const arranged=arrangePenLayout(zones,layout);
      assert.deepEqual(arranged.map(({id,sound})=>({id,sound})),zones.map(({id,sound})=>({id,sound})));
      for(const zone of arranged)assert.deepEqual(fitPenZone(zone),zone);
      assert.equal(new Set(arranged.map(zone=>[zone.x,zone.y].join(","))).size,zones.length);
    }
    assert.equal(JSON.stringify(zones),before,"Arranging cannot mutate an undo snapshot");
  }
});

test("swapping complete positions never exchanges drum identities or sound assignments",()=>{
  const zones=defaultPenLayout(),a=zones[0],b=zones[4];
  const swapped=swapPenPositions(zones,a.id,b.id);
  assert.equal(swapped[0].sound,a.sound);assert.equal(swapped[4].sound,b.sound);
  for(const key of ["x","y","width","height"]) {assert.equal(swapped[0][key],b[key]);assert.equal(swapped[4][key],a[key]);}
  assert.deepEqual(swapPenPositions(swapped,a.id,b.id),zones);
  assert.deepEqual(swapPenPositions(zones,"missing",b.id),zones);
});

test("portable kit import rejects duplicate, malformed and oversized piece collections before replacement",()=>{
  const zones=defaultPenLayout(),file=kit=>({format:"tihulu-air-drums",version:1,kit});
  assert.deepEqual(validatePenPreset(file({version:1,zones})).zones,zones);
  assert.deepEqual(validatePenPreset(file({version:1,zones:[]})).zones,[]);
  for(const bad of [[zones[0],zones[0]],zones.map(zone=>({...zone,sound:"retired"})),
    [{...zones[0],x:NaN}],Array.from({length:33},(_item,i)=>({...zones[0],id:"piece"+i}))])
    assert.throws(()=>validatePenPreset(file({version:1,zones:bad})));
  assert.throws(()=>validatePenPreset({format:"unrelated",version:1,kit:{version:1,zones}}));
});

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

const snare={id:"snare",sound:"snare",x:.2,y:.6,width:.25,height:.21};
const firstTip={id:0,x:.31,y:.67};
const movedTip={id:0,x:.48,y:.55};

function dwell(gesture,pens,from,to,zones=[snare]) {
  let result;
  for(let time=from;time<=to;time+=50)result=gesture.update(pens,time,zones);
  return result;
}

test("one visible tip picks up, carries and places a piece once without changing its saved geometry early",()=>{
  const gesture=createPenMoveGesture(),one=[firstTip,null];
  assert.equal(gesture.update([],0,[snare]).state,"ready");
  assert.equal(dwell(gesture,one,50,650).state,"aim");
  assert.equal(gesture.update(one,700,[snare]).state,"carry");
  assert.equal(dwell(gesture,one,750,1450).state,"carry","holding in place must never drop the original");
  const moving=gesture.update([movedTip,null],1500,[snare]);
  assert.equal(moving.state,"carry");
  assert.deepEqual(moving.preview,{...snare,x:.37,y:.48});
  assert.equal(dwell(gesture,[movedTip,null],1550,2000).state,"carry");
  const dropped=gesture.update([movedTip,null],2050,[snare]);
  assert.deepEqual(dropped,{state:"placed",commit:moving.preview});
  assert.equal(snare.x,.2,"source layout is untouched before the caller accepts the drop");
  const placed=[dropped.commit];
  assert.deepEqual(dwell(gesture,[movedTip,null],2100,3500,placed),{state:"placed"},"dwelling on the dropped piece must not pick it back up");
  assert.equal(gesture.update([{...movedTip,x:.10}],3550,placed).state,"ready");
  assert.equal(dwell(gesture,[movedTip,null],3600,4250,placed).state,"carry");
});

test("two pens, lost tips, identity swaps, stale frames and explicit cancellation all abandon an uncommitted move",()=>{
  for(const interrupt of ["two","lost","identity","stale","reset"]) {
    const gesture=createPenMoveGesture(),zones=[{...snare}];
    const second=[null,{...firstTip,id:1}];
    assert.equal(dwell(gesture,second,0,650,zones).state,"carry","either pen alone can move a piece");
    assert.equal(gesture.update([null,{...movedTip,id:1}],700,zones).state,"carry");
    let result;
    if(interrupt==="two")result=gesture.update([firstTip,{...movedTip,id:1}],750,zones);
    if(interrupt==="lost")result=gesture.update([null,null],750,zones);
    if(interrupt==="identity")result=gesture.update([movedTip,null],750,zones);
    if(interrupt==="stale")result=gesture.update(second,1050,zones);
    if(interrupt==="reset"){gesture.reset();result=gesture.update([],750,zones);}
    assert(!result.commit && !result.preview);
    assert.equal(result.state,interrupt==="two"?"ambiguous":interrupt==="reset"?"ready":"lost");
    assert.deepEqual(zones,[snare]);
    assert.equal(gesture.update(second,1100,zones).state==="carry",false);
  }
});

test("jitter tolerance and continuous dwell apply to both picking up and placing, including overlaps and frame edges",()=>{
  const gesture=createPenMoveGesture(),top={...snare,id:"top"},zones=[snare,top];
  dwell(gesture,[firstTip],0,450,zones);
  const shifted={...firstTip,x:firstTip.x+.05};
  assert.equal(gesture.update([shifted],500,zones).state,"aim");
  assert.equal(dwell(gesture,[shifted],550,1050,zones).state,"aim");
  assert.equal(dwell(gesture,[{...shifted,x:shifted.x+.004}],1100,1150,zones).id,"top");
  const boundary={id:0,x:.99,y:.03};
  const preview=gesture.update([boundary],1200,zones);
  assert.equal(preview.state,"carry");
  assert.equal(preview.preview.x,.75);
  assert.equal(preview.preview.y,0);
  dwell(gesture,[boundary],1250,1600,zones);
  const edge={...boundary,y:.16};
  assert.equal(gesture.update([edge],1650,zones).state,"carry");
  assert.equal(dwell(gesture,[edge],1700,2150,zones).state,"carry");
  assert.equal(gesture.update([edge],2200,zones).state,"placed");
});

test("tag continuity uses confirmed observations and a fixed expiry, with a bounded extension for a nearby shaft",()=>{
  const tags=createPenTagEstimates(),point=(x,y)=>({x,y});
  tags.update([point(.40,.5)],0);
  assert.deepEqual(tags.update([],25),[null,null],"One unconfirmed sighting cannot produce a ghost");
  tags.update([point(.42,.5)],35);
  const [blank]=tags.update([],75);
  assert.ok(blank.x>.42 && blank.x<=.455 && blank.y===.5);
  assert.equal(blank.expires,175);
  assert.deepEqual(tags.update([],175),[null,null]);
  assert.deepEqual(tags.update([],190,[point(.9,.7)]),[null,null],"A far shaft cannot claim this number");
  assert.deepEqual(tags.update([],200,[point(.52,.5)]),[null,null],"A partial shaft cannot move the number 10% or extend its expired blank-frame lifetime");
  const [shaft]=tags.update([],205,[point(.44,.51)]);
  assert.deepEqual(shaft,{x:.44,y:.51,expires:245});
  assert.deepEqual(tags.update([],225,[point(.45,.51)]),[{x:.45,y:.51,expires:245},null],"Nearby shaft evidence keeps the same original expiry");
  assert.deepEqual(tags.update([],245,[point(.45,.51)]),[null,null],"Repeated partial observations never extend the lock");
  tags.update([point(.44,.51)],250);tags.clear();
  assert.deepEqual(tags.update([],255,[point(.44,.51)]),[null,null]);
});

test("an implausible partial shaft cannot bypass the numbered overlay displacement bound",()=>{
  const tags=createPenTagEstimates();
  tags.update([{x:.4,y:.4}],0);
  tags.update([{x:.42,y:.4}],30);
  const [duringGap]=tags.update([],100,[{x:.52,y:.4}]);
  assert.ok(duringGap && Math.hypot(duringGap.x-.42,duringGap.y-.4)<=.035+1e-9);
  assert.equal(duringGap.expires,170,"Rejected shaft evidence keeps the shorter blank-frame expiry");
  assert.deepEqual(tags.update([],200,[{x:.52,y:.4}]),[null,null]);
  assert.deepEqual(tags.update([],205,[{x:.45,y:.4}]),[{x:.45,y:.4,expires:240},null]);
  assert.deepEqual(tags.update([],240,[{x:.44,y:.4}]),[null,null]);
});

test("an uncertain number never crosses the edge or shadows a nearby measured pen",()=>{
  const tags=createPenTagEstimates();
  tags.update([{x:.98,y:.4},{x:.47,y:.6}],10);
  tags.update([{x:.996,y:.4},{x:.49,y:.6}],40);
  assert.deepEqual(tags.update([null,{x:.52,y:.6}],70),[null,null],"Outgoing pen has left the frame");
  tags.update([{x:.49,y:.6},{x:.53,y:.6}],90);
  tags.update([{x:.495,y:.6},{x:.53,y:.6}],120);
  assert.deepEqual(tags.update([null,{x:.52,y:.6}],153),[null,null],"Do not overlay the second live tip");
  tags.update([{x:.48,y:.6},{x:.52,y:.6}],180);
  tags.update([{x:.49,y:.6},{x:.51,y:.6}],205);
  assert.deepEqual(tags.update([],225),[null,null],"Two ambiguous estimates yield no misleading numbers");
});
