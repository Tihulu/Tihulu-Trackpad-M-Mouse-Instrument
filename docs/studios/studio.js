const translations = [...document.querySelectorAll('[data-tr]')].map(element => ({
  element, en:element.textContent, tr:element.dataset.tr,
}));
const filters = [...document.querySelectorAll('[data-filter]')];
const languages = [...document.querySelectorAll('[data-lang]')];
const studios = [...document.querySelectorAll('.card')];
const results = document.querySelector('#results');
const storageKey = 'tihulu.studios.language.v1';
let language = 'en';
let input = 'all';

function updateList(announce = true) {
  for (const button of filters) button.setAttribute('aria-pressed', String(button.dataset.filter === input));
  for (const studio of studios) studio.hidden = input !== 'all' && !studio.dataset.inputs.split(' ').includes(input);
  const count = studios.filter(studio => !studio.hidden).length;
  results.textContent = announce ? (language === 'tr' ? count + ' stüdyo gösteriliyor.' : count + (count === 1 ? ' studio shown.' : ' studios shown.')) : '';
}

function setLanguage(value) {
  language = value === 'tr' ? 'tr' : 'en';
  document.documentElement.lang = language;
  document.title = language === 'tr' ? 'Tihulu Studios · Müzik stüdyoları' : 'Tihulu Studios · Musical instruments';
  for (const item of translations) item.element.textContent = item[language];
  for (const button of languages) button.setAttribute('aria-pressed', String(button.dataset.lang === language));
  document.querySelector('#filters').setAttribute('aria-label', language === 'tr' ? 'Çalma aracına göre filtrele' : 'Filter by input');
  document.querySelector('#languages').setAttribute('aria-label', language === 'tr' ? 'Dil' : 'Language');
  updateList(false);
}

let preference;
try { preference = localStorage.getItem(storageKey); } catch {}
const preferredLanguage = (navigator.languages || [navigator.language])
  .map(tag => tag.split('-')[0].toLowerCase())
  .find(tag => tag === 'en' || tag === 'tr');
setLanguage(preference || preferredLanguage);
for (const button of languages) {
  button.addEventListener('click', () => {
    setLanguage(button.dataset.lang);
    try { localStorage.setItem(storageKey, language); } catch {}
  });
}
for (const button of filters) {
  button.addEventListener('click', () => { input = button.dataset.filter; updateList(); });
}
document.querySelector('#filters').hidden = false;
document.querySelector('#languages').hidden = false;
