import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from './app/vendor/chess.js';
import { buildReview, isSacrifice, winProb } from './app/review.js';

const mv = (fen, san) => new Chess(fen).move(san);
// Bitta yurishni sun'iy baholar bilan tekshirish: before/second - yurayotgan tomon, after - raqib nuqtai nazaridan.
const one = (fen, san, best, before, second, after) => {
  const m = mv(fen, san);
  return buildReview([m], [{ lines: [{ score: before, pv: [best] }, { score: second, pv: ['a2a3'] }] }, { lines: [{ score: after, pv: [] }] }]).moves[0].type;
};
const START = new Chess().fen();

test('yutish ehtimoli', () => {
  assert.equal(winProb({ cp: 0 }), 0.5);
  assert.equal(winProb({ mate: 3 }), 1);
  assert.equal(winProb({ mate: -0 }), 0);
});
test('qurbonlik aniqlanadi, oddiy almashinuv emas', () => {
  // Legal mati: Nxe5 farzinni beradi
  assert.equal(isSacrifice(mv('rn1qkbnr/ppp2p1p/3p2p1/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 5', 'Nxe5')), true);
  assert.equal(isSacrifice(mv('3qk3/8/8/8/8/8/8/3QK3 w - - 0 1', 'Qxd8+')), false);
  assert.equal(isSacrifice(mv(START, 'e4')), false);
});
test("yo'qotish chegaralari", () => {
  const t = after => one(START, 'e4', 'd2d4', { cp: 30 }, { cp: 25 }, { cp: after });
  assert.equal(t(-25), 'excellent');
  assert.equal(t(10), 'good');
  assert.equal(t(50), 'inaccuracy');
  assert.equal(t(120), 'mistake');
  assert.equal(t(400), 'blunder');
});
test('best, great, tez matni boy berish', () => {
  assert.equal(one(START, 'e4', 'e2e4', { cp: 30 }, { cp: 25 }, { cp: -30 }), 'best');
  assert.equal(one(START, 'e4', 'e2e4', { cp: 30 }, { cp: -300 }, { cp: -30 }), 'great');
  assert.equal(one(START, 'e4', 'd2d4', { mate: 2 }, { cp: 300 }, { cp: -500 }), 'miss');
});
test("raqib xatosidan foydalanmaslik - miss", () => {
  const c = new Chess(); c.move('e4'); c.move('e5');
  const L = (cp, u) => ({ lines: [{ score: { cp }, pv: [u] }, { score: { cp: cp - 5 }, pv: ['a2a3'] }] });
  const r = buildReview(c.history({ verbose: true }), [L(0, 'd2d4'), L(300, 'c7c5'), L(0, 'g1f3')]);
  assert.deepEqual(r.moves.map(m => m.type), ['blunder', 'miss']);
  assert.ok(r.accuracy.w < 60);
});

test('daraxt: variantlar, PGN va saqlash', async () => {
  const { newTree, addMove, toPgn, pack, unpack, promote, mainline } = await import('./app/tree.js');
  const r = newTree(), e4 = addMove(r, 'e4'), e5 = addMove(e4, 'e5'), c5 = addMove(e4, 'c5');
  addMove(e5, 'Nf3'); addMove(c5, 'Nc3');
  assert.match(toPgn(r), /1\. e4 e5 \(1\.\.\. c5 2\. Nc3\) 2\. Nf3 \*$/);
  const back = new Chess(); back.loadPgn(toPgn(r)); assert.deepEqual(back.history(), ['e4', 'e5', 'Nf3']);
  assert.equal(toPgn(unpack(newTree(), pack(r))), toPgn(r));
  assert.equal(addMove(e4, 'c5'), c5);
  promote(c5); assert.deepEqual(mainline(r).map(n => n.move.san), ['e4', 'c5', 'Nc3']);
});

test('uch marta takrorlash durang', async () => {
  const { newTree, addMove, terminal } = await import('./app/tree.js');
  let n = newTree(); const all = [];
  for (const m of ['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8']) { n = addMove(n, m); all.push(terminal(n)); }
  assert.deepEqual(all.at(-1), { cp: 0 }); assert.equal(all.at(-2), null);
});
