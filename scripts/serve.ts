// A small static server for tests, serving `dist/` the way Cloudflare's static assets do with
// html_handling "auto-trailing-slash" and not_found_handling "404-page". Usage: node scripts/serve.ts dist 8091
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const root = process.argv[2] ?? 'dist';
const port = Number(process.argv[3] ?? 8091);
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.avif': 'image/avif',
  '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json', '.mp4': 'video/mp4', '.webm': 'video/webm', '.vtt': 'text/vtt; charset=utf-8',
};

async function isFile(p: string) { try { return (await stat(p)).isFile(); } catch { return false; } }

createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  const path = normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, '');
  let file = join(root, path);
  if (path.endsWith('/')) file = join(file, 'index.html');
  else if (!extname(path) && await isFile(join(root, path, 'index.html'))) {
    res.writeHead(307, { location: `${path}/${url.search}` }); res.end(); return;
  }
  if (await isFile(file)) {
    const body = await readFile(file); // the length is sent, as Cloudflare does: Safari's engine plays no film without it
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'content-length': body.length });
    res.end(body); return;
  }
  res.writeHead(404, { 'content-type': TYPES['.html'] });
  res.end(await readFile(join(root, '404.html')).catch(() => 'Not found'));
}).listen(port, '127.0.0.1', () => console.log(`serving ${root} on http://127.0.0.1:${port}/`));
