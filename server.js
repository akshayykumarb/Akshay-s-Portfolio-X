/* Local server: serves src/ and the /api functions, like the host does.
   `npm run dev` → http://localhost:5173
   Reads .env.local (git-ignored) for PROTECTED_PASSWORD_HASH and SESSION_SECRET. */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

function loadEnv(file) {
  let text;
  try { text = fs.readFileSync(path.join(__dirname, file), 'utf8'); } catch (e) { return; }
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m || line.trim().startsWith('#')) continue;
    let v = m[2];
    if (/^(["']).*\1$/.test(v)) v = v.slice(1, -1);
    if (v && process.env[m[1]] === undefined) process.env[m[1]] = v;
  }
}
loadEnv('.env.local');
loadEnv('.env');

const PORT = Number(process.env.PORT) || 5173;
const ROOT = path.join(__dirname, 'src');
const API = {
  '/api/unlock': require('./api/unlock'),
  '/api/session': require('./api/session'),
  '/api/project': require('./api/project'),
};
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon', '.pdf': 'application/pdf',
  '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.mp4': 'video/mp4',
};
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'";

function plain(res, status, text) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.end(text);
}

http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Content-Security-Policy', CSP);
  let url;
  try { url = new URL(req.url, 'http://localhost'); } catch (e) { return plain(res, 400, 'Bad request'); }

  const api = API[url.pathname];
  if (api) {
    try { await api(req, res); } catch (e) {
      console.error(e);
      if (!res.headersSent) plain(res, 500, 'Server error'); else res.end();
    }
    return;
  }
  if (url.pathname.startsWith('/api/')) return plain(res, 404, 'Not found');
  if (req.method !== 'GET' && req.method !== 'HEAD') return plain(res, 405, 'Method not allowed');

  let p;
  try { p = decodeURIComponent(url.pathname); } catch (e) { return plain(res, 400, 'Bad request'); }
  if (p.includes('\0') || p.split('/').some((s) => s.startsWith('.'))) return plain(res, 404, 'Not found');
  if (p.endsWith('/')) p += 'index.html';
  const file = path.resolve(ROOT, '.' + p);
  if (file !== ROOT && !file.startsWith(ROOT + path.sep)) return plain(res, 403, 'Forbidden');

  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return plain(res, 404, 'Not found');
    res.statusCode = 200;
    res.setHeader('Content-Type', TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream');
    res.setHeader('Content-Length', st.size);
    res.setHeader('Cache-Control', 'no-cache');
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
}).listen(PORT, () => {
  const lock = process.env.PROTECTED_PASSWORD_HASH && process.env.SESSION_SECRET ? 'on' : 'not configured (see .env.example)';
  console.log(`Portfolio running at http://localhost:${PORT}  ·  project lock: ${lock}`);
});
