import { Chess } from './vendor/chess.js';
import { CLASSES, buildReview, rateMove, winProb, flip, uciLineToSan, bookKey } from './review.js';
import { analyseGame, LiveEngine } from './engine.js';
import { Board } from './board.js';
import { customPieces, pieceImg } from './pieces.js';
import { play, moveSound, sound, loadSounds } from './sound.js';
import { badge, icon } from './icons.js';
import * as T from './tree.js';

const own = await fetch('custom.json').then(r => r.json()).catch(() => []);
customPieces(own); loadSounds(own);
const $ = id => document.getElementById(id);
const el = (tag, cls, ...kids) => { const n = document.createElement(tag); if (cls) n.className = cls; n.append(...kids.map(k => k ?? '')); return n; };
const button = (cls, text, onclick) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = onclick; return b; };
const KEY = new Set(['brilliant', 'great', 'inaccuracy', 'mistake', 'miss', 'blunder']);
const BEST = '#7fa650', LAST = '#f6e043';
const emptyMeta = () => ({ names: { w: 'Oq', b: 'Qora' }, elo: {}, avatar: {}, result: '' });

const s = { tab: 'review', cur: T.newTree(), meta: emptyMeta(), review: null, running: null, editing: false, timer: null };
let openings = {};
const openingsReady = fetch('vendor/openings.json').then(r => r.json()).then(o => { openings = o; }).catch(() => {});

// ---------- Baholar ----------
const turn = fen => fen.split(' ')[1];
const whiteScore = (fen, score) => turn(fen) === 'w' ? score : flip(score);
function evalOf(n) {
  if (n.eval) return n.eval;
  const t = T.terminal(n);
  return t ? n.eval = { lines: [{ score: t, pv: [] }], depth: 99, end: true } : null;
}
function fmt(score, n) {
  if (score.mate !== undefined) return score.mate ? (score.mate > 0 ? 'M' : '-M') + Math.abs(score.mate) : turn(n.fen) === 'w' ? '0-1' : '1-0';
  return (score.cp > 0 ? '+' : '') + (score.cp / 100).toFixed(1);
}
/** Review qilinmagan yurishga jonli dvigatel natijasidan belgi beradi. */
function rate(n) {
  if (!n.parent || n.fixed) return;
  const a = evalOf(n.parent), b = evalOf(n);
  if (n.ply <= 40 && openings[bookKey(n.fen)] && T.root(n).fen === T.START) {
    for (let p = n; p.parent; p = p.parent) if (!p.fixed) p.rating = { type: 'book', loss: 0, isBest: false };
  } else if (n.rating?.type !== 'book' && a && b && !a.end && Math.min(a.depth, b.depth) >= 10)
    n.rating = rateMove(n.move, a.lines, b.lines, { prev: n.parent.move, prevLoss: n.parent.rating?.loss });
}

let held = null;
function update(n, result) {
  if (n !== s.cur) return;
  if (board.drag) { held = () => update(n, result); return; } // dona qo'lda: ekranni band qilmaymiz
  const old = n.eval;
  if (!old || result.depth >= old.depth || (result.lines.length > old.lines.length && result.depth >= 14)) n.eval = result;
  const before = n.rating?.type; rate(n);
  if (before !== n.rating?.type) drawMoves();
  drawEvaluation(result.depth);
}
const live = new LiveEngine(update, msg => fail('Stockfish xatosi: ' + msg));

function think() {
  const n = s.cur, wanted = s.tab === 'analysis' ? $('engineOn').checked : s.review && !n.fixed;
  if (!wanted || s.editing || s.running || evalOf(n)?.end) return live.stop();
  const legal = new Chess(n.fen).moves().length, multipv = +$('multipv').value, depth = +$('liveDepth').value;
  if (n.eval && n.eval.depth >= depth && n.eval.lines.length >= Math.min(multipv, legal)) return live.stop();
  live.go(n, { startFen: T.root(n).fen, moves: T.path(n).map(p => T.uciOf(p.move)), depth, multipv, legal });
}

// ---------- Doska ----------
const board = new Board($('board'), {
  onMove(from, to, promotion) { const known = new Set(s.cur.children), n = T.addMove(s.cur, { from, to, promotion }); go(n, { changed: !known.has(n) }); },
  onIllegal() { if (new Chess(s.cur.fen).inCheck()) play('illegal'); },
  onEdit() { play('move'); },
  onRelease() { const f = held; held = null; f?.(); },
});

function go(n, { silent, changed } = {}) {
  if (!n || s.editing || s.running) return;
  const prev = s.cur; s.cur = n; rate(n);
  if (!silent && n !== prev) {
    if (n.parent === prev) {
      play(moveSound(n.move));
      if (T.terminal(n)?.cp === 0) setTimeout(play, 260, 'end');
    } else play('move');
  }
  if (changed) drawMoves();
  render(); think(); saveSoon();
}

function drawBoard() {
  const n = s.cur, r = n.rating, arrows = [];
  if (s.tab === 'analysis') { const pv = $('engineOn').checked && n.eval?.lines[0]?.pv[0]; if (pv) arrows.push({ uci: pv, color: BEST }); }
  else if (r && !r.isBest && r.type !== 'book') { const best = n.parent.eval?.lines[0].pv[0]; if (best) arrows.push({ uci: best, color: BEST }); }
  let check = null;
  if (n.move && /[+#]$/.test(n.move.san)) { const c = new Chess(n.fen); check = c.findPiece({ type: 'k', color: c.turn() })[0]; }
  const type = r?.type;
  board.movable = !s.running;
  board.set({ fen: n.fen, check, arrows, badge: type && badge(type),
    lastMove: n.move && { from: n.move.from, to: n.move.to, color: type ? CLASSES[type].color : LAST } });
}

const ORDER = 'qrbnp', VALUE = { q: 9, r: 5, b: 3, n: 3, p: 1 }, FULL = { q: 1, r: 2, b: 2, n: 2, p: 8 };
function drawPlayers() {
  const count = {}; for (const c of s.cur.fen.split(' ')[0]) if (/[a-z]/i.test(c)) count[c] = (count[c] ?? 0) + 1;
  const have = (c, p) => count[c === 'w' ? p.toUpperCase() : p] ?? 0;
  const material = c => [...ORDER].reduce((a, p) => a + have(c, p) * VALUE[p], 0);
  for (const [id, c] of [['top', board.flipped ? 'w' : 'b'], ['bottom', board.flipped ? 'b' : 'w']]) {
    const o = c === 'w' ? 'b' : 'w', m = s.meta, known = !['Oq', 'Qora'].includes(m.names[c]), avatar = el('div', 'avatar ' + c, m.avatar[c] || !known ? '' : m.names[c][0].toUpperCase());
    if (!known) avatar.innerHTML = pieceImg(c + 'p');
    if (m.avatar[c]) { const i = el('img'); i.src = m.avatar[c]; i.alt = ''; i.referrerPolicy = 'no-referrer'; avatar.append(i); }
    const name = el('div', 'name', m.names[c]); if (m.elo[c]) name.append(el('small', '', `(${m.elo[c]})`));
    const taken = el('div', 'taken');
    for (const p of [...ORDER].reverse()) { const k = Math.max(0, FULL[p] - have(o, p)); if (k) { const g = el('span'); g.innerHTML = pieceImg(o + p).repeat(k); taken.append(g); } }
    const diff = material(c) - material(o); if (diff > 0) taken.append(el('small', '', '+' + diff));
    let clock = null; for (let n = s.cur; n && !clock; n = n.parent) if (n.move?.color === c) clock = n.clock ?? '-';
    const right = el('div', 'right');
    if (s.review?.accuracy[c] != null && s.tab === 'review') { const a = el('span', 'accuracy', s.review.accuracy[c].toFixed(1)); a.title = 'Aniqlik'; right.append(a); }
    if (clock && clock !== '-') right.append(el('span', 'clock' + (turn(s.cur.fen) === c ? ' run' : ''), clock));
    $(id).replaceChildren(avatar, el('div', '', name, taken), right);
  }
}

function drawEvaluation(liveDepth) {
  const n = s.cur, e = evalOf(n), bar = $('evalbar'), [fill, text] = bar.children;
  bar.classList.toggle('flipped', board.flipped);
  if (e) {
    const w = whiteScore(n.fen, e.lines[0].score), p = turn(n.fen) === 'w' ? winProb(e.lines[0].score) : 1 - winProb(e.lines[0].score);
    const size = p === 0 || p === 1 ? p * 100 : Math.max(2, Math.min(98, p * 100));
    fill.style.height = size + '%'; fill.style.setProperty('--p', size + '%');
    text.textContent = fmt(w, n).replace(/^[+-]/, '');
    text.className = (p >= .5) !== board.flipped ? 'low' : 'high'; if (p < .5) text.classList.add('dark'); text.style.color = p >= .5 ? '#333' : '#eee';
  }
  if (s.tab === 'analysis') drawLines(liveDepth); else drawComment();
  drawBoard();
}

// ---------- Analysis: dvigatel qatorlari ----------
function drawLines(liveDepth) {
  const n = s.cur, e = evalOf(n), box = $('lines'), on = $('engineOn').checked;
  $('engineInfo').textContent = !on ? "o'chiq" : e?.end ? '' : `chuqurlik ${liveDepth ?? e?.depth ?? 0}`;
  if (!on) return box.replaceChildren();
  if (e?.end) return box.replaceChildren(el('p', 'muted', e.lines[0].score.cp === 0 ? 'Durang.' : 'Mot.'));
  const want = Math.min(+$('multipv').value, new Chess(n.fen).moves().length), rows = [];
  for (let i = 0; i < want; i++) {
    const l = e?.lines[i], row = el('div', 'line');
    if (l) {
      const w = whiteScore(n.fen, l.score); row.append(el('b', (w.mate ?? w.cp) < 0 ? 'black' : '', fmt(w, n)));
      let [, side, , , , no] = n.fen.split(' '); const moves = el('span', 'pv');
      uciLineToSan(n.fen, l.pv, 14).forEach((san, k) => {
        moves.append(button('', (side === 'w' ? no + '. ' : k ? '' : no + '… ') + san, () => {
          let at = n; for (const u of l.pv.slice(0, k + 1)) at = T.addMove(at, { from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
          go(at, { changed: true });
        }));
        if (side === 'b') no++; side = side === 'w' ? 'b' : 'w';
      });
      row.append(moves);
    }
    rows.push(row);
  }
  box.replaceChildren(...rows);
}

// ---------- Review: izoh, grafik, jadval ----------
function drawComment() {
  if (!s.review) return;
  const n = s.cur, box = $('comment'), r = n.rating, e = evalOf(n), out = [];
  const line = (label, text) => el('p', '', label + ' ', el('b', '', text));
  if (n.move) {
    const c = r && CLASSES[r.type], title = el('div', 'title', r ? badge(r.type) : '', el('span', '', r ? `${n.move.san} ${c.uz}` : `${n.move.san} hisoblanmoqda…`));
    if (e) title.append(el('em', '', fmt(whiteScore(n.fen, e.lines[0].score), n)));
    out.push(title);
    const best = n.parent.eval?.lines[0], san = best ? uciLineToSan(n.parent.fen, best.pv) : [];
    if (r && !r.isBest && r.type !== 'book' && san.length) {
      out.push(line('Eng yaxshisi:', san[0])); if (san[1]) out.push(line('Davomi:', san.slice(1).join(' ')));
      if (r.loss >= .02) out.push(line("Yutish ehtimolidan yo'qotildi:", Math.round(r.loss * 100) + '%'));
    } else if (r?.isBest && san[1]) out.push(line('Kutilgan davomi:', san.slice(1).join(' ')));
  }
  box.replaceChildren(...out);
}
function drawGraph() {
  const { whiteWin: w, moves } = s.review, n = w.length - 1, x = i => i / n * 400, y = p => 78 - p * 76;
  const pts = w.map((p, i) => `${x(i).toFixed(1)},${y(p).toFixed(1)}`).join(' ');
  $('graph').innerHTML = `<polygon points="0,80 ${pts} 400,80" fill="#f2f1ea"/><line x1="0" x2="400" y1="40" y2="40" stroke="#8d8a84" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/>`
    + moves.filter(m => KEY.has(m.type) && m.type !== 'inaccuracy').map(m => `<line x1="${x(m.ply)}" x2="${x(m.ply)}" y1="${y(w[m.ply])}" y2="${y(w[m.ply])}" stroke="${CLASSES[m.type].color}" stroke-width="8" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`).join('')
    + '<g id="cursor"><line y1="0" y2="80" x1="0" x2="0" stroke="#7fa650" stroke-width="2" vector-effect="non-scaling-stroke"/></g>';
}
function drawSummary() {
  const r = s.review, card = c => el('div', 'card ' + c, el('span', '', s.meta.names[c]), el('b', '', r.accuracy[c]?.toFixed(1) ?? '–'), el('small', '', 'aniqlik'));
  $('cards').replaceChildren(card('w'), card('b'));
  $('summary').replaceChildren(...Object.keys(CLASSES).map(k => {
    const cell = c => { const n = r.counts[c][k]; if (!n) return el('td', 'zero', 0); const b = button('', n, () => go(T.mainline(T.root(s.cur)).find(x => x.move.color === c && x.rating.type === k))); b.title = "Birinchisiga o'tish"; return el('td', '', b); };
    return el('tr', '', cell('w'), el('td', 'cls', badge(k), CLASSES[k].label), cell('b'));
  }));
}

// ---------- Yurishlar ro'yxati ----------
const nodes = new Map();
let nextId = 0;
function moveButton(n) {
  const id = n.id ??= ++nextId; nodes.set(id, n);
  const b = button('mv', '', () => go(n)); b.dataset.id = id;
  if (n.rating) b.append(badge(n.rating.type));
  b.append(n.move.san); return b;
}
const moveNo = n => n.move.before.split(' ')[5];
/** head - variantning birinchi yurishi; uning "aka-ukalari" tashqarida chiziladi. */
function inline(head, box) {
  let force = true;
  for (let n = head; n; n = n.children[0]) {
    if (n.move.color === 'w' || force) box.append(el('span', 'no', moveNo(n) + (n.move.color === 'w' ? '.' : '…')));
    box.append(moveButton(n)); force = false;
    if (n !== head) for (const v of n.parent.children.slice(1)) { const sub = el('span', 'sub', '('); inline(v, sub); sub.append(')'); box.append(sub); force = true; }
  }
}
function drawMoves() {
  nodes.clear();
  const list = $('moves'), out = []; let row = null;
  for (const n of T.mainline(T.root(s.cur))) {
    const white = n.move.color === 'w';
    if (white || !row) { row = el('div', 'mrow', el('span', 'no', moveNo(n) + '.')); if (!white) row.append(el('span', 'gap', '…')); out.push(row); }
    row.append(moveButton(n));
    const vars = n.parent.children.slice(1);
    if (vars.length) { const box = el('div', 'vars'); for (const v of vars) { const d = el('div'); inline(v, d); box.append(d); } out.push(box); row = null; }
    if (!white) row = null;
  }
  const res = s.meta.result; if (res && out.length) out.push(el('div', 'result', res));
  if (!out.length) out.push(el('p', 'muted', "Doskada yuring yoki PGN yuklang, yurishlar shu yerda ko'rinadi."));
  list.replaceChildren(...out); markCurrent();
}
function markCurrent() {
  const list = $('moves'); list.querySelector('.on')?.classList.remove('on');
  const on = s.cur.id && list.querySelector(`[data-id="${s.cur.id}"]`);
  if (on) { on.classList.add('on'); const a = on.getBoundingClientRect(), b = list.getBoundingClientRect(); if (a.top < b.top + 4 || a.bottom > b.bottom - 4) list.scrollTop += a.top - b.top - b.height / 2; }
  else if (!s.cur.parent) list.scrollTop = 0;
}

function render() {
  const { cur, tab } = s, rev = !!s.review;
  document.querySelectorAll('[data-tab]').forEach(b => b.ariaSelected = b.dataset.tab === tab);
  const show = (id, v) => { $(id).hidden = !v; };
  const an = tab === 'analysis' && !s.editing, rv = tab === 'review' && rev && !s.running;
  show('import', tab === 'review' && !rev && !s.running); show('progress', !!s.running); show('editor', s.editing);
  show('engine', an); show('graphBox', rv); show('comment', rv && !!cur.parent); show('opening', an || rv); show('moves', an || (rv && !!cur.parent));
  show('branch', (an || rv) && !T.isMain(cur)); show('summaryBox', rv && !cur.parent); show('tools', an);
  show('reviewBoard', !!T.root(cur).children.length);
  $('space').textContent = tab === 'review' ? 'Muhim lahza' : 'Eng yaxshisi'; $('space').disabled = tab === 'review' && !rev;
  const off = { first: !cur.parent, prev: !cur.parent, next: !cur.children[0], last: !cur.children[0], play: !T.root(cur).children[0] };
  for (const k in off) document.querySelector(`[data-go=${k}]`).disabled = off[k] || s.editing || !!s.running;
  let name = ''; for (let n = cur; n && !name; n = n.parent) { const o = openings[bookKey(n.fen)]; if (o) name = o.join(' '); }
  $('opening').textContent = name || (rv && s.review.opening ? `${s.review.opening.eco} ${s.review.opening.name}` : '');
  drawPlayers(); drawEvaluation(); markCurrent();
  if (rv) { let n = cur; while (!T.isMain(n)) n = n.parent; $('cursor').style.transform = `translateX(${n.ply / s.review.moves.length * 400}px)`; }
}

// ---------- Boshqaruv ----------
const cur = () => s.cur;
const actions = {
  first: () => go(T.root(cur())), prev: () => go(cur().parent), next: () => go(cur().children[0]),
  last: () => { let n = cur(); while (n.children[0]) n = n.children[0]; go(n); },
  space() {
    if (s.tab === 'review') { if (!s.review) return; let n = cur(); while (!T.isMain(n)) n = n.parent; do n = n.children[0]; while (n && !KEY.has(n.rating?.type)); if (n) go(n); else toast("Boshqa muhim lahza yo'q"); return; }
    const u = cur().eval?.lines[0]?.pv[0]; if (u) { const n = T.addMove(cur(), { from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); go(n, { changed: true }); }
  },
  flip() { board.flip(); render(); },
  play() { s.timer ? stopPlay() : startPlay(); },
};
function startPlay() {
  if (!cur().children[0]) go(T.root(cur())); if (!cur().children[0]) return;
  $('play').classList.add('active');
  s.timer = setInterval(() => cur().children[0] && !s.running && !s.editing ? go(cur().children[0]) : stopPlay(), 1000);
  go(cur().children[0]);
}
function stopPlay() { clearInterval(s.timer); s.timer = null; $('play').classList.remove('active'); }
document.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { if (b.dataset.go !== 'play' && b.dataset.go !== 'flip') stopPlay(); actions[b.dataset.go](); });
$('board').addEventListener('pointerdown', stopPlay);
addEventListener('keydown', e => {
  if (e.target.closest?.('input:not([type=checkbox]),textarea,select') || e.ctrlKey || e.altKey || e.metaKey) return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (k === 'm') return $('sound').click();
  const a = { ArrowLeft: 'prev', ArrowRight: 'next', Home: 'first', End: 'last', ArrowUp: 'first', ArrowDown: 'last', ' ': 'space', f: 'flip', p: 'play' }[k];
  if (!a || (k === ' ' && e.target.closest?.('button:not(.mv)'))) return;
  e.preventDefault(); if (a !== 'play' && a !== 'flip') stopPlay(); actions[a]();
});
$('graph').onclick = e => { const b = $('graph').getBoundingClientRect(), all = [T.root(cur()), ...T.mainline(T.root(cur()))]; go(all[Math.round((e.clientX - b.left) / b.width * s.review.moves.length)]); };
document.querySelectorAll('[data-icon]').forEach(b => b.insertAdjacentHTML('afterbegin', icon(b.dataset.icon)));
$('gear').onclick = () => { const o = $('engineSet').hidden; $('engineSet').hidden = !o; $('gear').ariaExpanded = o; };
$('startReview').onclick = () => actions.next();
const drawSound = () => $('sound').classList.toggle('active', sound.on);
$('sound').onclick = () => { sound.toggle(); drawSound(); toast(sound.on ? 'Ovoz yoqildi' : "Ovoz o'chirildi"); play('move'); };
document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => setTab(b.dataset.tab));
function setTab(tab) { if (s.running) return; if (s.editing) endEdit(); s.tab = tab; fail(''); render(); think(); saveSoon(); }
for (const id of ['engineOn', 'multipv', 'liveDepth']) $(id).onchange = () => { render(); think(); };
$('promote').onclick = () => { if (s.review) return toast("Baholangan partiyada asosiy yo'l o'zgarmaydi"); T.promote(cur()); drawMoves(); render(); };
$('remove').onclick = () => { let n = cur(); while (n.parent.children[0] === n) n = n.parent; const p = T.remove(n); drawMoves(); go(p); };

let toastTimer;
function toast(t) { $('toast').textContent = t; $('toast').classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('show'), 2200); }
const fail = msg => { $('error').textContent = msg; };

// ---------- Partiya va pozitsiya yuklash ----------
function open(tree, meta = emptyMeta(), flipped = false) {
  stopPlay(); live.stop(); fail('');
  s.review = null; s.reviewData = null; s.cur = tree; s.meta = { ...emptyMeta(), ...meta }; board.flip(flipped);
  drawMoves(); render(); think(); saveSoon();
}
function fromPgn(pgn, viewer) {
  const g = new Chess(); g.loadPgn(pgn.trim());
  const history = g.history({ verbose: true });
  if (!history.length) throw new Error('yurish topilmadi');
  const clocks = new Map(g.getComments().map(c => [c.fen, c.comment?.match(/%clk (\d+):(\d\d):(\d\d)/)]));
  const tree = T.newTree(history[0].before); let n = tree;
  for (const m of history) { n = T.addMove(n, m.san); const c = clocks.get(m.after); if (c) n.clock = (+c[1] ? c[1] + ':' : '') + (+c[1] ? c[2] : +c[2]) + ':' + c[3]; }
  const h = g.getHeaders(), known = v => v && !/^[?*]$/.test(v) ? v : '';
  return { tree, flipped: !!viewer && h.Black?.toLowerCase() === viewer.toLowerCase(),
    meta: { names: { w: known(h.White) || 'Oq', b: known(h.Black) || 'Qora' }, elo: { w: known(h.WhiteElo), b: known(h.BlackElo) }, avatar: {}, result: known(h.Result) } };
}
function fromFen(text) {
  const p = text.trim().split(/\s+/), fen = [p[0], p[1] ?? 'w', p[2] ?? '-', p[3] ?? '-', p[4] ?? 0, p[5] ?? 1].join(' ');
  const c = new Chess(fen), other = c.turn() === 'w' ? 'b' : 'w';
  if (c.isAttacked(c.findPiece({ type: 'k', color: other })[0], c.turn())) throw new Error("yurish navbati bo'lmagan shoh shoh ostida");
  return T.newTree(c.fen());
}
function load(text) {
  try {
    if (/^\s*([pnbrqk1-8]+\/){7}[pnbrqk1-8]+(\s|$)/i.test(text)) open(fromFen(text));
    else { const g = fromPgn(text, localStorage.user); open(g.tree, g.meta, g.flipped); }
    return true;
  } catch (e) { fail("O'qilmadi: " + e.message); return false; }
}
$('loadForm').onsubmit = e => { e.preventDefault(); if (load($('load').value)) $('load').value = ''; };
$('file').onclick = () => $('fileInput').click();
$('fileInput').onchange = async e => { const f = e.target.files[0]; if (f) load(await f.text()); e.target.value = ''; };
$('new').onclick = () => open(T.newTree());
const copy = async (text, what) => { try { await navigator.clipboard.writeText(text); toast(what + ' nusxalandi'); } catch { fail('Nusxalab bo\'lmadi: ' + text); } };
$('copyPgn').onclick = () => copy(T.toPgn(T.root(cur()), s.meta), 'PGN');
$('copyFen').onclick = () => copy(cur().fen, 'FEN');

// ---------- Saqlangan tahlillar ----------
const savedList = () => { try { return JSON.parse(localStorage.saved ?? '[]'); } catch { return []; } };
$('save').onclick = () => {
  const r = T.root(cur()); if (!r.children.length && r.fen === T.START) return toast("Saqlash uchun avval yuring yoki partiya yuklang");
  const { names } = s.meta, plain = names.w === 'Oq' && names.b === 'Qora';
  const item = { id: Date.now(), name: plain ? $('opening').textContent || 'Tahlil' : `${names.w} – ${names.b}`, fen: r.fen, tree: T.pack(r), meta: s.meta };
  try { localStorage.saved = JSON.stringify([item, ...savedList()]); toast('Saqlandi'); } catch { fail("Brauzer xotirasi to'lgan. Eski tahlillarni o'chiring."); }
  drawSaved();
};
function drawSaved() {
  const all = savedList();
  $('saved').replaceChildren(...(all.length ? [el('h2', '', 'Saqlangan tahlillar')] : []), ...all.map(x => el('div', 'saved',
    button('', x.name, () => open(T.unpack(T.newTree(x.fen), x.tree), x.meta)), el('small', '', new Date(x.id).toLocaleDateString('ru-RU')),
    button('x', "O'chirish", () => { localStorage.saved = JSON.stringify(savedList().filter(y => y.id !== x.id)); drawSaved(); }))));
}

// ---------- Pozitsiya tahriri ----------
$('palette').replaceChildren(...['w', 'b'].flatMap(c => [...'kqrbnp'].map(p => { const b = button('', '', () => pick(b, c + p)); b.innerHTML = pieceImg(c + p); b.dataset.p = c + p; b.ariaLabel = c + p; return b; })),
  (() => { const b = button('wide', 'Surish', () => pick(b, null)); b.dataset.p = ''; return b; })(), (() => { const b = button('wide', "O'chirg'ich", () => pick(b, 'x')); b.dataset.p = 'x'; return b; })());
function pick(b, tool) { board.tool = tool; for (const x of $('palette').children) x.classList.toggle('on', x === b); }
$('setup').onclick = () => { stopPlay(); live.stop(); fail(''); s.editing = true; $('turn').value = turn(cur().fen); render(); board.edit(true); pick($('palette').querySelector('[data-p=""]'), null); };
function endEdit() { s.editing = false; board.edit(false); board.fen = ''; fail(''); }
const editBoard = fen => { board.editing = false; board.set({ fen, instant: true }); board.editing = true; board.fen = ''; };
$('edClear').onclick = () => editBoard('8/8/8/8/8/8/8/8 w - - 0 1');
$('edStart').onclick = () => editBoard(T.START);
$('edCancel').onclick = () => { endEdit(); render(); think(); };
$('edDone').onclick = () => {
  const at = q => board.pieces.get(q)?.id;
  const ok = { K: ['e1', 'wk', 'h1', 'wr'], Q: ['e1', 'wk', 'a1', 'wr'], k: ['e8', 'bk', 'h8', 'br'], q: ['e8', 'bk', 'a8', 'br'] };
  const castling = [...document.querySelectorAll('.castle input:checked')].map(i => i.value).filter(v => { const [a, b, c, d] = ok[v]; return at(a) === b && at(c) === d; }).join('') || '-';
  try { const tree = fromFen(`${board.placement()} ${$('turn').value} ${castling} - 0 1`); endEdit(); open(tree, undefined, board.flipped); }
  catch (e) { play('illegal'); fail("Bunday pozitsiya bo'lishi mumkin emas: " + e.message); }
};

// ---------- Game Review ----------
function applyReview(tree, line, evals, depth) {
  s.review = buildReview(line.map(n => n.move), evals, tree.fen === T.START ? openings : {});
  s.reviewData = { depth, plies: line.length, evals: evals.map(e => ({ lines: e.lines.map(l => ({ score: l.score, pv: l.pv.slice(0, 10) })) })) };
  [tree, ...line].forEach((n, i) => { const end = !evals[i].lines[0].pv.length; n.eval = { ...evals[i], depth: end ? 99 : depth, end }; n.fixed = true; if (i) n.rating = s.review.moves[i - 1]; });
  drawGraph(); drawSummary();
}
// Sahifa yangilansa yoki yopilsa ham ish yo'qolmasin.
let saveTimer;
function saveSession() {
  clearTimeout(saveTimer); if (s.running || s.editing) return;
  const r = T.root(s.cur), at = T.path(s.cur).map(n => n.parent.children.indexOf(n));
  const clocks = T.mainline(r).map(n => n.clock ?? 0);
  try { localStorage.session = JSON.stringify({ fen: r.fen, tree: T.pack(r), at, clocks, meta: s.meta, tab: s.tab, flipped: board.flipped, review: s.review && s.reviewData }); } catch { /* xotira to'lgan: seans saqlanmaydi, ilova ishlayveradi */ }
}
function saveSoon() { clearTimeout(saveTimer); saveTimer = setTimeout(saveSession, 400); }
addEventListener('pagehide', saveSession);
function restoreSession() {
  try {
    const d = JSON.parse(localStorage.session ?? 'null'); if (!d) return;
    const tree = T.unpack(T.newTree(d.fen), d.tree), line = T.mainline(tree);
    line.forEach((n, i) => { if (d.clocks?.[i]) n.clock = d.clocks[i]; });
    s.cur = tree; s.meta = { ...emptyMeta(), ...d.meta }; s.tab = d.tab; board.flip(!!d.flipped);
    if (d.review?.evals.length === line.length + 1) applyReview(tree, line, d.review.evals, d.review.depth);
    for (const i of d.at) s.cur = s.cur.children[i] ?? s.cur;
  } catch (e) { console.warn('Seans tiklanmadi:', e); localStorage.removeItem('session'); s.cur = T.newTree(); s.review = null; }
}
async function runReview() {
  const tree = T.root(cur()), line = T.mainline(tree); if (!line.length) return;
  stopPlay(); fail(''); s.tab = 'review'; s.review = null; s.cur = tree;
  const ctl = s.running = new AbortController();
  render(); await live.stop(); $('bar').value = 0; $('barText').textContent = 'Stockfish yuklanmoqda…';
  const history = line.map(n => n.move), depth = +$('depth').value;
  try {
    const evals = await analyseGame(tree.fen, history, { depth, signal: ctl.signal, onProgress: (d, t) => { $('bar').value = d / t; $('barText').textContent = `${d} / ${t} pozitsiya`; } });
    await openingsReady;
    applyReview(tree, line, evals, depth);
  } catch (e) { if (e.name !== 'AbortError') { console.error(e); fail(e.message); } }
  s.running = null; drawMoves(); render(); saveSoon();
}
$('cancel').onclick = () => s.running?.abort();
$('reviewBoard').onclick = runReview;
$('back').onclick = () => { open(T.newTree()); };
$('pgnForm').onsubmit = e => { e.preventDefault(); if (load($('pgn').value)) runReview(); };

async function api(path) {
  const r = await fetch('https://api.chess.com/pub/player/' + path);
  if (r.status === 404) throw new Error('Bunday foydalanuvchi topilmadi.');
  if (!r.ok) throw new Error(`chess.com javob bermadi (${r.status}). Birozdan keyin urinib ko'ring.`);
  return r.json();
}
async function loadAvatars(meta) {
  await Promise.all(['w', 'b'].map(async c => { try { meta.avatar[c] = (await api(encodeURIComponent(meta.names[c].toLowerCase()))).avatar; } catch { /* rasmsiz ham bo'ladi */ } }));
  if (s.meta.avatar === meta.avatar) drawPlayers();
}
$('userForm').onsubmit = async e => {
  e.preventDefault(); fail('');
  const user = $('user').value.trim(), key = encodeURIComponent(user.toLowerCase()), box = $('games');
  box.replaceChildren(...Array.from({ length: 6 }, () => el('div', 'skeleton')));
  try {
    const { archives } = await api(key + '/games/archives');
    localStorage.user = user;
    const games = [];
    for (const url of archives.slice(-6).reverse()) {
      games.push(...(await api(key + '/games/' + url.split('/games/')[1])).games.filter(g => g.rules === 'chess' && g.pgn).reverse());
      if (games.length >= 30) break;
    }
    box.replaceChildren(...(games.length ? [] : [el('p', 'muted', "So'nggi oylarda partiya topilmadi.")]), ...games.slice(0, 30).map(g => {
      const me = g.white.username.toLowerCase() === user.toLowerCase() ? 'white' : 'black', opp = me === 'white' ? 'black' : 'white';
      const res = g[me].result === 'win' ? ['win', "G'alaba"] : g[opp].result === 'win' ? ['loss', "Mag'lubiyat"] : ['', 'Durang'];
      const b = button('game', '', () => { try { const x = fromPgn(g.pgn, user); open(x.tree, x.meta, x.flipped); loadAvatars(s.meta); runReview(); } catch (err) { fail("O'qilmadi: " + err.message); } });
      b.append(el('span', 'dot ' + me[0]), el('span', '', g[opp].username + ' ', el('small', '', `(${g[opp].rating}) · ${g.time_class} · ${new Date(g.end_time * 1000).toLocaleDateString('ru-RU')}`)), el('span', res[0], res[1]));
      return b;
    }));
  } catch (err) { box.replaceChildren(); fail(err instanceof TypeError ? "chess.com bilan aloqa yo'q. Internetni tekshiring." : err.message); }
};
$('user').value = localStorage.user ?? '';
document.addEventListener('visibilitychange', () => document.hidden ? live.stop() : think()); // orqa fonda protsessorni band qilmaymiz
await openingsReady;
restoreSession(); drawSound(); drawSaved(); drawMoves(); render(); think();
