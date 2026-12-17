// SPDX-License-Identifier: AGPL-3.0-or-later
// A continuous velocity response shared by Hand, Piano and the pad engines.
// Middle/soft strikes mellow plucks more than sustained air/bow sounds.
// Keep the original voicing at velocity 110 and never change oscillator pitch.
export function strikeShape(sound, hz, velocity) {
  const v=Math.max(0,Math.min(1,velocity));
  const touch=v-110/127;
  const pluck=sound.naturalDecay>0;
  const cutoff=Math.max(hz*(2+touch),sound.cutoff*(.55+.45*v)*2**(touch*(pluck?1.65:.85)));
  const bloom=sound.brightnessDecay ? 1.5*2**(touch*(pluck?1.6:.8)) : 0;
  const noise=sound.noise*2**(touch*1.35);
  return {cutoff,bloom,noise};
}

// On struck bars and tines the high modes ring for less time than the
// fundamental. Automate the existing mode gain, without extra oscillators.
export function strikeMode(param, amplitude, ratio, sound, velocity, at) {
  const v=Math.max(0,Math.min(1,velocity));
  const strength=2**((v-110/127)*Math.min(1.7,.52*Math.log2(ratio)));
  const peak=amplitude*strength;
  param.cancelScheduledValues(at);
  param.setValueAtTime(peak,at);
  const decay=Math.max(.08,sound.naturalDecay/Math.sqrt(ratio));
  param.setTargetAtTime(peak*.36,at+sound.adsr[0],decay);
}
