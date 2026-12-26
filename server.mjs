// Kichik lokal server: faqat shu kompyuterdan ochiladi.
import { createServer } from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { exec } from 'node:child_process';
import path from 'node:path';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), 'app');
const port = Number(process.env.PORT) || 5173;
const url = `http://localhost:${port}`;
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.webm': 'audio/webm', '.txt': 'text/plain; charset=utf-8' };
const open = () => { if (process.argv.includes('--open')) exec(`start "" "${url}"`); };

createServer(async (req, res) => {
  try {
    const name = decodeURIComponent(new URL(req.url, url).pathname);
    if (name === '/custom.json') { // foydalanuvchining o'z dona va ovoz fayllari
      const list = await readdir(path.join(root, 'custom')).catch(() => []);
      return res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' }).end(JSON.stringify(list));
    }
    const file = path.join(root, name === '/' ? 'index.html' : name);
    if (!file.startsWith(root + path.sep)) throw 0;
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(body);
  } catch { res.writeHead(404).end('Topilmadi'); }
}).on('error', e => {
  if (e.code === 'EADDRINUSE') { console.log(`${port}-port band. Ilova allaqachon ochiq bo'lishi mumkin: ${url}`); open(); }
  else throw e;
}).listen(port, '127.0.0.1', () => { console.log(`Game Review: ${url}  (to'xtatish: Ctrl+C)`); open(); });
