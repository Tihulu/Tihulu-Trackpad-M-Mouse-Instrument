import {prepareDrumRoom, drumTake} from '../shared/drum-room.mjs';
import {installStudioSwitch} from '../shared/studio-bank.mjs';

// This same module is bundled in the native pen-player archive.
const kitSelect = globalThis.document?.getElementById?.('penKitSound');
if (kitSelect) installStudioSwitch(kitSelect,{host:document.getElementById('kitScope'),drums:true});

export const drumKit = Object.freeze([
  {id:"kick", name:"Kick", key:"a"},
  {id:"snare", name:"Snare", key:"s"},
  {id:"hat", name:"Closed hi-hat", key:"d"},
  {id:"openHat", name:"Open hi-hat", key:"f"},
  {id:"highTom", name:"High tom", key:"g"},
  {id:"midTom", name:"Mid tom", key:"h"},
  {id:"lowTom", name:"Low tom", key:"j"},
  {id:"crash", name:"Crash", key:"k"}
]);

// One library drives Air Drums, editable pen assignments and Hand accompaniment.
// The GM note is a portable percussion equivalent. It never selects or changes
// the external device's program. The local synthesis recipe is independent.
const core = ["Original kits","İlk setler"];
const acoustic = ["Acoustic & jazz","Akustik ve caz"];
const electronic = ["Electronic & hip-hop","Elektronik ve hip-hop"];
const anatolian = ["Anatolia & Levant","Anadolu ve Levant"];
const world = ["World percussion","Dünya vurmalıları"];
const tone = (frequency,end,duration,level,wave="sine",sweep=duration) =>
  ({frequency,end,duration,level,wave,sweep});
const hiss = (cutoff,duration,level,attack=0,delay=0,filter="highpass") =>
  ({noisy:true,cutoff,duration,level,attack,delay,filter});
// A brief attack over a stable resonant body keeps deep drums from sounding
// like long pitch slides. Higher membrane modes decay before the fundamental.
const bass = (hz,decay,drop,click) =>
  [tone(drop,hz,decay,.84,"sine",.046),hiss(2100,.026,click)];
const skin = (hz,decay,partial,slap) =>
  [tone(hz*1.23,hz,decay,.67,"sine",.035),tone(hz*partial,hz*partial*.96,decay*.46,.25),hiss(2450,.052,slap)];
const bell = (hz,ratio,decay) =>
  [tone(hz,hz*.997,decay,.38),tone(hz*ratio,hz*ratio,decay*.68,.25),hiss(4500,.041,.15)];
const voices = [];
function voice(id,group,en,tr,note,family,layers) {
  voices.push(Object.freeze({id,group,name:[en,tr],note,family,layers}));
}

// Retain the existing twelve sounds, including the original hat choke group.
voice("kick",core,"Kick","Bas davul",36,"bass",[tone(150,42,.3,1)]);
voice("snare",core,"Snare","Trampet",38,"snare",[hiss(1400,.18,.7),tone(180,95,.12,.35)]);
voice("hat",core,"Closed hi-hat","Kapalı hi-hat",42,"hat",[hiss(6500,.075,.6)]);
voice("openHat",core,"Open hi-hat","Açık hi-hat",46,"openHat",[hiss(6500,.42,.6)]);
voice("highTom",core,"High tom","Tiz tom",50,"tom",[tone(210,115.5,.27,1)]);
voice("midTom",core,"Mid tom","Orta tom",47,"tom",[tone(150,82.5,.27,1)]);
voice("lowTom",core,"Low tom","Pes tom",45,"tom",[tone(105,57.75,.27,1)]);
voice("crash",core,"Crash","Crash zil",49,"cymbal",[hiss(2500,.8,.55)]);
voice("rim",core,"Rim click","Kenar vuruşu",37,"snare",[tone(840,490,.045,.55),hiss(1800,.025,.3)]);
voice("clap",core,"Clap","Alkış",39,"snare",[hiss(1000,.10,.7),hiss(2200,.18,.25)]);
voice("ride",core,"Ride","Ride zil",51,"cymbal",[tone(1070,1040,.3,.32),hiss(4200,.45,.28)]);
voice("cowbell",core,"Cowbell","Kampana",56,"metal",[tone(540,525,.16,.5),tone(800,780,.13,.32)]);

voice("rockKick",acoustic,"Rock kick","Rock bas davul",36,"bass",bass(57,.36,174,.38));
voice("rockSnare",acoustic,"Rock snare","Rock trampet",38,"snare",
  [tone(228,156,.24,.51,"triangle",.078),hiss(1100,.29,.6),hiss(3800,.062,.18)]);
voice("rockHat",acoustic,"Rock hat","Rock kapalı zil",42,"hat",[hiss(5600,.102,.53),tone(7870,7670,.047,.08)]);
voice("rockOpen",acoustic,"Rock open hat","Rock açık zil",46,"openHat",[hiss(4700,.58,.54),tone(5790,5660,.22,.072)]);
voice("rockHigh",acoustic,"Rack tom 1","Üst tom 1",50,"tom",skin(172,.32,1.57,.22));
voice("rockMid",acoustic,"Rack tom 2","Üst tom 2",47,"tom",skin(128,.41,1.63,.2));
voice("rockFloor",acoustic,"Floor tom","Yer tomu",41,"tom",skin(82,.58,1.58,.19));
voice("rockCrash",acoustic,"Rock crash","Rock crash zil",49,"cymbal",
  [hiss(2100,.92,.5),tone(1875,1760,.39,.13),tone(3124,3070,.36,.11)]);
voice("jazzKick",acoustic,"Felt kick","Keçe tokmak",35,"bass",bass(72,.43,115,.075));
voice("brushTap",acoustic,"Brush tap","Fırça vuruşu",38,"snare",
  [hiss(1100,.23,.49,.005),tone(191,156,.17,.19),hiss(4600,.11,.17,.019)]);
voice("brushSweep",acoustic,"Brush sweep","Fırça sürtüşü",40,"snare",
  [hiss(1800,.45,.48,.084),hiss(3850,.33,.27,.052,.065)]);
voice("thinRide",acoustic,"Thin ride","İnce ride",51,"cymbal",
  [tone(1435,1420,.62,.18),tone(2342,2330,.41,.15),hiss(5800,.72,.32)]);
voice("funkKick",acoustic,"Dry kick","Kısa bas davul",36,"bass",bass(65,.2,145,.29));
voice("funkSnare",acoustic,"Piccolo snare","Piccolo trampet",40,"snare",
  [tone(327,240,.12,.58,"triangle",.042),hiss(2650,.13,.48)]);

voice("boomKick",electronic,"Boom kick","Boom bas davul",35,"bass",bass(54,.34,96,.13));
voice("boomSnare",electronic,"Dusty snare","Tozlu trampet",38,"snare",
  [tone(158,124,.195,.54,"triangle"),hiss(2350,.275,.68,0,0,"bandpass")]);
voice("dustHat",electronic,"Dusty hat","Tozlu hi-hat",42,"hat",[hiss(5300,.091,.65,0,0,"bandpass")]);
voice("vinyl",electronic,"Vinyl tick","Plak çıtırtısı",75,"wood",
  [hiss(3300,.04,.44),hiss(2500,.036,.26,0,.038),hiss(6100,.024,.23,0,.069)]);
voice("trapKick",electronic,"Trap sub","Trap alt bas",36,"bass",
  [tone(128,43,.94,.85,"sine",.065),tone(152,86,.37,.17,"triangle",.056),hiss(2600,.02,.21)]);
voice("trapSnare",electronic,"Trap snare","Trap trampet",40,"snare",
  [tone(405,255,.145,.3,"triangle",.03),hiss(3100,.125,.55),hiss(2000,.074,.23,0,.012)]);
voice("trapHat",electronic,"Tick hat","Kısa hi-hat",42,"hat",[hiss(7700,.047,.71),tone(6900,6400,.018,.13)]);
voice("trapOpen",electronic,"Trap open hat","Trap açık zil",46,"openHat",[hiss(6550,.24,.61,.006),hiss(9200,.21,.19,.032)]);
voice("sub808",electronic,"808 kick","808 bas davul",36,"bass",
  [tone(145,50,.78,.89,"sine",.033),tone(500,135,.014,.21,"triangle")]);
voice("clap808",electronic,"808 clap","808 alkış",39,"snare",
  [hiss(1150,.032,.56),hiss(1150,.035,.51,0,.011),hiss(1150,.042,.49,0,.024),hiss(1770,.32,.41,0,.035)]);
voice("rim808",electronic,"808 rim","808 kenar",37,"snare",[tone(525,453,.069,.53,"triangle"),tone(1720,1530,.044,.21)]);
voice("cow808",electronic,"808 bell","808 çan",56,"metal",[tone(540,540,.28,.32,"square"),tone(800,800,.25,.24,"square")]);
voice("techKick",electronic,"Techno kick","Tekno bas davul",36,"bass",
  [tone(224,52,.43,.75,"triangle",.057),tone(105,48,.32,.27,"sine",.08),hiss(4200,.024,.21)]);
voice("techSnare",electronic,"Techno snare","Tekno trampet",38,"snare",
  [tone(267,113,.215,.46,"triangle",.08),hiss(1800,.21,.53,.005),tone(910,633,.05,.14)]);
voice("metalHat",electronic,"Metal hat","Metalik kapalı zil",42,"hat",
  [tone(3140,3140,.075,.13,"square"),tone(4061,4061,.068,.1,"square"),hiss(6800,.1,.49)]);
voice("metalOpen",electronic,"Metal open","Metalik açık zil",46,"openHat",
  [tone(3140,3140,.31,.11,"square"),tone(4061,4061,.29,.09,"square"),hiss(6500,.48,.48,.008)]);
voice("waveKick",electronic,"Neon kick","Neon bas davul",36,"bass",bass(61,.48,198,.17));
voice("waveSnare",electronic,"Gated snare","Kapılı trampet",38,"snare",
  [tone(233,145,.235,.45,"triangle"),hiss(1350,.28,.49),hiss(1650,.2,.42,.115,.033)]);
voice("waveTom",electronic,"Laser tom","Lazer tom",45,"tom",[tone(435,69,.48,.62,"triangle"),tone(218,41,.41,.25)]);
voice("waveCrash",electronic,"Neon splash","Neon splash",55,"cymbal",
  [hiss(3400,.65,.48,.026),tone(2560,1710,.42,.17),tone(5140,3340,.34,.095)]);

voice("darbukaDum",anatolian,"Darbuka düm","Darbuka düm",64,"bass",skin(121,.43,1.61,.16));
voice("darbukaTek",anatolian,"Darbuka tek","Darbuka tek",63,"snare",skin(367,.19,1.78,.41));
voice("darbukaKa",anatolian,"Darbuka ka","Darbuka ka",62,"tom",skin(448,.11,1.53,.24));
voice("darbukaSlap",anatolian,"Darbuka slap","Darbuka tokat",60,"snare",
  [tone(530,355,.085,.44,"triangle"),hiss(2900,.12,.52),tone(890,723,.052,.16)]);
voice("davulTokmak",anatolian,"Davul mallet","Davul tokmak",35,"bass",skin(66,.75,1.51,.26));
voice("davulCubuk",anatolian,"Davul stick","Davul çubuk",37,"snare",
  [tone(373,197,.134,.42,"triangle",.045),tone(1265,801,.045,.23),hiss(1250,.125,.46)]);
voice("bendirDum",anatolian,"Bendir düm","Bendir düm",41,"bass",
  [...skin(91,.65,1.49,.11),hiss(960,.35,.27,.009,0,"bandpass")]);
voice("bendirTek",anatolian,"Bendir tek","Bendir tek",47,"snare",
  [tone(258,216,.245,.55),tone(454,396,.13,.2),hiss(1330,.26,.36,0,0,"bandpass")]);
voice("bendirPress",anatolian,"Muted bendir","Boğuk bendir",43,"tom",skin(147,.128,1.43,.24));
voice("riqDum",anatolian,"Riq düm","Def düm",45,"bass",[tone(208,167,.34,.7,"sine",.046),hiss(6700,.23,.38,.006)]);
voice("riqTak",anatolian,"Riq tak","Def tek",50,"snare",
  [tone(495,356,.14,.38),hiss(2900,.09,.5),hiss(6750,.25,.34,.009,.013)]);
voice("riqShake",anatolian,"Riq shake","Def sallama",54,"metal",
  [hiss(5150,.14,.47,.008),hiss(7180,.26,.45,.02,.067),tone(5910,5820,.17,.086)]);
voice("zill",anatolian,"Finger cymbals","Parmak zili",53,"cymbal",bell(2410,1.63,.62));
voice("spoons",anatolian,"Wooden spoons","Tahta kaşık",75,"wood",
  [tone(1135,805,.055,.47,"triangle"),hiss(2940,.035,.21),tone(835,754,.041,.34,"triangle")]);

voice("congaLow",world,"Low conga","Pes konga",64,"bass",skin(151,.38,1.59,.14));
voice("congaHigh",world,"Open conga","Açık konga",63,"tom",skin(223,.32,1.6,.23));
voice("congaMute",world,"Muted conga","Boğuk konga",62,"snare",skin(296,.097,1.59,.34));
voice("bongoHigh",world,"High bongo","Tiz bongo",60,"tom",skin(398,.225,1.55,.2));
voice("bongoLow",world,"Low bongo","Pes bongo",61,"tom",skin(285,.27,1.58,.2));
voice("claves",world,"Claves","Ritim çubuğu",75,"wood",[tone(2250,2185,.077,.47),tone(1360,1210,.029,.27)]);
voice("shaker",world,"Shaker","Şakşak",70,"metal",[hiss(4760,.11,.65,.016)]);
voice("guiro",world,"Güiro","Güiro",74,"wood",
  [hiss(2200,.055,.56,0,0,"bandpass"),hiss(2550,.06,.59,0,.028,"bandpass"),
    hiss(2900,.066,.61,0,.053,"bandpass"),hiss(3200,.075,.54,0,.076,"bandpass")]);
voice("djembeBass",world,"Djembe bass","Djembe bas",43,"bass",skin(99,.5,1.66,.18));
voice("djembeTone",world,"Djembe tone","Djembe açık",48,"tom",skin(246,.36,1.73,.27));
voice("djembeSlap",world,"Djembe slap","Djembe tokat",62,"snare",
  [tone(588,353,.13,.4,"triangle",.039),tone(855,755,.089,.19),hiss(1980,.155,.45)]);
voice("agogoHigh",world,"High agogô","Tiz agogô",67,"metal",bell(801,1.54,.32));
voice("agogoLow",world,"Low agogô","Pes agogô",68,"metal",bell(608,1.51,.4));
voice("surdo",world,"Surdo","Surdo",41,"bass",skin(73,.62,1.68,.11));
voice("tamborim",world,"Tamborim","Tamborim",60,"snare",skin(477,.14,1.7,.43));
voice("ganza",world,"Ganzá","Ganzá",69,"metal",[hiss(2830,.13,.5,.012),hiss(3700,.14,.27,.017,.03)]);
voice("pandeiro",world,"Pandeiro","Pandeiro",54,"metal",
  [tone(275,191,.21,.47,"sine",.035),hiss(5130,.29,.47),hiss(6890,.21,.21,.016,.023)]);
voice("cajonBass",world,"Cajón bass","Kahon bas",36,"bass",
  [tone(130,84,.29,.68,"sine",.049),tone(219,177,.15,.19),hiss(680,.14,.27,0,0,"bandpass")]);
voice("cajonSlap",world,"Cajón slap","Kahon tokat",38,"snare",
  [tone(285,185,.12,.43,"triangle"),hiss(1430,.19,.46),hiss(3900,.075,.21)]);
voice("palmas",world,"Palmas","El çırpma",39,"snare",
  [hiss(1270,.094,.54),hiss(1700,.12,.36,0,.017),tone(808,595,.058,.19)]);

// Hand accompaniment uses this lightweight layered renderer. Keep the
// existing spoon sound and MIDI mapping in user-edited Hand patterns.
voice("dairedum",anatolian,"Daire · dum","Daire · düm",41,"bass",
  [...skin(129,.57,1.54,.13),hiss(4900,.29,.19,.008)]);
voice("dairetek",anatolian,"Daire · tek","Daire · tek",63,"snare",
  [...skin(312,.29,2.05,.48),hiss(5250,.21,.38,.008)]);
voice("masa",anatolian,"Jingle tongs","Zilli maşa",54,"metal",
  [tone(2210,2203,.19,.19),tone(2307,2307,.14,.21),hiss(3100,.18,.43),hiss(4300,.32,.38,.002,.026)]);
voice("punchkick",electronic,"Punch kick","Sert kick",36,"bass",bass(51,.26,226,.44));
voice("bitsnare",electronic,"Glitch snare","Kesik trampet",40,"snare",
  [tone(328,165,.21,.52,"triangle",.025),hiss(1560,.029,.53),hiss(1900,.028,.41,0,.034),hiss(2460,.024,.32,0,.067)]);
voice("bitclick",electronic,"Digital click","Dijital tık",76,"wood",
  [tone(2520,630,.061,.23,"square",.007),hiss(5900,.011,.13)]);
voice("zap",electronic,"Laser zap","Lazer",78,"tom",[tone(1560,67,.39,.45,"sine",.17)]);
// Approximate the FM sidebands with independently damped fixed oscillators.
voice("fmbell",electronic,"FM bell","FM çanı",67,"metal",
  [tone(572,572,.79,.33),tone(1381,1381,.34,.18),tone(237,237,.25,.13),tone(2190,2190,.13,.09)]);

export const drumVoices = Object.freeze(Object.fromEntries(voices.map(v=>[v.id,v])));

function bank(id,group,en,tr,slots={},extras={}) {
  // Slots follow the eight fixed keyboard positions (A S D F G H J K).
  const sounds=Array.isArray(slots)?Object.fromEntries(drumKit.map(({id},i)=>[id,slots[i]])):slots;
  return Object.freeze({id,group,name:[en,tr],sounds:Object.freeze({...sounds,...extras})});
}
export const drumBanks = Object.freeze([
  bank("studio",core,"Studio kit","Stüdyo seti"),
  bank("house",core,"House","House",{snare:"clap",midTom:"cowbell",highTom:"rim",crash:"openHat"}),
  bank("jazz",core,"Jazz trio","Caz üçlüsü",{snare:"rim",hat:"ride",crash:"ride",midTom:"snare"}),
  bank("hand",core,"Hand percussion","El perküsyonu",{kick:"lowTom",snare:"clap",hat:"rim",openHat:"cowbell",crash:"cowbell"}),
  bank("rock",acoustic,"Arena rock","Arena rock",
    ["rockKick","rockSnare","rockHat","rockOpen","rockHigh","rockMid","rockFloor","rockCrash"]),
  bank("brushes",acoustic,"Jazz brushes","Caz fırçaları",
    ["jazzKick","brushTap","thinRide","brushSweep","highTom","midTom","lowTom","crash"],{ride:"thinRide"}),
  bank("funk",acoustic,"Dry funk","Kuru funk",
    ["funkKick","funkSnare","rockHat","openHat","rim","clap","rockMid","cowbell"]),
  bank("boomBap",electronic,"Boom bap","Boom bap",
    ["boomKick","boomSnare","dustHat","openHat","rim","vinyl","rockFloor","crash"]),
  bank("trap",electronic,"Trap","Trap",
    ["trapKick","trapSnare","trapHat","trapOpen","rim808","clap808","waveTom","waveCrash"],{rim:"rim808",clap:"clap808"}),
  bank("analog808",electronic,"Analog 808","Analog 808",
    ["sub808","clap808","metalHat","metalOpen","rim808","cow808","lowTom","crash"],{clap:"clap808",rim:"rim808",cowbell:"cow808"}),
  bank("techno",electronic,"Warehouse techno","Depo tekno",
    ["techKick","techSnare","metalHat","metalOpen","cow808","rim808","waveTom","rockCrash"],{rim:"rim808",cowbell:"cow808"}),
  bank("synthwave",electronic,"Synthwave","Synthwave",
    ["waveKick","waveSnare","trapHat","metalOpen","rockHigh","rockMid","waveTom","waveCrash"]),
  bank("darbuka",anatolian,"Darbuka","Darbuka",
    ["darbukaDum","darbukaTek","darbukaKa","riqShake","darbukaSlap","spoons","bendirDum","zill"],
    {clap:"darbukaTek",rim:"darbukaSlap",ride:"riqShake",cowbell:"zill"}),
  bank("davul",anatolian,"Davul & spoons","Davul ve kaşık",
    ["davulTokmak","davulCubuk","spoons","riqShake","darbukaTek","bendirTek","bendirDum","zill"],
    {clap:"davulCubuk",rim:"spoons",ride:"riqShake",cowbell:"zill"}),
  bank("bendir",anatolian,"Bendir","Bendir",
    ["bendirDum","bendirTek","bendirPress","riqShake","darbukaKa","riqTak","riqDum","zill"],
    {clap:"bendirTek",rim:"bendirPress",ride:"riqShake",cowbell:"zill"}),
  bank("riq",anatolian,"Riq & finger cymbals","Def ve parmak zili",
    ["riqDum","riqTak","riqShake","zill","darbukaKa","darbukaTek","bendirPress","spoons"],
    {clap:"riqTak",rim:"spoons",ride:"zill",cowbell:"riqShake"}),
  bank("latin",world,"Conga & bongo","Konga ve bongo",
    ["congaLow","congaMute","shaker","guiro","bongoHigh","bongoLow","congaHigh","claves"],
    {clap:"congaMute",rim:"claves",ride:"guiro",cowbell:"agogoHigh"}),
  bank("afro",world,"Djembe circle","Djembe topluluğu",
    ["djembeBass","djembeSlap","shaker","agogoHigh","bongoHigh","bongoLow","djembeTone","agogoLow"],
    {clap:"djembeSlap",rim:"claves",ride:"agogoHigh",cowbell:"agogoLow"}),
  bank("samba",world,"Samba","Samba",
    ["surdo","tamborim","ganza","pandeiro","agogoHigh","agogoLow","congaLow","guiro"],
    {clap:"tamborim",rim:"claves",ride:"pandeiro",cowbell:"agogoHigh"}),
  bank("cajon",world,"Cajón & palmas","Kahon ve el çırpma",
    ["cajonBass","cajonSlap","shaker","riqShake","claves","palmas","bongoLow","zill"],
    {clap:"palmas",rim:"claves",ride:"riqShake",cowbell:"zill"}),
  bank("kasik",anatolian,"Spoons & jingle tongs","Kaşık ve zilli maşa",
    ["dairedum","dairetek","spoons","masa","darbukaTek","darbukaKa","bendirDum","zill"],
    {clap:"dairetek",rim:"spoons",ride:"masa",cowbell:"zill"}),
  bank("glitch",electronic,"Glitch & FM","Glitch ve FM",
    ["punchkick","bitsnare","bitclick","metalOpen","zap","fmbell","waveTom","waveCrash"],
    {clap:"clap808",rim:"bitclick",ride:"metalHat",cowbell:"fmbell"}),
]);
const banksByID = new Map(drumBanks.map(item=>[item.id,item]));
export function drumSound(bankID,id) {
  const sounds=banksByID.get(bankID)?.sounds;
  return sounds && Object.hasOwn(sounds,id)?sounds[id]:id;
}
export function resolveDrumHit(bankID,hit) {
  const id=drumSound(bankID,hit.id);
  return id===hit.id?hit:{...hit,id,note:drumVoices[id].note};
}
export function drumName(id,language="en") {
  return Object.hasOwn(drumVoices,id)?drumVoices[id].name[language==="tr"?1:0]:id;
}
function populateGroups(select,items,language,value) {
  const index=language==="tr"?1:0;
  const groups=new Map();
  for(const item of items) {
    const label=item.group[index];
    if(!groups.has(label)) {
      const group=document.createElement("optgroup");group.label=label;groups.set(label,group);
    }
    groups.get(label).append(new Option(item.name[index],item.id));
  }
  select.replaceChildren(...groups.values());
  select.value=value;
  return select.value;
}
export function populateDrumBanks(select,language="en",value="studio") {
  return populateGroups(select,drumBanks,language,banksByID.has(value)?value:"studio");
}
export function populateDrumVoices(select,language="en",value="kick") {
  return populateGroups(select,voices,language,Object.hasOwn(drumVoices,value)?value:"kick");
}

/**
 * A quiet baseline starts a session. Flowing strokes then alternate a measured
 * return along the first strike's axis and a fresh forward threshold crossing.
 * The return itself never sounds; changing grip still needs a quiet baseline.
 */
export class AirDrumGesture {
  constructor(threshold = 8, options = {}) { this.configure(threshold, options); }

  configure(threshold, {response = this.response ?? "rebound"} = {}) {
    if (![6,8,11].includes(threshold)) throw Error("Choose a supported strike sensitivity.");
    if (!["rebound","quiet"].includes(response)) throw Error("Choose a supported strike response.");
    this.threshold = threshold;
    this.response = response;
    this.reset();
  }

  reset() {
    this.quietSince = null;
    this.lastSample = null;
    this.lastStrike = -Infinity;
    this.ready = false;
    this.phase = "arming";
    this.axis = null;
    this.previousProjection = null;
    this.returnStart = null;
    this.returnLast = null;
    this.returnImpulse = 0;
    this.returnConfirmed = false;
  }

  sample(acceleration, now) {
    const axes = acceleration && [acceleration.x, acceleration.y, acceleration.z];
    if (!Number.isFinite(now) || now < 0 || !axes ||
        !axes.every(value => Number.isFinite(value) && Math.abs(value) <= 100)) {
      this.reset();
      return {state:"invalid",phase:this.phase};
    }
    if (this.lastSample !== null && (now < this.lastSample || now - this.lastSample > 400)) this.reset();
    // Replayed samples cannot supply the second observation of a return stroke.
    if (now === this.lastSample) return {state:this.ready ? "ready" : "waiting",phase:this.phase};
    this.lastSample = now;
    const magnitude = Math.hypot(...axes);
    if (magnitude <= 3) {
      this.quietSince ??= now;
      if (now - this.quietSince >= 70 && now - this.lastStrike >= 130) {
        this.ready = true;
        this.phase = "ready";
        // A settled phone can choose a new strike direction without inheriting
        // the previous grip, rebound or momentum.
        this.axis = null;
        this.returnConfirmed = false;
      }
    } else this.quietSince = null;
    if (this.ready) {
      if (magnitude >= this.threshold) return this.strike(axes, magnitude, now);
      return {state:"ready",phase:"ready"};
    }

    if (this.response !== "rebound" || !this.axis) return {state:"waiting",phase:this.phase};
    // A long pause or turning the phone cannot reuse an old stroke axis. The
    // sample delivery watchdog remains independent of this gesture deadline.
    if (now - this.lastStrike > 650) {
      this.axis = null;
      this.phase = "arming";
      return {state:"waiting",phase:this.phase};
    }
    const projection = axes.reduce((sum, value, i) => sum + value * this.axis[i], 0);
    const previous = this.previousProjection;
    this.previousProjection = projection;
    const aligned = Math.abs(projection) >= magnitude * .72;
    const returning = aligned && projection <= -Math.max(2.4, this.threshold * .30);
    if (returning) {
      // Require actual reverse travel evidence across fresh samples, not one
      // noisy sign flip or the negative half of a very short vibration.
      if (this.returnLast === null || now - this.returnLast > 90) {
        this.returnStart = now;
        this.returnImpulse = 0;
        this.returnConfirmed = false;
      } else {
        this.returnImpulse += -projection * Math.min(45, now - this.returnLast) / 1000;
      }
      this.returnLast = now;
      if (now - this.returnStart >= 12 && this.returnImpulse >= this.threshold * .009) {
        this.returnConfirmed = true;
        this.phase = "rebound";
      }
    } else if (magnitude >= this.threshold && !aligned) {
      // Strong sideways movement invalidates this return rather than priming a
      // hit when the player next changes direction.
      this.returnStart = this.returnLast = null;
      this.returnImpulse = 0;
      this.returnConfirmed = false;
      this.phase = "strike";
    }
    if (this.returnLast !== null && now - this.returnLast > 180) {
      this.returnStart = this.returnLast = null;
      this.returnImpulse = 0;
      this.returnConfirmed = false;
      this.phase = "strike";
    }
    const crossing = aligned && projection >= this.threshold && previous < this.threshold;
    if (crossing && this.returnConfirmed) {
      // Consume a crossing even when it is too early: a sustained acceleration
      // must not become a delayed hit when the minimum interval elapses.
      const deliberate = now - this.lastStrike >= 75 && now - this.returnStart >= 24;
      this.returnStart = this.returnLast = null;
      this.returnImpulse = 0;
      this.returnConfirmed = false;
      this.phase = "strike";
      if (deliberate) return this.strike(axes, magnitude, now);
    }
    return {state:"waiting",phase:this.phase};
  }

  strike(axes, magnitude, now) {
    this.ready = false;
    this.lastStrike = now;
    this.phase = "strike";
    this.axis = axes.map(value => value / magnitude);
    this.previousProjection = magnitude;
    this.returnStart = this.returnLast = null;
    this.returnImpulse = 0;
    this.returnConfirmed = false;
    return {state:"hit",phase:this.phase,velocity:Math.min(1, .45 + (magnitude - this.threshold) / 22)};
  }
}

/** Bounded local percussion. Every voice ends independently of input delivery. */
export function createDrumSynth(audioFactory = () => new (globalThis.AudioContext || globalThis.webkitAudioContext)()) {
  const context = audioFactory();
  void prepareDrumRoom(context);
  const master = context.createGain();
  master.gain.value = .32;
  master.connect(context.destination);
  const noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i=0; i<samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const voices = new Set();
  let closed = false;

  function release(voice) {
    if (!voices.delete(voice)) return;
    voice.source.onended = null;
    try { voice.source.stop(); } catch {}
    voice.source.disconnect();
    voice.filter?.disconnect();
    voice.gain.disconnect();
  }

  function sound(id, velocity, {frequency,end,duration,level,wave,sweep,cutoff,noisy,attack=0,delay=0,filter:kind}, at) {
    while (voices.size >= 24) release(voices.values().next().value);
    const source = noisy ? context.createBufferSource() : context.createOscillator();
    const gain = context.createGain(), now = at+delay;
    let filter;
    if (noisy) {
      source.buffer = noise;
      filter = context.createBiquadFilter();
      filter.type = kind;
      filter.frequency.value = Math.min(cutoff,context.sampleRate*.48);
      source.connect(filter);
      filter.connect(gain);
    } else {
      source.type = wave;
      source.frequency.setValueAtTime(frequency, now);
      source.frequency.exponentialRampToValueAtTime(end, now+sweep);
      source.connect(gain);
    }
    const peak=Math.max(.001,level*velocity);
    gain.gain.setValueAtTime(attack ? .001 : peak, now);
    if(attack)gain.gain.exponentialRampToValueAtTime(peak,now+attack);
    gain.gain.exponentialRampToValueAtTime(.001, now + duration);
    gain.connect(master);
    const voice = {id, source, filter, gain};
    voices.add(voice);
    source.onended = () => release(voice);
    source.start(now);
    source.stop(now + duration + .01);
  }

  function hit(id, velocity = .8) {
    if (closed) throw Error("Enable sound to play again.");
    if (context.state !== "running") throw Error("Audio paused. Tap Enable sound to resume.");
    if (typeof id!=="string" || !Object.hasOwn(drumVoices,id) || !Number.isFinite(velocity) || velocity < 0 || velocity > 1)
      throw Error("Invalid drum hit.");
    const {family,layers}=drumVoices[id];
    if (family==="hat" || family==="openHat") {
      for (const voice of voices) if (drumVoices[voice.id].family==="openHat") release(voice);
    }
    const at=context.currentTime;
    const take = drumTake(context,id,velocity);
    if (take) {
      while (voices.size >= 24) release(voices.values().next().value);
      const source = take.source, gain = context.createGain();
      gain.gain.setValueAtTime(take.gain,at);
      source.connect(gain); gain.connect(master);
      const voice = {id, source, gain};
      voices.add(voice);
      source.onended = () => release(voice);
      source.start(at);
      return;
    }
    for (const layer of layers) sound(id,velocity,layer,at);
  }

  return {
    hit,
    get state() { return context.state; },
    async resume() {
      if (closed) throw Error("Enable sound to play again.");
      if (context.state !== "running") await context.resume();
      if (closed) return false;
      if (context.state !== "running") throw Error("Allow audio playback, then enable sound again.");
      return true;
    },
    silence() { for (const voice of voices) release(voice); },
    async close() {
      if (closed) return;
      closed = true;
      for (const voice of voices) release(voice);
      master.disconnect();
      if (context.state !== "closed") await context.close();
    }
  };
}
