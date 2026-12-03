import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('.', import.meta.url)));
const port = Number(process.env.PORT || process.argv[2] || 4173);
const mime = new Map([
  ['.html', 'text/html; charset=utf-8'], ['.css', 'text/css; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'], ['.svg', 'image/svg+xml'],
  ['.png', 'image/png'], ['.jpg', 'image/jpeg'], ['.jpeg', 'image/jpeg'],
  ['.mp4', 'video/mp4'], ['.webp', 'image/webp'], ['.ico', 'image/x-icon']
]);

createServer((request, response) => {
  let pathname;
  try { pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname); }
  catch { response.writeHead(400).end('Bad request'); return; }
  const relative = pathname.replace(/^\/+/, '') || 'index.html';
  const publicAsset = relative.startsWith('assets/') || relative.startsWith('videos/');
  const fileRoot = publicAsset ? resolve(root, 'public') : root;
  const file = resolve(fileRoot, relative);
  if (file !== fileRoot && !file.startsWith(fileRoot + sep)) {
    response.writeHead(403).end('Forbidden');
    return;
  }
  let info;
  try { info = statSync(file); } catch { response.writeHead(404).end('Not found'); return; }
  if (!info.isFile()) { response.writeHead(404).end('Not found'); return; }
  const headers = {
    'Content-Type': mime.get(extname(file).toLowerCase()) || 'application/octet-stream',
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'no-cache'
  };
  const range = request.headers.range;
  if (range && /^bytes=\d*-\d*$/.test(range)) {
    const [rawStart, rawEnd] = range.slice(6).split('-');
    const start = rawStart ? Number(rawStart) : Math.max(0, info.size - Number(rawEnd));
    const end = rawEnd && rawStart ? Math.min(Number(rawEnd), info.size - 1) : info.size - 1;
    if (start >= info.size || end < start) {
      response.writeHead(416, { 'Content-Range': `bytes */${info.size}` }).end();
      return;
    }
    response.writeHead(206, { ...headers, 'Content-Length': end - start + 1, 'Content-Range': `bytes ${start}-${end}/${info.size}` });
    if (request.method === 'HEAD') response.end();
    else createReadStream(file, { start, end }).pipe(response);
    return;
  }
  response.writeHead(200, { ...headers, 'Content-Length': info.size });
  if (request.method === 'HEAD') response.end();
  else createReadStream(file).pipe(response);
}).listen(port, '127.0.0.1', () => {
  console.log(`Petrosyan mobile site available at http://127.0.0.1:${port}`);
});
