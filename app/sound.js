// Haqiqiy shaxmat donalari yozuvlari (app/sounds, manbalari MANBALAR.txt da).
export const SOUNDS = { move: ['move1', 'move2', 'move3'], capture: ['capture1', 'capture2'], castle: ['castle'], check: ['check'], mate: ['mate'], promote: ['promote'], end: ['end'], illegal: ['illegal'] };
export const sound = { on: localStorage.sound !== 'off', toggle() { this.on = !this.on; localStorage.sound = this.on ? 'on' : 'off'; } };

let ctx, last;
const files = {}, buffers = {};
/** app/custom ichidagi move.mp3 kabi fayllar tayyor ovozlar o'rnini bosadi. */
export function loadSounds(custom = []) {
  for (const [name, list] of Object.entries(SOUNDS)) {
    const own = custom.find(f => new RegExp(`^${name}\\.(mp3|ogg|wav|webm)$`, 'i').test(f));
    files[name] = (own ? ['custom/' + encodeURIComponent(own)] : list.map(f => `sounds/${f}.wav`))
      .map(url => fetch(url).then(r => { if (!r.ok) throw new Error(url); return r.arrayBuffer(); }));
    files[name].forEach(p => p.catch(e => console.warn('Ovoz yuklanmadi:', e.message)));
  }
}
async function unlock() {
  if (!ctx) {
    ctx = new AudioContext({ latencyHint: 'interactive' });
    for (const name in files) buffers[name] = (await Promise.all(files[name].map(p => p.then(d => ctx.decodeAudioData(d.slice(0))).catch(() => null)))).filter(Boolean);
  }
  if (ctx.state === 'suspended') await ctx.resume();
}
// Brauzer ovozga faqat foydalanuvchi harakatidan keyin ruxsat beradi: birinchi bosishdayoq tayyorlaymiz.
for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => { unlock(); }, { capture: true });
export async function play(name) {
  if (!sound.on) return;
  if (!buffers[name] || ctx.state !== 'running') await unlock();
  const list = buffers[name]; if (!list?.length) return;
  let i = Math.floor(Math.random() * list.length); if (list.length > 1 && list[i] === last) i = (i + 1) % list.length;
  const s = ctx.createBufferSource(); s.buffer = last = list[i]; s.connect(ctx.destination); s.start();
}
export const moveSound = m => m.san.endsWith('#') ? 'mate' : m.san.endsWith('+') ? 'check' : m.promotion ? 'promote' : m.captured ? 'capture' : m.san.startsWith('O-O') ? 'castle' : 'move';
