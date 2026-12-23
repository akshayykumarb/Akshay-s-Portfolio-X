/* POST /api/unlock  { "password": "…" }
   200 + signed HttpOnly cookie (8 h) · 401 wrong · 429 too many tries · 503 not configured */
'use strict';

const L = require('./_lib');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return L.send(res, 405, { error: 'method' }, { Allow: 'POST' });
  if (!L.sameOrigin(req)) return L.send(res, 403, { error: 'origin' });
  if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) return L.send(res, 415, { error: 'type' });
  if (!L.configured()) return L.send(res, 503, { error: 'unconfigured' });

  let n;
  try { n = await L.countTry(L.clientIp(req)); } catch (e) { return L.send(res, 503, { error: 'unavailable' }); }
  if (n > L.LIMIT) return L.send(res, 429, { error: 'limited' }, { 'Retry-After': String(L.WINDOW) });

  let body;
  try { body = await L.readJson(req); } catch (e) { return L.send(res, 400, { error: 'bad request' }); }
  const pw = body && typeof body.password === 'string' ? body.password : '';
  if (!pw || pw.length > 256) return L.send(res, 401, { error: 'wrong' });

  let ok = false;
  try { ok = await L.verifyPassword(pw, process.env.PROTECTED_PASSWORD_HASH); } catch (e) { ok = false; }
  if (!ok) return L.send(res, 401, { error: 'wrong' });
  return L.send(res, 200, { ok: true }, { 'Set-Cookie': L.unlockCookie() });
};
