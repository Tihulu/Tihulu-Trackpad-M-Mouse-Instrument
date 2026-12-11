// SPDX-License-Identifier: AGPL-3.0-or-later
const paths = {
  song:'<path d="M9 17V5l11-2v12M9 9l11-2"/><ellipse cx="6" cy="17" rx="3" ry="2.5"/><ellipse cx="17" cy="15" rx="3" ry="2.5"/>',
  globe:'<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
  sliders:'<path d="M4 6h8m4 0h4M4 12h2m4 0h10M4 18h10m4 0h2"/><circle cx="14" cy="6" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="16" cy="18" r="2"/>',
  play:'<path fill="currentColor" stroke="none" d="M6 4l13 8-13 8z"/>', stop:'<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" stroke="none"/>',
  pads:'<rect x="3" y="3" width="7" height="7" rx="1.4"/><rect x="14" y="3" width="7" height="7" rx="1.4"/><rect x="3" y="14" width="7" height="7" rx="1.4"/><rect x="14" y="14" width="7" height="7" rx="1.4"/>',
  trackpad:'<rect x="2" y="4" width="20" height="16" rx="3"/><path d="M7 8v2m5-2v2m5-2v2"/>',
  drums:'<ellipse cx="12" cy="11" rx="8" ry="3"/><path d="M4 11v6c1 4 15 4 16 0v-6M7 12v6m5-5v6m5-7v6M6 3l8 6m5-7-6 7"/>',
  wave:'<path d="M2 13c2.6 0 2.2-7 5-7s2.4 13 5.2 13S14.7 4 17 4s2.2 9 5 9"/>',
  motion:'<path d="m9 2 9 3a2 2 0 0 1 1 2l-4 13a2 2 0 0 1-2 1l-8-3a2 2 0 0 1-1-2L8 3zM9 16l2 1"/>',
  steps:'<path d="M2 18h5v-5h5V8h5V4h5"/>', bass:'<path d="M2 15h5V7h5v10h5v-5h5"/>',
  hand:'<path d="M7 13V6a1.6 1.6 0 0 1 3.2 0v6-8a1.5 1.5 0 1 1 3 0v8-6a1.5 1.5 0 1 1 3 0v6-3a1.5 1.5 0 1 1 3 0v5c0 5-2.3 8-6.5 8-3.2 0-5-1.7-6.2-3.7l-3-4.7a1.5 1.5 0 0 1 2.2-1.9z"/>',
  lock:'<rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  link:'<path d="m10 14 4-4m-6 2-2 2a3 3 0 0 0 4 4l3-3m-2-6 3-3a3 3 0 1 1 4 4l-2 2"/>',
  activity:'<path d="M2 13h5l3-8 3 15 3-9 2 2h4"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>'
};
export function icon(name,size=17) {
  return '<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">'+(paths[name]||'')+'</svg>';
}
