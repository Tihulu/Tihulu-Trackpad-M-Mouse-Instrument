// Short neume readings. Pitches use the preset's studio tuning. Each interval
// includes the ison indicated in green, including where it is rearticulated.
export const hymnEvents = {
  'repertoire-byz.first': {
    status: 'excerpt',
    source: 'https://music.samonastery.org/Chrys/bm0280_Resurrectional%20Apolytikia.pdf#page=1',
    evidence: 'Opening over Pa through the first Di witness. The leap of a fourth and stepwise return use the studio’s lowered Vou. Approximate pulse, without vocal ornaments.',
    events: '#1:1 #1:1 #5:1 @62,65:1 #5:1 @62,65:1 @62,64-33.333:1 @62,65:1 #5:2'
  },
  'repertoire-byz.grave': {
    status: 'excerpt',
    source: 'https://music.samonastery.org/Chrys/b0500_Cherubic%20Hymn%20-%20Mode%207%20-%20Gregory.pdf',
    evidence: 'Only the initial Zo, rise to Ni and return to Zo over the marked Zo ison. Studio intonation and simplified pulse.',
    events: '#1:2 @59,60+33.333:1 #1:1'
  }
};
