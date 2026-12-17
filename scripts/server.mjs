import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
const root = resolve(import.meta.dirname, '..');
const port = Number(process.env.PORT || 5173);
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
createServer(async (req, res) => {
  try {
    const path = resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
    if (path !== root && !path.startsWith(root + sep)) { res.writeHead(403).end(); return; }
    const target = path === root || req.url === '/' ? resolve(root, 'index.html') : path;
    if (!['index.html', 'styles.css', 'app.js', 'effects.js', 'engine.js', 'questions.json', 'questions-zhanekeshova.json', 'favicon.svg', 'manrope-cyrillic.woff2', 'manrope-latin.woff2', 'tests/browser.html'].includes(target.slice(root.length + 1))) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': types[extname(target)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(await readFile(target));
  } catch { res.writeHead(404).end('Not found'); }
}).listen(port, '0.0.0.0', () => console.log(`АТП-23 → http://localhost:${port}`));
