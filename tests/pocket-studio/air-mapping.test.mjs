import test from 'node:test';
import assert from 'node:assert/strict';
import {airMapping, airNoteRange, airMirrors, assignAirAxis, mapAirFrame, mirroredAirFrame, normalizeAirMirrors, normalizeAirProfiles, setAirMirror} from '../../docs/mobile-studio/air-mapping.js';

test('existing Theremin and D-Beam gestures survive on each sensor with no saved assignments', () => {
  const frame = {x:.25, y:.75, z:1};
  for (const source of ['touch', 'camera', 'motion', 'depth']) {
    for (const mode of ['thereminMode', 'beam']) {
      const mapping = airMapping({}, mode, source);
      if (source === 'touch') assert.equal(mapping.z, undefined);
      const {pitch, level, controls} = mapAirFrame({...frame, source}, mapping, 7, 1);
      const beam = source === 'depth' || mode === 'beam';
      assert.equal(pitch, !beam ? 61 : source === 'touch' ? 73 : 79);
      assert.equal(level, beam ? .78 : .75);
      assert.deepEqual(controls, {});
    }
  }
});

test('axis swaps preserve independent source/mode assignments and camera fallback inherits XR layout', () => {
  let profiles = assignAirAxis({}, 'thereminMode', 'touch', 'x', 'expression');
  assert.deepEqual(airMapping(profiles, 'thereminMode', 'touch'), {x:'expression', y:'note'});
  assert.deepEqual(airMapping(profiles, 'beam', 'touch'), {x:'off', y:'note'});
  profiles = assignAirAxis(profiles, 'beam', 'depth', 'x', 'filter');
  profiles = assignAirAxis(profiles, 'beam', 'depth', 'y', 'vibrato');
  const restored = normalizeAirProfiles(JSON.parse(JSON.stringify(profiles)));
  assert.deepEqual(restored, profiles);
  assert.deepEqual(airMapping(restored, 'beam', 'camera'), {x:'filter', y:'vibrato', z:'note'});
  const camera = assignAirAxis(restored, 'beam', 'camera', 'x', 'note');
  assert.deepEqual(airMapping(camera, 'beam', 'camera'), {x:'note', y:'vibrato', z:'filter'});
  assert.deepEqual(airMapping(camera, 'thereminMode', 'depth'), {x:'filter', y:'vibrato', z:'note'});
  assert.deepEqual(airMapping(camera, 'thereminMode', 'camera'), {x:'note', y:'expression', z:'off'});
  assert.strictEqual(assignAirAxis(restored, 'beam', 'touch', 'z', 'note'), restored);
});

test('corrupt mapping entries are ignored and no optical depth is synthesized for touch', () => {
  const sanitized = normalizeAirProfiles({
    'beam:camera': {x:'note', y:'bad', z:'note'}, 'beam:touch': {z:'sustain'}, 'invalid': {x:'note'},
    'beam:motion': null, 'thereminMode:touch': ['note'],
  });
  assert.deepEqual(sanitized, {'beam:touch':{x:'off', y:'note'}, 'beam:camera':{x:'note', y:'off', z:'off'}});
  const test = mapAirFrame({source:'touch', x:.5, y:.5, z:1}, {x:'off',y:'off',z:'sustain'}, 7);
  assert.deepEqual(test, {pitch:67,level:.78,controls:{}});
});

test('individual note, level, bend, vibrato, filter and sustain mappings use bounded normalized values', () => {
  const frame = {source:'camera', x:.25, y:.75, z:.625};
  assert.deepEqual(mapAirFrame(frame, {z:'note', x:'expression', y:'pitch'}, 7), {
    pitch:71, level:.25, controls:{pitch:.5},
  });
  assert.deepEqual(mapAirFrame(frame, {x:'sustain', y:'vibrato', z:'filter'}, 7, 2), {
    pitch:67, level:.78, controls:{sustain:0,vibrato:1,filter:.75},
  });
  const bad = {source:'depth', x:NaN, y:Infinity, z:10};
  assert.deepEqual(mapAirFrame(bad, {x:'note',y:'pitch',z:'expression'}), {pitch:60,level:1,controls:{}});
});

test('Air axis mirrors invert only assigned coordinates and preserve physical range and calibration', () => {
  const frame = {source:'depth',active:true,x:.125,y:.75,z:.875,meters:1.18};
  const profiles = setAirMirror(setAirMirror({},'beam','depth','x',true),'beam','depth','z',true);
  const mirrors = airMirrors(profiles,'beam','depth');
  const transformed = mirroredAirFrame(frame,mirrors);
  assert.deepEqual(transformed,{...frame,x:.875,z:.125});
  assert.equal(frame.x,.125);
  assert.deepEqual(mapAirFrame(transformed,{x:'filter',y:'expression',z:'note'},0),{
    pitch:51,level:.75,controls:{filter:.875}
  });
  assert.deepEqual(airMirrors(profiles,'thereminMode','motion'),{x:false,y:false,z:false});
  assert.deepEqual(airMirrors(profiles,'beam','camera'),mirrors);
  const separate = setAirMirror(profiles,'beam','camera','x',false);
  const restored = normalizeAirMirrors(JSON.parse(JSON.stringify(separate)));
  assert.equal(airMirrors(restored,'beam','camera').x,false);
  assert.equal(airMirrors(restored,'beam','depth').x,true);
  assert.equal(airMirrors(restored,'beam','camera').z,true);
  assert.deepEqual(airMirrors(restored,'beam','touch'),{x:false,y:false});
  assert.strictEqual(setAirMirror(restored,'beam','touch','z',true),restored);
  assert.deepEqual(normalizeAirMirrors({'wrong':{},'beam:touch':{x:'yes',y:true,z:true}}),{'beam:touch':{x:false,y:true}});
  assert.equal(mirroredAirFrame({x:.5,z:NaN},mirrors).x,.5);
});


test('Air note limits apply to every source, including range extremes and a single-note beam', () => {
  for(const source of ['touch','camera','motion','depth']){
    const axis=source==='touch'?'y':'z';
    const play=(v,bend,range)=>mapAirFrame({source,[axis]:v,x:bend},{[axis]:'note',x:'pitch'},7,1,range).pitch;
    assert.equal(play(0,0,{low:55,high:79}),55);
    assert.equal(play(.5,.5,{low:55,high:79}),67);
    assert.equal(play(1,1,{low:55,high:79}),79);
    assert.equal(play(1,1,{low:127,high:127}),127);
    assert.equal(play(0,0,{low:0,high:0}),0);
  }
  assert.deepEqual(airNoteRange(null,7),{low:55,high:79});
  assert.deepEqual(airNoteRange({low:99,high:22},7),{low:55,high:79});
});
