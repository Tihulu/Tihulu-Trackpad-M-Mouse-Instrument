# SPDX-License-Identifier: AGPL-3.0-only
"""Render the packaged Gamepad drum voices in Chromium without audio hardware."""


def check_drum_audio(page):
    return page.evaluate("""async () => {
      const {SoundEngine} = await import('./audio.js');
      const {DRUMS} = await import('./drum-kits.js');
      const {normalizeDrumPattern, chooseDrumStyle, drumsAtStep} = await import('./drum-pattern.mjs');
      function assert(value, reason) { if (!value) throw new Error(reason); }
      async function render(voice, kit='studio', velocity=110, player=0) {
        const sampleRate = 32000;
        const engine = new SoundEngine();
        // OfflineAudioContext is suspended until startRendering, but accepts all
        // scheduled nodes before that call. Only this test overrides the state check.
        const ctx = new OfflineAudioContext(1, Math.round(sampleRate * .74), sampleRate);
        engine.context = ctx;
        Object.defineProperty(engine, 'ready', {value:true});
        engine.setKit(1,'hiphop'); // An independent second player must not recolour P1.
        engine.setKit(player,kit);
        engine.setControl(player,'reverb',0);
        const originalRandom = Math.random;
        let seed = 420;
        Math.random = () => {seed = (Math.imul(seed,1664525) + 1013904223) >>> 0; return seed / 4294967296;};
        try { engine._buildGraph(); } finally { Math.random = originalRandom; }
        assert(engine.playDrum(voice,velocity,player,'test'), 'Rejected voice ' + voice);
        assert(!engine.playDrum(voice,0,player) && !engine.playDrum('missing',90,player), 'Invalid hit admitted');
        const result = await ctx.startRendering();
        const signal = result.getChannelData(0);
        let energy=0;
        for (const sample of signal) energy += sample*sample;
        assert(Number.isFinite(energy) && energy > .00001, 'Silent or non-finite '+voice+'/'+kit);
        return {signal,energy};
      }
      function difference(a,b) {
        // Normalized waveforms must differ in more than loudness.
        const scale1=1/Math.sqrt(a.energy), scale2=1/Math.sqrt(b.energy);
        let diff=0;
        for (let i=0; i<a.signal.length; i++) {
          const delta=a.signal[i]*scale1 - b.signal[i]*scale2;
          diff += delta*delta;
        }
        return diff;
      }
      const voices = [];
      for (const {id} of DRUMS) {
        const loud=await render(id), soft=await render(id,'studio',34);
        assert(loud.energy > 2.5 * soft.energy, 'Velocity did not change energy for '+id);
        for (const [other,sound] of voices)
          assert(difference(loud,sound) > .0005, 'Indistinguishable voices '+id+' / '+other);
        voices.push([id,loud]);
      }
      const kits=['studio','electronic','lofi','jazz','funk','rock','house','hiphop','reggae','latin','hand','anatolian'];
      const kicks=[];
      for (const kit of kits) {
        const sound=await render('kick',kit);
        for (const [other,kick] of kicks)
          assert(difference(sound,kick) > .0005, 'Indistinguishable kick models '+kit+' / '+other);
        kicks.push([kit,sound]);
      }
      const secondPlayer=await render('kick','studio',110,1);
      assert(difference(secondPlayer,kicks[0][1]) < .000001, 'Same kit differs across player buses');
      let pattern=chooseDrumStyle(normalizeDrumPattern({enabled:true}), 'turkish');
      assert(drumsAtStep(pattern,0).some(hit=>hit.id==='darbukadum' && hit.note===64), 'Missing darbuka groove');
      pattern.sounds.kick='congalow'; pattern.sounds.snare='darbukadum'; pattern.rows.snare[0]=true;
      const shared=drumsAtStep(pattern,0).filter(hit=>hit.note===64);
      assert(shared.length===2 && shared.filter(hit=>hit.sendMidi!==false).length===1, 'Shared GM fallback must send once and render both timbres');
      pattern.sounds.kick='midTom';
      assert(drumsAtStep(pattern,0).some(hit=>hit.id==='midTom' && hit.note===48), 'Existing sequence mid tom changed MIDI note');
      return {voices:voices.length, kits:kicks.length};
    }""")
