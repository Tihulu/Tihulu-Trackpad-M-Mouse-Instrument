// Interactive Xbox-style mapping diagram. Clicking a control edits its assignment.
import { BUTTONS } from './core.js';
import { buttonLabel, buttonName } from './instrument-labels.js';
let diagramSequence = 0;
const xml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[char]);
const short = (value, limit = 16) => {
  const chars = Array.from(String(value ?? '—'));
  return chars.length > limit ? chars.slice(0, limit - 1).join('') + '…' : chars.join('');
};

export function controllerSVG({ labels = {}, axisLabels = {}, lang = 'en' } = {}) {
  const id = `tihulu-pad-${++diagramSequence}`;
  const tr = lang === 'tr';
  const edit = tr ? 'Atamayı düzenle' : 'Edit assignment';
  const mapping = index => String(labels[index] ?? (tr ? 'Atanmamış' : 'Unassigned'));
  const attr = index => `class="ctrl-hit" data-edit-button="${index}" data-controller-button="${index}" role="button" tabindex="0" aria-label="${xml(`${buttonName(index,lang)}: ${mapping(index)}. ${edit}`)}"`;
  const title = index => `<title>${xml(`${buttonName(index,lang)} · ${mapping(index)}`)}</title>`;
  // A physical press lights its control and assignment label together. The two
  // share the canonical index used for performance and editing.
  const assignmentHighlights = BUTTONS.slice(0, 8).map((_, index) => {
    const selector = `.ctrl-hit[data-controller-button="${index}"].pressed ~ .map-callout[data-edit-button="${index}"]`;
    return `${selector} .ctrl-name { fill: var(--accent); font-weight: 650; } ${selector} .leader { stroke: var(--accent); stroke-width: 1.6; stroke-opacity: 1; }`;
  }).join('\n');
  const face = (index, x, y, letter, color) => `<g ${attr(index)}>${title(index)}
    <circle cx="${x}" cy="${y + 1}" r="16" fill="#090a0d"/>
    <circle class="ctrl-face" cx="${x}" cy="${y}" r="14.5" fill="url(#${id}-button)" stroke="#4a4b52" stroke-width="1"/>
    <path d="M${x - 8} ${y - 9} Q${x} ${y - 15} ${x + 8} ${y - 9}" fill="none" stroke="#ffffff" stroke-opacity=".09"/>
    <text x="${x}" y="${y + 5.2}" text-anchor="middle" fill="${color}" font-family="inherit" font-size="16" font-weight="650">${letter}</text>
  </g>`;
  const callout = (index, x, y, path, right = false, color = '#8f949f') => `<g class="map-callout" data-edit-button="${index}" role="button" tabindex="-1" aria-label="${xml(`${buttonName(index,lang)}: ${mapping(index)}. ${edit}`)}">
    ${title(index)}<path class="leader" d="${path}" fill="none" stroke="#575c69" stroke-width="1" stroke-opacity=".75" pointer-events="none"/>
    <circle cx="${right ? x - 13 : x + 153}" cy="${y + 8}" r="2" fill="${color}"/>
    <text class="ctrl-kicker" x="${x}" y="${y}" style="fill:${color}">${xml(buttonLabel(index,lang))}</text>
    <text class="ctrl-name" x="${x}" y="${y + 18}">${xml(short(mapping(index)))}</text>
  </g>`;
  const axis = (key, x, y) => `<g class="map-callout" data-edit-axis="${key}" role="button" tabindex="0" aria-label="${xml(`${key.toUpperCase()}: ${axisLabels[key] ?? '—'}. ${edit}`)}"><title>${xml(axisLabels[key] ?? '—')}</title><text class="ctrl-label" x="${x}" y="${y}" style="fill:#858a98">${key.toUpperCase()}</text><text class="ctrl-name" x="${x + 29}" y="${y}">${xml(short(axisLabels[key] ?? '—', 13))}</text></g>`;
  const stick = (index, x, y, side) => `<g ${attr(index)}>${title(index)}
    <circle cx="${x}" cy="${y}" r="32" fill="#111318" stroke="#44474f" stroke-width="1.5"/>
    <circle cx="${x}" cy="${y}" r="27" fill="url(#${id}-well)" stroke="#0b0c10" stroke-width="1"/>
    <g data-stick="${side}" transform="translate(0 0)">
      <circle class="ctrl-face" cx="${x}" cy="${y}" r="21.5" fill="url(#${id}-stick)" stroke="#565962" stroke-width="1.2"/>
      <circle cx="${x}" cy="${y}" r="17.7" fill="none" stroke="#0f1117" stroke-width="2"/>
      <circle cx="${x}" cy="${y}" r="15.5" fill="#30333b" stroke="#454954" stroke-width=".8"/>
      <path d="M${x - 11} ${y - 7} Q${x} ${y - 15} ${x + 11} ${y - 7}" fill="none" stroke="#858b9a" stroke-opacity=".2" stroke-linecap="round"/>
      <circle cx="${x}" cy="${y}" r="2" fill="#686d79" opacity=".55"/>
    </g>
  </g>`;

  return `<svg class="controller-svg" viewBox="0 0 760 340" xmlns="http://www.w3.org/2000/svg" role="group" aria-label="${tr ? 'Xbox kolu atama haritası. Düzenlemek için bir kontrol seç.' : 'Xbox controller mapping. Select a control to edit.'}">
  <defs>
    <style>${assignmentHighlights}</style>
    <linearGradient id="${id}-body" x1=".2" y1="0" x2=".8" y2="1"><stop offset="0" stop-color="#41454e"/><stop offset=".42" stop-color="#30333b"/><stop offset="1" stop-color="#202229"/></linearGradient>
    <linearGradient id="${id}-button" x1="0" y1="0" x2=".5" y2="1"><stop stop-color="#363941"/><stop offset="1" stop-color="#191b21"/></linearGradient>
    <radialGradient id="${id}-well"><stop offset=".5" stop-color="#0c0e12"/><stop offset="1" stop-color="#252831"/></radialGradient>
    <linearGradient id="${id}-stick" x1="0" y1="0" x2=".3" y2="1"><stop stop-color="#4e525c"/><stop offset=".5" stop-color="#383c46"/><stop offset="1" stop-color="#1a1d24"/></linearGradient>
    <linearGradient id="${id}-rim" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#777c86" stop-opacity=".6"/><stop offset=".5" stop-color="#4d515b" stop-opacity=".25"/><stop offset="1" stop-color="#0e1016" stop-opacity=".9"/></linearGradient>
    <pattern id="${id}-texture" width="4" height="4" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".65" fill="#a4a8b4" opacity=".14"/></pattern>
    <filter id="${id}-shadow" x="-30%" y="-100%" width="160%" height="300%"><feGaussianBlur stdDeviation="9"/></filter>
  </defs>
  <ellipse cx="380" cy="290" rx="164" ry="15" fill="#000" opacity=".4" filter="url(#${id}-shadow)"/>
  <path d="M278 79 C254 79 242 100 232 137 L211 235 C205 258 208 282 225 290 C244 300 266 278 285 253 L311 223 C340 231 419 231 449 223 L477 256 C496 284 519 299 536 288 C552 278 552 258 546 235 L524 139 C515 103 502 81 478 79 C419 72 340 72 278 79Z" fill="#111319" stroke="#101116" stroke-width="4"/>
  <path d="M278 77 C254 77 242 98 232 135 L211 233 C205 256 208 280 225 288 C244 298 266 276 285 251 L311 221 C340 229 419 229 449 221 L477 254 C496 282 519 297 536 286 C552 276 552 256 546 233 L524 137 C515 101 502 79 478 77 C419 70 340 70 278 77Z" fill="url(#${id}-body)" stroke="url(#${id}-rim)" stroke-width="1.5"/>
  <path d="M231 183 C247 194 264 208 282 237 L262 265 C245 285 227 288 221 276 C214 261 219 219 231 183Z" fill="url(#${id}-texture)" opacity=".8"/>
  <path d="M525 183 C509 196 492 211 476 238 L498 266 C515 286 531 287 537 276 C544 260 537 218 525 183Z" fill="url(#${id}-texture)" opacity=".8"/>
  <path d="M257 111 C266 88 284 86 305 84 C355 79 412 80 458 84 C483 85 500 91 509 111" fill="none" stroke="#9ca3b2" stroke-opacity=".12" stroke-width="1.5"/>
  <path d="M230 181 C246 184 279 209 296 233 M525 181 C509 184 481 207 463 233" fill="none" stroke="#0e1015" stroke-opacity=".28"/>

  <g ${attr(6)}>${title(6)}<path class="ctrl-face" d="M268 54 Q267 48 278 47 L309 47 Q320 48 321 56 L321 76 L263 80Z" fill="url(#${id}-button)" stroke="#4a4d56"/><text class="ctrl-label" x="292" y="65" text-anchor="middle" font-size="10">LT</text></g>
  <g ${attr(7)}>${title(7)}<path class="ctrl-face" d="M439 56 Q440 48 451 47 L482 47 Q493 48 492 54 L498 80 L439 76Z" fill="url(#${id}-button)" stroke="#4a4d56"/><text class="ctrl-label" x="467" y="65" text-anchor="middle" font-size="10">RT</text></g>
  <g ${attr(4)}>${title(4)}<path class="ctrl-face" d="M260 79 Q282 73 324 76 L324 89 Q285 86 253 97Z" fill="url(#${id}-button)" stroke="#525660"/><text class="ctrl-label" x="289" y="86" text-anchor="middle" style="font-size:10px">LB</text></g>
  <g ${attr(5)}>${title(5)}<path class="ctrl-face" d="M436 76 Q478 73 500 79 L507 97 Q475 86 436 89Z" fill="url(#${id}-button)" stroke="#525660"/><text class="ctrl-label" x="470" y="86" text-anchor="middle" style="font-size:10px">RB</text></g>

  <circle cx="380" cy="113" r="15" fill="#16191e" stroke="#464b54" stroke-width="1.3"/>
  <path d="M371 105 C375 104 378 106 380 109 C382 106 385 104 389 105 C386 108 383 111 382 114 C384 117 386 120 389 122 C385 122 382 119 380 116 C378 119 375 122 371 122 C374 119 376 117 378 114 C376 111 374 108 371 105Z" fill="#d5d9de" opacity=".94"/>

  ${stick(10, 288, 151, 'left')}
  ${stick(11, 417, 216, 'right')}

  <g ${attr(8)}>${title(8)}<circle class="ctrl-face" cx="352" cy="153" r="11" fill="url(#${id}-button)" stroke="#4b4e57"/><path d="M347 148 h7 v7 h-7z M351 152 h6 v6 h-6" stroke="#a4a9b5" stroke-width="1.1" fill="none"/></g>
  <g ${attr(9)}>${title(9)}<circle class="ctrl-face" cx="406" cy="153" r="11" fill="url(#${id}-button)" stroke="#4b4e57"/><path d="M402 150 h8 M402 153 h8 M402 156 h8" stroke="#a4a9b5" stroke-width="1.1" fill="none"/></g>

  <circle cx="461" cy="151" r="48" fill="#1d2027" stroke="#41454e" stroke-opacity=".4"/>
  ${face(0, 461, 179, 'A', '#a8ce70')}
  ${face(1, 489, 151, 'B', '#e88e83')}
  ${face(2, 433, 151, 'X', '#82acdf')}
  ${face(3, 461, 123, 'Y', '#dac36e')}

  <circle cx="335" cy="215" r="31" fill="#14161c" stroke="#484c55" stroke-width="1"/>
  <circle cx="335" cy="215" r="27" fill="url(#${id}-well)"/>
  <g ${attr(12)}>${title(12)}<path class="ctrl-face" d="M327 190 H343 V204 L335 212 L327 204Z" fill="url(#${id}-button)" stroke="#565a64"/><path d="M332 199 L335 196 L338 199" stroke="#7c828f" fill="none" stroke-width="1"/></g>
  <g ${attr(13)}>${title(13)}<path class="ctrl-face" d="M327 226 L335 218 L343 226 V240 H327Z" fill="url(#${id}-button)" stroke="#565a64"/><path d="M332 232 L335 235 L338 232" stroke="#7c828f" fill="none" stroke-width="1"/></g>
  <g ${attr(14)}>${title(14)}<path class="ctrl-face" d="M310 207 H324 L332 215 L324 223 H310Z" fill="url(#${id}-button)" stroke="#565a64"/><path d="M319 212 L316 215 L319 218" stroke="#7c828f" fill="none" stroke-width="1"/></g>
  <g ${attr(15)}>${title(15)}<path class="ctrl-face" d="M346 207 H360 V223 H346 L338 215Z" fill="url(#${id}-button)" stroke="#565a64"/><path d="M352 212 L355 215 L352 218" stroke="#7c828f" fill="none" stroke-width="1"/></g>
  <circle cx="335" cy="215" r="4" fill="#2e323a"/>

  ${callout(6, 24, 35, 'M177 43 H231 L273 53', false)}
  ${callout(4, 24, 89, 'M177 97 H223 L261 86', false)}
  ${callout(7, 589, 35, 'M576 43 H527 L485 53', true)}
  ${callout(5, 589, 79, 'M576 87 H527 L495 86', true)}
  ${callout(3, 589, 123, 'M576 131 H523 L476 123', true, '#b7a56c')}
  ${callout(1, 589, 167, 'M576 175 H534 L504 153', true, '#c28e87')}
  ${callout(0, 589, 211, 'M576 219 H526 L473 189', true, '#9cb878')}
  ${callout(2, 589, 255, 'M576 263 H514 L451 200 L433 166', true, '#83a2c6')}

  <path d="M178 174 H232 L259 157 M178 263 H278 L391 232" fill="none" stroke="#575c69" stroke-opacity=".65" stroke-width="1"/>
  <circle cx="178" cy="174" r="2" fill="#747d8f"/><circle cx="178" cy="263" r="2" fill="#747d8f"/>
  <text class="ctrl-kicker" x="24" y="159">${tr ? 'SOL ÇUBUK' : 'LEFT STICK'}</text>
  ${axis('lx', 24, 181)}${axis('ly', 24, 202)}
  <text class="ctrl-kicker" x="24" y="248">${tr ? 'SAĞ ÇUBUK' : 'RIGHT STICK'}</text>
  ${axis('rx', 24, 270)}${axis('ry', 24, 291)}
  <text class="ctrl-kicker" x="380" y="317" text-anchor="middle" style="font-size:10px;letter-spacing:1.9px;fill:#545a69">TIHULU · GAMEPAD STUDIO</text>
</svg>`;
}
