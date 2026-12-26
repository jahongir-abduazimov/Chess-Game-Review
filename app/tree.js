// Partiya daraxti: asosiy yo'l (children[0]) va variantlar.
import { Chess } from './vendor/chess.js';
import { terminalScore } from './review.js';

export const START = new Chess().fen();
const link = (parent, move) => ({ parent, move, fen: move.after, ply: parent.ply + 1, children: [] });

export const newTree = (fen = START) => ({ parent: null, move: null, fen, ply: 0, children: [] });
export function addMove(parent, input) {
  const move = new Chess(parent.fen).move(input);
  const same = parent.children.find(c => c.move.san === move.san);
  if (same) return same;
  const n = link(parent, move); parent.children.push(n); return n;
}
export const path = n => { const out = []; for (; n.parent; n = n.parent) out.unshift(n); return out; };
export const root = n => { while (n.parent) n = n.parent; return n; };
export const mainline = r => { const out = []; for (let n = r.children[0]; n; n = n.children[0]) out.push(n); return out; };
export const isMain = n => { for (; n.parent; n = n.parent) if (n.parent.children[0] !== n) return false; return true; };
export const uciOf = m => m.from + m.to + (m.promotion ?? '');

/** Tugagan pozitsiya bahosi yoki null. Takrorlanish yo'ldagi bir xil pozitsiyalarni sanab topiladi. */
export function terminal(n) {
  if (n.terminal === undefined) {
    const key = x => x.fen.split(' ').slice(0, 4).join(' '), k = key(n); let seen = 0;
    for (let p = n; p; p = p.parent) if (key(p) === k) seen++;
    n.terminal = terminalScore(new Chess(n.fen)) ?? (seen >= 3 ? { cp: 0 } : null);
  }
  return n.terminal;
}
export function promote(n) {
  for (; n.parent; n = n.parent) { const s = n.parent.children; s.splice(s.indexOf(n), 1); s.unshift(n); }
}
export function remove(n) { const s = n.parent.children; s.splice(s.indexOf(n), 1); return n.parent; }

const number = (fen, force) => { const f = fen.split(' '); return f[1] === 'w' ? f[5] + '. ' : force ? f[5] + '... ' : ''; };
export function toPgn(r, meta = {}) {
  const walk = (n, force) => {
    const [main, ...vars] = n.children; if (!main) return '';
    const write = (c, f) => number(n.fen, f) + c.move.san;
    const side = vars.map(v => ` (${write(v, true)}${tail(v)})`).join('');
    return write(main, force) + side + tail(main, !!side);
  };
  const tail = (n, force) => { const s = walk(n, force); return s && ' ' + s; };
  const tags = { White: meta.names?.w ?? '?', Black: meta.names?.b ?? '?', Result: meta.result || '*' };
  if (r.fen !== START) Object.assign(tags, { SetUp: '1', FEN: r.fen });
  return Object.entries(tags).map(([k, v]) => `[${k} "${String(v).replace(/["\\]/g, '')}"]`).join('\n') + '\n\n' + (walk(r, true) + ' ' + tags.Result).trim();
}
export const pack = n => n.children.map(c => [c.move.san, pack(c)]);
export function unpack(parent, list) { for (const [san, kids] of list) unpack(addMove(parent, san), kids); return parent; }
