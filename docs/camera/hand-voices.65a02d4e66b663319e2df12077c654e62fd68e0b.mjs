// SPDX-License-Identifier: AGPL-3.0-only
// The modeled profiles below follow Scale Piano's sound-bank.json at
// 2f3863f839f724f97e27ed9a70369c387ac30efa. Hand Studio works offline in
// standalone camera and embedded hosts without fetching a sample pack.
// Hand keeps the three existing Web Audio waveforms and their original IDs.

const frozen = value => {
  if (value && typeof value === "object") {
    for (const item of Object.values(value)) frozen(item);
    Object.freeze(value);
  }
  return value;
};

export const handToneGroups = frozen([
  {id:"basic",name:{en:"Basic waves",tr:"Temel dalgalar"}},
  {id:"keys",name:{en:"Pianos & keys",tr:"Piyanolar ve tuşlular"}},
  {id:"organs",name:{en:"Organs & reeds",tr:"Orglar ve serbest kamışlılar"}},
  {id:"turkish",name:{en:"Turkish instruments",tr:"Türk enstrümanları"}},
  {id:"plucked",name:{en:"Plucked strings",tr:"Mızraplı ve çekmeli teller"}},
  {id:"strings",name:{en:"Bowed strings",tr:"Yaylılar"}},
  {id:"winds",name:{en:"Woodwinds",tr:"Tahta üflemeliler"}},
  {id:"brass",name:{en:"Brass",tr:"Bakır üflemeliler"}},
  {id:"mallets",name:{en:"Mallets & bells",tr:"Vurmalı tuşlular ve çanlar"}},
  {id:"bass",name:{en:"Bass",tr:"Baslar"}},
  {id:"synth",name:{en:"Synth leads & pads",tr:"Synth soloları ve padler"}},
]);

// attack, decay, sustain, release use seconds / unit gain. Pair is the
// separation of a double course in cents. Struck bars and bells provide
// inharmonic frequency ratios; harmonic waves use consecutive harmonics.
function instrument(group,id,en,tr,partials,adsr,cutoff,
                    {pair=0,noise=0,air=0,naturalDecay=0,brightnessDecay=0,gain=1,ratios=null}={}) {
  return {id,group,name:{en,tr},kind:ratios?"inharmonic":"harmonic",partials,adsr,
    cutoff,pair,noise,air,naturalDecay,brightnessDecay,gain,ratios};
}
export const handTones = frozen([
  {id:"triangle",group:"basic",kind:"wave",name:{en:"Triangle",tr:"Üçgen"}},
  {id:"sine",group:"basic",kind:"wave",name:{en:"Sine",tr:"Sinüs"}},
  {id:"sawtooth",group:"basic",kind:"wave",name:{en:"Sawtooth",tr:"Testere dişi"}},

  instrument("keys","grand-piano","Grand piano","Kuyruklu piyano",
    [1,0.64,0.3,0.27,0.12,0.09,0.06,0.04],[0.006,1.05,0.4,0.46],2450,{pair:2.3,noise:0.06,naturalDecay:1.85,brightnessDecay:0.4}),
  instrument("keys","electric-piano","Electric piano","Elektrik piyano",
    [1,0.14,0.41,0.03,0.09,0.02,0.13],[0.008,0.85,0.48,0.55],3400,{pair:0.8,naturalDecay:2.2,brightnessDecay:0.48}),
  instrument("keys","bright-piano","Bright piano","Parlak piyano",
    [1,0.74,0.46,0.39,0.27,0.21,0.15,0.11,0.08,0.05],[0.004,0.86,0.37,0.38],3500,{pair:2.0,noise:0.09,naturalDecay:1.5,brightnessDecay:0.3}),
  instrument("keys","upright-piano","Upright piano","Duvar piyanosu",
    [1,0.49,0.25,0.2,0.09,0.07,0.04,0.025],[0.009,0.72,0.33,0.32],1900,{pair:3.5,noise:0.045,naturalDecay:1.35,brightnessDecay:0.24}),
  instrument("keys","reed-electric-piano","Reed electric piano","Kamışlı elektrik piyano",
    [1,0.46,0.16,0.29,0.12,0.07,0.05,0.025],[0.007,0.72,0.42,0.29],2600,{pair:0.6,naturalDecay:1.75,brightnessDecay:0.28}),
  instrument("keys","clavinet","Clavinet","Klavinet",
    [1,0.72,0.61,0.16,0.38,0.3,0.13,0.23,0.15,0.08],[0.002,0.16,0.25,0.085],3600,{noise:0.11,naturalDecay:0.55,brightnessDecay:0.12}),
  instrument("keys","harpsichord","Harpsichord","Klavsen",
    [1,0.88,0.65,0.51,0.37,0.24,0.18,0.13,0.09,0.065,0.045,0.03],[0.002,0.32,0.3,0.12],4700,{noise:0.065,naturalDecay:0.95,brightnessDecay:0.22}),

  instrument("organs","drawbar-organ","Drawbar organ","Çekme çubuklu org",
    [1,0.68,0.5,0.33,0,0.3,0,0.2],[0.012,0.1,0.83,0.09],7900),
  instrument("organs","church-organ","Church organ","Kilise orgu",
    [1,0.36,0.29,0.62,0.12,0.14,0.08,0.28,0.05,0.07,0.04,0.13],[0.035,0.1,0.95,0.32],7200,{pair:0.35}),
  instrument("organs","reed-organ","Reed organ","Kamışlı org",
    [1,0.07,0.65,0.025,0.38,0.02,0.22,0.015,0.11,0.01,0.065],[0.045,0.14,0.89,0.12],3000,{air:0.022}),
  instrument("organs","accordion","Accordion","Akordeon",
    [1,0.61,0.33,0.23,0.15,0.11,0.07,0.05],[0.045,0.17,0.88,0.14],4200,{pair:9.0,air:0.028}),

  instrument("turkish","baglama","Bağlama","Bağlama",
    [1,0.72,0.29,0.48,0.2,0.3,0.1,0.17,0.07,0.09],[0.004,0.34,0.32,0.27],3150,{pair:4.8,noise:0.18,naturalDecay:1.05,brightnessDecay:0.17}),
  instrument("turkish","oud","Oud","Ud",
    [1,0.6,0.32,0.18,0.07,0.05,0.025],[0.005,0.27,0.25,0.3],1650,{pair:2,noise:0.16,naturalDecay:0.82,brightnessDecay:0.14}),
  instrument("turkish","kanun","Kanun · modeled","Kanun · model",
    [1,0.75,0.58,0.35,0.39,0.23,0.3,0.13,0.15,0.09,0.08],[0.002,0.54,0.32,0.57],4200,{pair:7,noise:0.08,naturalDecay:1.65,brightnessDecay:0.24}),
  instrument("turkish","ney","Ney","Ney",
    [1,0.06,0.21,0.025,0.09,0.016,0.04],[0.13,0.3,0.78,0.19],3700,{noise:0.16,air:0.24}),
  instrument("turkish","tanbur","Tanbur","Tanbur",
    [1,0.54,0.35,0.21,0.19,0.15,0.12,0.07,0.05,0.05,0.04,0.035],[0.005,0.8,0.36,0.67],2450,{pair:1.2,noise:0.1,naturalDecay:2.5,brightnessDecay:0.4}),
  instrument("turkish","kemence","Kemençe","Kemençe",
    [1,0.79,0.57,0.33,0.4,0.21,0.16,0.14,0.09,0.07],[0.07,0.2,0.8,0.16],3400,{air:0.065,brightnessDecay:0.25}),
  instrument("turkish","mey","Mey","Mey",
    [1,0.08,0.69,0.04,0.38,0.03,0.2,0.02,0.09],[0.05,0.16,0.72,0.15],2250,{air:0.085}),

  instrument("plucked","nylon-guitar","Nylon-string guitar","Naylon telli gitar",
    [1,0.5,0.23,0.14,0.07,0.04,0.025,0.015],[0.004,0.28,0.3,0.22],1750,{pair:0.4,noise:0.1,naturalDecay:1.1,brightnessDecay:0.18}),
  instrument("plucked","steel-guitar","Steel-string guitar","Çelik telli gitar",
    [1,0.79,0.51,0.34,0.22,0.16,0.12,0.085,0.065,0.045],[0.003,0.4,0.32,0.32],3300,{pair:1.6,noise:0.14,naturalDecay:1.5,brightnessDecay:0.23}),
  instrument("plucked","muted-guitar","Muted guitar","Susturulmuş gitar",
    [1,0.4,0.29,0.09,0.06,0.025],[0.002,0.09,0.18,0.065],1450,{noise:0.17,naturalDecay:0.17,brightnessDecay:0.055}),
  instrument("plucked","harp","Harp","Arp",
    [1,0.35,0.15,0.07,0.035,0.02,0.01],[0.006,0.64,0.4,0.65],2800,{noise:0.035,naturalDecay:2.1,brightnessDecay:0.38}),
  instrument("plucked","mandolin","Mandolin","Mandolin",
    [1,0.8,0.56,0.4,0.29,0.2,0.14,0.1,0.07,0.05],[0.002,0.22,0.28,0.18],3800,{pair:6.5,noise:0.13,naturalDecay:0.75,brightnessDecay:0.12}),

  instrument("strings","violin","Violin","Keman",
    [1,0.84,0.69,0.52,0.37,0.28,0.2,0.16,0.12,0.09,0.07,0.05],[0.075,0.2,0.86,0.21],5100,{pair:0.7,air:0.065,brightnessDecay:0.2}),
  instrument("strings","viola","Viola","Viyola",
    [1,0.67,0.53,0.42,0.27,0.2,0.13,0.09,0.065,0.045],[0.095,0.24,0.85,0.24],3600,{pair:0.5,air:0.058,brightnessDecay:0.25}),
  instrument("strings","cello","Cello","Viyolonsel",
    [1,0.75,0.41,0.32,0.22,0.13,0.09,0.055,0.035],[0.11,0.28,0.86,0.31],2300,{pair:0.4,air:0.052,brightnessDecay:0.3}),
  instrument("strings","string-ensemble","String ensemble","Yaylı topluluğu",
    [1,0.72,0.58,0.4,0.3,0.23,0.16,0.12,0.085,0.065,0.045,0.03],[0.22,0.42,0.82,0.62],3900,{pair:11,air:0.025}),

  instrument("winds","flute","Flute","Flüt",
    [1,0.035,0.12,0.015,0.045,0.008,0.015],[0.075,0.18,0.9,0.17],3900,{noise:0.035,air:0.095}),
  instrument("winds","clarinet","Clarinet","Klarnet",
    [1,0.035,0.78,0.02,0.46,0.013,0.26,0.009,0.14,0.006,0.07],[0.045,0.16,0.87,0.13],4200,{air:0.028,brightnessDecay:0.2}),
  instrument("winds","oboe","Oboe","Obua",
    [1,0.54,0.82,0.39,0.45,0.2,0.24,0.1,0.13,0.06],[0.055,0.15,0.84,0.12],4700,{air:0.04,brightnessDecay:0.16}),
  instrument("winds","bassoon","Bassoon","Fagot",
    [1,0.37,0.63,0.24,0.29,0.12,0.13,0.055,0.06],[0.08,0.24,0.86,0.18],2500,{air:0.035,brightnessDecay:0.23}),

  instrument("brass","trumpet","Trumpet","Trompet",
    [1,0.85,0.75,0.6,0.44,0.32,0.23,0.16,0.11,0.075,0.05],[0.035,0.15,0.84,0.13],3800,{noise:0.045,air:0.025,brightnessDecay:0.28}),
  instrument("brass","french-horn","French horn","Korno",
    [1,0.72,0.49,0.29,0.16,0.095,0.055,0.03],[0.1,0.25,0.86,0.26],2100,{air:0.025,brightnessDecay:0.3}),
  instrument("brass","trombone","Trombone","Trombon",
    [1,0.79,0.56,0.37,0.25,0.16,0.1,0.065,0.04],[0.06,0.21,0.88,0.2],2800,{air:0.032,brightnessDecay:0.22}),

  instrument("mallets","marimba","Marimba","Marimba",
    [1,0.24,0.1,0.035],[0.002,0.22,0.42,0.18],7000,{noise:0.025,naturalDecay:0.82,brightnessDecay:0.11,ratios:[1,4.0,10.05,18.75]}),
  instrument("mallets","vibraphone","Vibraphone","Vibrafon",
    [1,0.3,0.12,0.05],[0.003,0.48,0.48,0.52],8200,{naturalDecay:2.3,brightnessDecay:0.4,ratios:[1,3.98,9.94,17.9]}),
  instrument("mallets","glockenspiel","Glockenspiel","Glockenspiel",
    [1,0.43,0.22,0.12,0.045],[0.0015,0.31,0.52,0.65],11500,{naturalDecay:2.6,brightnessDecay:0.48,gain:0.75,ratios:[1,2.76,5.4,8.93,13.34]}),
  instrument("mallets","tubular-bell","Tubular bell","Tüp çan",
    [1,0.54,0.3,0.2,0.13,0.075],[0.002,0.62,0.55,0.95],10500,{naturalDecay:3.4,brightnessDecay:0.72,gain:0.75,ratios:[1,2.01,2.76,4.07,5.43,6.83]}),
  instrument("mallets","celesta","Celesta","Çelesta",
    [1,0.3,0.16,0.055],[0.002,0.27,0.4,0.38],6800,{naturalDecay:1.4,brightnessDecay:0.24,gain:0.85,ratios:[1,2.75,5.43,8.94]}),

  instrument("bass","sub-bass","Sub bass","Derin bas",
    [1,0.23,0.065,0.018],[0.014,0.24,0.64,0.18],1450),
  instrument("bass","finger-bass","Fingered electric bass","Parmakla elektrik bas",
    [1,0.55,0.22,0.1,0.05,0.025,0.012],[0.009,0.26,0.48,0.15],1300,{noise:0.035,naturalDecay:1.5,brightnessDecay:0.18}),
  instrument("bass","picked-bass","Picked electric bass","Penalı elektrik bas",
    [1,0.72,0.39,0.21,0.12,0.065,0.035],[0.003,0.22,0.42,0.13],1950,{noise:0.11,naturalDecay:1.15,brightnessDecay:0.12}),
  instrument("bass","acoustic-bass","Acoustic bass","Kontrbas",
    [1,0.42,0.27,0.12,0.055,0.025,0.012],[0.012,0.35,0.42,0.22],1050,{noise:0.065,naturalDecay:1.65,brightnessDecay:0.21}),

  instrument("synth","analog-lead","Analog lead","Analog solo",
    [1,0.53,0.34,0.25,0.2,0.17,0.14,0.13,0.11,0.1,0.09,0.08],[0.012,0.24,0.7,0.14],6100,{pair:5.5}),
  instrument("synth","warm-pad","Warm pad","Sıcak pad",
    [1,0.42,0.26,0.12,0.1,0.065,0.036,0.019],[0.36,0.7,0.71,0.92],2950,{pair:7}),
  instrument("synth","pulse-keys","Pulse keys","Darbe dalgası tuşları",
    [1,0.58,0.12,0.36,0.29,0.1,0.2,0.17,0.085],[0.014,0.43,0.38,0.24],3100,{naturalDecay:1.5,brightnessDecay:0.25}),
  instrument("synth","glass-pad","Glass pad","Cam pad",
    [1,0.08,0.32,0.025,0.13,0.012,0.06,0.005,0.03],[0.48,0.65,0.76,1.25],5100,{pair:8.5}),
  instrument("synth","soft-lead","Soft lead","Yumuşak solo",
    [1,0.05,0.23,0.015,0.07,0.005,0.02],[0.025,0.18,0.8,0.2],3100,{pair:1.5}),
  instrument("synth","saw-pad","Saw ensemble pad","Testere dalgalı pad",
    [1,0.5,0.333,0.25,0.2,0.166,0.143,0.125,0.111,0.1,0.09,0.083,0.077,0.071,0.067,0.0625],[0.29,0.5,0.78,0.84],3600,{pair:12}),
]);

const tones = new Map(handTones.map(tone=>[tone.id,tone]));
export const isHandTone = id => tones.has(id);

// One cache per audio context. No sample fetch, per-frame synthesis or shared
// state between players. A played pitch is always one owner in output.mjs,
// including when that pitch is a unison pair, a struck bar or a bell.
export function createHandVoiceFactory(context,depth) {
  const waves = new Map();
  const rate = context.sampleRate || 48000, ceiling = rate*.46;
  let noise;

  function harmonicWave(sound) {
    if (!waves.has(sound.id)) {
      const imaginary=Float32Array.from([0,...sound.partials]);
      waves.set(sound.id,context.createPeriodicWave(new Float32Array(imaginary.length),imaginary,{disableNormalization:true}));
    }
    return waves.get(sound.id);
  }
  function airBuffer() {
    if (!noise) {
      noise=context.createBuffer(1,rate,rate);
      const samples=noise.getChannelData(0);
      for (let i=0;i<samples.length;i++) samples[i]=Math.random()*2-1;
    }
    return noise;
  }

  return function createVoice(id,pitch,bend) {
    const sound=tones.get(id);
    const model=sound.kind==="wave" ? null : sound;
    const frequency=440*2**((pitch-69)/12);
    const amp=context.createGain(), oscillators=[], sources=[], nodes=[amp];
    amp.gain.value=0;
    let filter, energy, hiss, color;
    function oscillator(ratio,offset,volume) {
      const osc=context.createOscillator();
      if (!model) osc.type=id;
      else if (model.kind==="harmonic") osc.setPeriodicWave(harmonicWave(model));
      else osc.type="sine";
      osc.frequency.value=frequency*ratio;
      osc.detune.value=bend+offset;
      if (model) {
        const blend=context.createGain();blend.gain.value=volume;
        osc.connect(blend);blend.connect(filter);nodes.push(blend);
      } else osc.connect(amp);
      oscillators.push({osc,ratio,offset});sources.push(osc);nodes.push(osc);
    }
    if (!model) oscillator(1,0,1);
    else {
      filter=context.createBiquadFilter();filter.type="lowpass";filter.Q.value=.6;
      energy=context.createGain();
      filter.connect(energy);energy.connect(amp);nodes.push(filter,energy);
      // Absolute partial normalization keeps a dense chord bounded even at
      // the instant its attacks line up. Pair offsets have zero weighted mean.
      const norm=model.gain/model.partials.reduce((sum,n)=>sum+Math.abs(n),0);
      if (model.ratios) {
        model.ratios.forEach((ratio,i)=>{
          if (i===0 || frequency*ratio<ceiling) oscillator(ratio,0,model.partials[i]*norm);
        });
      } else if (model.pair) {
        oscillator(1,-model.pair*.32,norm*.68);
        oscillator(1, model.pair*.68,norm*.32);
      } else oscillator(1,0,norm);
      if (model.noise || model.air) {
        const air=context.createBufferSource();air.buffer=airBuffer();air.loop=true;
        color=context.createBiquadFilter();color.type="bandpass";color.Q.value=.8;
        hiss=context.createGain();air.connect(color);color.connect(hiss);hiss.connect(filter);
        sources.push(air);nodes.push(air,color,hiss);
      }
    }

    function strike(at,attack,velocity,hz) {
      if (!model) return;
      // This separate decay keeps a pluck from coming back to life when a
      // different chord owner, or the live sustain slider, changes its gain.
      energy.gain.cancelScheduledValues(at);
      energy.gain.setValueAtTime(1,at);
      if (model.naturalDecay) energy.gain.setTargetAtTime(0,at+attack,model.naturalDecay);
      const cutoff=Math.min(ceiling,Math.max(2*hz,model.cutoff*(.55+.45*velocity/127)));
      filter.frequency.cancelScheduledValues(at);
      filter.frequency.setValueAtTime(model.brightnessDecay ? Math.min(ceiling,2.5*cutoff) : cutoff,at);
      if (model.brightnessDecay) filter.frequency.setTargetAtTime(cutoff,at,model.brightnessDecay);
      if (hiss) {
        color.frequency.value=Math.min(ceiling,Math.max(1000,hz*4));
        hiss.gain.cancelScheduledValues(at);
        hiss.gain.setValueAtTime(model.noise+model.air,at);
        hiss.gain.setTargetAtTime(model.air,at,.013);
      }
    }
    const osc=oscillators[0].osc;
    return {
      id,model,amp,osc,oscillators,strike,
      begin(at,destination) {
        for (const part of oscillators) depth.connect(part.osc.detune);
        amp.connect(destination);
        for (const source of sources) {
          if (source.buffer) source.start(at,Math.random()*source.buffer.duration);
          else source.start(at);
        }
      },
      stop(at) { for (const source of sources) source.stop(at); },
      detach() {
        for (const part of oscillators) depth.disconnect(part.osc.detune);
        for (const node of nodes) node.disconnect();
      }
    };
  };
}
