// SPDX-License-Identifier: AGPL-3.0-or-later
// Mirza Abdollah cues: brief single-line reductions based on the IRMA
// collection (Sepideh Shafiei). Positions are in the keyboard registers of
// the studio. Keep the distinction between symbolic and performance timing.
const radif=(book,name,events,evidence)=>{
  const folder='D'+book.split('-')[0]+'_M2_A0_T4_firstB_MusxMidifolder/';
  return {status:'excerpt',events,evidence,
    source:'https://github.com/SepiSha/irma-dataset/blob/main/data/Mirza%20Abdollah/D'+book+'Book/'+folder+encodeURIComponent(name)+'.mid'};
};
// The maqam description and its listening examples do not by themselves
// establish a written progression, meter or a specific performer's timing.
const listening=(slug,evidence)=>({status:'study',evidence,
  source:'https://www.maqamworld.com/en/'+(slug.startsWith('jins/')?'':'maqam/')+slug+'.php'});
export const easternEvents={
  'repertoire-ir.shur':radif('1-shur','3. Kereshme',
    '@53:0.5 #1:0.5 #2:0.5 #3:1 #2:0.5 #1:0.5 #2:1 #1:1',
    'Opening turn, lowered an octave. The raised A-flat uses the Shur bank’s neutral second. Timing follows the symbolic attacks.'),
  'repertoire-ir.nava':radif('12-navaa','5. Gardunei',
    '@53:0.25 #1:0.25 @57:0.25 #4:0.25 #2:0.25 #4:0.25 @57:0.125 #4:0.125 #1:2',
    'First sounded figure. A natural turns briefly back through B-flat before the held G. Initial silence omitted.'),
  'repertoire-ir.segah':radif('10-segaah','7. Zabol',
    '#1:0.5 @59-50:0.5 #1:0.5 @59-50:0.5 #1:0.25 @59-50:0.25 #2:0.25 #3:0.25 #2:0.25 @59-50:0.25',
    'Opening oscillation. The written neutral starting pitch is shifted up 50 cents to the A anchor. The intervening B half-flat retains the relative bend.'),
  'repertoire-ir.chahargah':radif('11-chahaargaah','1. Daramad 1',
    '#2:0.25 #3:0.25 #2:0.25 #3:0.25 #1:1 @57-50:2 #1:1',
    'Closing turn near beat 60 of the symbolic track. The upper notes use the studio tuning. The low half-flat A keeps the source bend.'),
  'repertoire-ir.homayun':radif('8-homaayun','5. Chakavak',
    '#3:0.5 #1:1 #3:0.25 #3:0.25 #3:0.25 #3:0.5 #1:1 #3:0.5 #1:0.5',
    'First C to G response, retaining the short repeated attacks on C and the Homayun bank’s fourth.'),
  'repertoire-ir.mahur':radif('7-mahur','5. Dad',
    '#2:0.25 @64-3:0.25 #2:0.25 @64-3:0.25 @62+8:0.25 #1:2',
    'Opening F to E turn resolves down through D. The last C spans the space to the next attack.'),
  'repertoire-ir.rast-panjgah':radif('13-raastpanjgaah','4. Parvane',
    '@64-3:0.5 #3:0.5 #2:2 @69-9:0.5 #2:0.5 #3:2 #2:0.5 #3:0.5 @64-3:2',
    'First three gestures, transposed from the F reference to C and retuned to the studio scale. Initial silence omitted.'),

  'repertoire-ar.rast':{
    status:'excerpt',source:'https://marcus.faculty.music.ucsb.edu/CD%20Track%2019.pdf',
    evidence:'Scott Marcus, UCSB, bar 9. Final Rast turn through half-flat E and B. The high C covers the eighth rest. The tied G is one sustained note.',
    events:'#1:0.5 @62:0.5 #2:0.5 #3:0.5 #4:0.5 @69:0.25 @71-50:0.25 @72:1.5 #4:1 #3:0.5 #2:0.5 @62:0.5 #1:1'
  },
  'repertoire-ar.bayati':listening('bayati','The traditional Imlali performance by Sabah Fakhri is listed without timed pitch cues.'),
  'repertoire-ar.hijaz':{
    status:'excerpt',source:'https://www.arabicmusicalscores.com/product/qadduka-el-mayyas/',
    evidence:'Opening three bars of the public Qadduka el Mayyas preview. The natural B in the second bar returns to B-flat in the third. The low D covers the initial vocal rest.',
    events:'#1:1 @74:0.5 @74:0.5 @74:1 @74:1 @72:0.5 @74:0.25 @76:0.25 @74:0.5 @72:0.5 @72:0.5 @71:0.5 @72:0.75 @71:0.25 @69:1 @69:0.5 @70:0.5 @72:0.5 @74:0.5 @72:0.5 @69:0.5'
  },
  'repertoire-ar.kurd':{
    status:'excerpt',source:'https://meme.uchicago.edu/sheets/concert/Dulab_Kurd.pdf',
    evidence:'Traditional Dulab Kurd, bars 10 through 12, transposed from A to D. The concert chart may differ from the Fakhri ensemble recording.',
    events:'#1:0.5 #2:0.5 #3:0.5 @67:0.5 @67:1 #3:1 #2:1 #1:1 @60:1.5 #2:0.5 #1:4'
  },
  'repertoire-ar.nahawand':{
    status:'excerpt',source:'https://www.notaarsivleri.com/NotaMuzik/nihavend-saz-semaisi-mesut-cemil-bey-pdf1606998017.pdf',
    evidence:'Mesut Cemil, first 10/8 bar transposed from G to C. The lower B leads into C. The final note covers the closing eighth rest.',
    events:'#1:0.375 @62:0.125 #2:0.25 @65:0.25 #3:0.25 #4:0.25 #3:0.75 @65:0.25 #2:0.25 @62:0.25 #1:0.25 @59:0.25 #1:1.5'
  },
  'repertoire-ar.ajam':listening('ajam','The traditional Iraqi song is listed under Nazem al-Ghazali. The page gives a scale and audio, without measured note lengths.'),
  'repertoire-ar.bayati-shuri':listening('bayati_shuri','Nay Barghouti’s Ah Ya Hilu illustrates the maqam. The point of change to the upper jins is unverified.'),
  'repertoire-ar.suznak':listening('suznak','Simon Shaheen’s Tahmila is a listening reference. Its solo and ensemble responses lack timed notation here.'),
  'repertoire-ar.nikriz':listening('nikriz','The Hassan al-Haffar example credits Umar al-Batsh. Its Nikriz scale does not specify the vocal phrase.'),
  'repertoire-ar.nahawand-kurd':listening('nahawand','The Abu el-Ila Muhammad dulab is listed. The upper Kurd choice is a bank variant without a verified transition time.'),
  'repertoire-ar.rast-nahawand':listening('rast','Al-Kindi’s Mala al-Kasat appears among Rast examples. No timing is given for the upper Nahawand variant.'),
  'repertoire-ar.huzam':listening('huzam','The Egyptian ensemble recording is identified. The bank uses a transposed Huzam reference, with no timed phrase verified.'),
  'repertoire-ar.jins-sikah':listening('jins/sikah','Sabah’s Lebanese folk example illustrates the Sikah fragment. Only its interval range is used here.'),
  'repertoire-ar.jins-saba':listening('jins/saba','Sabri al-Mudallal’s Saba dulab is an audio example. The written jins does not give the timing of this performance.')
};
