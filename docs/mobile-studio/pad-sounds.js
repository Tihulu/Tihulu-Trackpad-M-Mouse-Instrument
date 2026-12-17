// SPDX-License-Identifier: AGPL-3.0-or-later
// Both pad hosts use the same stable IDs as Scale Piano. Sample-based sounds
// stay with the sample player: no network or decoding step on a pad strike.
import {PIANO_PRESETS, PIANO_GROUPS} from '../scale-piano/sound-bank.js';

const name = (en,tr,de) => Object.freeze({en,tr,de});
const classic = [
  ['keys','Classic keys','Klasik tuşlular','Klassische Tasten'],
  ['air','Air','Hava','Luft'],
  ['bass','Classic bass','Klasik bas','Klassischer Bass'],
  ['synth','Classic synth','Klasik synth','Klassischer Synth'],
].map(([id,...names])=>Object.freeze({id,group:'classic',name:name(...names)}));

// Chord patches are voiced for several simultaneous notes. A paired waveform
// uses cents about the target pitch, while struck bars have non-integer modes.
function patch(id,names,partials,adsr,cutoff,pair,noise,air,naturalDecay,brightnessDecay,ratios) {
  return Object.freeze({id,group:'chord-colors',name:name(...names),partials:Object.freeze(partials),
    adsr:Object.freeze(adsr),cutoff,pair,noise,air,naturalDecay,brightnessDecay,gain:1,
    kind:ratios?'inharmonic':'harmonic',ratios:Object.freeze(ratios??partials.map((_,i)=>i+1))});
}
export const CHORD_PATCHES = Object.freeze([
  patch('felt-piano',['Felt piano','Keçeli piyano','Filzklavier'],
    [1,.35,.13,.065,.029,.014],[.012,1.15,.46,.38],1490,2.8,.078,0,1.38,.14),
  patch('fm-tines',['FM tine piano','FM metal dilli piyano','FM-E-Piano'],
    [1,.2,.22,.072,.042],[.004,.79,.39,.51],5300,0,.015,0,2.15,.18,[1,2.001,3.98,6.89,10.4]),
  patch('jazz-hollow',['Hollow-body guitar','Caz gitarı','Jazzgitarre'],
    [1,.46,.18,.21,.09,.027,.05],[.007,.39,.42,.2],1570,.55,.036,0,.88,.086),
  patch('twelve-string',['12-string guitar','12 telli gitar','12-saitige Gitarre'],
    [1,.83,.29,.44,.11,.17,.069,.065,.03,.038],[.003,.67,.51,.33],4990,7.9,.11,0,1.45,.19),
  patch('bouzouki',['Bouzouki','Buzuki','Bouzouki'],
    [.85,.53,.68,.25,.4,.24,.11,.17,.049,.084],[.002,.41,.4,.23],6350,5.6,.13,0,.81,.13),
  patch('kalimba',['Kalimba','Kalimba','Kalimba'],
    [1,.29,.17,.097,.049],[.002,.31,.37,.17],4500,0,.072,0,.6,.06,[1,2.015,5.93,11.34,14.28]),
  patch('tape-choir',['Tape choir','Bant korosu','Bandchor'],
    [1,.14,.35,.62,.38,.095,.048,.13,.11,.03],[.125,.52,.81,.7],2930,10.8,.03,.073,0,.42),
  patch('velvet-choir',['Velvet choir','Kadife koro','Samtchor'],
    [1,.65,.22,.09,.17,.08,.035,.025],[.205,.35,.89,.93],1430,6.2,.014,.04,0,0),
  patch('cinema-strings',['Cinematic strings','Sinematik yaylılar','Filmstreicher'],
    [.95,.66,.42,.36,.26,.21,.15,.16,.08,.06,.055,.041],[.29,.81,.77,1.26],3300,13,.023,.032,0,.85),
  patch('synth-brass',['Synth brass','Synth bakır üflemeliler','Synth-Bläser'],
    [.85,.82,.72,.56,.44,.35,.16,.09,.075],[.036,.29,.57,.23],1660,5.4,.032,0,0,.095),
  patch('neon-pad',['Neon pad','Neon pad','Neon-Pad'],
    [1,.18,.49,.055,.22,.035,.14,.021,.06,.012,.034],[.071,.72,.78,.82],2220,15,.01,0,0,.28),
]);

const german = {
  keys:'Klavier und Tasten',organs:'Orgeln und Zungeninstrumente',turkish:'Türkische Instrumente',
  plucked:'Zupfinstrumente',strings:'Streicher',winds:'Holzbläser',brass:'Blechbläser',
  mallets:'Stabspiele und Glocken',bass:'Bässe',synth:'Synth-Leads und Pads',
  'world-strings':'Saiteninstrumente der Welt','electric-guitars':'E-Gitarren',
  voices:'Stimmen und Chöre',percussion:'Gestimmte Schlaginstrumente',
  'grand-piano':'Flügel','electric-piano':'E-Piano','drawbar-organ':'Zugriegelorgel',
  kanun:'Kanun · Modell','analog-lead':'Analoger Lead','warm-pad':'Warmes Pad','pulse-keys':'Puls-Keys',
  'sub-bass':'Subbass','bright-piano':'Helles Klavier','upright-piano':'Klavier',
  'reed-electric-piano':'Zungen-E-Piano',harpsichord:'Cembalo','church-organ':'Kirchenorgel',
  'reed-organ':'Harmonium',accordion:'Akkordeon','nylon-guitar':'Konzertgitarre',
  'steel-guitar':'Westerngitarre','muted-guitar':'Gedämpfte Gitarre',harp:'Harfe',mandolin:'Mandoline',
  violin:'Violine',viola:'Bratsche','string-ensemble':'Streichensemble',flute:'Flöte',clarinet:'Klarinette',
  bassoon:'Fagott',trumpet:'Trompete','french-horn':'Waldhorn',trombone:'Posaune',
  vibraphone:'Vibrafon','tubular-bell':'Röhrenglocke','finger-bass':'Gezupfter E-Bass',
  'picked-bass':'Plektrum-Bass','acoustic-bass':'Kontrabass','glass-pad':'Glas-Pad',
  'soft-lead':'Sanfter Lead','saw-pad':'Sägezahn-Pad',
  'bouzouki-warm':'Warme Bouzouki','kalimba-bright':'Helle Kalimba',
  'clean-electric':'Klare E-Gitarre','jazz-guitar':'Sanfte Jazzgitarre','funk-guitar':'Funk-Gitarre',
  'chorus-guitar':'Gitarre mit Chorus','overdrive-guitar':'Angezerrte Gitarre','fuzz-guitar':'Fuzz-Gitarre',
  'choir-ah':'Chor · Ah','choir-oo':'Chor · Uh','chamber-choir':'Kammerchor',
  'vocal-air':'Hauchige Stimme',vocoder:'Vocoder-Pad','steel-pan':'Steelpan',
  'music-box':'Spieluhr','wood-block':'Holzblock','crystal-bowl':'Kristallklangschale',
  'felt-grand':'Filzflügel','tack-piano':'Reißzweckenklavier','fm-keys':'FM-Tasten',
  harmonica:'Mundharmonika',bandoneon:'Bandoneon',pizzicato:'Pizzicato-Streicher',
  'double-bass':'Gestrichener Kontrabass',piccolo:'Piccoloflöte','alto-sax':'Altsaxofon',
  'tenor-sax':'Tenorsaxofon','bass-clarinet':'Bassklarinette','muted-trumpet':'Gedämpfte Trompete',
};
const label = ({id,name:n}) => name(n.en,n.tr,n.de??german[id]??n.en);
export const PAD_SOUND_GROUPS = Object.freeze([
  Object.freeze({id:'classic',name:name('Classic','Klasik','Klassisch')}),
  Object.freeze({id:'chord-colors',name:name('Chord textures','Akor tınıları','Akkordklänge')}),
  ...PIANO_GROUPS.map(g=>Object.freeze({id:g.id,name:label(g)})),
]);
const models = PIANO_PRESETS.filter(p=>p.kind==='harmonic'||p.kind==='inharmonic');
export const PAD_SOUNDS = Object.freeze([...classic,...CHORD_PATCHES,...models.map(p=>
  Object.freeze({id:p.id,group:p.group,name:label(p)}))]);
const ids = new Set(PAD_SOUNDS.map(p=>p.id));
export const isPadSound = id => ids.has(id);
const modelsById = new Map([...models,...CHORD_PATCHES].map(p=>[p.id,p]));
export const padModel = id => modelsById.get(id);
