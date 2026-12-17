// SPDX-License-Identifier: AGPL-3.0-or-later
import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as pocket from '../../docs/mobile-studio/drum-pattern.mjs';
import * as gamepad from '../../docs/gamepad-studio/drum-pattern.mjs';
import * as hand from '../../docs/camera/drum-pattern.mjs';
import {groupSteps, barSteps} from '../../docs/camera/meter.mjs';

const studios={pocket,gamepad,hand};
const strokes=row=>row.flatMap((v,i)=>v?[i]:[]);
const roundtrip=value=>JSON.parse(JSON.stringify(value));

for(const [name,api] of Object.entries(studios)){
  const {normalizeDrumPattern,withMeter,chooseDrumStyle,drumsAtStep}=api;
  test(name+' drums follow 9/8 groupings and 5/4 bars without altering legacy 4/4',()=>{
    const legacy=normalizeDrumPattern({enabled:true});
    assert.ok(!Object.hasOwn(legacy,'meter'));
    assert.deepEqual(strokes(legacy.rows.kick),[0,8]);
    assert.deepEqual(strokes(legacy.rows.snare),[4,12]);
    assert.deepEqual(strokes(legacy.rows.hat),[0,2,4,6,8,10,12,14]);
    assert.deepEqual(drumsAtStep(legacy,4),[{id:'snare',note:38,velocity:112},{id:'hat',note:42,velocity:112}]);
    const aksak=withMeter(legacy,'9/8');
    assert.equal(aksak.rows.kick.length,18);
    assert.deepEqual(strokes(aksak.rows.hat),[0,2,4,6,8,10,12,14,16]);
    assert.deepEqual(drumsAtStep(aksak,16),[{id:'hat',note:42,velocity:88}]);
    const variant=withMeter(aksak,{numerator:9,denominator:8,groups:[3,2,2,2]});
    assert.deepEqual(strokes(variant.rows.kick),[0,10]);
    assert.deepEqual(strokes(variant.rows.snare),[6,14]);
    assert.equal(drumsAtStep(variant,6)[0].velocity,112);
    assert.equal(drumsAtStep(variant,4)[0].velocity,88);
    const five=withMeter(variant,'5/4');
    assert.equal(five.rows.kick.length,20);
    assert.deepEqual(strokes(five.rows.kick),[0,8,16]);
    assert.equal(drumsAtStep(five,12)[0].velocity,112);
    assert.equal(drumsAtStep(five,16)[0].velocity,88);
    assert.deepEqual(drumsAtStep(five,20),[]);
    assert.deepEqual(withMeter(five,'4/4').rows,legacy.rows);
    assert.deepEqual(normalizeDrumPattern({enabled:true}),legacy);
  });

  test(name+' custom patterns survive short bars, long bars, style changes and JSON reload',()=>{
    const custom=normalizeDrumPattern({enabled:true,trigger:'continuous',latch:true,muted:{hat:true}});
    custom.rows.lowTom[15]=true;
    custom.sounds.lowTom='ride';
    const short=withMeter(custom,'7/8');
    assert.equal(short.style,'custom');
    assert.equal(short.rows.lowTom.length,14);
    short.rows.lowTom[13]=true;
    const long=withMeter(short,'5/4');
    assert.equal(long.rows.lowTom.length,20);
    long.rows.lowTom[19]=true;
    assert.deepEqual(drumsAtStep(long,19),[{id:'ride',note:51,velocity:88}]);
    const other=chooseDrumStyle(long,'house');
    assert.equal(other.rows.kick.length,20);
    const restored=withMeter(roundtrip(other),'4/4');
    assert.deepEqual(restored.rows,custom.rows);
    assert.deepEqual(restored.sounds,custom.sounds);
    assert.equal(restored.latch,true);
    assert.equal(restored.trigger,'continuous');
    assert.equal(restored.muted.hat,true);
    assert.deepEqual(strokes(withMeter(restored,'7/8').rows.lowTom),[13]);
    const recalled=withMeter(restored,'5/4');
    assert.equal(recalled.style,'house');
    assert.deepEqual(chooseDrumStyle(recalled,'custom').rows,long.rows);
    const regrouped=withMeter(short,{numerator:7,denominator:8,groups:[3,2,2]});
    assert.deepEqual(regrouped.rows,short.rows);
  });

  test(name+' factory accents fit uneven, minimum and maximum bars',()=>{
    for(const meter of ['1/16','13/16','3/8','7/8','9/8','11/8','5/4','16/2']){
      const styles=['rock','house','hiphop','funk','reggae','bossa','jazzfunk','hand'];
      if(name!=='hand')styles.push('turkish','davul','frame','tabla','metal','samba','kasik','glitch');
      for(const style of styles){
        const pattern=normalizeDrumPattern({style,meter,enabled:true});
        assert.equal(pattern.style,style);
        assert.deepEqual(normalizeDrumPattern(roundtrip(pattern)),pattern);
        for(const row of Object.values(pattern.rows))assert.equal(row.length,barSteps(meter));
        for(const step of groupSteps(meter))assert.equal(drumsAtStep(pattern,step)[0]?.velocity,112,meter+' '+style+' '+step);
        assert.deepEqual(drumsAtStep(pattern,barSteps(meter)),[]);
      }
    }
  });
}
