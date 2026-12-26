// Interaktiv doska: surish, bosish, animatsiya, strelkalar, pozitsiya tahriri.
import { Chess } from './vendor/chess.js';
import { pieceImg } from './pieces.js';

const FILES = 'abcdefgh';
const node = (cls, html = '') => { const n = document.createElement('div'); n.className = cls; n.innerHTML = html; return n; };

// Tizim kursori ekranga videokarta orqali donadan 1-2 kadr oldin chiqadi, shu sabab dona orqada qolgandek ko'rinadi.
// Surish paytida uni yashirib, qo'lni donaning o'ziga chizamiz: ikkalasi doim bitta kadrda.
const HAND = '<svg class="hand" viewBox="0 0 28 28"><path d="M7 13V9.500a2 2 0 0 1 4 0V8.500a2 2 0 0 1 4 0v.700a2 2 0 0 1 4 0v1.300a1.900 1.900 0 0 1 3.700.700V17c0 4-3 7-7 7h-2.200c-2.500 0-4.400-1-5.900-3.200L4.900 17C3.700 15 5 13 7 13z" fill="#fff" stroke="#111" stroke-width="1.500" stroke-linejoin="round"/><path d="M11 9.500V13M15 9.200V13M19 10.500V13" stroke="#111" stroke-width="1.300" stroke-linecap="round"/></svg>';

export class Board {
  constructor(root, { onMove, onIllegal, onEdit, onRelease }) {
    Object.assign(this, { root, onMove, onIllegal, onEdit, onRelease, flipped: false, pieces: new Map(), fen: '', movable: true, tool: null, userMarks: [] });
    this.squares = node('squares'); this.marks = node('layer'); this.layer = node('layer'); this.top = node('layer top');
    this.hover = node('over'); this.hover.hidden = true; const hoverLayer = node('layer'); hoverLayer.append(this.hover);
    root.replaceChildren(this.squares, this.marks, hoverLayer, this.layer, this.top);
    this.drawSquares();
    root.addEventListener('contextmenu', e => e.preventDefault());
    root.addEventListener('pointerdown', e => this.down(e));
    root.addEventListener('pointermove', e => { if (this.drag) { this.drag.cx = e.clientX; this.drag.cy = e.clientY; this.paintDrag(); } });
    root.addEventListener('pointerup', e => this.up(e));
    root.addEventListener('pointercancel', () => this.cancelDrag());
  }
  xy(sq) { const x = FILES.indexOf(sq[0]), y = 8 - sq[1]; return this.flipped ? [7 - x, 7 - y] : [x, y]; }
  at(e, b = this.root.getBoundingClientRect()) {
    const x = Math.floor((e.clientX - b.left) / b.width * 8), y = Math.floor((e.clientY - b.top) / b.height * 8);
    if (x < 0 || y < 0 || x > 7 || y > 7) return null;
    return this.flipped ? FILES[7 - x] + (y + 1) : FILES[x] + (8 - y);
  }
  place(el, sq) { const [x, y] = this.xy(sq); el.style.transform = `translate(${x * 100}%,${y * 100}%)`; }
  drawSquares() {
    this.squares.replaceChildren(...Array.from({ length: 64 }, (_, i) => {
      const x = i & 7, y = i >> 3, s = node('sq' + ((x + y) % 2 ? ' d' : ''));
      if (!x) s.innerHTML += `<i class="r">${this.flipped ? y + 1 : 8 - y}</i>`;
      if (y === 7) s.innerHTML += `<i class="f">${FILES[this.flipped ? 7 - x : x]}</i>`;
      return s;
    }));
  }
  flip(v = !this.flipped) {
    if (v === this.flipped) return;
    this.flipped = v; this.drawSquares();
    for (const [sq, p] of this.pieces) { p.el.classList.add('still'); this.place(p.el, sq); }
    this.drawMarks();
  }

  /** view: { fen, lastMove:{from,to,color}, badge, arrows:[{uci,color}], instant } */
  set(view) {
    const key = JSON.stringify({ ...view, badge: view.badge?.className });
    if (view.fen === this.fen && key === this.key) return; // dvigatel yangilanishi surishga xalaqit bermasin
    this.key = key;
    if (view.fen !== this.fen) { this.cancelDrag(); this.closePromotion(); this.selected = null; this.userMarks = []; this.fen = view.fen; this.syncPieces(view); this.legal = null; setTimeout(() => { if (!this.editing) this.findLegal(); }, 230); }
    this.view = view; this.drawMarks();
  }
  syncPieces({ fen, instant }) {
    const want = new Map();
    fen.split(' ')[0].split('/').forEach((row, y) => { let x = 0; for (const c of row) { if (+c) x += +c; else want.set(FILES[x++] + (8 - y), (c < 'a' ? 'w' : 'b') + c.toLowerCase()); } });
    const free = new Map(), next = new Map();
    for (const [sq, p] of this.pieces) want.get(sq) === p.id ? next.set(sq, p) : free.set(sq, p);
    const missing = [...want].filter(([sq]) => !next.has(sq));
    const dist = (a, b) => Math.hypot(a.charCodeAt(0) - b.charCodeAt(0), a[1] - b[1]);
    const take = (sq, test) => { let best = null; for (const [s, p] of free) if (test(p) && (!best || dist(s, sq) < dist(best, sq))) best = s; if (!best) return null; const p = free.get(best); free.delete(best); return p; };
    const later = [];
    for (const [sq, id] of missing) { const p = take(sq, p => p.id === id); p ? next.set(sq, p) : later.push([sq, id]); }
    for (const [sq, id] of later) {
      // Piyoda farzinga aylanganda (yoki orqaga qaytganda) ham silliq siljisin.
      const edge = id[1] === 'p' ? /[27]/ : /[18]/;
      let p = edge.test(sq[1]) ? take(sq, p => p.id[0] === id[0] && (p.id[1] === 'p') !== (id[1] === 'p') && (p.id[1] === 'p' || id[1] === 'p')) : null;
      if (p) { p.id = id; p.el.innerHTML = pieceImg(id); }
      else { p = { id, el: node('piece still', pieceImg(id)) }; this.layer.append(p.el); }
      next.set(sq, p);
    }
    for (const p of free.values()) { p.el.classList.add('gone'); setTimeout(() => p.el.remove(), instant ? 0 : 150); }
    this.pieces = next;
    for (const [sq, p] of next) {
      const fresh = !p.el.style.transform;
      p.el.classList.toggle('still', !!instant || fresh || this.dropped === sq);
      this.place(p.el, sq);
    }
    this.dropped = null;
  }
  findLegal() { return this.legal ??= new Chess(this.fen).moves({ verbose: true }); }
  targets(sq) { return this.findLegal().filter(m => m.from === sq); }

  drawMarks() {
    const v = this.view ?? {}, out = [], mark = (sq, cls, color, html) => { const m = node(cls, html); this.place(m, sq); if (color) m.style.setProperty('--c', color); return m; };
    if (v.lastMove) for (const s of [v.lastMove.from, v.lastMove.to]) out.push(mark(s, 'hl', v.lastMove.color));
    for (const m of this.userMarks) if (m.length === 2) out.push(mark(m, 'hl user'));
    if (this.selected) {
      out.push(mark(this.selected, 'hl'));
      for (const m of this.targets(this.selected)) out.push(mark(m.to, m.captured ? 'dot ring' : 'dot'));
    }
    if (v.check) out.push(mark(v.check, 'check'));
    this.marks.replaceChildren(...out);
    const topKey = JSON.stringify([this.key, this.flipped, this.userMarks.filter(m => m.length === 4)]);
    if (topKey === this.topKey) return;
    this.topKey = topKey;
    const top = [];
    const arrows = [...(v.arrows ?? []), ...this.userMarks.filter(m => m.length === 4).map(uci => ({ uci, color: '#ffaa00' }))];
    if (arrows.length) { const n = node('arrows', `<svg viewBox="0 0 8 8">${arrows.map(a => this.arrow(a)).join('')}</svg>`); top.push(n); }
    if (v.badge) {
      const [x, y] = this.xy(v.lastMove.to), b = mark(v.lastMove.to, 'badge-pos', null);
      b.append(v.badge); if (this.badgeFen === this.fen) b.classList.add('quiet'); this.badgeFen = this.fen; if (x === 7) b.classList.add('in-r'); if (y === 0) b.classList.add('in-t'); top.push(b);
    }
    this.top.replaceChildren(...top);
  }
  arrow({ uci, color }) {
    const c = s => this.xy(s).map(v => v + .5), [x1, y1] = c(uci.slice(0, 2)), [x2, y2] = c(uci.slice(2, 4));
    const len = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / len, uy = (y2 - y1) / len, bx = x2 - ux * .36, by = y2 - uy * .36, w = .26;
    return `<g fill="${color}" stroke="${color}" opacity=".8"><line x1="${x1 + ux * .32}" y1="${y1 + uy * .32}" x2="${bx}" y2="${by}" stroke-width=".2"/><path stroke="none" d="M${x2} ${y2}L${bx - uy * w} ${by + ux * w}L${bx + uy * w} ${by - ux * w}Z"/></g>`;
  }

  // ---------- Sichqoncha va barmoq ----------
  down(e) {
    if (e.target.closest('.promo')) return;
    const sq = this.at(e); if (!sq) return;
    this.closePromotion();
    this.root.setPointerCapture(e.pointerId);
    if (e.button === 2) { this.rightFrom = sq; return; }
    if (e.button !== 0) return;
    e.preventDefault();
    if (this.userMarks.length) { this.userMarks = []; this.drawMarks(); }
    const p = this.pieces.get(sq);
    if (this.editing) {
      if (this.tool) { this.editSet(sq, this.tool === 'x' || p?.id === this.tool ? null : this.tool); return; }
      if (p) this.startDrag(e, sq, p);
      return;
    }
    if (!this.movable) return;
    if (this.selected && this.selected !== sq && this.tryMove(this.selected, sq)) return;
    if (p && p.id[0] === this.fen.split(' ')[1]) {
      this.wasSelected = this.selected === sq; this.selected = sq; this.startDrag(e, sq, p); this.drawMarks();
    } else if (this.selected) { this.selected = null; this.drawMarks(); }
  }
  /** Dona bosilgan zahoti kursorga "yopishadi"; o'rni har kadrda bir marta yangilanadi. */
  startDrag(e, sq, p) {
    clearTimeout(p.land); p.el.classList.remove('landing');
    const box = this.root.getBoundingClientRect();
    this.drag = { sq, p, box, size: box.width / 8, x: e.clientX, y: e.clientY, cx: e.clientX, cy: e.clientY };
    p.el.classList.add('dragging'); this.root.classList.add('grabbing');
    if (e.pointerType === 'mouse') { p.el.insertAdjacentHTML('beforeend', HAND); document.documentElement.classList.add('no-cursor'); }
    this.paintDrag();
  }
  paintDrag() {
    const d = this.drag; if (!d) return;
    const x = d.cx - d.box.left, y = d.cy - d.box.top, half = d.size / 2;
    d.p.el.style.transform = `translate3d(${x - half}px,${y - half}px,0)`;
    d.moved ||= Math.hypot(d.cx - d.x, d.cy - d.y) > 4;
    const over = d.moved ? this.at({ clientX: d.cx, clientY: d.cy }, d.box) : null;
    if (over !== d.over) { d.over = over; this.hover.hidden = !over; if (over) this.place(this.hover, over); }
  }
  /** Surishni tugatadi; dona joyiga qaytadigan bo'lsa, silliq qaytadi. */
  endDrag(back) {
    const d = this.drag; if (!d) return null;
    this.drag = null; this.hover.hidden = true; this.root.classList.remove('grabbing');
    const { el } = d.p; el.classList.remove('dragging'); el.querySelector('.hand')?.remove(); document.documentElement.classList.remove('no-cursor');
    if (back) { el.classList.remove('still'); el.classList.add('landing'); this.place(el, d.sq); d.p.land = setTimeout(() => el.classList.remove('landing'), 200); }
    return d;
  }
  up(e) {
    if (e.button === 2 && this.rightFrom) {
      const to = this.at(e), key = to === this.rightFrom ? to : to && this.rightFrom + to;
      if (key) { const i = this.userMarks.indexOf(key); i < 0 ? this.userMarks.push(key) : this.userMarks.splice(i, 1); this.drawMarks(); }
      this.rightFrom = null; return;
    }
    if (!this.drag) return;
    this.drag.cx = e.clientX; this.drag.cy = e.clientY; this.paintDrag();
    const { sq: from, moved, p } = this.drag, to = this.at(e);
    if (this.editing) {
      if (to === from) return this.endDrag(true);
      this.endDrag(); this.editSet(from, null, true); if (to) this.editSet(to, p.id, true); return this.onEdit();
    }
    if (moved && to && to !== from && this.targets(from).some(m => m.to === to)) {
      this.endDrag(); this.dropped = to; this.tryMove(from, to); return;
    }
    this.endDrag(true);
    if (!moved && this.wasSelected) { this.selected = null; this.drawMarks(); }
    else if (moved && to !== from) this.onIllegal();
    this.onRelease?.();
  }
  cancelDrag() { this.endDrag(true); }

  tryMove(from, to) {
    const m = this.targets(from).filter(m => m.to === to);
    if (!m.length) return false;
    this.selected = null;
    if (m.length > 1) { this.drawMarks(); this.askPromotion(from, to, m[0].color); return true; }
    this.onMove(from, to); return true;
  }
  askPromotion(from, to, color) {
    this.dropped = null;
    const box = node('promo'), [x, y] = this.xy(to), pawn = this.pieces.get(from);
    pawn.el.classList.add('still'); this.place(pawn.el, to);
    box.style.left = x * 12.5 + '%'; box.style[y === 0 ? 'top' : 'bottom'] = '0';
    for (const p of y === 0 ? 'qnrb' : 'brnq') {
      const b = document.createElement('button'); b.innerHTML = pieceImg(color + p); b.ariaLabel = p;
      b.onclick = () => { this.promo.remove(); this.promo = null; this.dropped = to; this.onMove(from, to, p); }; box.append(b);
    }
    this.promo = box; this.root.append(box);
  }
  closePromotion() { if (!this.promo) return; this.promo.remove(); this.promo = null; for (const [sq, p] of this.pieces) this.place(p.el, sq); }

  // ---------- Pozitsiya tahriri ----------
  edit(on) { this.editing = on; this.tool = null; this.selected = null; this.root.classList.toggle('editing', on); this.view = { fen: this.fen }; this.key = null; this.topKey = null; this.drawMarks(); }
  editSet(sq, id, quiet) {
    this.pieces.get(sq)?.el.remove(); this.pieces.delete(sq);
    if (id) { const p = { id, el: node('piece still', pieceImg(id)) }; this.place(p.el, sq); this.layer.append(p.el); this.pieces.set(sq, p); }
    if (!quiet) this.onEdit();
  }
  placement() {
    return Array.from({ length: 8 }, (_, y) => [...FILES].map(f => { const p = this.pieces.get(f + (8 - y)); return p ? (p.id[0] === 'w' ? p.id[1].toUpperCase() : p.id[1]) : '1'; }).join('').replace(/1+/g, s => s.length)).join('/');
  }
}
