// SPDX-License-Identifier: AGPL-3.0-or-later
import {studioScales, scaleAliases} from './scale-catalog.406e5f512e994e1ca619a7a1bb044f1ea95fb556.mjs';

// All three studios use the pitch data exported by Hand Studio / NoSpeakerCore.
export const WORLD_SCALES = Object.freeze(Object.entries(studioScales).map(
  ([id, preset]) => Object.freeze({id, ...preset})
));
const byId = new Map(WORLD_SCALES.map(preset => [preset.id, preset]));

export function getScale(id) {
  return byId.get(id) ?? byId.get(Object.hasOwn(scaleAliases, id) ? scaleAliases[id] : '') ?? null;
}

export function degreePitch(preset, degree, tonic) {
  if (!preset?.steps?.length || !Number.isSafeInteger(degree) || !Number.isFinite(tonic)) return null;
  const length = preset.steps.length;
  if (!preset.octavePeriodic && (degree < 0 || degree >= length)) return null;
  const index = ((degree % length) + length) % length;
  const pitch = tonic + (preset.octavePeriodic ? 12 * Math.floor(degree / length) : 0) + preset.steps[index];
  return pitch >= 0 && pitch <= 127 ? pitch : null;
}

const groupsTR = {
  'Classical & chord scales':'Klasik diziler ve akor dizileri', Jazz:'Caz',
  'Turkish / Ottoman':'Türk / Osmanlı makamları', 'Iranian / Persian':'İran / Fars müziği',
  'Turkish / Anatolian':'Türk / Anadolu makamları', 'Eastern Rome':'Doğu Roma müziği',
  'Greek / Bouzouki':'Yunan / Buzuki', Turkey:'Türkiye', Greece:'Yunanistan', Azerbaijan:'Azerbaycan', Georgia:'Gürcistan',
  'Levant / Arabic':'Levant / Arap makamları', Byzantine:'Bizans müziği',
  'Historical European':'Tarihsel Avrupa akortları', Asia:'Asya', Americas:'Amerika kıtası',
  Africa:'Afrika', 'Mathematical / experimental':'Matematiksel / deneysel',
};
export function groupLabel(group, lang='en') {
  return lang==='tr' ? (groupsTR[group] ?? group) : group;
}
const namesTR = {
  'Major':'Majör','Natural Minor':'Doğal minör','Harmonic Minor':'Armonik minör',
  'Melodic Minor (ascending)':'Melodik minör (çıkıcı)','Major Pentatonic':'Majör pentatonik',
  'Minor Pentatonic':'Minör pentatonik','Dorian':'Doryen','Phrygian':'Frigyen',
  'Lydian':'Lidyen','Mixolydian':'Miksolidyen','Locrian':'Lokriyen',
  'Hicaz-inspired (12-TET)':'Hicaz esintili (12-TET)','Kurdi-inspired (12-TET)':'Kürdî esintili (12-TET)',
  'Nihavend-inspired (12-TET)':'Nihâvend esintili (12-TET)','Hicazkar-inspired (12-TET)':'Hicazkâr esintili (12-TET)',
  'Jazz Melodic Minor':'Caz melodik minörü','Lydian Dominant':'Lidyen dominant','Altered (Super Locrian)':'Altere (Süper Lokriyen)',
  'Locrian ♮2':'Lokriyen ♮2','Phrygian Dominant':'Frigyen dominant','Whole Tone':'Tam ton',
  'Diminished (Half–Whole)':'Eksilmiş (yarım–tam)','Diminished (Whole–Half)':'Eksilmiş (tam–yarım)',
  'Dominant Bebop':'Dominant bebop','Major Bebop':'Majör bebop','Dorian Bebop (added major third)':'Doryen bebop (majör üçlü ekli)',
  'Minor Blues':'Minör blues','Major Blues':'Majör blues','First echos':'Birinci ehos','First plagal echos':'Birinci plagal ehos',
  'Second echos':'İkinci ehos','Second plagal echos':'İkinci plagal ehos','Third echos':'Üçüncü ehos',
  'Grave echos · Papadika':'Ağır ehos · Papadika','Fourth echos · Eirmologika':'Dördüncü ehos · Eirmologika',
  'Fourth plagal echos':'Dördüncü plagal ehos','Pythagorean · fifth chain':'Pisagor · beşliler zinciri',
  'Quarter-comma meantone':'Çeyrek koma orta ton','Third-comma meantone':'Üçte bir koma orta ton','5-limit just major':'5 limitli saf majör',
  'Thai seven-equal model':'Tayland · yedi eşit aralık modeli','Japan · koto master (Ellis, 1885)':'Japonya · koto ustası (Ellis, 1885)',
  'Korea · Sangyongsan 1 (voice)':'Kore · Sangyongsan 1 (ses)','Peru · K’ero 2 (voice)':'Peru · K’ero 2 (ses)',
  'Bolivia · Panpipe 1':'Bolivya · Pan flütü 1','Brazil · Pífano':'Brezilya · Pífano',
};
const descriptionsTR = {
  '53-comma':'53 koma','second degree −1 comma':'İkinci derece −1 koma','second degree −2 commas':'İkinci derece −2 koma',
  'upper Kürdî':'Üst bölgede Kürdî','upper Hicaz':'Üst bölgede Hicaz','AEU ratios':'AEU oranları','score 53-EDO':'Nota yazımından 53-EDO',
  'variant A':'A çeşidi','variant B':'B çeşidi','finite reference':'Sınırlı ses aralığı','24-EDO model':'24-EDO modeli',
  'lower Nahawand / upper Hijaz model':'Altta Nahawand / üstte Hijaz modeli','major-like model':'Majör benzeri model',
  'upper Kurd':'Üst bölgede Kurd','upper Nahawand':'Üst bölgede Nahawand','fragment':'Dizi parçası',
  'four-note fragment':'Dört sesli dizi parçası','documented reference':'Belgelenmiş örnek',
};
export function scaleLabel(preset, lang='en') {
  if (!preset) return '';
  if (lang!=='tr') return preset.label;
  return namesTR[preset.label] ?? preset.label.split(' · ').map(s => descriptionsTR[s] ?? s).join(' · ');
}
