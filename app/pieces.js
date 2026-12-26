// Shu loyiha uchun chizilgan donalar (100x100 katak). Har bir qism: [yo'l, teshikli?]
const O = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 1 ${2 * r} 0a${r} ${r} 0 1 1 ${-2 * r} 0Z`;
const base = (dx = 0) => `M${21 + dx} 89C${21 + dx} 80 ${23 + dx} 76 ${31 + dx} 76H${69 + dx}C${77 + dx} 76 ${79 + dx} 80 ${79 + dx} 89Z`;
const SHAPES = {
  p: [['M50 50C42 50 37 57 37 67C26 70 21 78 21 89H79C79 78 74 70 63 67C63 57 58 50 50 50Z'], [O(50, 32, 11.5)]],
  r: [['M33 43L29 76H71L67 43Z'], ['M26 25L34 23L38 32H42L44 21.5Q50 20.5 56 21.5L58 32H62L66 23L74 25L72 38Q71 43 66 43H34Q29 43 28 38Z'], [base()]],
  n: [['M32 76C31 65 40 60 46 55C50 51 50 46 48 42C44 48 38 52 32 52L27 57L18 54Q15 51 17 48L27 35C29 28 32 24 37 21L39.5 12L46 19C66 18 79 33 80 53C80 62 78 70 76 76Z'], [base(4)]],
  b: [['M37 63Q29 56 29 46C29 35 35 28 43 25C39 18 43 11.5 49 11.5C54 11.5 56.5 15 54 19C48.5 27 46 35 46 46H52.5C52.5 38 54.5 32 58.5 27C66 31 71 37 71 46Q71 56 63 63Z'], ['M10 76H32Q35 76 37 73T42 70.500H58Q61 70.500 63 73T68 76H90L87.500 89H61Q58 89 55 84.500Q50 78 45 84.500Q42 89 39 89H12.500Z']],
  q: [['M29 76L18 36L34 53L37 25H41L50 51L59 25H63L66 53L82 36L71 76Z' + O(18, 35, 6.3) + O(39, 24, 6.5) + O(61, 24, 6.5) + O(82, 35, 6.3)], [base()]],
  k: [['M30 76C28 67 12.500 61 12.500 46C12.500 35 21 29 30 29C39 29 45 34 50 41C55 34 61 29 70 29C79 29 87.500 35 87.500 46C87.500 61 72 67 70 76Z'
    + 'M25.500 48.500L36.500 58.500A4 4 0 0 0 42 52.500L31 42.500A4 4 0 0 0 25.500 48.500ZM74.500 48.500L63.500 58.500A4 4 0 0 1 58 52.500L69 42.500A4 4 0 0 1 74.500 48.500Z', true],
    ['M50 11.500C45.500 11.500 43 14.500 43.500 18.500C44.500 23 47 28 50 32C53 28 55.500 23 56.500 18.500C57 14.500 54.500 11.500 50 11.500Z'], [base()]],
};
// [yorug' qirra, yuqori, past, soya, kontur]
const TONES = { w: ['#ffffff', '#fffefb', '#efe9df', '#cfc6b8', '#2a231d'], b: ['#8f8780', '#6a635d', '#4b4540', '#36312d', '#15110e'] };

function draw(c, p) {
  const [light, top, low, shade, ink] = TONES[c], body = [];
  const defs = [`<linearGradient id="g" gradientUnits="userSpaceOnUse" x1="0" y1="15" x2="0" y2="90"><stop stop-color="${top}"/><stop offset="1" stop-color="${low}"/></linearGradient>`];
  SHAPES[p].forEach(([d, holes], i) => {
    const rule = holes ? 'evenodd' : 'nonzero';
    defs.push(`<clipPath id="c${i}"><path d="${d}" clip-rule="${rule}"/></clipPath><mask id="m${i}" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100"><path d="M0 0H100V100H0Z" fill="#fff"/><path d="${d}" transform="translate(4 3)"/></mask>`);
    body.push(`<path d="${d}" stroke="${ink}" stroke-width="4.4" stroke-linejoin="round" fill="none"/><g clip-path="url(#c${i})"><path d="M0 0H100V100H0Z" fill="${shade}"/><path d="${d}" transform="translate(-6 -2.500)" fill="url(#g)"/><path d="M0 0H100V100H0Z" fill="${light}" mask="url(#m${i})"/></g>`);
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="200" height="200"><defs>${defs.join('')}</defs><ellipse cx="${p === 'n' ? 54 : 50}" cy="90.500" rx="${p === 'b' ? 42 : 33}" ry="3.600" fill="#3a2413" opacity=".28"/>${body.join('')}</svg>`;
}
const src = {};
for (const c of 'wb') for (const p of 'kqrbnp') src[c + p] = 'data:image/svg+xml,' + encodeURIComponent(draw(c, p));

/** app/custom ichida wk.png, bq.svg kabi fayllar bo'lsa, o'shalar ishlatiladi. */
export function customPieces(files) {
  for (const f of files) { const m = f.match(/^([wb][kqrbnp])\.(png|svg|webp)$/i); if (m) src[m[1].toLowerCase()] = 'custom/' + encodeURIComponent(f); }
}
export const pieceImg = id => `<img src="${src[id]}" alt="" draggable="false">`;
