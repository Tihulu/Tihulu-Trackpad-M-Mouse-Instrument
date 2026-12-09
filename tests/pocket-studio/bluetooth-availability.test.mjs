// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectBluetoothAccess} from '../../docs/mobile-studio/daw-pairing.js';

const browser=(overrides={})=>({isSecureContext:true,navigator:{bluetooth:{requestDevice(){}}},...overrides});

test('native Bluetooth setup remains usable without the browser Bluetooth API',()=>{
  assert.deepEqual(inspectBluetoothAccess(browser({navigator:{},TihuluPocketDaw:{openBluetoothSetup(){}}})),
    {direct:false,reason:'unsupported',nativeSetup:true});
});

test('secure context and embedding policy provide different connection guidance',()=>{
  assert.equal(inspectBluetoothAccess(browser({isSecureContext:false})).reason,'insecure');
  const blocked=inspectBluetoothAccess(browser({document:{featurePolicy:{allowsFeature:name=>name!=='bluetooth'}}}));
  assert.equal(blocked.direct,false);assert.equal(blocked.reason,'blocked');
  assert.equal(inspectBluetoothAccess(browser({document:{permissionsPolicy:{allowsFeature:()=>true}}})).direct,true);
});

test('a partial Bluetooth object cannot enable the scan button',()=>{
  assert.deepEqual(inspectBluetoothAccess(browser({navigator:{bluetooth:{}}})),
    {direct:false,reason:'unsupported',nativeSetup:false});
});

test('availability hints do not incorrectly disable a supported browser or diagnose its hardware',()=>{
  const environment=browser({navigator:{bluetooth:{requestDevice(){},getAvailability(){assert.fail('Do not infer browser support or hardware from availability');}}}});
  assert.equal(inspectBluetoothAccess(environment).direct,true);
});

test('legacy policy APIs and unsupported browsers are handled without an exception or false policy diagnosis',()=>{
  assert.equal(inspectBluetoothAccess(browser({document:{featurePolicy:{allowsFeature(){throw Error('Unsupported feature');}}}})).direct,true);
  assert.equal(inspectBluetoothAccess(browser({document:{featurePolicy:{features:()=>['camera'],allowsFeature:()=>false}}})).direct,true);
  assert.equal(inspectBluetoothAccess(browser({navigator:{},document:{featurePolicy:{allowsFeature:()=>false}}})).reason,'unsupported');
});
