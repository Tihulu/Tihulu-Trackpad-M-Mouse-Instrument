// SPDX-License-Identifier: AGPL-3.0-only
import {mountSongImport} from '../shared/song-import.mjs';
let language='en';
const text={
  en:{title:'Scale Piano · song import',intro:'Import chord text or a song link, review the pitches and save. Your imports belong to this DAW project. Select a saved song in the plug-in’s Song presets to play it.',close:'Close import session',saved:'Saved. Return to Scale Piano, select the song and choose Load song.'},
  tr:{title:'Scale Piano · şarkı içe aktar',intro:'Akor metni ya da şarkı bağlantısı ekle, perdeleri kontrol edip kaydet. İçe aktarılan eserler bu DAW projesine kaydedilir. Çalmak için eklentideki Song presets bölümünden eseri seç.',close:'İçe aktarma oturumunu kapat',saved:'Kaydedildi. Scale Piano’ya dön, eseri seç ve Load song düğmesine bas.'}
};
const importer=mountSongImport(document.querySelector('#importer'),{language:()=>language,onImported(){document.querySelector('#status').textContent=text[language].saved;}});
document.querySelector('#language').addEventListener('click',()=>{
  language=language==='en'?'tr':'en';document.documentElement.lang=language;
  document.querySelector('h1').textContent=text[language].title;
  document.querySelector('#intro').textContent=text[language].intro;
  document.querySelector('#close').textContent=text[language].close;
  document.querySelector('#language').textContent=language==='en'?'Türkçe':'English';
  document.querySelector('#status').textContent='';importer.refresh();
});
document.querySelector('#close').addEventListener('click',()=>{location.replace('about:blank');});
