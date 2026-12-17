// SPDX-License-Identifier: AGPL-3.0-or-later
// Studio polysynth · shared by the keyboard, pads and Hand/Mac voices.
// Each note has one unshifted core, a transient spectrum and a stereo pair.
// The host owns pitch/glide, source lifetime, filters, pedals and envelopes.
const cache = new WeakMap();
const last = 64;

// The Fourier series of sin(c*x + index*sin(m*x)) has signed sidebands
// J_n(index) at c + n*m. Fold negative bins with opposite sign, omit DC.
// Tables are built once. Web Audio selects a band-limited PeriodicWave for
// each playing frequency, including across bent notes and long slides.
function fm(carrier,modulator,index) {
  const bins = new Float64Array(last + 1);
  let seed = 1;
  for (let n=0;n<=16;n++) {
    if (n) seed *= index/(2*n);
    let bessel = seed, term = seed;
    for (let k=1;k<=15;k++) {
      term *= -index*index/(4*k*(k+n));
      bessel += term;
      if (Math.abs(term)<1e-12) break;
    }
    const plus = carrier + n*modulator, minus = carrier - n*modulator;
    if (plus<=last) bins[plus] += bessel;
    if (n && Math.abs(minus)<=last)
      bins[Math.abs(minus)] += Math.sign(minus)*(n%2 ? -bessel : bessel);
  }
  return h=>bins[h];
}

function spectrum([shape,a,b,c]) {
  if (shape==='fm') return fm(a,b,c);
  if (shape==='pulse') return h=>Math.sin(Math.PI*h*a)/h**b;
  if (shape==='saw') return h=>(h%2 ? 1 : a)/h**b;
  // Two broad, independently voiced banks of partials for vocal colours.
  if (shape==='vowel') return h=>Math.exp(-.5*((h-a)/c)**2)+.55*Math.exp(-.5*((h-b)/(1.4*c))**2);
  throw Error('Unknown Studio waveform '+shape);
}

function wave(ctx,spectrumAt,side=0) {
  const re=new Float32Array(last+1), im=new Float32Array(last+1);
  let power=0;
  for (let h=1;h<=last;h++) {
    // The detuned pair only moves the upper partials. No low-end phase
    // cancellation, beating root or chord pitch drift when folded to mono.
    const value=spectrumAt(h)*Math.cos(.5*Math.PI*h/(last+1))**2;
    const phase=side*(.32*h+.18*Math.sin(h*2.7));
    re[h]=Math.sin(phase)*value;
    im[h]=Math.cos(phase)*value;
    power+=value*value;
  }
  const scale=1/Math.sqrt(power || 1);
  for (let h=1;h<=last;h++) { re[h]*=scale;im[h]*=scale; }
  return ctx.createPeriodicWave(re,im,{disableNormalization:true});
}

function tables(ctx,sound) {
  let bank=cache.get(ctx);
  if (!bank) {bank=new Map();cache.set(ctx,bank);}
  if (!bank.has(sound.id)) {
    const {edge,colour}=sound.studio, bright=spectrum(edge), sides=spectrum(colour);
    bank.set(sound.id,[
      wave(ctx,h=>sound.partials[h-1] || 0),
      wave(ctx,h=>h===1 ? 0 : bright(h)),
      wave(ctx,h=>h===1 ? 0 : sides(h),-1),
      wave(ctx,h=>h===1 ? 0 : sides(h),1),
    ]);
  }
  return bank.get(sound.id);
}

// The split source callback lets each host use the same bend targets, note
// ownership and panic path as all other timbres. Velocity is normalized 0..1.
export function studioLayers(ctx,sound,output,nodes,add) {
  const [core,edge,left,right]=tables(ctx,sound);
  const {spread,width,body,bite,fade,side,rise}=sound.studio;
  function layer(table,cents,pan) {
    const blend=ctx.createGain();
    nodes.push(blend);
    blend.gain.value=0;
    if (pan && ctx.createStereoPanner) {
      const stereo=ctx.createStereoPanner();
      stereo.pan.value=pan;
      blend.connect(stereo);stereo.connect(output);nodes.push(stereo);
    } else blend.connect(output);
    add(table,cents,blend);
    return blend.gain;
  }
  const root=layer(core,0,0), accent=layer(edge,0,0);
  const spreadL=layer(left,-spread,-width),spreadR=layer(right,spread,width);
  return (at,attack,v)=>{
    const strength=Math.min(1,Math.max(0,v));
    const transient=bite*(.15+.85*strength**1.65);
    const wide=side*(.45+.55*strength);
    for(const gain of [root,accent,spreadL,spreadR])gain.cancelScheduledValues(at);
    root.setValueAtTime(body,at);
    accent.setValueAtTime(transient,at);
    accent.setTargetAtTime(0,at+attack,fade);
    for(const gain of [spreadL,spreadR]){
      gain.setValueAtTime(.12*wide,at);
      gain.setTargetAtTime(wide,at,rise);
    }
  };
}
