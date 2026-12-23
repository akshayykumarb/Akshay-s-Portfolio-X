/* Shared helpers for the /api functions (not an endpoint itself: the leading _ keeps it private).
   Zero dependencies. Runs on Vercel's Node runtime and in server.js for local development. */
'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { promisify } = require('util');

const scrypt = promisify(crypto.scrypt);
const COOKIE = 'pp_unlock';
const MAX_AGE = 8 * 60 * 60;          // 8 hours
const LIMIT = 5;                      // tries per IP …
const WINDOW = 15 * 60;               // … per 15 minutes

function send(res, status, body, extra = {}) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  for (const k of Object.keys(extra)) res.setHeader(k, extra[k]);
  res.end(JSON.stringify(body));
}

function configured() {
  const h = process.env.PROTECTED_PASSWORD_HASH || '', s = process.env.SESSION_SECRET || '';
  return h.startsWith('scrypt:') && s.length >= 32;
}

/* Stored format: scrypt:N:r:p:<salt base64url>:<key base64url> (made by `npm run hash-password`) */
async function verifyPassword(password, stored) {
  const parts = String(stored || '').split(':');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const N = Number(parts[1]), r = Number(parts[2]), p = Number(parts[3]);
  const salt = Buffer.from(parts[4], 'base64url'), want = Buffer.from(parts[5], 'base64url');
  if (!N || !r || !p || salt.length < 8 || want.length < 16) return false;
  const got = await scrypt(String(password).normalize('NFC'), salt, want.length, { N, r, p, maxmem: 256 * N * r });
  return crypto.timingSafeEqual(got, want);
}

/* Signed cookie: "<expiry>.<hmac>". The HMAC also covers a fingerprint of the
   password hash, so changing the password signs everyone out. */
const fingerprint = () => crypto.createHash('sha256').update(process.env.PROTECTED_PASSWORD_HASH || '').digest('base64url').slice(0, 16);
const sign = (exp) => crypto.createHmac('sha256', process.env.SESSION_SECRET || '').update(`unlock.v1.${exp}.${fingerprint()}`).digest('base64url');

function unlockCookie() {
  const exp = Math.floor(Date.now() / 1000) + MAX_AGE;
  return `${COOKIE}=${exp}.${sign(exp)}; Max-Age=${MAX_AGE}; Path=/; HttpOnly; Secure; SameSite=Lax`;
}

function readCookie(req, name) {
  const all = String(req.headers.cookie || '').split(';');
  for (const c of all) {
    const i = c.indexOf('=');
    if (i > 0 && c.slice(0, i).trim() === name) return c.slice(i + 1).trim();
  }
  return '';
}

function isUnlocked(req) {
  if (!configured()) return false;
  const v = readCookie(req, COOKIE);
  const [exp, mac] = v.split('.');
  if (!/^\d{9,11}$/.test(exp || '') || Number(exp) < Date.now() / 1000) return false;
  const a = Buffer.from(mac || '', 'base64url'), b = Buffer.from(sign(exp), 'base64url');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/* Client IP. On Vercel the platform sets these headers (clients cannot forge them there).
   Locally, only the socket address is trusted. */
function clientIp(req) {
  if (process.env.VERCEL) {
    const ip = req.headers['x-real-ip'] || String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    if (ip) return String(ip);
  }
  return (req.socket && req.socket.remoteAddress) || 'unknown';
}

/* Rate limit in a shared store: Upstash Redis REST (also what Vercel KV exposes).
   Without one configured it falls back to memory, which is per instance: fine for
   local development only. */
const mem = new Map();
let warned = false;
async function countTry(ip) {
  const key = 'pp:unlock:' + crypto.createHash('sha256').update(ip).digest('hex').slice(0, 32);
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (url && token) {
    const call = async (cmd) => {
      const r = await fetch(url.replace(/\/$/, ''), { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(cmd) });
      if (!r.ok) throw new Error(`rate store ${r.status}`);
      return (await r.json()).result;
    };
    const n = Number(await call(['INCR', key]));
    if (n === 1) await call(['EXPIRE', key, String(WINDOW)]);
    return n;
  }
  if (process.env.VERCEL && !warned) { warned = true; console.warn('No shared rate-limit store configured (UPSTASH_REDIS_REST_URL / _TOKEN). Using per-instance memory.'); }
  const now = Date.now();
  let e = mem.get(key);
  if (!e || e.reset < now) { e = { n: 0, reset: now + WINDOW * 1000 }; mem.set(key, e); }
  e.n++;
  if (mem.size > 10000) for (const [k, v] of mem) if (v.reset < now) mem.delete(k);
  return e.n;
}

/* Requests must come from this site: blocks other sites from posting guesses through a visitor's browser */
function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try { return new URL(origin).host === req.headers.host; } catch (e) { return false; }
}

async function readJson(req, limit = 2048) {
  if (req.body !== undefined && req.body !== null) {          // already parsed by the platform
    if (Buffer.isBuffer(req.body)) return JSON.parse(req.body.toString('utf8') || '{}');
    if (typeof req.body === 'string') return JSON.parse(req.body || '{}');
    return req.body;
  }
  const chunks = [];
  let n = 0;
  for await (const c of req) {
    n += c.length;
    if (n > limit) throw new Error('body too large');
    chunks.push(c);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

/* Locked project content lives only on the server:
   content/private/projects.private.json (git-ignored), or the PRIVATE_PROJECTS_B64
   environment variable when that folder is not deployed (`npm run pack-private`). */
let cache = null;
function privateProjects() {
  if (cache) return cache;
  try {
    cache = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'content', 'private', 'projects.private.json'), 'utf8'));
  } catch (e) {
    const b64 = process.env.PRIVATE_PROJECTS_B64;
    if (b64) { try { cache = JSON.parse(Buffer.from(b64, 'base64').toString('utf8')); } catch (err) { cache = null; } }
  }
  return cache;
}

module.exports = { send, configured, verifyPassword, unlockCookie, isUnlocked, clientIp, countTry, sameOrigin, readJson, privateProjects, LIMIT, WINDOW };
