// SPDX-License-Identifier: AGPL-3.0-or-later
import { AXES, BUTTONS, DRUMS } from './core.js?v=drum-kits-1';

const drumsTr = {
  kick: 'Bas davul', snare: 'Trampet', closedhat: 'Kapalı hi-hat', openhat: 'Açık hi-hat',
  clap: 'Alkış', tomlow: 'Kalın tom', tommid: 'Orta tom', tomhigh: 'İnce tom',
  crash: 'Crash zili', ride: 'Ride zili', rim: 'Kenar vuruşu', cowbell: 'İnek çanı',
};
const axesTr = {
  lx: 'Sol çubuk X', ly: 'Sol çubuk Y', rx: 'Sağ çubuk X', ry: 'Sağ çubuk Y',
  lt: 'Sol tetik', rt: 'Sağ tetik',
};
const buttonsTr = [
  'A', 'B', 'X', 'Y', 'Sol omuz tuşu', 'Sağ omuz tuşu', 'Sol tetik', 'Sağ tetik',
  'Görünüm', 'Menü', 'Sol çubuğa bas', 'Sağ çubuğa bas',
  'Yön tuşu yukarı', 'Yön tuşu aşağı', 'Yön tuşu sola', 'Yön tuşu sağa',
];

export function drumName(id, lang = 'en') {
  const drum = DRUMS.find(item => item.id === id);
  if (lang === 'tr') return drum?.tr || drumsTr[id] || drum?.name || id;
  return drum?.name || id;
}

export function axisName(id, lang = 'en') {
  if (lang === 'tr' && axesTr[id]) return axesTr[id];
  return AXES.find(axis => axis.id === id)?.label || id;
}

export function buttonLabel(index, lang = 'en') {
  if (lang === 'tr' && (index === 8 || index === 9)) return buttonsTr[index];
  return BUTTONS[index]?.label || String(index);
}

export function buttonName(index, lang = 'en') {
  return lang === 'tr' ? buttonsTr[index] : BUTTONS[index]?.name;
}
