// SPDX-License-Identifier: AGPL-3.0-or-later
// Amounts are MIDI data bytes. A resting value is used only after a gesture
// has actually claimed a control. Opening the panel never changes a patch.
export const panelControls = [
  {action:'pitch', group:'play', initial:0, name:['Pitch bend','Perde bükme','Pitchbend']},
  {action:'modulation', cc:1, group:'play', initial:0, name:['Modulation wheel','Modülasyon tekeri','Modulationsrad']},
  {action:'brightness', cc:74, group:'tone', initial:104, name:['Filter cutoff','Filtre kesim frekansı','Filterfrequenz']},
  {action:'resonance', cc:71, group:'tone', initial:0, name:['Resonance','Rezonans','Resonanz']},
  {action:'expression', cc:11, group:'mix', initial:127, name:['Expression','İfade','Expression']},
  {action:'volume', cc:7, group:'mix', initial:127, name:['Volume','Ses seviyesi','Lautstärke']},
  {action:'pan', cc:10, group:'mix', initial:64, name:['Pan','Stereo konum','Panorama']},
  {action:'attack', cc:73, group:'envelope', initial:64, name:['Attack','Atak','Attack']},
  {action:'decay', cc:75, group:'envelope', initial:64, name:['Decay','Sönüm','Decay']},
  {action:'release', cc:72, group:'envelope', initial:64, name:['Release','Bırakma süresi','Release']},
  {action:'vibratoRate', cc:76, group:'vibrato', initial:64, name:['Rate','Hız','Geschwindigkeit']},
  {action:'vibratoDepth', cc:77, group:'vibrato', initial:0, name:['Depth','Derinlik','Tiefe']},
  {action:'vibratoDelay', cc:78, group:'vibrato', initial:0, wireOnly:true, name:['Delay','Başlama gecikmesi','Einsatzverzögerung']},
  {action:'reverb', cc:91, group:'effects', initial:10, name:['Reverb send','Reverb miktarı','Hallanteil']},
  {action:'chorus', cc:93, group:'effects', initial:0, name:['Chorus send','Chorus miktarı','Chorusanteil']},
  {action:'portamento', cc:65, group:'glide', initial:0, binary:true, wireOnly:true, name:['Portamento','Portamento','Portamento']},
  {action:'glideTime', cc:5, group:'glide', initial:0, wireOnly:true, name:['Glide time','Kayma süresi','Gleitzeit']},
];
const span = (start,end) => Array.from({length:end-start+1},(_,i)=>start+i);
// Unassigned and general-purpose controls for MIDI Learn. Bank selection,
// parameter selectors, channel mode and pedal switches have separate semantics.
export const assignableCCs = [3,9,...span(14,31),...span(80,83),...span(85,90),...span(102,119)];
export const controlCC = Object.fromEntries(panelControls.filter(c=>c.cc!==undefined).map(c=>[c.action,c.cc]));
export const controlRest = Object.fromEntries(panelControls.map(c=>[c.action,c.initial/127]));
export function customAction(action) {
  return typeof action === 'string' && assignableCCs.some(cc=>action === 'cc:'+cc);
}
