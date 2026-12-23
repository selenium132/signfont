// A static server for the tests: this computer only, and only files inside the folder.
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http';
const type = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', webp: 'image/webp', woff2: 'font/woff2', ttf: 'font/ttf' };
export function serve(dir, seen = () => {}) {
  const base = fs.realpathSync(dir);
  return new Promise((ok) => { const s = http.createServer((q, r) => {
    seen(q.url);
    let f; try { f = fs.realpathSync(path.join(base, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'))); } catch { r.writeHead(404); return r.end(); }
    if (!f.startsWith(base + path.sep) || !fs.statSync(f).isFile()) { r.writeHead(403); return r.end(); }
    r.writeHead(200, { 'content-type': type[f.split('.').pop()] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
  }).listen(0, '127.0.0.1', () => ok(s)); });
}
