(() => {
  'use strict';

  const SITE = window.SITE || {};
  const STORY = SITE.story || {};
  const PROJECTS = Array.isArray(SITE.projects) ? SITE.projects : [];
  const root = document.documentElement;
  const body = document.body;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const smooth = (t) => t * t * (3 - 2 * t);
  const smoothstep = (a, b, x) => smooth(clamp01((x - a) / (b - a)));
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const F = (n) => new Float32Array(n);

  /* ==========================================================
     Theme toggle
     ========================================================== */
  const modeBtn = document.querySelector('.mode');
  let starRGB = '255,255,255';
  const ink = { r: 1, g: 1, b: 1, tr: 1, tg: 1, tb: 1 };

  function readColors() {
    const cs = getComputedStyle(root);
    starRGB = cs.getPropertyValue('--star').trim() || '255,255,255';
    const h = (cs.getPropertyValue('--particle').trim() || '#ffffff').replace('#', '');
    if (h.length === 6) {
      ink.tr = parseInt(h.slice(0, 2), 16) / 255;
      ink.tg = parseInt(h.slice(2, 4), 16) / 255;
      ink.tb = parseInt(h.slice(4, 6), 16) / 255;
    }
  }

  function setTheme(theme) {
    root.dataset.theme = theme;
    modeBtn.setAttribute('aria-pressed', String(theme === 'dark'));
    try { localStorage.setItem('theme', theme); } catch (e) {}
    readColors();
    drawStars();
  }
  modeBtn.addEventListener('click', () => setTheme(root.dataset.theme === 'dark' ? 'light' : 'dark'));
  modeBtn.setAttribute('aria-pressed', String(root.dataset.theme !== 'light'));

  /* ==========================================================
     Elements
     ========================================================== */
  const frame = document.querySelector('.frame');
  const stage = document.querySelector('.stage');
  const chrome = document.querySelector('.chrome');
  const starCanvas = document.querySelector('.stars');
  const field = document.querySelector('.glyph');
  const captionEl = document.querySelector('.caption');
  const cue = document.querySelector('.scroll-cue');
  const track = document.querySelector('.story__track');
  const faces = {
    tlHome: document.querySelector('.hud--tl .hud__face--home'),
    tlProj: document.querySelector('.hud--tl .hud__face--proj'),
    trHome: document.querySelector('.hud--tr .hud__face--home'),
    trProj: document.querySelector('.hud--tr .hud__face--proj'),
    br: document.querySelector('.hud--br .hud__face'),
  };
  const sctx = starCanvas.getContext('2d');
  const GLYPH = field.dataset.glyph || 'a';
  const R = window.FieldRenderer.create(field);
  const STRIDE = window.FieldRenderer.STRIDE;

  let W = 0, H = 0, DPR = 1, SW = 0, SH = 0, D = 1;

  function sizeCanvases() {
    const r = frame.getBoundingClientRect();
    W = r.width; H = r.height;
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    D = H / (2 * Math.tan((17.5 * Math.PI) / 180));   // 35° vertical FOV
    R.resize(W, H, DPR);
    const sr = starCanvas.getBoundingClientRect();
    SW = sr.width; SH = sr.height;
    starCanvas.width = Math.round(SW * DPR);
    starCanvas.height = Math.round(SH * DPR);
    sctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  /* ---------- Background starfield (static, faint) ---------- */
  let stars = [];
  function makeStars() {
    const n = Math.round((SW * SH) / 2600);
    stars = Array.from({ length: n }, () => ({
      x: Math.random() * SW, y: Math.random() * SH,
      r: Math.random() < 0.92 ? 0.5 : 0.9, a: 0.03 + Math.random() * 0.14,
    }));
  }
  function drawStars() {
    sctx.clearRect(0, 0, SW, SH);
    for (const s of stars) {
      sctx.fillStyle = `rgba(${starRGB},${s.a})`;
      sctx.fillRect(s.x, s.y, s.r, s.r);
    }
  }

  /* ==========================================================
     Particles — one constant set for every scene
     ========================================================== */
  let N = 0;
  let seedX, seedW, dX, dY, dZ, bright, ex, mob, jx, jy, ph, ph2, amp, delay, spin;
  let px, py, lastA;                         // glided screen position + drawn alpha
  let cur, snap, TA, TB, G, O;               // target sets (x y z a h r g b k)
  let out;                                   // GPU buffer

  const makeSet = () => ({ x: F(N), y: F(N), z: F(N), a: F(N), h: F(N), r: F(N), g: F(N), b: F(N), k: F(N) });

  function glyphSize() {
    if (W < 760) return Math.min(W * 0.56, H * 0.38);
    return Math.min(W * 0.44, H * 0.44, 560);
  }

  function initParticles() {
    N = W < 768 ? 3500 : 8000;
    seedX = F(N); seedW = F(N); dX = F(N); dY = F(N); dZ = F(N); bright = F(N);
    ex = F(N); mob = F(N); jx = F(N); jy = F(N); ph = F(N); ph2 = F(N); amp = F(N); delay = F(N); spin = F(N);
    px = F(N); py = F(N); lastA = F(N);
    cur = makeSet(); snap = makeSet(); TA = makeSet(); TB = makeSet(); G = makeSet(); O = makeSet();
    out = new Float32Array(N * STRIDE);
    const B = [0.5, 0.75, 1];
    for (let i = 0; i < N; i++) {
      seedX[i] = Math.random();
      seedW[i] = Math.random();
      const th = Math.random() * Math.PI * 2, z = Math.random() * 2 - 1, s = Math.sqrt(1 - z * z);
      dX[i] = s * Math.cos(th); dY[i] = s * Math.sin(th); dZ[i] = z;
      bright[i] = B[(Math.random() * 3) | 0];
      mob[i] = 0.55 + Math.random() * 0.9;
      jx[i] = gauss(); jy[i] = gauss();
      ph[i] = Math.random() * Math.PI * 2; ph2[i] = Math.random() * Math.PI * 2;
      amp[i] = 0.2 + Math.random() * 0.7;
      delay[i] = Math.random() * 0.5;
      spin[i] = (Math.random() < 0.5 ? -1 : 1) * (0.6 + Math.random() * 0.8);
      px[i] = W / 2 + gauss() * 4; py[i] = H / 2 + gauss() * 4;
    }
  }

  /* ==========================================================
     Storyboard
     ----------------------------------------------------------
     Home is a list of keyframe shapes. Scroll scrubs the morph
     between neighbours (forwards and backwards); each keyframe
     also has a "hold" where it lives on its own. Lengths are in
     vh. After the last one, each project is one snapped step.
       burst — all dots leave together, swell, condense
       sweep — a front travels across; ahead old shape, behind new
       zoom  — continuous (camera moving), no scatter
     ========================================================== */
  const SCROLL_SCALE = 0.85;
  let KF = [], PS = [], MONO = null;
  let homeEnd = 0, slots = [];

  function buildScenes() {
    const Sh = window.Shapes;
    const C = { W, H, N, D, glyph: GLYPH, glyphSize: glyphSize() };
    MONO = Sh.mono(C);
    const lay = Sh.waveLayout(C);
    KF = [
      { s: MONO, hold: 55, cap: 0 },
      { s: Sh.monoZoom(C, MONO), type: 'zoom', in: 70, hold: 5, cap: 1 },
      { s: Sh.noise(C), type: 'zoom', in: 55, hold: 60, cap: 2 },
      { s: Sh.sphere(C), type: 'burst', in: 60, hold: 55, cap: 3 },
      { s: Sh.cards(C, 2), type: 'sweep', dir: [-1, 0, 0], in: 60, hold: 25, cap: 4 },
      { s: Sh.cards(C, 4), type: 'sweep', dir: [-1, 0, 0], in: 45, hold: 25, cap: 4 },
      { s: Sh.cards(C, 8), type: 'sweep', dir: [-1, 0, 0], in: 45, hold: 35, cap: 4 },
      { s: Sh.arrow(C, 0), type: 'burst', in: 50, hold: 20, cap: 5 },
      { s: Sh.arrow(C, 1), type: 'sweep', dir: [0, 1, 0], in: 40, hold: 20, cap: 5 },
      { s: Sh.arrow(C, 2), type: 'sweep', dir: [0, 1, 0], in: 40, hold: 35, cap: 5 },
      { s: Sh.wave(C, lay, true), type: 'burst', in: 50, hold: 10, cap: 6 },
      { s: Sh.wave(C, lay, false), type: 'sweep', dir: [1, 0, 0], in: 60, hold: 45, cap: 6 },
      { s: Sh.code(C, STORY.code), type: 'burst', in: 50, hold: 110, cap: 7 },
      { s: Sh.tunnel(C), type: 'burst', in: 60, hold: 80, cap: 8 },
    ];
    for (let k = 1; k < KF.length; k++) {
      if (KF[k].type === 'sweep') Sh.pairByRank(KF[k - 1].s, KF[k].s, KF[k].dir, N);
    }
    PS = PROJECTS.map((_, j) => Sh.project(C, j));
    layoutTrack();
  }

  function layoutTrack() {
    const u = (innerHeight / 100) * SCROLL_SCALE;
    let y = 0;
    KF.forEach((k, i) => {
      k.y0 = y; y += (i ? k.in : 0) * u;
      k.y1 = y; y += k.hold * u;
      k.y2 = y;
    });
    homeEnd = y;
    const vh = innerHeight;
    slots = PROJECTS.map((_, j) => homeEnd + (j + 0.5) * vh);
    track.style.height = `${Math.round(homeEnd + Math.max(1, PROJECTS.length) * vh + vh)}px`;
  }

  function locate(s) {
    for (let k = 0; k < KF.length; k++) {
      const f = KF[k];
      if (s < f.y2 || k === KF.length - 1) {
        if (k > 0 && s < f.y1) return { k, morph: true, p: clamp01((s - f.y0) / (f.y1 - f.y0)) };
        return { k, morph: false, q: clamp01((s - f.y1) / Math.max(1, f.y2 - f.y1)) };
      }
    }
    return { k: 0, morph: false, q: 0 };
  }

  /* ---------- Pointer (whole window) ---------- */
  const pointer = { x: -1e4, y: -1e4, sx: -1e4, sy: -1e4, inside: false, strength: 0, nx: 0, ny: 0 };
  window.addEventListener('pointermove', (e) => {
    const r = frame.getBoundingClientRect();
    pointer.x = e.clientX - r.left;
    pointer.y = e.clientY - r.top;
    const inside = pointer.x >= 0 && pointer.y >= 0 && pointer.x <= r.width && pointer.y <= r.height;
    if (inside && !pointer.inside) { pointer.sx = pointer.x; pointer.sy = pointer.y; }
    pointer.inside = inside;
    pointer.nx = inside ? pointer.x / r.width - 0.5 : 0;
    pointer.ny = inside ? pointer.y / r.height - 0.5 : 0;
  }, { passive: true });
  root.addEventListener('pointerleave', () => { pointer.inside = false; pointer.nx = pointer.ny = 0; });

  /* ---------- Scene 1: the monogram with the hover spread ----------
     Excitement eases toward a wide gaussian of cursor proximity;
     excited particles drift in a smooth flow field plus a loose
     random scatter. Slow release → it lingers, then settles. */
  const INTRO = 1.7, INTRO_TOTAL = INTRO + 0.5;
  let hover = { mX: 0, mY: 0 };

  function fillMono(T, t, introT) {
    const M = MONO, SIZE = M.size;
    const ps = pointer.strength;
    const SIGMA = SIZE * 0.3, inv2s2 = 1 / (2 * SIGMA * SIGMA), cutoff2 = SIGMA * SIGMA * 9;
    const FLOW = SIZE * 0.08, SCATTER = SIZE * 0.22, WANDER = SIZE * 0.07;
    const ATTACK = 0.15, RELEASE = 0.016;
    const introDone = reduceMotion || introT > INTRO_TOTAL;
    for (let i = 0; i < N; i++) {
      let target = 0;
      if (ps > 0.002) {
        const ddx = M.x[i] - hover.mX, ddy = M.y[i] - hover.mY;
        const dd = ddx * ddx + ddy * ddy;
        if (dd < cutoff2) target = Math.exp(-dd * inv2s2) * ps;
      }
      const e0 = ex[i];
      const e = (ex[i] = e0 + (target - e0) * (target > e0 ? ATTACK : RELEASE));
      let hx = M.x[i], hy = M.y[i];
      if (e > 0.001) {
        const m = e * mob[i];
        const fx = Math.sin(M.y[i] * 0.011 + t * 0.45) + Math.sin(M.x[i] * 0.017 - t * 0.3 + 1.7) * 0.6;
        const fy = Math.cos(M.x[i] * 0.012 - t * 0.4) + Math.cos(M.y[i] * 0.019 + t * 0.35 + 0.9) * 0.6;
        const wa = ph[i] + t * 0.5;
        hx += (fx * FLOW + jx[i] * SCATTER + Math.cos(wa) * WANDER) * m;
        hy += (fy * FLOW + jy[i] * SCATTER + Math.sin(wa * 1.2) * WANDER) * m;
      }
      if (!introDone) {                     // intro: spiral out from the centre
        const q = easeOutCubic(clamp01((introT - delay[i]) / INTRO));
        const ang = (1 - q) * spin[i], ca = Math.cos(ang), sa = Math.sin(ang);
        const rx = hx * ca - hy * sa, ry = hx * sa + hy * ca;
        hx = rx * q; hy = ry * q;
      }
      T.x[i] = hx; T.y[i] = hy; T.z[i] = 0; T.a[i] = 1; T.h[i] = 0; T.k[i] = 0;
    }
  }

  function fillScene(S, T, t, q, introT) {
    if (S === MONO) return fillMono(T, t, introT);
    if (S.fill) { S.fill(T, t, q); T.k.fill(0); return; }
    T.x.set(S.x); T.y.set(S.y); T.z.set(S.z);
    T.a.fill(1); T.h.fill(0); T.k.fill(0);
  }

  /* ---------- Morph A → B (CPU twin of the reference shader) ---------- */
  function morph(A, B, p, type, dir, O) {
    if (reduceMotion) p = p < 0.5 ? 0 : 1;
    const sweep = type === 'sweep', zoom = type === 'zoom';
    let half = 1;
    if (sweep) {
      for (let i = 0; i < N; i++) half = Math.max(half, Math.abs(B.x[i] * dir[0] + B.y[i] * dir[1] + B.z[i] * dir[2]));
    }
    const SC = H * (sweep ? 0.22 * 0.12 : 0.22);
    for (let i = 0; i < N; i++) {
      let raw;
      if (zoom) raw = p;
      else if (sweep) {
        const f = clamp01(((B.x[i] * dir[0] + B.y[i] * dir[1] + B.z[i] * dir[2]) / half) * 0.5 + 0.5);
        raw = clamp01((p - (f * 0.7 + seedX[i] * 0.05)) / 0.25);
      } else raw = clamp01((p - seedX[i] * 0.25) / 0.75);
      const t = zoom ? smooth(raw) : easeInOut(raw);
      const air = zoom ? 0 : Math.sin(raw * Math.PI);
      const m = SC * air * (0.2 + 0.8 * seedW[i] * seedW[i]);
      O.x[i] = lerp(A.x[i], B.x[i], t) + dX[i] * m;
      O.y[i] = lerp(A.y[i], B.y[i], t) + dY[i] * m;
      O.z[i] = lerp(A.z[i], B.z[i], t) + dZ[i] * m;
      O.a[i] = lerp(A.a[i], B.a[i], t);
      const ah = A.h[i], bh = B.h[i];
      O.h[i] = lerp(ah, bh, t);
      O.r[i] = lerp(ah > 0 ? A.r[i] : B.r[i], bh > 0 ? B.r[i] : A.r[i], t);
      O.g[i] = lerp(ah > 0 ? A.g[i] : B.g[i], bh > 0 ? B.g[i] : A.g[i], t);
      O.b[i] = lerp(ah > 0 ? A.b[i] : B.b[i], bh > 0 ? B.b[i] : A.b[i], t);
      O.k[i] = sweep ? air : Math.max(A.k[i], B.k[i]) * (1 - air);
    }
  }

  function copySet(src, dst) {
    for (const key of ['x', 'y', 'z', 'a', 'h', 'r', 'g', 'b', 'k']) dst[key].set(src[key]);
  }

  /* ==========================================================
     Caption text = dust
     ----------------------------------------------------------
     DOM text is redrawn offscreen at 2× and sampled to points.
       0–120 ms   crisp text → points, edges fray
       120–300    points diffuse into a soft lens the text's shape
       300–500    the lens takes the new text's shape, condenses
       500–600    letters sharpen; crisp DOM text returns
     ========================================================== */
  function sampleTextPoints(el, max = 12000) {
    const cr = field.getBoundingClientRect();
    const words = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      if (!parent) continue;
      const cs = getComputedStyle(parent);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      const re = /\S+/g;
      let m;
      while ((m = re.exec(node.data))) {
        const r = document.createRange();
        r.setStart(node, m.index); r.setEnd(node, m.index + m[0].length);
        const rc = r.getBoundingClientRect();
        if (rc.width < 1) continue;
        words.push({ t: m[0], x: rc.left - cr.left, y: rc.top - cr.top, w: rc.width, h: rc.height, font, ls: cs.letterSpacing });
      }
    }
    if (!words.length) return null;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const w of words) {
      minX = Math.min(minX, w.x); minY = Math.min(minY, w.y);
      maxX = Math.max(maxX, w.x + w.w + 8); maxY = Math.max(maxY, w.y + w.h);
    }
    const S = 2, pad = 4;
    const cw = Math.ceil((maxX - minX + pad * 2) * S), chh = Math.ceil((maxY - minY + pad * 2) * S);
    const c = document.createElement('canvas');
    c.width = cw; c.height = chh;
    const o = c.getContext('2d', { willReadFrequently: true });
    o.scale(S, S);
    o.fillStyle = '#fff';
    o.textBaseline = 'middle';
    for (const w of words) {
      o.font = w.font;
      if ('letterSpacing' in o && w.ls && w.ls !== 'normal') o.letterSpacing = w.ls;
      o.fillText(w.t, w.x - minX + pad, w.y - minY + pad + w.h / 2);
    }
    const d = o.getImageData(0, 0, cw, chh).data;
    const xs = [], ys = [];
    for (let y = 0; y < chh; y++) {
      for (let x = 0; x < cw; x++) {
        if (d[(y * cw + x) * 4 + 3] > 100) { xs.push(minX - pad + (x + 0.5) / S); ys.push(minY - pad + (y + 0.5) / S); }
      }
    }
    let n = xs.length;
    if (!n) return null;
    const keep = Math.min(1, max / n);
    const X = [], Y = [];
    for (let i = 0; i < n; i++) if (keep >= 1 || Math.random() < keep) { X.push(xs[i]); Y.push(ys[i]); }
    n = X.length;
    return {
      n, x: Float32Array.from(X), y: Float32Array.from(Y),
      minX, maxX: maxX - 8, cx: (minX + maxX - 8) / 2, cy: (minY + maxY) / 2, w: maxX - 8 - minX, h: maxY - minY,
    };
  }

  const dust = { active: false, n: 0, t0: 0, ax: null, ay: null, bx: null, by: null, lax: null, lay: null, lbx: null, lby: null, nx: null, ny: null, sz: null, cx: null, cy: null, hasA: false, hasB: false, hues: null, minX: 0, w: 1 };
  const DUST_MS = 600;
  let dustOut = new Float32Array(12000 * STRIDE);

  function lensOf(P, out, k) {
    // a soft horizontal lens with the text's footprint (two-tier text → two-tier cloud)
    out[0] = P.cx + (P.x[k] - P.cx) * 1.0 + gauss() * 6;
    out[1] = P.cy + (P.y[k] - P.cy) * 0.3 + gauss() * 10;
  }

  function startDust(A, B, hues) {
    if (!A && !B) { dust.active = false; return; }
    const n = Math.min(12000, Math.max(A ? A.n : 0, B ? B.n : 0));
    const mk = () => new Float32Array(n);
    Object.assign(dust, {
      active: true, n, t0: performance.now(), hasA: !!A, hasB: !!B, hues,
      ax: mk(), ay: mk(), bx: mk(), by: mk(), lax: mk(), lay: mk(), lbx: mk(), lby: mk(), nx: mk(), ny: mk(), sz: mk(),
      cx: mk(), cy: mk(),
    });
    const ref = B || A;
    dust.minX = ref.minX; dust.w = Math.max(1, ref.w);
    if (dustOut.length < n * STRIDE) dustOut = new Float32Array(n * STRIDE);
    const tmp = [0, 0];
    for (let i = 0; i < n; i++) {
      if (A) { const k = i % A.n; dust.ax[i] = A.x[k]; dust.ay[i] = A.y[k]; lensOf(A, tmp, k); dust.lax[i] = tmp[0]; dust.lay[i] = tmp[1]; }
      if (B) { const k = i % B.n; dust.bx[i] = B.x[k]; dust.by[i] = B.y[k]; lensOf(B, tmp, k); dust.lbx[i] = tmp[0]; dust.lby[i] = tmp[1]; }
      if (!A) { dust.ax[i] = dust.lax[i] = dust.lbx[i]; dust.ay[i] = dust.lay[i] = dust.lby[i]; }
      if (!B) { dust.bx[i] = dust.lbx[i] = dust.lax[i]; dust.by[i] = dust.lby[i] = dust.lay[i]; }
      dust.nx[i] = gauss(); dust.ny[i] = gauss();
      dust.sz[i] = (0.5 + Math.random() * 0.3) * (DPR < 1.5 ? 1.5 : 1);
    }
  }

  // Current dust positions, used as the start when a caption changes mid-flight
  function dustAsPoints() {
    if (!dust.active || !dust.n) return null;
    const n = dust.n, x = new Float32Array(n), y = new Float32Array(n);
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < n; i++) {
      x[i] = dustOut[i * STRIDE]; y[i] = dustOut[i * STRIDE + 1];
      minX = Math.min(minX, x[i]); maxX = Math.max(maxX, x[i]); minY = Math.min(minY, y[i]); maxY = Math.max(maxY, y[i]);
    }
    if (!dust.hasB && performance.now() - dust.t0 > DUST_MS * 0.5) return null;   // already fading out
    return { n, x, y, minX, maxX, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, w: maxX - minX, h: maxY - minY };
  }

  function stepDust(now) {
    if (!dust.active) return 0;
    const u = (now - dust.t0) / DUST_MS;
    if (u >= 1) {
      dust.active = false;
      captionEl.classList.remove('is-dust');
      captionEl.classList.add('is-crisp');
      return 0;
    }
    const fray = (u < 0.12 ? u / 0.12 : u < 0.5 ? 1 : 1 - (u - 0.5) / 0.1) * 1.4;
    const fade = !dust.hasA ? smoothstep(0.1, 0.3, u) : !dust.hasB ? 1 - smoothstep(0.3, 0.5, u) : 1;
    const light = root.dataset.theme === 'light';
    const hu = dust.hues;
    const k1 = smoothstep(0.3, 0.4, u), k2 = smoothstep(0.36, 0.5, u);
    const kA = smoothstep(0.12, 0.3, u);
    let c = 0;
    for (let i = 0; i < dust.n; i++) {
      let x, y;
      if (u < 0.12) { x = dust.ax[i]; y = dust.ay[i]; }
      else if (u < 0.3) { x = lerp(dust.ax[i], dust.lax[i], kA); y = lerp(dust.ay[i], dust.lay[i], kA); }
      else if (u < 0.5) {
        const lx = lerp(dust.lax[i], dust.lbx[i], k1), ly = lerp(dust.lay[i], dust.lby[i], k1);
        x = lerp(lx, dust.bx[i], k2); y = lerp(ly, dust.by[i], k2);
      } else { x = dust.bx[i]; y = dust.by[i]; }
      x += dust.nx[i] * fray + Math.sin(now * 0.02 + i) * fray * 0.3;
      y += dust.ny[i] * fray;
      const o = c * STRIDE;
      dustOut[o] = x; dustOut[o + 1] = y; dustOut[o + 2] = dust.sz[i]; dustOut[o + 3] = 0.92 * fade;
      if (hu) {
        const t = clamp01((x - dust.minX) / dust.w), m = light ? 0.75 : 1;
        dustOut[o + 4] = lerp(hu[0][0], hu[1][0], t) * m; dustOut[o + 5] = lerp(hu[0][1], hu[1][1], t) * m; dustOut[o + 6] = lerp(hu[0][2], hu[1][2], t) * m;
      } else { dustOut[o + 4] = ink.r; dustOut[o + 5] = ink.g; dustOut[o + 6] = ink.b; }
      c++;
    }
    return c;
  }

  /* Scroll-cue puff: the arrow breaks into dust when scrolling starts */
  const puff = { n: 0, t0: 0, x: null, y: null, vx: null, vy: null };
  function startPuff() {
    if (reduceMotion) return;
    const cr = field.getBoundingClientRect(), r = cue.getBoundingClientRect();
    if (!r.width) return;
    const n = 140, cx = r.left - cr.left + r.width / 2, top = r.top - cr.top, h = r.height;
    Object.assign(puff, { n, t0: performance.now(), x: F(n), y: F(n), vx: F(n), vy: F(n) });
    for (let i = 0; i < n; i++) {
      if (i < 90) { puff.x[i] = cx; puff.y[i] = top + (i / 90) * h * 0.92; }
      else { const s = (i - 90) / 50, side = i % 2 ? 1 : -1; puff.x[i] = cx + side * (1 - s) * r.width * 0.32; puff.y[i] = top + h * (0.78 + s * 0.16); }
      puff.vx[i] = gauss() * 14; puff.vy[i] = gauss() * 10 - 6;
    }
  }
  function stepPuff(now, offset) {
    if (!puff.n) return 0;
    const u = (now - puff.t0) / 550;
    if (u >= 1) { puff.n = 0; return 0; }
    if (dustOut.length < (offset + puff.n) * STRIDE) {
      const bigger = new Float32Array((offset + puff.n) * STRIDE);
      bigger.set(dustOut.subarray(0, offset * STRIDE));
      dustOut = bigger;
    }
    const e = easeOutCubic(u);
    for (let i = 0; i < puff.n; i++) {
      const o = (offset + i) * STRIDE;
      dustOut[o] = puff.x[i] + puff.vx[i] * e; dustOut[o + 1] = puff.y[i] + puff.vy[i] * e;
      dustOut[o + 2] = 0.9; dustOut[o + 3] = 0.7 * (1 - u);
      dustOut[o + 4] = ink.r; dustOut[o + 5] = ink.g; dustOut[o + 6] = ink.b;
    }
    return puff.n;
  }

  /* ---------- Caption content ---------- */
  let capKey = null;
  let capBox = null;                         // dims field dots behind the text

  function renderCaption(c) {
    captionEl.textContent = '';
    if (c.kind === 'home') {
      if (!c.text) return;
      const p = document.createElement('p');
      p.className = 'caption__text';
      c.text.split('\n').forEach((line, i) => {
        if (i) p.appendChild(document.createElement('br'));
        p.appendChild(document.createTextNode(line));
      });
      captionEl.appendChild(p);
      return;
    }
    const pr = c.p;
    const soon = /soon/i.test(pr.status || '');
    const link = !soon && /^https?:\/\//.test(pr.url || '');
    const title = document.createElement(link ? 'a' : 'p');
    title.className = 'caption__title';
    if (link) { title.href = pr.url; title.target = '_blank'; title.rel = 'noopener'; }
    title.appendChild(document.createTextNode(pr.title || ''));
    if (soon) {
      const b = document.createElement('span');
      b.className = 'badge';
      b.innerHTML = '<span class="badge__ring" aria-hidden="true"></span>';
      b.appendChild(document.createTextNode(pr.status));
      title.appendChild(b);
    } else {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('class', 'caption__arrow');
      svg.setAttribute('viewBox', '0 0 22 12');
      svg.setAttribute('aria-hidden', 'true');
      svg.innerHTML = '<path class="a1" d="M1 6h3"/><path class="a2" d="M6 6h14"/><path class="a3" d="M15 1.5 20 6l-5 4.5"/>';
      title.appendChild(svg);
    }
    captionEl.appendChild(title);
    if (pr.line) {
      const l = document.createElement('p');
      l.className = 'caption__line';
      l.textContent = pr.line;
      captionEl.appendChild(l);
    }
  }

  function measureCapBox(P) {
    if (!P) { capBox = null; return; }
    capBox = { cx: P.cx, cy: P.cy, hw: P.w / 2 + 14, hh: Math.max(P.h / 2 + 12, 22) };
  }

  function setCaption(c, key) {
    if (key === capKey) return;
    const first = capKey === null;
    capKey = key;
    const A = dust.active ? dustAsPoints() : (!first && captionEl.textContent.trim() ? sampleTextPoints(captionEl) : null);
    renderCaption(c);
    captionEl.classList.remove('is-crisp');
    const empty = !captionEl.textContent.trim();
    if (reduceMotion || first) {
      captionEl.classList.remove('is-dust');
      captionEl.classList.remove('is-fade'); void captionEl.offsetWidth; captionEl.classList.add('is-fade', 'is-crisp');
      measureCapBox(empty ? null : sampleTextPoints(captionEl, 400));
      return;
    }
    captionEl.classList.add('is-dust');
    const B = empty ? null : sampleTextPoints(captionEl);
    startDust(A, B, c.kind === 'proj' ? window.Shapes.PROJECT_HUES[c.j % window.Shapes.PROJECT_HUES.length] : null);
    measureCapBox(B);
  }

  /* ==========================================================
     Chrome: corner faces, nav (Home / Work / Resume)
     ========================================================== */
  const nav = document.querySelector('.nav');
  const navWork = nav.querySelector('.nav__work-inner');
  const groups = [];
  PROJECTS.forEach((p, j) => {
    const name = p.group || 'Work';
    let g = groups.find((x) => x.name === name);
    if (!g) {
      const el = document.createElement('div');
      el.className = 'nav__group';
      const label = document.createElement('span');
      label.className = 'nav__glabel';
      label.textContent = name;
      const rail = document.createElement('span');
      rail.className = 'nav__rail';
      rail.setAttribute('aria-hidden', 'true');
      el.append(label, rail);
      navWork.appendChild(el);
      g = { name, el, rail, items: [] };
      groups.push(g);
    }
    const a = document.createElement('a');
    a.className = 'nav__sub';
    a.href = '#work';
    a.dataset.proj = String(j);
    a.textContent = p.title || `Project ${j + 1}`;
    g.el.appendChild(a);
    g.items.push({ j, a });
  });

  // Screen-reader / search copy of the story
  const srCaps = document.querySelector('.sr-captions');
  (STORY.captions || []).filter(Boolean).forEach((c) => {
    const li = document.createElement('li');
    li.textContent = c.replace(/\n/g, ' ');
    srCaps.appendChild(li);
  });
  const srProj = document.querySelector('.sr-projects');
  PROJECTS.forEach((p) => {
    const li = document.createElement('li');
    const t = document.createElement(/^https?:\/\//.test(p.url || '') ? 'a' : 'span');
    if (t.tagName === 'A') { t.href = p.url; t.rel = 'noopener'; }
    t.textContent = p.title || '';
    li.append(t, document.createTextNode(` — ${p.line || ''} (${[p.role, p.year].filter(Boolean).join(', ')})`));
    srProj.appendChild(li);
  });

  function setFace(el, show) {
    if (!el) return;
    el.classList.toggle('is-out', !show);
    el.setAttribute('aria-hidden', String(!show));
  }
  function fillProjFaces(p) {
    const put = (el, a, b) => { const ps = el.querySelectorAll('p'); ps[0].textContent = a || ''; ps[1].textContent = b || ''; };
    put(faces.tlProj, p.group, p.role);
    put(faces.trProj, p.year, p.status);
  }

  let shown = { key: null };
  let faceTimer = 0;
  function applyChrome(key, j) {
    if (shown.key === key) return;
    const prev = shown.key;
    shown.key = key;
    const work = key !== 'home';
    body.classList.toggle('is-work', work);
    navItems.forEach((a) => a.classList.toggle('is-active', a.dataset.section === (work ? 'work' : 'home')));
    const p = work ? PROJECTS[j] : null;
    body.classList.toggle('has-link', !!(p && !/soon/i.test(p.status || '') && /^https?:\/\//.test(p.url || '')));

    // nav: active project, rails
    const gi = work ? groups.findIndex((g) => g.items.some((it) => it.j === j)) : -1;
    groups.forEach((g, k) => {
      g.el.classList.toggle('is-current', k === gi);
      g.el.classList.toggle('is-done', gi >= 0 && k < gi);
      g.items.forEach((it) => it.a.classList.toggle('is-active', work && it.j === j));
    });
    if (gi >= 0) requestAnimationFrame(() => {
      const g = groups[gi], it = g.items.find((x) => x.j === j);
      const rr = g.rail.getBoundingClientRect(), ar = it.a.getBoundingClientRect();
      g.rail.style.setProperty('--fill', `${Math.max(0, ar.top + ar.height / 2 - rr.top)}px`);
    });

    // corner text: old slides out toward its corner, new returns
    clearTimeout(faceTimer);
    if (prev === null) {
      [faces.tlHome, faces.trHome, faces.br].forEach((f) => setFace(f, !work));
      [faces.tlProj, faces.trProj].forEach((f) => setFace(f, work));
      if (work) fillProjFaces(p);
      return;
    }
    [faces.tlHome, faces.trHome, faces.br, faces.tlProj, faces.trProj].forEach((f) => setFace(f, false));
    faceTimer = setTimeout(() => {
      if (work) { fillProjFaces(p); setFace(faces.tlProj, true); setFace(faces.trProj, true); }
      else [faces.tlHome, faces.trHome, faces.br].forEach((f) => setFace(f, true));
    }, 150);
  }

  /* ==========================================================
     Main loop
     ========================================================== */
  const CAM_RANGE = 18;                 // px the whole screen travels edge-to-edge
  const GLYPH_COUNTER = 0.35;           // the field moves opposite to the camera by this ratio
  let introStart = performance.now(), t0 = performance.now(), last = performance.now();
  let revealed = false, running = true, built = false;
  const cam = { x: 0, y: 0 };
  const par = { yaw: 0, pitch: 0, vy: 0, vp: 0 };
  let yawNow = 0;
  let stateKey = null, timed = null;
  let cueGone = false;

  function reveal() {
    if (revealed) return;
    revealed = true;
    body.classList.add('is-ready');
  }

  function tick(now) {
    if (!running) return;
    requestAnimationFrame(tick);
    if (!built) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = reduceMotion ? 0 : (now - t0) / 1000;
    const introT = (now - introStart) / 1000;
    const introDone = reduceMotion || introT > INTRO_TOTAL;
    if (!revealed && (reduceMotion || introT > INTRO_TOTAL * 0.8)) reveal();

    /* ----- Camera: the screen eases toward the cursor ----- */
    if (!reduceMotion) {
      cam.x = lerp(cam.x, pointer.nx * CAM_RANGE, 0.055);
      cam.y = lerp(cam.y, pointer.ny * CAM_RANGE, 0.055);
      const tf = `translate3d(${cam.x.toFixed(2)}px, ${cam.y.toFixed(2)}px, 0)`;
      stage.style.transform = tf;
      chrome.style.transform = tf;
      starCanvas.style.transform = `translate3d(${(cam.x * 0.4).toFixed(2)}px, ${(cam.y * 0.4).toFixed(2)}px, 0)`;
      // pointer parallax: ±3° extra rotation, critically damped (~0.6 s)
      const w = 8, gy = pointer.nx * 2 * 3, gp = -pointer.ny * 2 * 3;
      par.vy += (w * w * (gy - par.yaw) - 2 * w * par.vy) * dt; par.yaw += par.vy * dt;
      par.vp += (w * w * (gp - par.pitch) - 2 * w * par.vp) * dt; par.pitch += par.vp * dt;
    }
    const gX = -cam.x * (1 + GLYPH_COUNTER), gY = -cam.y * (1 + GLYPH_COUNTER);
    const cx = W / 2 + gX, cy = H / 2 + gY;

    /* ----- Where are we in the story? ----- */
    const s = window.scrollY;
    const inWork = PROJECTS.length > 0 && s >= homeEnd;
    const j = inWork ? Math.min(PROJECTS.length - 1, Math.max(0, Math.floor((s - homeEnd) / innerHeight))) : -1;
    const key = inWork ? `p${j}` : 'home';
    const st = inWork ? null : locate(s);
    const atMono = !inWork && st.k === 0 && !st.morph;

    /* ----- Hover gate (scene 1 only) ----- */
    pointer.sx = lerp(pointer.sx, pointer.x, 0.25);
    pointer.sy = lerp(pointer.sy, pointer.y, 0.25);
    hover.mX = pointer.sx - cam.x - cx;
    hover.mY = pointer.sy - cam.y - cy;
    const M = MONO;
    const HOVER_MARGIN = M.size * 0.05;
    const outD = Math.hypot(Math.max(Math.abs(hover.mX) - M.halfW, 0), Math.max(Math.abs(hover.mY) - M.halfH, 0));
    const near = clamp01(1 - outD / HOVER_MARGIN);
    pointer.strength = lerp(pointer.strength, pointer.inside && introDone && atMono ? near * near * (3 - 2 * near) : 0, 0.06);

    /* ----- Targets for this scroll position ----- */
    let yawGoal;
    if (inWork) {
      fillScene(PS[j], G, t, 0, introT);
      yawGoal = PS[j].yaw;
    } else if (st.morph) {
      const A = KF[st.k - 1], B = KF[st.k];
      fillScene(A.s, TA, t, 1, introT);
      fillScene(B.s, TB, t, 0, introT);
      morph(TA, TB, st.p, B.type, B.dir, G);
      yawGoal = lerp(A.s.yaw, B.s.yaw, smooth(st.p));
    } else {
      fillScene(KF[st.k].s, G, t, st.q, introT);
      yawGoal = KF[st.k].s.yaw;
    }
    yawNow = lerp(yawNow, yawGoal, 1 - Math.exp(-dt * 8));

    // Home ↔ work, or project → project: a timed burst from where the dots are NOW
    if (key !== stateKey) {
      if (stateKey !== null && !reduceMotion) { copySet(cur, snap); timed = { t0: now }; }
      stateKey = key;
      applyChrome(key, j);
    }
    let src = G;
    if (timed) {
      const q = (now - timed.t0) / 900;
      if (q >= 1) timed = null;
      else { morph(snap, G, q, 'burst', null, O); src = O; }
    }

    /* ----- Caption ----- */
    if (inWork) setCaption({ kind: 'proj', p: PROJECTS[j], j }, key);
    else {
      const ci = st.morph ? (st.p >= 0.5 ? KF[st.k].cap : KF[st.k - 1].cap) : KF[st.k].cap;
      const text = (STORY.captions || [])[ci] || '';
      setCaption({ kind: 'home', text }, `c${ci}`);
    }

    /* ----- Scroll cue breaks into dust once scrolling starts ----- */
    if (!cueGone && s > 8) { cueGone = true; cue.classList.add('is-gone'); startPuff(); }
    else if (cueGone && s <= 8) { cueGone = false; cue.classList.remove('is-gone'); }

    /* ----- Theme colour eases over ~0.5 s ----- */
    const kc = 1 - Math.exp(-dt / 0.12);
    ink.r = lerp(ink.r, ink.tr, kc); ink.g = lerp(ink.g, ink.tg, kc); ink.b = lerp(ink.b, ink.tb, kc);
    const light = root.dataset.theme === 'light', hm = light ? 0.75 : 1;

    /* ----- Project, glide, write the GPU buffer ----- */
    const ya = ((yawNow + par.yaw) * Math.PI) / 180, pa = (par.pitch * Math.PI) / 180;
    const cY = Math.cos(ya), sY = Math.sin(ya), cP = Math.cos(pa), sP = Math.sin(pa);
    const follow = !introDone ? 0.2 : atMono ? 0.11 : 0.2;
    const kG = 1 - Math.pow(1 - follow, dt * 60);
    const t1 = t * 0.7, t2 = t * 1.6;
    const box = capBox;
    let n = 0;
    for (let i = 0; i < N; i++) {
      // idle breathing (livelier when excited by the cursor)
      const e = ex[i];
      const a0 = reduceMotion ? 0 : amp[i] * (1 + e * 5), sp = 1 + e * 1.5;
      let x = src.x[i] + Math.sin(t1 * sp + ph[i]) * a0 + Math.sin(t2 * sp + ph2[i]) * a0 * 0.4;
      let y = src.y[i] + Math.cos(t1 * 0.9 * sp + ph[i] * 1.3) * a0 + Math.cos(t2 * sp + ph2[i]) * a0 * 0.4;
      let z = src.z[i];
      cur.x[i] = x; cur.y[i] = y; cur.z[i] = z;
      cur.a[i] = src.a[i]; cur.h[i] = src.h[i]; cur.r[i] = src.r[i]; cur.g[i] = src.g[i]; cur.b[i] = src.b[i]; cur.k[i] = 0;

      const x1 = x * cY + z * sY, z1 = -x * sY + z * cY;
      const y2 = y * cP - z1 * sP, z2 = y * sP + z1 * cP;
      const dep = D - z2;
      if (dep < D * 0.08) { lastA[i] = 0; continue; }
      const sc = D / dep;
      const X = cx + x1 * sc, Y = cy + y2 * sc;
      px[i] += (X - px[i]) * kG;
      py[i] += (Y - py[i]) * kG;
      const qx = px[i], qy = py[i];
      if (qx < -12 || qx > W + 12 || qy < -12 || qy > H + 12) { lastA[i] = 0; continue; }

      const boost = src.k[i];
      let alpha = Math.max(0.15, Math.min(1, 0.3 + 0.7 * sc * sc)) * bright[i] * src.a[i] * (1 + 0.5 * boost);
      if (box) {
        const ux = (qx - box.cx) / box.hw, uy = (qy - box.cy) / box.hh;
        alpha *= lerp(0.4, 1, smoothstep(0.85, 1.5, Math.sqrt(ux * ux + uy * uy)));
      }
      lastA[i] = alpha;
      if (alpha < 0.01) continue;
      const size = Math.min(6, Math.max(0.5, (1 + 1.3 * seedW[i] * seedW[i]) * Math.min(sc, 2.6) * (1 + 0.35 * boost)));
      const h = src.h[i];
      const o = n * STRIDE;
      out[o] = qx; out[o + 1] = qy; out[o + 2] = size; out[o + 3] = alpha;
      out[o + 4] = lerp(ink.r, src.r[i] * hm, h);
      out[o + 5] = lerp(ink.g, src.g[i] * hm, h);
      out[o + 6] = lerp(ink.b, src.b[i] * hm, h);
      n++;
    }

    R.clear();
    R.draw('field', out, n);
    const dn = stepDust(now);
    const pn = stepPuff(now, dn);
    if (dn + pn) R.draw('dust', dustOut, dn + pn);
  }

  // Pause the loop when the hero is hidden (About view)
  new IntersectionObserver(([entry]) => {
    const vis = entry.isIntersecting;
    if (vis && !running) { running = true; last = performance.now(); requestAnimationFrame(tick); }
    else if (!vis) running = false;
  }).observe(frame);

  /* ---------- Resize: rebuild every shape for the new size ---------- */
  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      const oldN = N;
      sizeCanvases();
      makeStars();
      drawStars();
      if ((W < 768 ? 3500 : 8000) !== oldN) initParticles();
      buildScenes();
      if (captionEl.textContent.trim()) measureCapBox(sampleTextPoints(captionEl, 400));
    }, 120);
  });

  /* ==========================================================
     Scrolling: snap between projects, keyboard steps, nav links
     ========================================================== */
  const smoothScroll = (top) => window.scrollTo({ top, behavior: reduceMotion ? 'auto' : 'smooth' });
  function stops() {
    return [0, ...KF.slice(1).map((k) => (k.y1 + k.y2) / 2), ...slots];
  }
  function step(dir) {
    const list = stops(), s = window.scrollY;
    let target;
    if (dir > 0) target = list.find((v) => v > s + 4);
    else target = [...list].reverse().find((v) => v < s - 4);
    if (target !== undefined) smoothScroll(target);
  }

  let snapTimer;
  window.addEventListener('scroll', () => {
    clearTimeout(snapTimer);
    snapTimer = setTimeout(() => {
      if (body.dataset.view === 'about' || !slots.length) return;
      const s = window.scrollY;
      if (s < homeEnd) return;
      const j = Math.min(slots.length - 1, Math.max(0, Math.floor((s - homeEnd) / innerHeight)));
      if (Math.abs(s - slots[j]) > 2) smoothScroll(slots[j]);
    }, 160);
  }, { passive: true });

  function openProject() {
    const p = PROJECTS[Math.max(0, Number((stateKey || '').slice(1)) || 0)];
    if (p && !/soon/i.test(p.status || '') && /^https?:\/\//.test(p.url || '')) window.open(p.url, '_blank', 'noopener');
  }

  window.addEventListener('keydown', (e) => {
    if (body.dataset.view === 'about' || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable="true"]')) return;
    if (e.key === 'ArrowDown' || e.key === 'PageDown') { e.preventDefault(); step(1); }
    else if (e.key === 'ArrowUp' || e.key === 'PageUp') { e.preventDefault(); step(-1); }
    else if (e.key === 'Enter' && body.classList.contains('is-work') && (document.activeElement === body || document.activeElement === document.documentElement)) openProject();
  });

  // The whole viewport opens the current project (not "Coming soon")
  field.addEventListener('click', () => { if (body.classList.contains('has-link')) openProject(); });

  /* ==========================================================
     Nav: glossy pill that glides + resizes to the hovered item
     ========================================================== */
  const navItems = [...nav.querySelectorAll('.nav__item')];
  const pillTargets = [...nav.querySelectorAll('.nav__item, .nav__sub')];
  const pill = document.createElement('span');
  pill.className = 'nav__pill';
  pill.setAttribute('aria-hidden', 'true');
  nav.prepend(pill);

  function placePill(el) {
    const firstShow = !nav.classList.contains('has-pill');
    if (firstShow) pill.classList.add('no-anim');   // appear in place, don't fly in from 0,0
    const nr = nav.getBoundingClientRect(), r = el.getBoundingClientRect();
    pill.style.setProperty('--x', `${r.left - nr.left}px`);
    pill.style.setProperty('--y', `${r.top - nr.top}px`);
    pill.style.setProperty('--w', `${r.width}px`);
    pill.style.setProperty('--h', `${r.height}px`);
    if (firstShow) {
      void pill.offsetWidth;
      pill.classList.remove('no-anim');
    }
    nav.classList.add('has-pill');
    pillTargets.forEach((a) => a.classList.toggle('is-hover', a === el));
  }
  function hidePill() {
    nav.classList.remove('has-pill');
    pillTargets.forEach((a) => a.classList.remove('is-hover'));
  }
  pillTargets.forEach((a) => {
    a.addEventListener('pointerenter', () => placePill(a));
    a.addEventListener('focus', () => placePill(a));
    a.addEventListener('blur', hidePill);
  });
  nav.addEventListener('pointerleave', hidePill);

  // Links scroll the story instead of jumping to anchors
  nav.addEventListener('click', (e) => {
    const a = e.target.closest('a');
    if (!a) return;
    if (a.dataset.section === 'home') { e.preventDefault(); smoothScroll(0); }
    else if (a.dataset.section === 'work') { e.preventDefault(); if (slots.length) smoothScroll(slots[0]); }
    else if (a.dataset.proj) { e.preventDefault(); smoothScroll(slots[Number(a.dataset.proj)]); }
    else if (a.getAttribute('href') === '#') e.preventDefault();
  });
  cue.addEventListener('click', (e) => { e.preventDefault(); step(1); });

  /* ---------- Boot ---------- */
  function boot() {
    readColors();
    ink.r = ink.tr; ink.g = ink.tg; ink.b = ink.tb;
    sizeCanvases();
    makeStars();
    drawStars();
    initParticles();
    buildScenes();
    built = true;
    introStart = t0 = last = performance.now();
    requestAnimationFrame(tick);
  }
  boot();

  /* ---------- Small API for the route transition (about.js) ---------- */
  window.Portfolio = {
    // Visible particle positions in viewport coords, at most `max` of them
    glyphPoints(max) {
      if (!N) return [];
      const r = field.getBoundingClientRect();
      const step = Math.max(1, Math.ceil(N / max));
      const pts = [];
      for (let i = 0; i < N; i += step) if (lastA[i] > 0.08) pts.push(r.left + px[i], r.top + py[i]);
      return pts;
    },
    // Back on Home: start from the top, particles re-form from the centre
    replayIntro() {
      const w0 = W, h0 = H;
      sizeCanvases();
      makeStars();
      drawStars();
      if (!N) return;
      if (W !== w0 || H !== h0) buildScenes();
      for (let i = 0; i < N; i++) {
        px[i] = W / 2 + gauss() * 4;
        py[i] = H / 2 + gauss() * 4;
        ex[i] = 0;
      }
      stateKey = null; timed = null; shown.key = null;
      capKey = null; dust.active = false; captionEl.textContent = '';
      revealed = false;
      body.classList.remove('is-ready');
      introStart = last = performance.now();
    },
  };
})();
