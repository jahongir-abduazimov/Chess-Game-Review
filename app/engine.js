// Bir nechta Stockfish'ni parallel ishlatib, partiyaning barcha pozitsiyalarini baholaydi.
import { Chess } from './vendor/chess.js';
import { terminalScore, winProb } from './review.js';

function parseInfo(text) {
  const m = !/ (lower|upper)bound /.test(text) && text.match(/^info depth (\d+) .*?multipv (\d+) score (cp|mate) (-?\d+).* pv (.+)$/);
  return m ? { depth: +m[1], n: +m[2], line: { score: { [m[3]]: +m[4] }, pv: m[5].trim().split(/\s+/) } } : null;
}

class Engine {
  constructor() {
    this.worker = new Worker('vendor/stockfish-19-lite-single.js');
    this.ready = new Promise((resolve, reject) => {
      this.worker.onerror = e => reject(new Error('Stockfish yuklanmadi: ' + (e.message || '')));
      this.worker.onmessage = ({ data }) => { if (data === 'uciok') resolve(); };
      this.worker.postMessage('uci');
    }).then(() => {
      this.worker.postMessage('setoption name MultiPV value 2');
      this.worker.postMessage('setoption name Hash value 32');
    });
  }
  async analyse(startFen, uciMoves, depth) {
    await this.ready;
    return new Promise((resolve, reject) => {
      const lines = [];
      this.worker.onerror = e => reject(new Error('Stockfish xatosi: ' + (e.message || '')));
      this.worker.onmessage = ({ data }) => {
        if (typeof data !== 'string') return;
        if (data.startsWith('bestmove')) return resolve({ lines: lines.filter(Boolean) });
        const i = parseInfo(data);
        if (i) lines[i.n - 1] = i.line;
      };
      this.worker.postMessage(`position fen ${startFen}${uciMoves.length ? ' moves ' + uciMoves.join(' ') : ''}`);
      this.worker.postMessage('go depth ' + depth);
    });
  }
  stop() { this.worker.terminate(); }
}

export async function analyseGame(startFen, history, { depth = 16, onProgress = () => {}, signal } = {}) {
  const chess = new Chess(startFen);
  const uci = history.map(m => m.from + m.to + (m.promotion ?? ''));
  const evals = new Array(history.length + 1);
  const jobs = [];
  for (let i = 0; i <= history.length; i++) {
    // O'yin aslida davom etgan bo'lsa (masalan, 3 marta takrorlashdan keyin), dvigateldan so'raymiz.
    const end = i === history.length || !chess.moves().length ? terminalScore(chess) : null;
    if (end) evals[i] = { lines: [{ score: end, pv: [] }] };
    else jobs.push(i);
    if (i < history.length) chess.move(history[i].san);
  }
  let total = jobs.length;
  const size = Math.min(6, Math.max(1, Math.floor((navigator.hardwareConcurrency || 2) / 2)), total);
  const engines = Array.from({ length: size }, () => new Engine());
  const stopAll = () => engines.forEach(e => e.stop());
  let done = 0;
  try {
    await Promise.race([
      (async () => {
        const run = (list, d) => Promise.all(engines.map(async e => {
          while (list.length) { const i = list.shift(); evals[i] = await e.analyse(startFen, uci.slice(0, i), d); onProgress(++done, total); }
        }));
        await run(jobs, depth);
        // Yuzaki hisob chiroyli qurbonlikni xato deb o'ylashi mumkin: shubhali yurishlarni chuqurroq qayta tekshiramiz.
        const again = new Set();
        uci.forEach((u, i) => {
          const loss = winProb(evals[i].lines[0].score) - 1 + winProb(evals[i + 1].lines[0].score);
          if (evals[i].lines[0].pv[0] !== u && loss >= .08) for (const k of [i, i + 1]) if (evals[k].lines[0].pv.length) again.add(k);
        });
        total += again.size;
        await run([...again], depth + 5);
      })(),
      new Promise((_, reject) => signal?.addEventListener('abort', () => reject(new DOMException('Bekor qilindi', 'AbortError')))),
    ]);
  } finally { stopAll(); }
  return evals;
}

/** Analysis bo'limi uchun: joriy pozitsiyani uzluksiz baholab, natijani yangilab turadi. */
export class LiveEngine {
  constructor(onUpdate, onError) { this.onUpdate = onUpdate; this.onError = onError; this.token = 0; }
  spawn() {
    this.worker = new Worker('vendor/stockfish-19-lite-single.js');
    this.worker.onerror = e => this.onError(e.message || 'Stockfish yuklanmadi');
    this.worker.onmessage = ({ data }) => typeof data === 'string' && this.message(data);
    this.worker.postMessage('uci'); this.worker.postMessage('setoption name Hash value 64');
  }
  message(data) {
    if (data.startsWith('bestmove')) { this.busy = false; const w = this.idle; this.idle = null; if (w) w(); else this.flush(true); return; }
    if (this.idle || !this.job) return;
    const i = parseInfo(data); if (!i) return;
    if (i.n === 1 && this.depth !== i.depth) { this.depth = i.depth; this.fresh = []; }
    (this.fresh ??= [])[i.n - 1] = i.line;
    // Faqat to'liq tugagan chuqurlikni ko'rsatamiz.
    if (this.fresh.filter(Boolean).length >= this.job.expected) { this.result = { lines: [...this.fresh], depth: i.depth }; this.flush(); }
  }
  flush(final) {
    if (!this.result || !this.job) return;
    const now = performance.now();
    if (!final && now - (this.last ?? 0) < 120) { this.timer ??= setTimeout(() => { this.timer = null; this.flush(true); }, 130); return; }
    this.last = now; this.onUpdate(this.job.node, this.result);
  }
  async go(node, { startFen, moves, depth, multipv, legal }) {
    const token = ++this.token;
    await this.halt();
    if (token !== this.token) return;
    if (!this.worker) this.spawn();
    this.job = { node, expected: Math.min(multipv, legal) }; this.result = null; this.fresh = []; this.depth = 0; this.busy = true;
    this.worker.postMessage('setoption name MultiPV value ' + multipv);
    this.worker.postMessage(`position fen ${startFen}${moves.length ? ' moves ' + moves.join(' ') : ''}`);
    this.worker.postMessage('go depth ' + depth);
  }
  /** Avval "stop", javob kelmasa worker qayta ishga tushiriladi. */
  halt() {
    this.job = null; this.result = null; clearTimeout(this.timer); this.timer = null;
    if (!this.busy) return Promise.resolve();
    if (this.halting) return this.halting;
    return this.halting = new Promise(resolve => {
      const done = () => { clearTimeout(t); this.idle = null; this.busy = false; this.halting = null; resolve(); };
      const t = setTimeout(() => { this.restarts = (this.restarts ?? 0) + 1; this.worker.terminate(); this.worker = null; done(); }, 250);
      this.idle = done; this.worker.postMessage('stop');
    });
  }
  stop() { this.token++; return this.halt(); }
}
