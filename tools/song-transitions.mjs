// SPDX-License-Identifier: AGPL-3.0-or-later
// Rebuild the review index with node tools/song-transitions.mjs
import {SONG_REPERTOIRE} from '../docs/camera/song-repertoire.mjs';
import {arrangement} from '../docs/camera/song-order.mjs';
import {writeFile,readFile} from 'node:fs/promises';

const titles = {cycle:'Eşlik döngüsü',excerpt:'Kesit',study:'Çalışma',phrase:'Cümle'};
const catalogue=SONG_REPERTOIRE.map((song,index)=>({song,plan:arrangement(song),num:index+1}));
const groups=[
  ['Geçiş sırası doğrulanamayan eserler',catalogue.filter(({song,plan})=>!plan.timed && song.kind!=='study')],
  ['Dizi egzersizleri',catalogue.filter(({song,plan})=>!plan.timed && song.kind==='study')],
  ...Object.entries(titles).map(([kind,title])=>[title,catalogue.filter(({plan})=>plan.timed&&plan.kind===kind)])
];
const total=groups.flatMap(([,rows])=>rows).length;
if (total!==catalogue.length)throw new Error('Unclassified preset');
const timed=catalogue.filter(({plan})=>plan.timed).length;
const output=[
  '# Şarkı geçişleri ve kaynaklar','',
  'Pocket Studio, Hand Studio, Gamepad Studio ve Scale Piano aynı çalım sırasını kullanıyor. '+
  total+' presetin '+timed+' tanesinde süreli adımlar var. Tablodaki numara ortak katalogdaki sırayı gösteriyor.','',
  'Kesit ve cümleler eserin bir bölümünü, döngüler tekrarlanan eşliği, çalışmalar ise çalma alıştırmalarını içerir. '+
  'Eşlik, akort, ton ve vuruş süreleri seçilen kayıttan farklı olabilir. “Tek ses” sütunu tek notadan oluşan adımları sayar. '+
  'Bunlar arasında geçiş, bas ve melodi notaları bulunur. Her tekrar ayrı sayılır.','',
  'Ardışık aynı akorlar tek pad üzerinde toplam süreleriyle çalınır. Tek notalar, farklı oktavlar ve koma farkları korunur. '+
  'Kontroller nota, akort, sıra ve toplam süreyi kapsar. Ses yerleşimleri ve süreler stüdyo düzenlemeleridir.','',
  'Creep’te G, B/F♯, C/G ve Cm/G sekizer vuruş sürer. B/F♯’ten C/G’ye her ses yarım ses çıkar. '+
  'Cm/G’de yalnızca Mi, Mi bemole iner.','',
  'Veridis Quo’da Dm, G ve Am dörder vuruş sürer. Son ölçüde F ve Am/E ikişer vuruş çalınır. '+
  'Arpejde bütün akorlar dört seslidir. Dm arpeji Re3’ten başlar ve bas sekansörü Re2’yi ayrıca üretir.','',
  'Kaynak, makam veya akor sayfasını da gösterebilir. Ayrı bir nota ya da geçiş kaynağı varsa ikinci bağlantıdan açılır. '+
  'Kaynak ve lisans ayrıntıları için [veri notlarına](SONG_DATA_LICENSE.md) bakabilirsiniz.',''
];
const link=(title,url)=>'['+title+'](<'+url.replaceAll(' ','%20')+'>)';
for(const [section,rows] of groups) {
  output.push('## '+section+' ('+rows.length+')','');
  const hasTime=rows[0]?.plan.timed;
  if(!hasTime)output.push(rows[0]?.song.kind==='study'
    ? 'Bu presetler belirli bir esere bağlı olmayan dizi çalışmalarıdır.'
    : 'Kaynaklar belirli bir icranın nota sırasını ve sürelerini doğrulamaya yetmedi. Bu eserlerde beş referans sesiyle serbestçe çalabilirsiniz.','');
  output.push(hasTime?'| No | Preset | Adım | Tek ses | Kaynak |':'| No | Preset | Kaynak |',
    hasTime?'|---:|---|---:|---:|---|':'|---:|---|---|');
  for(const {song,plan,num} of rows) {
    const refs=[link('Kaynak',song.source.url)];
    if(plan.reference && plan.reference!==song.source.url)refs.push(link('Geçişler',plan.reference));
    const cells=[num,(song.titleTR||song.title).replaceAll('|','&#124;')];
    if(hasTime) cells.push(plan.steps.length, plan.steps.filter(([i])=>plan.palette[i].notes.length===1).length);
    output.push('| '+[...cells,refs.join(' · ')].join(' | ')+' |');
  }
  output.push('');
}
const path=new URL('../docs/camera/SONG_TRANSITIONS.md',import.meta.url);
const markdown=output.join('\n');
if(process.argv.includes('--check')){
  if(markdown!==await readFile(path,'utf8'))throw new Error('Refresh with node tools/song-transitions.mjs');
}else await writeFile(path,markdown);
