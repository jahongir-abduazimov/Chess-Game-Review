// Yurish belgilari: shu loyiha uchun chizilgan, 24x24. Har bir belgi soyasi va oq shakli bilan.
import { CLASSES } from './review.js';
const S = (d, w = 2.6) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const F = d => `<path d="${d}" fill="currentColor" stroke="currentColor" stroke-width=".8" stroke-linejoin="round"/>`;
const bang = x => F(`M${x - 1.5} 5.600h3l-.55 8h-1.900z`) + `<circle cx="${x}" cy="17.300" r="1.700" fill="currentColor"/>`;
const ask = (x, k = 1) => S(`M${x - 2.9 * k} 8.900a${2.950 * k} 2.950 0 1 1 ${4.700 * k} 2.450c-1.200.850-1.800 1.350-1.800 2.500`, 2.5) + `<circle cx="${x}" cy="17.500" r="1.600" fill="currentColor"/>`;
const GLYPH = {
  brilliant: bang(8.7) + bang(15.3), great: bang(12),
  best: F('M12 5.200l2.050 4.350 4.750.600-3.500 3.250.920 4.700L12 15.800 7.780 18.100l.920-4.700-3.500-3.250 4.750-.600z'),
  excellent: F('M6 11.300h2.300v6.400H6zM9.700 11.200l2.500-5.300c1.500 0 2.200 1.100 1.900 2.400l-.450 2h3.500c1 0 1.600.900 1.300 1.800l-1.500 4.500c-.200.700-.800 1.100-1.500 1.100H9.700z'),
  good: S('M6.900 12.500l3.500 3.500 6.900-7.500', 2.8),
  book: F('M5.600 7.300c2.100-.800 4.100-.600 5.700.600v9.300c-1.600-1.100-3.600-1.300-5.700-.600zM18.400 7.300c-2.100-.800-4.100-.600-5.700.600v9.300c1.600-1.100 3.600-1.300 5.700-.600z'),
  forced: S('M6.500 12h10.500M12.900 7.700l4.300 4.300-4.300 4.300'),
  inaccuracy: ask(9, .85) + bang(16), mistake: ask(12, 1.1), miss: S('M8 8l8 8M16 8l-8 8', 3), blunder: ask(8.2, .8) + ask(15.9, .8),
};
export function badge(type, title = CLASSES[type].label) {
  const n = document.createElement('span'); n.className = 'badge ' + type; n.title = title;
  n.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="${CLASSES[type].color}"/><path d="M0 12a12 12 0 0 0 24 0a12 11 0 0 1-24 0z" fill="#000" opacity=".2"/><g color="#000" opacity=".28" transform="translate(0 .9)">${GLYPH[type]}</g><g color="#fff">${GLYPH[type]}</g></svg>`;
  return n;
}
/** Tugmalar uchun chiziqli ikonkalar. */
const UI = {
  plus: 'M12 5v14M5 12h14', board: 'M4 4h16v16H4zM4 12h16M12 4v16', file: 'M6 3h8l4 4v14H6zM14 3v4h4', save: 'M7 4h10v16l-5-4-5 4z',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1', gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5', chart: 'M4 19V5M4 19h16M8 15l4-5 3 3 5-7', back: 'M15 5l-7 7 7 7', search: 'M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14zM16 16l4 4',
};
export const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${UI[name]}"/></svg>`;
