// Yurishlarni baholash mantiqi. Brauzer ham, Node ham ishlata oladi.
import { Chess } from './vendor/chess.js';

export const CLASSES = {
  brilliant:  { label: 'Brilliant', color: '#1fb8a0', uz: "ajoyib qurbonlik" },
  great:      { label: 'Great', color: '#5c8fbd', uz: "yagona kuchli yurish" },
  best:       { label: 'Best', color: '#79ab41', uz: "eng yaxshi yurish" },
  excellent:  { label: 'Excellent', color: '#79ab41', uz: "a'lo yurish" },
  good:       { label: 'Good', color: '#83a86a', uz: "yaxshi yurish" },
  book:       { label: 'Book', color: '#b98f66', uz: "debyut nazariyasidan" },
  forced:     { label: 'Forced', color: '#8b8781', uz: "majburiy yurish" },
  inaccuracy: { label: 'Inaccuracy', color: '#e9b52a', uz: "noaniq yurish" },
  mistake:    { label: 'Mistake', color: '#ee8f3c', uz: "xato" },
  miss:       { label: 'Miss', color: '#ee6a5c', uz: "boy berilgan imkoniyat" },
  blunder:    { label: 'Blunder', color: '#e23b2e', uz: "qo'pol xato" },
};

const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/** Baho (yurayotgan tomon nuqtai nazaridan) -> yutish ehtimoli 0..1 (Lichess formulasi). */
export function winProb(s) {
  if (s.mate !== undefined) return s.mate > 0 ? 1 : 0;
  return 1 / (1 + Math.exp(-0.00368208 * clamp(s.cp, -2000, 2000)));
}
export const flip = s => s.mate !== undefined ? { mate: -s.mate } : { cp: -s.cp };

/** Tugagan pozitsiya bahosi; tugamagan bo'lsa null. chess tarixni bilishi kerak (takrorlash uchun). */
export function terminalScore(chess) {
  if (chess.isCheckmate()) return { mate: -0 };
  if (chess.isDraw() || chess.isStalemate() || chess.isThreefoldRepetition()) return { cp: 0 };
  return null;
}

/** Bitta katakdagi almashinuvdan yurayotgan tomon oladigan sof material. */
function exchange(chess, square, captures) {
  captures ??= chess.moves({ verbose: true }).filter(m => m.captured && m.to === square);
  if (!captures.length) return 0;
  const m = captures.reduce((a, b) => VALUE[b.piece] < VALUE[a.piece] ? b : a);
  chess.move({ from: m.from, to: m.to, promotion: m.promotion });
  const net = VALUE[m.captured] - exchange(chess, square);
  chess.undo();
  return Math.max(0, net);
}

/** Yurishdan keyin raqib kamida 2 birlik material yutib olsa, bu qurbonlik. */
export function isSacrifice(move) {
  const chess = new Chess(move.after);
  const gained = (move.captured ? VALUE[move.captured] : 0) + (move.promotion ? VALUE[move.promotion] - 1 : 0);
  const bySquare = {};
  for (const m of chess.moves({ verbose: true }))
    if (m.captured && m.captured !== 'p') (bySquare[m.to] ??= []).push(m);
  let lost = 0;
  for (const [sq, caps] of Object.entries(bySquare)) lost = Math.max(lost, exchange(chess, sq, caps));
  return lost - gained >= 2;
}

/** Yurishning o'zi oddiy ravishda material yutadimi (himoyasiz donani olish). */
function simpleWin(move) {
  if (!move.captured) return false;
  return VALUE[move.captured] - exchange(new Chess(move.after), move.to) >= 2;
}

function classify({ move, prev, loss, prevLoss, before, after, lines, legal, isBest, afterScore }) {
  if (legal === 1) return 'forced';
  if (move.san.endsWith('#')) return 'best';
  const second = lines[1] ? winProb(lines[1].score) : null;
  const alternative = isBest ? second : before;

  if (loss <= 0.02 && after >= 0.5 && alternative !== null && alternative < 0.95 && isSacrifice(move)) return 'brilliant';
  if (isBest) {
    const recapture = prev?.captured && move.captured && prev.to === move.to;
    if (second !== null && before - second >= 0.15 && before >= 0.4 && !recapture && !simpleWin(move)) return 'great';
    return 'best';
  }
  const bestScore = lines[0].score;
  const lostQuickMate = bestScore.mate > 0 && bestScore.mate <= 3 && !(afterScore.mate > 0);
  const wastedGift = prevLoss >= 0.1 && loss >= 0.1 && before >= 0.6 && after >= 0.4;
  if (after >= 0.4 && (lostQuickMate || wastedGift)) return 'miss';

  if (loss <= 0.02) return 'excellent';
  if (loss <= 0.05) return 'good';
  if (loss <= 0.10) return 'inaccuracy';
  if (loss <= 0.20) return 'mistake';
  return 'blunder';
}

const moveAccuracy = loss => clamp(103.1668 * Math.exp(-0.04354 * loss * 100) - 3.1669 + 1, 0, 100);

/** Lichess usuli: keskin lahzalarga ko'proq vazn + garmonik o'rtacha. */
function gameAccuracy(whiteWin, moves, color) {
  const size = clamp(Math.floor(moves.length / 10), 2, 8);
  let sum = 0, weights = 0, inverse = 0, n = 0;
  moves.forEach((m, i) => {
    if (m.color !== color) return;
    const start = clamp(i + 2 - size, 0, Math.max(0, whiteWin.length - size));
    const win = whiteWin.slice(start, start + size).map(x => x * 100);
    const mean = win.reduce((a, b) => a + b, 0) / win.length;
    const w = clamp(Math.sqrt(win.reduce((a, b) => a + (b - mean) ** 2, 0) / win.length), 0.5, 12);
    sum += m.accuracy * w; weights += w; inverse += 1 / Math.max(m.accuracy, 1); n++;
  });
  return n ? (sum / weights + n / inverse) / 2 : null;
}

export const bookKey = fen => fen.split(' ').slice(0, 3).join(' ');

export function uciLineToSan(fen, uci, max = 8) {
  const chess = new Chess(fen), out = [];
  for (const u of uci.slice(0, max)) {
    try { out.push(chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san); } catch { break; }
  }
  return out;
}

/** Bitta yurish bahosi: undan oldingi va keyingi pozitsiya qatorlari asosida. */
export function rateMove(move, lines, nextLines, { prev, prevLoss = 0, book = false } = {}) {
  const isBest = lines[0].pv[0] === move.from + move.to + (move.promotion ?? '');
  const before = winProb(lines[0].score), after = 1 - winProb(nextLines[0].score);
  const loss = isBest ? 0 : Math.max(0, before - after);
  const type = book ? 'book' : classify({
    move, prev, loss, prevLoss, before, after, lines, legal: new Chess(move.before).moves().length, isBest,
    afterScore: flip(nextLines[0].score),
  });
  return { type, loss, isBest };
}

/**
 * history  - chess.history({verbose:true})
 * evals[i] - i-yurishdan oldingi pozitsiya: { lines: [{score, pv}] }, oxirgisi - yakuniy pozitsiya
 */
export function buildReview(history, evals, openings = {}) {
  let bookPly = 0, opening = null;
  history.slice(0, 40).forEach((m, i) => {
    const hit = openings[bookKey(m.after)];
    if (hit) { bookPly = i + 1; opening = { eco: hit[0], name: hit[1] }; }
  });

  const white = (i, score) => (history[i]?.color ?? (history.at(-1).color === 'w' ? 'b' : 'w')) === 'w' ? score : flip(score);
  const whiteScores = evals.map((e, i) => white(i, e.lines[0].score));
  const whiteWin = evals.map((e, i) => {
    const p = winProb(e.lines[0].score);
    return white(i, { cp: 1 }).cp > 0 ? p : 1 - p;
  });

  let prevLoss = 0;
  const moves = history.map((move, i) => {
    const r = rateMove(move, evals[i].lines, evals[i + 1].lines, { prev: history[i - 1], prevLoss, book: i < bookPly });
    prevLoss = r.loss;
    return { ply: i + 1, color: move.color, san: move.san, ...r, accuracy: moveAccuracy(r.loss) };
  });

  const count = c => Object.fromEntries(Object.keys(CLASSES).map(k => [k, moves.filter(m => m.color === c && m.type === k).length]));
  return {
    moves, opening, whiteScores, whiteWin,
    accuracy: { w: gameAccuracy(whiteWin, moves, 'w'), b: gameAccuracy(whiteWin, moves, 'b') },
    counts: { w: count('w'), b: count('b') },
  };
}
