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
  // CC2 is the standard Breath Controller. The other family controls use
  // general-purpose or undefined CCs, assigned by MIDI Learn on external patches.
  // The tape voices are synthesized textures without recorded sample content.
  ...[
    ['tapeFlute', 14, 'mellotron', 'Tape flute', 'Bant flütü', 'Bandflöte'],
    ['tapeStrings', 15, 'mellotron', 'Tape strings', 'Bant yaylıları', 'Bandstreicher'],
    ['tapeChoir', 16, 'mellotron', 'Tape choir', 'Bant korosu', 'Bandchor'],
    ['tapeWow', 17, 'mellotron', 'Tape wow · slow drift', 'Bant dalgalanması · yavaş', 'Bandschwankung · langsam'],
    ['tapeFlutter', 18, 'mellotron', 'Tape flutter · fast drift', 'Bant titreşimi · hızlı', 'Bandflattern · schnell'],
    ['tapeNoise', 19, 'mellotron', 'Tape hiss', 'Bant hışırtısı', 'Bandrauschen'],
    ['tineMix', 20, 'keys', 'Electric piano tines', 'Elektrikli piyano tınısı', 'E-Piano-Zungen'],
    ['bellTone', 21, 'keys', 'Bell harmonics', 'Çan armonikleri', 'Glockenobertöne'],
    ['hammerNoise', 22, 'keys', 'Hammer attack', 'Çekiç vuruşu', 'Hammeranschlag'],
    ['keyBody', 23, 'keys', 'Soundboard body', 'Rezonans gövdesi', 'Resonanzboden'],
    ['pluckHarmonics', 24, 'plucked', 'Pluck harmonics', 'Tel çekme armonikleri', 'Zupfobertöne'],
    ['pickNoise', 25, 'plucked', 'Pick attack', 'Pena vuruşu', 'Plektrumanschlag'],
    ['pluckDamping', 26, 'plucked', 'String damping', 'Tel sönümleme', 'Saitendämpfung'],
    ['stringResonance', 27, 'plucked', 'Sympathetic resonance', 'Sempatik rezonans', 'Saitenresonanz'],
    ['brassBody', 28, 'brass', 'Brass harmonics', 'Bakır üflemeli armonikleri', 'Blechbläserobertöne'],
    ['brassMute', 29, 'brass', 'Mute', 'Sürdin', 'Dämpfer'],
    ['brassGrowl', 30, 'brass', 'Growl', 'Hırıltı', 'Growl'],
    ['lipAttack', 31, 'brass', 'Lip scoop attack', 'Dudakla kayarak giriş', 'Ansatz-Glissando'],
    ['bowPressure', 103, 'strings', 'Bow pressure', 'Yay basıncı', 'Bogendruck'],
    ['bowPosition', 104, 'strings', 'Bow position · toward bridge', 'Yay konumu · köprüye doğru', 'Bogenposition · zum Steg'],
    ['bowNoise', 105, 'strings', 'Bow friction', 'Yay sürtünmesi', 'Bogengeräusch'],
    ['ensemble', 106, 'strings', 'Ensemble spread', 'Yaylı topluluğu genişliği', 'Ensemble-Streuung'],
    ['tremolo', 107, 'strings', 'Bow tremolo', 'Yay tremolosu', 'Bogentremolo'],
    ['breath', 2, 'winds', 'Breath pressure', 'Nefes basıncı', 'Blasdruck'],
    ['airNoise', 108, 'winds', 'Air noise', 'Nefes sesi', 'Atemgeräusch'],
    ['embouchure', 109, 'winds', 'Embouchure tension', 'Dudak sıkılığı', 'Ansatzspannung'],
    ['overblow', 110, 'winds', 'Overblow', 'Üst rejistre üfleme', 'Überblasen'],
    ['flutter', 111, 'winds', 'Flutter tongue', 'Kurbağa dili', 'Flatterzunge'],
    ['tongue', 112, 'winds', 'Tongue attack', 'Dil vuruşu', 'Zungenstoß'],
    ['subOsc', 113, 'synth', 'Sub oscillator', 'Alt osilatör', 'Suboszillator'],
    ['unison', 114, 'synth', 'Unison detune', 'Unison akort farkı', 'Unison-Verstimmung'],
    ['filterEnvelope', 115, 'synth', 'Filter envelope amount', 'Filtre zarfı miktarı', 'Filterhüllkurvenstärke'],
    ['filterLfo', 116, 'synth', 'LFO → filter depth', 'LFO → filtre derinliği', 'LFO → Filtertiefe'],
    ['filterLfoRate', 117, 'synth', 'Filter LFO rate', 'Filtre LFO hızı', 'Filter-LFO-Rate'],
    ['pulseMix', 118, 'synth', 'Square oscillator mix', 'Kare dalga miktarı', 'Rechteckanteil'],
  ].map(([action,cc,group,...name])=>({action,cc,group,name,initial:cc===2?127:0,learn:cc!==2,pitchedOnly:true})),
];
const span = (start,end) => Array.from({length:end-start+1},(_,i)=>start+i);
// Unassigned and general-purpose controls for MIDI Learn. Bank selection,
// parameter selectors, channel mode and pedal switches have separate semantics.
const legacyAssignableCCs = [3,9,...span(14,31),...span(80,83),...span(85,90),...span(102,119)];
const namedCC = new Map(panelControls.filter(c=>c.cc!==undefined).map(c=>[c.cc,c.action]));
export const assignableCCs = legacyAssignableCCs.filter(cc=>!namedCC.has(cc));
// Older saved custom mappings keep their wire values and share ownership
// with named controls when both address the same destination CC.
export function canonicalPanelAction(action) {
  if (typeof action === 'string' && /^cc:\d{1,3}$/.test(action))
    return namedCC.get(Number(action.slice(3))) ?? action;
  return action;
}
export const controlCC = Object.fromEntries(panelControls.filter(c=>c.cc!==undefined).map(c=>[c.action,c.cc]));
export const controlRest = Object.fromEntries(panelControls.map(c=>[c.action,c.initial/127]));
export function customAction(action) {
  return typeof action === 'string' && legacyAssignableCCs.some(cc=>action === 'cc:'+cc);
}
