(() => {
  'use strict';

  const root = document.documentElement;
  const body = document.body;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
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
  const cue = document.querySelector('.scroll-cue');
  const sctx = starCanvas.getContext('2d');
  const GLYPH = field.dataset.glyph || 'a';
  const R = window.FieldRenderer.create(field);
  const STRIDE = window.FieldRenderer.STRIDE;

  let W = 0, H = 0, DPR = 1, SW = 0, SH = 0, D = 1;
  let qual = Math.min(window.devicePixelRatio || 1, 2);   // lowered on slow devices (story only)
  let orgX0 = 0, orgY0 = 0;                  // canvas origin in the viewport, camera at rest

  function sizeCanvases() {
    const r = frame.getBoundingClientRect();
    W = r.width; H = r.height;
    DPR = Math.min(window.devicePixelRatio || 1, 2, qual);
    D = H / (2 * Math.tan((17.5 * Math.PI) / 180));   // 35° vertical FOV
    R.resize(W, H, DPR);
    const fr = field.getBoundingClientRect();
    orgX0 = fr.left - cam.x; orgY0 = fr.top - cam.y;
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
     Particles: the landing monogram
     ========================================================== */
  let N = 0;
  let seedW, bright, ex, mob, jx, jy, ph, ph2, amp, delay, spin;
  let px, py, lastA;                         // glided screen position + drawn alpha
  let G;                                     // live targets (x y)
  let out;                                   // GPU buffer

  function glyphSize() {
    if (W < 760) return Math.min(W * 0.56, H * 0.38);
    return Math.min(W * 0.44, H * 0.44, 560);
  }

  function initParticles() {
    N = W < 768 ? 3500 : 8000;
    seedW = F(N); bright = F(N);
    ex = F(N); mob = F(N); jx = F(N); jy = F(N); ph = F(N); ph2 = F(N); amp = F(N); delay = F(N); spin = F(N);
    px = F(N); py = F(N); lastA = F(N);
    G = { x: F(N), y: F(N) };
    out = new Float32Array(N * STRIDE);
    const B = [0.5, 0.75, 1];
    for (let i = 0; i < N; i++) {
      seedW[i] = Math.random();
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

  /* The resting "a". Story (story.js) uses the same points as its scene 0. */
  let MONO = null, monoV = 0;
  function buildScenes() {
    MONO = window.Shapes.mono({ W, H, N, D, glyph: GLYPH, glyphSize: glyphSize() });
    monoV++;
  }

  let scrollTop = window.scrollY;
  window.addEventListener('scroll', () => { scrollTop = window.scrollY; }, { passive: true });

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

  /* ---------- The monogram with the hover spread ----------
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
      T.x[i] = hx; T.y[i] = hy;
    }
  }

  /* Scroll-cue puff: the arrow breaks into dust when scrolling starts */
  let dustOut = new Float32Array(140 * STRIDE);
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
  function stepPuff(now) {
    if (!puff.n) return 0;
    const u = (now - puff.t0) / 550;
    if (u >= 1) { puff.n = 0; return 0; }
    const e = easeOutCubic(u);
    for (let i = 0; i < puff.n; i++) {
      const o = i * STRIDE;
      dustOut[o] = puff.x[i] + puff.vx[i] * e; dustOut[o + 1] = puff.y[i] + puff.vy[i] * e;
      dustOut[o + 2] = 0.9; dustOut[o + 3] = 0.7 * (1 - u);
      dustOut[o + 4] = ink.r; dustOut[o + 5] = ink.g; dustOut[o + 6] = ink.b;
    }
    return puff.n;
  }

  /* ==========================================================
     Main loop: one loop for the whole home page.
     The landing "a" is drawn here on the CPU. As soon as the
     story starts (first scroll), story.js draws the frame on the
     GPU from the same points, and this loop only steers.
     ========================================================== */
  const CAM_RANGE = 18;                 // px the whole screen travels edge-to-edge
  const GLYPH_COUNTER = 0.35;           // the field moves opposite to the camera by this ratio
  let introStart = performance.now(), t0 = performance.now(), last = performance.now();
  let revealed = false, running = true, built = false;
  const cam = { x: 0, y: 0 };
  const par = { yaw: 0, pitch: 0, vy: 0, vp: 0 };
  let cueGone = false, gpu = false, slow = 0;
  const env = { ink: [1, 1, 1] };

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
    const Story = window.Story;
    const calm = Story && Story.calm;    // a project page is open or forming
    const s = scrollTop;                 // cached in the scroll event: no layout read inside the frame

    /* ----- Camera: the screen eases toward the cursor ----- */
    if (!reduceMotion) {
      const nx = calm ? 0 : pointer.nx, ny = calm ? 0 : pointer.ny;
      cam.x = lerp(cam.x, nx * CAM_RANGE, 0.055);
      cam.y = lerp(cam.y, ny * CAM_RANGE, 0.055);
      const tf = `translate3d(${cam.x.toFixed(2)}px, ${cam.y.toFixed(2)}px, 0)`;
      stage.style.transform = tf;
      chrome.style.transform = tf;
      starCanvas.style.transform = `translate3d(${(cam.x * 0.4).toFixed(2)}px, ${(cam.y * 0.4).toFixed(2)}px, 0)`;
      // pointer parallax: ±3° extra rotation, critically damped (~0.6 s)
      const w = 8, gy = nx * 2 * 3, gp = -ny * 2 * 3;
      par.vy += (w * w * (gy - par.yaw) - 2 * w * par.vy) * dt; par.yaw += par.vy * dt;
      par.vp += (w * w * (gp - par.pitch) - 2 * w * par.vp) * dt; par.pitch += par.vp * dt;
    }
    const gX = -cam.x * (1 + GLYPH_COUNTER), gY = -cam.y * (1 + GLYPH_COUNTER);
    const cx = W / 2 + gX, cy = H / 2 + gY;

    /* ----- Scroll cue breaks into dust once scrolling starts ----- */
    if (!cueGone && s > 8) { cueGone = true; cue.classList.add('is-gone'); startPuff(); }
    else if (cueGone && s <= 8) { cueGone = false; cue.classList.remove('is-gone'); }

    /* ----- Theme colour eases over ~0.5 s ----- */
    const kc = 1 - Math.exp(-dt / 0.12);
    ink.r = lerp(ink.r, ink.tr, kc); ink.g = lerp(ink.g, ink.tg, kc); ink.b = lerp(ink.b, ink.tb, kc);

    R.clear();

    /* ----- After the first scroll: the story draws the frame ----- */
    if (Story) {
      env.W = W; env.H = H; env.DPR = DPR; env.gX = gX; env.gY = gY; env.cx = cx; env.cy = cy;
      env.orgX = orgX0 + cam.x; env.orgY = orgY0 + cam.y;
      env.ink[0] = ink.r; env.ink[1] = ink.g; env.ink[2] = ink.b; env.light = root.dataset.theme === 'light';
      env.introDone = introDone; env.mono = MONO; env.monoV = monoV; env.N = N;
      env.seedW = seedW; env.bright = bright; env.px = px; env.py = py;
      const owns = Story.frame(now, dt, env);
      if (owns) {
        gpu = true;
        pointer.strength = 0;
        // adaptive quality: drop resolution on slow devices, never back up
        if (dt > 0.022 && document.visibilityState === 'visible') slow++; else slow = Math.max(0, slow - 0.5);
        if (slow > 40 && qual > 1 && !window.__noAdapt) { slow = 0; qual = Math.max(1, qual - 0.5); sizeCanvases(); }
        const pn = stepPuff(now);
        if (pn) R.draw('dust', dustOut, pn);
        return;
      }
    }
    if (gpu) {
      // Back on the "a": continue from exactly where the GPU left the dots
      gpu = false;
      for (let i = 0; i < N; i++) { px[i] = cx + MONO.x[i]; py[i] = cy + MONO.y[i]; ex[i] = 0; }
    }

    /* ----- Hover gate ----- */
    pointer.sx = lerp(pointer.sx, pointer.x, 0.25);
    pointer.sy = lerp(pointer.sy, pointer.y, 0.25);
    hover.mX = pointer.sx - cam.x - cx;
    hover.mY = pointer.sy - cam.y - cy;
    const M = MONO;
    const HOVER_MARGIN = M.size * 0.05;
    const outD = Math.hypot(Math.max(Math.abs(hover.mX) - M.halfW, 0), Math.max(Math.abs(hover.mY) - M.halfH, 0));
    const near = clamp01(1 - outD / HOVER_MARGIN);
    pointer.strength = lerp(pointer.strength, pointer.inside && introDone ? near * near * (3 - 2 * near) : 0, 0.06);

    fillMono(G, t, introT);

    /* ----- Project, glide, write the GPU buffer ----- */
    const ya = (par.yaw * Math.PI) / 180, pa = (par.pitch * Math.PI) / 180;
    const cY = Math.cos(ya), sY = Math.sin(ya), cP = Math.cos(pa), sP = Math.sin(pa);
    const follow = !introDone ? 0.2 : 0.11;
    const kG = 1 - Math.pow(1 - follow, dt * 60);
    const t1 = t * 0.7, t2 = t * 1.6;
    let n = 0;
    for (let i = 0; i < N; i++) {
      // idle breathing (livelier when excited by the cursor)
      const e = ex[i];
      const a0 = reduceMotion ? 0 : amp[i] * (1 + e * 5), sp = 1 + e * 1.5;
      const x = G.x[i] + Math.sin(t1 * sp + ph[i]) * a0 + Math.sin(t2 * sp + ph2[i]) * a0 * 0.4;
      const y = G.y[i] + Math.cos(t1 * 0.9 * sp + ph[i] * 1.3) * a0 + Math.cos(t2 * sp + ph2[i]) * a0 * 0.4;
      const z = 0;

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

      const alpha = Math.max(0.15, Math.min(1, 0.3 + 0.7 * sc * sc)) * bright[i];
      lastA[i] = alpha;
      if (alpha < 0.01) continue;
      const size = Math.min(6, Math.max(0.5, (1 + 1.3 * seedW[i] * seedW[i]) * Math.min(sc, 2.6)));
      const o = n * STRIDE;
      out[o] = qx; out[o + 1] = qy; out[o + 2] = size; out[o + 3] = alpha;
      out[o + 4] = ink.r; out[o + 5] = ink.g; out[o + 6] = ink.b;
      n++;
    }

    R.draw('field', out, n);
    const pn = stepPuff(now);
    if (pn) R.draw('dust', dustOut, pn);
  }

  // Pause the loop when the hero is hidden (About view)
  new IntersectionObserver(([entry]) => {
    const vis = entry.isIntersecting;
    if (vis && !running) { running = true; last = performance.now(); requestAnimationFrame(tick); }
    else if (!vis) running = false;
  }).observe(frame);

  /* ---------- Resize: rebuild the shape for the new size ---------- */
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
    }, 120);
  });

  /* ==========================================================
     Nav: glossy pill that glides + resizes to the hovered item
     ========================================================== */
  const nav = document.querySelector('.nav');
  const pillTargets = [...nav.querySelectorAll('.nav__item')];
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
  function bindPill(a) {
    if (!pillTargets.includes(a)) pillTargets.push(a);
    a.addEventListener('pointerenter', () => placePill(a));
    a.addEventListener('focus', () => placePill(a));
    a.addEventListener('blur', hidePill);
  }
  pillTargets.slice().forEach(bindPill);
  nav.addEventListener('pointerleave', hidePill);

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

  /* ---------- Small API for story.js and the route transition (about.js) ---------- */
  window.Portfolio = {
    renderer: R,
    bindPill,
    // Visible particle positions in viewport coords, at most `max` of them
    glyphPoints(max) {
      if (!N || gpu) return [];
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
      if (window.Story) window.Story.reset();
      gpu = false;
      if (!N) return;
      if (W !== w0 || H !== h0) buildScenes();
      for (let i = 0; i < N; i++) {
        px[i] = W / 2 + gauss() * 4;
        py[i] = H / 2 + gauss() * 4;
        ex[i] = 0;
      }
      revealed = false;
      body.classList.remove('is-ready');
      introStart = last = performance.now();
    },
  };
})();
