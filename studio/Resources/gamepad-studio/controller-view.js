// SPDX-License-Identifier: AGPL-3.0-or-later
import { buttonName } from './instrument-labels.js';

let diagramSequence = 0;
const xml = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&apos;'
})[char]);

/** The sixteen hardware targets share canonical indices with input, highlighting and note routing. */
export function controllerSVG({labels = {}, lang = 'en', triggerAxes = {}} = {}) {
  const id = `tihulu-pad-${++diagramSequence}`;
  const paint = key => `url(#${id}-${key})`;
  const tr = lang === 'tr';
  const edit = tr ? 'Atamayı düzenle' : 'Edit assignment';
  function hit(index, content) {
    const trigger = index === 6 ? 'lt' : index === 7 ? 'rt' : '';
    const analog = trigger && triggerAxes[trigger] === true;
    const name = buttonName(index, lang) + (analog ? (tr ? ' hareketi' : ' travel') : '');
    const mapping = labels[index] ?? (tr ? 'Atanmamış' : 'Unassigned');
    const destination = analog ? `data-edit-axis="${trigger}"` : `data-edit-button="${index}"`;
    return `<g class="ctrl-hit" ${destination} data-controller-button="${index}" role="button" tabindex="0" aria-label="${xml(`${name}: ${mapping}. ${edit}`)}"><title>${xml(`${name} · ${mapping}`)}</title>${content}</g>`;
  }

  function face(index, letter, x, y, color) {
    return hit(index, `<circle cx="${x}" cy="${y}" r="21" fill="transparent"/>
      <circle cx="${x}" cy="${y+1}" r="18.2" fill="#171b21" stroke="#626975" stroke-width=".6"/>
      <circle class="ctrl-face" cx="${x}" cy="${y}" r="15.8" fill="${paint('button')}" stroke="#666e7b" stroke-width="1.2"/>
      <path d="M${x-10} ${y-9} Q${x} ${y-18} ${x+10} ${y-9}" fill="none" stroke="#c3cbd4" stroke-opacity=".25" stroke-linecap="round"/>
      <text class="hardware-letter" x="${x}" y="${y+6.1}" text-anchor="middle" fill="${color}" font-size="18" font-weight="650">${letter}</text>`);
  }

  function shoulder(side) {
    const left = side === 'lt';
    const trigger = left ? 6 : 7;
    const bumper = left ? 4 : 5;
    const x = left ? 135 : 345;
    const mirror = left ? '' : ' transform="translate(480 0) scale(-1 1)"';
    return hit(trigger, `<path class="ctrl-face" d="M96 39 L101 21 Q103 13 115 12 L155 12 Q167 12 169 21 L171 39 Q132 35 96 43Z"${mirror} fill="${paint('shoulder')}" stroke="#69717d" stroke-width="1.2"/>
      <text class="hardware-letter" x="${x}" y="27" fill="#edf0f3" text-anchor="middle" font-size="11.5" font-weight="640">${side.toUpperCase()}</text>
      <rect x="${x-13}" y="31" width="26" height="2.75" rx="1.38" fill="#10141a"/>
      <rect class="trigger-fill" data-trigger-travel="${side}" x="${x-13}" y="31" width="26" height="2.75" rx="1.38"/>`) +
      hit(bumper, `<path class="ctrl-face" d="M84 53 Q113 40 169 41 L171 54 Q126 55 91 68 Q86 70 82 68Z"${mirror} fill="${paint('shoulder')}" stroke="#717986" stroke-width="1.1"/>
      <text class="hardware-letter" x="${left ? 126 : 354}" y="54" fill="#e5e9ed" text-anchor="middle" font-size="10.8" font-weight="630">${left ? 'LB' : 'RB'}</text>`);
  }

  function stick(index, x, y, side) {
    return hit(index, `<circle cx="${x}" cy="${y}" r="36" fill="${paint('socket')}" stroke="#717986" stroke-width="1.2"/>
      <circle class="hardware-ring" cx="${x}" cy="${y}" r="32.6" fill="#171b21" stroke="#262d36" stroke-width="2"/>
      <circle cx="${x}" cy="${y}" r="28.6" fill="#101419"/>
      <g data-stick="${side}">
        <circle class="ctrl-face" cx="${x}" cy="${y}" r="24.4" fill="${paint('thumb')}" stroke="#6a7280" stroke-width="1.3"/>
        <circle cx="${x}" cy="${y-.2}" r="20.2" fill="none" stroke="#9ba3ac" stroke-width="1.45" stroke-dasharray="1.15 2.15" opacity=".65"/>
        <circle cx="${x}" cy="${y}" r="16.8" fill="${paint('thumb-center')}" stroke="#1c222a" stroke-width="1.2"/>
        <circle cx="${x}" cy="${y}" r="15.3" fill="none" stroke="#545d68" stroke-opacity=".65" stroke-width=".8"/>
        <text class="stick-letter" x="${x}" y="${y+3}" fill="#d0d6de" text-anchor="middle" font-size="9.2" font-weight="650" letter-spacing=".55">${side === 'left' ? 'LS' : 'RS'}</text>
      </g>`);
  }

  function centerButton(index, x, glyph) {
    return hit(index, `<rect x="${x-16}" y="110" width="32" height="26" rx="11" fill="transparent"/>
      <rect class="ctrl-face" x="${x-12.8}" y="114" width="25.6" height="18.5" rx="9.25" fill="${paint('button')}" stroke="#747d89" stroke-width="1"/>
      <path class="hardware-symbol" d="${glyph}" fill="none" stroke="#d7dde4" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/>`);
  }

  function dpad(index, angle) {
    return hit(index, `<g transform="rotate(${angle} 184 193)">
      <path d="M161.5 169.5 Q184 147.3 206.5 169.5 L184 192Z" fill="transparent"/>
      <path class="ctrl-face" d="M164.6 170.4 L175.4 162.5 Q184 159.7 192.6 162.5 L203.4 170.4 L191.1 183.7 L184 190.8 L176.9 183.7Z" fill="${paint('dpad')}" stroke="#68727e" stroke-width=".9"/>
      <path class="hardware-symbol" d="M178.9 173.8 L184 169 L189.1 173.8" fill="none" stroke="#c2cbd5" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
    </g>`);
  }

  const shell = 'M107 52 C128 43 155 43 178 45 C205 47 222 49 240 49 C258 49 275 47 302 45 C325 43 352 43 373 52 C397 61 411 87 424 120 C440 163 456 207 466 249 C471 268 470 287 458 296 C444 306 427 301 412 289 C390 271 371 248 352 233 C346 228 339 228 330 232 C304 241 274 248 240 248 C206 248 176 241 150 232 C141 228 134 228 128 233 C109 248 90 271 68 289 C53 301 36 306 22 296 C10 287 9 268 14 249 C24 207 40 163 56 120 C69 87 83 61 107 52Z';

  return `<svg id="${id}" class="controller-svg" viewBox="0 0 480 310" xmlns="http://www.w3.org/2000/svg" role="group" aria-label="${tr ? 'Xbox kolu atamaları. Düzenlemek için bir kontrol seç.' : 'Xbox controller assignments. Select a control to edit.'}">
    <defs>
      <style>
        #${id} text { font-family:inherit; pointer-events:none; }
        #${id} .ctrl-hit { cursor:pointer; outline:none; }
        #${id} .ctrl-hit:hover .ctrl-face, #${id} .ctrl-hit:focus-visible .ctrl-face,
        #${id} .ctrl-hit:focus-visible .hardware-ring { stroke:var(--accent,#d6f96d); stroke-width:2.4; }
        #${id} .ctrl-hit.latched .ctrl-face, #${id} .ctrl-hit.latched .hardware-ring { stroke:var(--accent,#d6f96d); stroke-width:2.5; }
        #${id} .ctrl-hit.pressed .ctrl-face { fill:var(--accent,#d6f96d); stroke:var(--accent,#d6f96d); }
        #${id} .ctrl-hit.pressed .hardware-ring { stroke:var(--accent,#d6f96d); stroke-width:3.4; }
        #${id} .ctrl-hit.pressed .hardware-letter { fill:#17200f; }
        #${id} .ctrl-hit.pressed .stick-letter { fill:#e7edf2; }
        #${id} .ctrl-hit.pressed .hardware-symbol { stroke:#17200f; }
        #${id} .trigger-fill { fill:var(--accent,#d6f96d); transform-box:fill-box; transform-origin:left center; transform:scaleX(var(--travel,0)); pointer-events:none; }
        #${id} .ctrl-hit.pressed .trigger-fill { fill:#51672b; }
      </style>
      <linearGradient id="${id}-shell" x1="8%" y1="0%" x2="83%" y2="95%"><stop stop-color="#515963"/><stop offset=".38" stop-color="#3a414c"/><stop offset=".75" stop-color="#303640"/><stop offset="1" stop-color="#242a32"/></linearGradient>
      <linearGradient id="${id}-edge" x1="0%" x2="20%" y1="0%" y2="100%"><stop stop-color="#87919b"/><stop offset=".46" stop-color="#515a65"/><stop offset="1" stop-color="#232931"/></linearGradient>
      <linearGradient id="${id}-shoulder" x1="0%" x2="2%" y1="0%" y2="100%"><stop stop-color="#525965"/><stop offset=".3" stop-color="#3b424c"/><stop offset="1" stop-color="#242a34"/></linearGradient>
      <radialGradient id="${id}-button" cx="37%" cy="24%" r="85%"><stop stop-color="#414852"/><stop offset=".48" stop-color="#303640"/><stop offset="1" stop-color="#1b2028"/></radialGradient>
      <linearGradient id="${id}-socket" x1="0%" x2="100%" y1="0%" y2="100%"><stop stop-color="#101419"/><stop offset=".55" stop-color="#262d36"/><stop offset="1" stop-color="#555f6b"/></linearGradient>
      <linearGradient id="${id}-thumb" x1="15%" x2="70%" y1="0%" y2="100%"><stop stop-color="#626b75"/><stop offset=".42" stop-color="#424a54"/><stop offset="1" stop-color="#292f39"/></linearGradient>
      <radialGradient id="${id}-thumb-center" cx="66%" cy="83%" r="104%"><stop stop-color="#49515b"/><stop offset="1" stop-color="#303640"/></radialGradient>
      <linearGradient id="${id}-dpad" x1="10%" x2="72%" y1="0%" y2="100%"><stop stop-color="#646e7a"/><stop offset=".52" stop-color="#424a55"/><stop offset="1" stop-color="#2f3742"/></linearGradient>
      <pattern id="${id}-grip" width="3.6" height="3.6" patternUnits="userSpaceOnUse" patternTransform="rotate(-18)"><circle cx="1.2" cy="1.2" r=".6" fill="#c4ced6" opacity=".35"/></pattern>
    </defs>

    <g aria-hidden="true" pointer-events="none">
      <path d="${shell}" transform="translate(0 2.8)" fill="#11151a" stroke="#151a1f" stroke-width="2.5"/>
      <path d="${shell}" fill="${paint('shell')}" stroke="${paint('edge')}" stroke-width="1.8"/>
      <path d="M56 153 C81 160 107 182 130 221 C114 236 90 262 66 282 C51 294 36 301 24 291 C14 281 15 264 20 246Z M424 153 C399 160 373 182 350 221 C366 236 390 262 414 282 C429 294 444 301 456 291 C466 281 465 264 460 246Z" fill="${paint('grip')}" opacity=".58"/>
      <path d="M51 156 C77 162 107 186 130 223 M429 156 C403 162 373 186 350 223 M145 229 Q239 262 335 229" stroke="#171e26" stroke-opacity=".56" stroke-width="1.2" fill="none"/>
      <path d="M96 73 C119 59 145 56 178 57 C200 59 222 61 240 61 C258 61 280 59 302 57 C335 56 361 59 384 73" fill="none" stroke="#a6afbb" stroke-width="1.15" opacity=".19"/>
      <circle cx="240" cy="83" r="16.4" fill="#21262d" stroke="#727b87" stroke-width="1.1"/>
      <circle cx="240" cy="83" r="13.7" fill="${paint('button')}"/>
      <path d="M231.1 75.2 C234.3 74.2 238.4 76.9 240 78.3 C242.5 76.4 245.4 74.7 248.8 75.2 C246.4 77.5 244.1 80 242.1 82.6 C245.2 86.6 247.2 89.8 248.4 92.2 C245.1 89.3 242.7 86.8 240 84.9 C237.2 87 234.3 90.1 231.5 92.2 C233.3 88.5 235.4 85.1 237.8 82.6 C235.6 79.9 233.4 77.3 231.1 75.2Z" fill="#e1e6e9"/>
      <circle cx="342" cy="116" r="55" fill="#242a33" stroke="#454e5a" stroke-width="1"/>
      <circle cx="184" cy="193" r="36.2" fill="${paint('socket')}" stroke="#68727d" stroke-width="1.2"/>
      <circle cx="184" cy="193" r="32.8" fill="#1c2129" stroke="#171d23" stroke-width="1"/>
    </g>

    ${shoulder('lt')}${shoulder('rt')}
    ${stick(10,141,121,'left')}${stick(11,288,196,'right')}
    ${centerButton(8,209,'M202.8 119 h8.7 v6.7 h-8.7z M207.4 122.2 h8 v6 h-8')}
    ${centerButton(9,270,'M264.6 119.4 h10.8 M264.6 123.3 h10.8 M264.6 127.2 h10.8')}
    ${face(0,'A',342,148,'#b4de75')}${face(1,'B',374,116,'#f0958d')}
    ${face(2,'X',310,116,'#82b8ed')}${face(3,'Y',342,84,'#f2d077')}
    ${dpad(12,0)}${dpad(13,180)}${dpad(14,-90)}${dpad(15,90)}
    <circle cx="184" cy="193" r="2.1" fill="#333b46" aria-hidden="true" pointer-events="none"/>
  </svg>`;
}
