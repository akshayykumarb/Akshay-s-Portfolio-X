(() => {
  'use strict';

  const root = document.documentElement;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const yearEl = document.getElementById('year');
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  /* ==========================================================
     Theme toggle
     ========================================================== */
  const modeBtn = document.querySelector('.mode');
  let particleColor = '#fff';
  let starRGB = '255,255,255';

  function readColors() {
    const cs = getComputedStyle(root);
    particleColor = cs.getPropertyValue('--particle').trim() || '#fff';
    starRGB = cs.getPropertyValue('--star').trim() || '255,255,255';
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
  const glyphCanvas = document.querySelector('.glyph');
  const sctx = starCanvas.getContext('2d');
  const ctx = glyphCanvas.getContext('2d');
  const GLYPH = glyphCanvas.dataset.glyph || 'a';

  let W = 0, H = 0, DPR = 1, SW = 0, SH = 0;

  function sizeCanvases() {
    const r = frame.getBoundingClientRect();
    W = r.width; H = r.height;
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    glyphCanvas.width = Math.round(W * DPR);
    glyphCanvas.height = Math.round(H * DPR);
    // Star canvas is oversized (see CSS) so it can parallax without showing edges
    const sr = starCanvas.getBoundingClientRect();
    SW = sr.width; SH = sr.height;
    starCanvas.width = Math.round(SW * DPR);
    starCanvas.height = Math.round(SH * DPR);
    sctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  /* ---------- Starfield ---------- */
  let stars = [];
  function makeStars() {
    const n = Math.round((SW * SH) / 2600);
    stars = Array.from({ length: n }, () => ({
      x: Math.random() * SW,
      y: Math.random() * SH,
      r: Math.random() < 0.92 ? 0.5 : 0.9,
      a: 0.03 + Math.random() * 0.14,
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
     Glyph shapes
     ----------------------------------------------------------
     Custom vector marks drawn into an s×s box. Add your own
     here; anything not listed falls back to the Urbanist font.
     ========================================================== */
  function rr(o, x, y, w, h, r) {
    o.beginPath();
    if (o.roundRect) o.roundRect(x, y, w, h, r);
    else o.rect(x, y, w, h);
    o.fill();
  }

  const SHAPES = {
    // Block "a": top bar, full-height right stroke, open upper slot on the
    // left, closed lower counter, bottom bar.
    a(o, s) {
      const w = s * 0.94, h = w * 0.9;
      const x = (s - w) / 2, y = (s - h) / 2;
      const X = (v) => x + v * w, Y = (v) => y + v * h;

      rr(o, X(0), Y(0), w, h, w * 0.045);              // solid block

      o.globalCompositeOperation = 'destination-out';
      // upper slot — runs off the left edge so it stays open
      rr(o, X(-0.1), Y(0.29), w * 0.88, h * 0.115, [0, h * 0.035, h * 0.035, 0]);
      // lower closed counter
      rr(o, X(0.195), Y(0.62), w * 0.585, h * 0.165, h * 0.03);
      o.globalCompositeOperation = 'source-over';
    },
  };

  // Rasterise the mark offscreen; return filled pixel coords centred on (0,0).
  function sampleGlyph(mark, size) {
    const s = Math.ceil(size);
    const off = document.createElement('canvas');
    off.width = s; off.height = s;
    const o = off.getContext('2d', { willReadFrequently: true });
    o.fillStyle = o.strokeStyle = '#fff';

    if (SHAPES[mark]) {
      SHAPES[mark](o, s);
    } else {
      o.textAlign = 'center';
      o.textBaseline = 'middle';
      o.lineJoin = 'round';
      o.lineWidth = s * 0.05;
      o.font = `800 ${s * 0.92}px Urbanist, system-ui, sans-serif`;
      o.fillText(mark, s / 2, s / 2);
      o.strokeText(mark, s / 2, s / 2);
    }

    const data = o.getImageData(0, 0, s, s).data;
    const pts = [];
    let minX = s, minY = s, maxX = 0, maxY = 0;
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        if (data[(y * s + x) * 4 + 3] > 128) {
          pts.push(x, y);
          if (x < minX) minX = x; if (x > maxX) maxX = x;
          if (y < minY) minY = y; if (y > maxY) maxY = y;
        }
      }
    }
    const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
    for (let i = 0; i < pts.length; i += 2) { pts[i] -= cx; pts[i + 1] -= cy; }
    return pts;
  }

  const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

  /* ==========================================================
     Particle system
     ----------------------------------------------------------
     Per particle: home (hx, hy), position (x, y), excitement ex.
       • No springs → no tension. Each frame a TARGET position is
         computed and the particle glides toward it (soft lerp).
       • ex eases toward a wide gaussian of cursor proximity.
       • Excited particles drift away from the cursor in proportion
         to their distance (a "lens" expansion — the letter thins
         and swells instead of opening a hole), plus a loose random
         scatter and livelier jitter.
       • Slow release → the cloud lingers, then settles back freely.
     ========================================================== */
  let N = 0;
  let hx, hy, x, y, ex, mob, jx, jy, ph, ph2, amp, delay, spin;
  let dsize;
  let bucketEnds = [];
  const BUCKET_ALPHA = [0.45, 0.72, 1];   // white → soft grey variation
  let SIZE = 0;
  let halfW = 0, halfH = 0;               // glyph half-extents, for the hover gate

  function glyphSize() {
    if (W < 760) return Math.min(W * 0.56, H * 0.38);
    return Math.min(W * 0.44, H * 0.44, 560);
  }

  function buildTargets(count) {
    SIZE = glyphSize();
    const pts = sampleGlyph(GLYPH, SIZE);
    const nPts = pts.length / 2;
    halfW = halfH = 0;
    for (let j = 0; j < pts.length; j += 2) {
      halfW = Math.max(halfW, Math.abs(pts[j]));
      halfH = Math.max(halfH, Math.abs(pts[j + 1]));
    }
    for (let i = 0; i < count; i++) {
      const k = (Math.random() * nPts | 0) * 2;
      let px = pts[k] + Math.random() - 0.5;
      let py = pts[k + 1] + Math.random() - 0.5;
      const r = Math.random();
      if (r < 0.24) { px += gauss() * SIZE * 0.022; py += gauss() * SIZE * 0.022; }      // feathered edge
      else if (r > 0.994) { px += gauss() * SIZE * 0.08; py += gauss() * SIZE * 0.08; }   // strays
      hx[i] = px;
      hy[i] = py;
    }
  }

  function initParticles() {
    SIZE = glyphSize();
    N = Math.min(18000, Math.max(5000, Math.round(SIZE * SIZE * 0.055)));
    const F = () => new Float32Array(N);
    hx = F(); hy = F(); x = F(); y = F(); ex = F();
    mob = F(); jx = F(); jy = F();
    ph = F(); ph2 = F(); amp = F(); delay = F(); spin = F();
    dsize = new Uint8Array(N);

    buildTargets(N);
    bucketEnds = [Math.round(N * 0.3), Math.round(N * 0.68), N];

    const small = Math.max(1, Math.round(DPR * 1.1));
    const big = Math.max(small + 1, Math.round(DPR * 1.8));
    const cx = W / 2, cy = H / 2;
    for (let i = 0; i < N; i++) {
      x[i] = reduceMotion ? cx + hx[i] : cx + gauss() * 4;
      y[i] = reduceMotion ? cy + hy[i] : cy + gauss() * 4;
      mob[i] = 0.55 + Math.random() * 0.9;
      jx[i] = gauss();
      jy[i] = gauss();
      ph[i] = Math.random() * Math.PI * 2;
      ph2[i] = Math.random() * Math.PI * 2;
      amp[i] = 0.2 + Math.random() * 0.7;
      delay[i] = Math.random() * 0.5;
      spin[i] = (Math.random() < 0.5 ? -1 : 1) * (0.6 + Math.random() * 0.8);
      dsize[i] = Math.random() < 0.72 ? small : big;
    }
  }

  /* ---------- Pointer (tracked across the whole window) ---------- */
  const pointer = { x: -1e4, y: -1e4, sx: -1e4, sy: -1e4, vx: 0, vy: 0, inside: false, strength: 0, nx: 0, ny: 0 };
  window.addEventListener('pointermove', (e) => {
    const r = frame.getBoundingClientRect();
    pointer.x = e.clientX - r.left;
    pointer.y = e.clientY - r.top;
    const inside = pointer.x >= 0 && pointer.y >= 0 && pointer.x <= r.width && pointer.y <= r.height;
    if (inside && !pointer.inside) { pointer.sx = pointer.x; pointer.sy = pointer.y; pointer.vx = pointer.vy = 0; }
    pointer.inside = inside;
    pointer.nx = inside ? pointer.x / r.width - 0.5 : 0;   // -0.5 … 0.5
    pointer.ny = inside ? pointer.y / r.height - 0.5 : 0;
  }, { passive: true });
  root.addEventListener('pointerleave', () => { pointer.inside = false; pointer.nx = pointer.ny = 0; });

  /* ---------- Animation loop ---------- */
  const INTRO = 1.7;
  const INTRO_TOTAL = INTRO + 0.5;
  const CAM_RANGE = 18;                 // px the whole screen travels edge-to-edge
  const GLYPH_COUNTER = 0.35;           // glyph moves opposite to the camera by this ratio
  let start = performance.now();
  let revealed = false;
  let running = true;
  const cam = { x: 0, y: 0 };

  function reveal() {
    if (revealed) return;
    revealed = true;
    document.body.classList.add('is-ready');
  }

  function tick(now) {
    if (!running) return;
    const t = (now - start) / 1000;
    const introDone = reduceMotion || t > INTRO_TOTAL;
    if (!revealed && (reduceMotion || t > INTRO_TOTAL * 0.8)) reveal();

    /* ----- Camera: the whole screen eases toward the cursor ----- */
    if (!reduceMotion) {
      cam.x = lerp(cam.x, pointer.nx * CAM_RANGE, 0.055);
      cam.y = lerp(cam.y, pointer.ny * CAM_RANGE, 0.055);
      const tf = `translate3d(${cam.x.toFixed(2)}px, ${cam.y.toFixed(2)}px, 0)`;
      stage.style.transform = tf;
      chrome.style.transform = tf;
      starCanvas.style.transform = `translate3d(${(cam.x * 0.4).toFixed(2)}px, ${(cam.y * 0.4).toFixed(2)}px, 0)`;
    }

    /* ----- Glyph counter-moves: stage goes with the cursor, the
             glyph drifts the opposite way (net -GLYPH_COUNTER × cam) ----- */
    const gX = -cam.x * (1 + GLYPH_COUNTER);
    const gY = -cam.y * (1 + GLYPH_COUNTER);

    /* ----- Pointer in canvas space ----- */
    pointer.sx = lerp(pointer.sx, pointer.x, 0.25);
    pointer.sy = lerp(pointer.sy, pointer.y, 0.25);
    const cx = W / 2 + gX, cy = H / 2 + gY;
    // cursor relative to glyph centre
    const mX = pointer.sx - cam.x - cx, mY = pointer.sy - cam.y - cy;

    // Gate: 1 on the glyph, fading to 0 at HOVER_MARGIN outside its bounds
    const HOVER_MARGIN = SIZE * 0.05;
    const out = Math.hypot(Math.max(Math.abs(mX) - halfW, 0), Math.max(Math.abs(mY) - halfH, 0));
    const near = clamp01(1 - out / HOVER_MARGIN);
    const gate = near * near * (3 - 2 * near);
    pointer.strength = lerp(pointer.strength, pointer.inside && introDone ? gate : 0, 0.06);
    const ps = pointer.strength;

    const SIGMA = SIZE * 0.3;             // width of the area that spreads
    const inv2s2 = 1 / (2 * SIGMA * SIGMA);
    const cutoff2 = SIGMA * SIGMA * 9;
    const FLOW = SIZE * 0.08;             // smooth coherent drift
    const SCATTER = SIZE * 0.22;         // fixed random scatter per particle
    const WANDER = SIZE * 0.07;           // slow per-particle wandering
    const ATTACK = 0.15, RELEASE = 0.016; // spread in gently, linger, settle back
    const FOLLOW = introDone ? 0.11 : 0.2; // glide toward target (lower = floatier)

    const t1 = t * 0.7, t2 = t * 1.6;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, glyphCanvas.width, glyphCanvas.height);
    ctx.fillStyle = particleColor;

    let i = 0;
    for (let b = 0; b < 3; b++) {
      ctx.globalAlpha = BUCKET_ALPHA[b];
      const end = bucketEnds[b];
      for (; i < end; i++) {
        /* Excitement from cursor proximity (measured at home → stable) */
        let target = 0;
        if (ps > 0.002) {
          const ddx = hx[i] - mX, ddy = hy[i] - mY;
          const dd = ddx * ddx + ddy * ddy;
          if (dd < cutoff2) target = Math.exp(-dd * inv2s2) * ps;
        }
        const e0 = ex[i];
        const e = (ex[i] = e0 + (target - e0) * (target > e0 ? ATTACK : RELEASE));

        /* Home + breathing jitter (livelier when excited) */
        const a = amp[i] * (1 + e * 5);
        const sp = 1 + e * 1.5;
        let homeX = hx[i] + Math.sin(t1 * sp + ph[i]) * a + Math.sin(t2 * sp + ph2[i]) * a * 0.4;
        let homeY = hy[i] + Math.cos(t1 * 0.9 * sp + ph[i] * 1.3) * a + Math.cos(t2 * sp + ph2[i]) * a * 0.4;

        /* Free-flow spread: smooth drifting flow field + per-particle random
           wander. Nothing is tied to the cursor's position, so there is no
           round hole or ring — the cloud just loosens and drifts. */
        if (e > 0.001) {
          const m = e * mob[i];
          const fx = Math.sin(hy[i] * 0.011 + t * 0.45) + Math.sin(hx[i] * 0.017 - t * 0.3 + 1.7) * 0.6;
          const fy = Math.cos(hx[i] * 0.012 - t * 0.4) + Math.cos(hy[i] * 0.019 + t * 0.35 + 0.9) * 0.6;
          const wa = ph[i] + t * 0.5;
          homeX += (fx * FLOW + jx[i] * SCATTER + Math.cos(wa) * WANDER) * m;
          homeY += (fy * FLOW + jy[i] * SCATTER + Math.sin(wa * 1.2) * WANDER) * m;
        }

        /* Intro: home spirals out from the centre */
        if (!introDone) {
          const q = easeOutCubic(clamp01((t - delay[i]) / INTRO));
          const ang = (1 - q) * spin[i];
          const ca = Math.cos(ang), sa = Math.sin(ang);
          const rx = homeX * ca - homeY * sa, ry = homeX * sa + homeY * ca;
          homeX = rx * q; homeY = ry * q;
        }
        homeX += cx; homeY += cy;

        /* Glide toward target — no spring, no overshoot, no tension */
        x[i] += (homeX - x[i]) * FOLLOW;
        y[i] += (homeY - y[i]) * FOLLOW;

        const s = dsize[i];
        ctx.fillRect((x[i] * DPR) | 0, (y[i] * DPR) | 0, s, s);
      }
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(tick);
  }

  // Pause the loop when the hero is offscreen
  new IntersectionObserver(([entry]) => {
    const vis = entry.isIntersecting;
    if (vis && !running) { running = true; requestAnimationFrame(tick); }
    else if (!vis) running = false;
  }).observe(frame);

  /* ---------- Resize: keep particles, re-target them ---------- */
  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      sizeCanvases();
      makeStars();
      drawStars();
      if (N) buildTargets(N);
    }, 120);
  });

  /* ---------- Boot ---------- */
  async function boot() {
    readColors();
    sizeCanvases();
    makeStars();
    drawStars();
    if (!SHAPES[GLYPH]) {
      try {
        await Promise.race([
          document.fonts.load('800 100px Urbanist'),
          new Promise((r) => setTimeout(r, 1500)),
        ]);
      } catch (e) {}
    }
    initParticles();
    start = performance.now();
    requestAnimationFrame(tick);
  }
  boot();

  /* ---------- Small API for the route transition (about.js) ---------- */
  window.Portfolio = {
    // Current glyph particle positions in viewport coords, at most `max` of them
    glyphPoints(max) {
      if (!N) return [];
      const r = glyphCanvas.getBoundingClientRect();
      const step = Math.max(1, Math.ceil(N / max));
      const out = [];
      for (let i = 0; i < N; i += step) out.push(r.left + x[i], r.top + y[i]);
      return out;
    },
    // Re-run the entrance: particles collapse to the centre and re-form, HUD re-reveals
    replayIntro() {
      sizeCanvases();
      makeStars();
      drawStars();
      if (!N) return;
      buildTargets(N);
      const cx = W / 2, cy = H / 2;
      for (let i = 0; i < N; i++) {
        x[i] = reduceMotion ? cx + hx[i] : cx + gauss() * 4;
        y[i] = reduceMotion ? cy + hy[i] : cy + gauss() * 4;
        ex[i] = 0;
      }
      revealed = false;
      document.body.classList.remove('is-ready');
      start = performance.now();
    },
  };

  /* ==========================================================
     Nav: glossy pill that glides + resizes to the hovered item
     ========================================================== */
  const nav = document.querySelector('.nav');
  const navItems = [...nav.querySelectorAll('.nav__item')];
  const pill = document.createElement('span');
  pill.className = 'nav__pill';
  pill.setAttribute('aria-hidden', 'true');
  nav.prepend(pill);

  function placePill(el) {
    const firstShow = !nav.classList.contains('has-pill');
    if (firstShow) pill.classList.add('no-anim');   // appear in place, don't fly in from 0,0
    pill.style.setProperty('--x', `${el.offsetLeft}px`);
    pill.style.setProperty('--y', `${el.offsetTop}px`);
    pill.style.setProperty('--w', `${el.offsetWidth}px`);
    pill.style.setProperty('--h', `${el.offsetHeight}px`);
    if (firstShow) {
      void pill.offsetWidth;                       // commit position before re-enabling transitions
      pill.classList.remove('no-anim');
    }
    nav.classList.add('has-pill');
    navItems.forEach((a) => a.classList.toggle('is-hover', a === el));
  }
  function hidePill() {
    nav.classList.remove('has-pill');
    navItems.forEach((a) => a.classList.remove('is-hover'));
  }

  navItems.forEach((a) => {
    a.addEventListener('pointerenter', () => placePill(a));
    a.addEventListener('focus', () => placePill(a));
    a.addEventListener('blur', hidePill);
  });
  nav.addEventListener('pointerleave', hidePill);

  /* Active section indicator */
  const sections = navItems
    .map((a) => document.getElementById(a.dataset.section))
    .filter(Boolean);
  const setActive = (id) => {
    navItems.forEach((a) => a.classList.toggle('is-active', a.dataset.section === id));
  };
  const io = new IntersectionObserver(
    (entries) => entries.forEach((e) => e.isIntersecting && setActive(e.target.id)),
    { rootMargin: '-45% 0px -50% 0px' }
  );
  sections.forEach((s) => io.observe(s));
})();
