(() => {
  'use strict';

  const SITE = window.SITE || {};
  const root = document.documentElement;
  const body = document.body;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (t) => t * t * (3 - 2 * t);
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);

  /* ==========================================================
     1. Render content from data.js
     ========================================================== */
  const get = (path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), SITE);

  function bindData() {
    document.querySelectorAll('[data-bind]').forEach((el) => {
      const v = get(el.dataset.bind);
      if (typeof v === 'string') el.textContent = v;
    });
    document.querySelectorAll('[data-href]').forEach((el) => {
      const v = get(el.dataset.href);
      if (typeof v === 'string' && /^https?:\/\//.test(v)) el.href = v;
    });
    document.querySelectorAll('[data-mailto]').forEach((el) => {
      const v = get(el.dataset.mailto);
      if (typeof v === 'string') el.href = `mailto:${v}`;
    });
    document.querySelectorAll('[data-bind-lines]').forEach((el) => {
      const v = get(el.dataset.bindLines);
      if (!Array.isArray(v)) return;
      el.textContent = '';
      v.forEach((line, i) => {
        if (i) el.appendChild(document.createElement('br'));
        el.appendChild(document.createTextNode(line));
      });
    });
    if (SITE.profile && SITE.profile.name) document.title = `${SITE.profile.name} — Portfolio`;
  }

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };

  const timelineEl = document.querySelector('.timeline');
  function renderTimeline() {
    (SITE.timeline || []).forEach((m, i) => {
      const li = el('li', `milestone ${i % 2 ? 'milestone--left' : 'milestone--right'}`);
      const card = el('div', 'milestone__body');

      const head = el('p', 'milestone__head');
      head.appendChild(el('span', 'milestone__year', m.year || ''));
      if (m.city) head.appendChild(el('span', 'milestone__city', m.city));
      if (Array.isArray(m.images) && m.images.length) {
        const thumbs = el('span', 'milestone__thumbs');
        m.images.slice(0, 4).forEach((src) => {
          const img = el('img');
          img.src = src; img.alt = ''; img.loading = 'lazy';
          thumbs.appendChild(img);
        });
        head.appendChild(thumbs);
      }
      card.appendChild(head);
      if (m.text) card.appendChild(el('p', 'milestone__text', m.text));
      if (Array.isArray(m.tags) && m.tags.length) {
        card.appendChild(el('p', 'milestone__tags', m.tags.join(' · ')));
      }
      li.appendChild(card);
      timelineEl.appendChild(li);
    });
  }

  bindData();
  renderTimeline();

  /* ==========================================================
     2. Shared effects canvas
     ========================================================== */
  const fx = document.querySelector('.fx');
  const ctx = fx.getContext('2d');
  let VW = 0, VH = 0, DPR = 1;
  let color = '#fff';

  function sizeFx() {
    VW = innerWidth; VH = innerHeight;
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    fx.width = Math.round(VW * DPR);
    fx.height = Math.round(VH * DPR);
  }
  function readColor() {
    color = getComputedStyle(root).getPropertyValue('--particle').trim() || '#fff';
  }
  sizeFx();
  readColor();

  const dot = (px, py, s) => ctx.fillRect((px * DPR) | 0, (py * DPR) | 0, s, s);
  const DS = () => Math.max(1, Math.round(DPR * 1.1));

  /* ==========================================================
     3. DOM text → particle targets
     Each word is redrawn (same font, same place) on an offscreen
     canvas and its opaque pixels are sampled. Returns viewport
     coords as a flat [x, y, x, y, …] array.
     ========================================================== */
  function sampleText(elements, keep = 0.45, max = 6000) {
    const words = [];
    for (const root of elements) {
      if (!root) continue;
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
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
          r.setStart(node, m.index);
          r.setEnd(node, m.index + m[0].length);
          const rc = r.getBoundingClientRect();
          if (rc.width < 1 || rc.bottom < -50 || rc.top > VH + 50) continue;
          words.push({ t: m[0], x: rc.left, y: rc.top, h: rc.height, font });
        }
      }
    }
    if (!words.length) return [];

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const w of words) {
      minX = Math.min(minX, w.x); minY = Math.min(minY, w.y);
      maxX = Math.max(maxX, w.x + w.h * w.t.length); maxY = Math.max(maxY, w.y + w.h);
    }
    const pad = 4;
    const cw = Math.min(4000, Math.ceil(maxX - minX + pad * 2));
    const ch = Math.min(4000, Math.ceil(maxY - minY + pad * 2));
    const off = document.createElement('canvas');
    off.width = cw; off.height = ch;
    const o = off.getContext('2d', { willReadFrequently: true });
    o.fillStyle = '#fff';
    o.textBaseline = 'middle';
    for (const w of words) {
      o.font = w.font;
      o.fillText(w.t, w.x - minX + pad, w.y - minY + pad + w.h / 2);
    }
    const data = o.getImageData(0, 0, cw, ch).data;
    const pts = [];
    for (let y = 0; y < ch; y++) {
      for (let x = 0; x < cw; x++) {
        if (data[(y * cw + x) * 4 + 3] > 128 && Math.random() < keep) {
          pts.push(minX - pad + x, minY - pad + y);
        }
      }
    }
    // Downsample if over budget
    if (pts.length / 2 > max) {
      const out = [];
      const step = pts.length / 2 / max;
      for (let i = 0; i < max; i++) {
        const k = (Math.floor(i * step)) * 2;
        out.push(pts[k], pts[k + 1]);
      }
      return out;
    }
    return pts;
  }

  /* ==========================================================
     4. Dust — the particle set used by route transitions
     ========================================================== */
  function makeDust(points) {
    const n = points.length / 2;
    const d = {
      n,
      x: new Float32Array(n), y: new Float32Array(n),
      vx: new Float32Array(n), vy: new Float32Array(n),
      fx: new Float32Array(n), fy: new Float32Array(n),
      tx: new Float32Array(n), ty: new Float32Array(n),
      a: new Float32Array(n), seed: new Float32Array(n),
      hasTarget: new Uint8Array(n),
    };
    const cx = VW / 2, cy = VH / 2;
    for (let i = 0; i < n; i++) {
      const px = points[i * 2], py = points[i * 2 + 1];
      d.x[i] = px; d.y[i] = py;
      // Outward from the screen centre, with plenty of randomness
      let dx = px - cx, dy = py - cy;
      const l = Math.hypot(dx, dy) || 1;
      dx /= l; dy /= l;
      const sp = 0.6 + Math.random() * 2.6;
      const ang = (Math.random() - 0.5) * 1.6;
      d.vx[i] = (dx * Math.cos(ang) - dy * Math.sin(ang)) * sp;
      d.vy[i] = (dx * Math.sin(ang) + dy * Math.cos(ang)) * sp - 0.4;
      d.a[i] = 1;
      d.seed[i] = Math.random();
    }
    return d;
  }

  function drawDust(d, alphaMul = 1) {
    const s = DS();
    ctx.fillStyle = color;
    // Two alpha passes keep it cheap
    for (let i = 0; i < d.n; i++) {
      const a = d.a[i] * alphaMul;
      if (a < 0.02) continue;
      ctx.globalAlpha = a > 0.66 ? 1 : a > 0.33 ? 0.55 : a > 0.12 ? 0.25 : 0.1;
      dot(d.x[i], d.y[i], s);
    }
    ctx.globalAlpha = 1;
  }

  /* ==========================================================
     5. Router + transitions
     ========================================================== */
  const about = document.getElementById('about');
  const titleEl = about.querySelector('.about__title');
  const backEl = about.querySelector('.about__back');
  let view = 'home';
  let busy = false;
  let transition = null;           // { kind, t0, dust, ... }

  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

  function setView(v) {
    view = v;
    body.dataset.view = v;
    about.hidden = v !== 'about';
    root.classList.toggle('no-scrollbar', v === 'about');
    window.scrollTo({ top: 0, behavior: 'instant' });   // never scrub through the story
  }

  function homeTextElements() {
    return [...document.querySelectorAll('.hero .hud, .hero .caption, .nav, .mode > span:last-child')];
  }

  function goAbout() {
    if (reduce) {
      setView('about');
      enterAbout(true);
      return;
    }
    busy = true;
    readColor();
    const pts = sampleText(homeTextElements(), 0.5, 5000);
    const glyph = window.Portfolio ? window.Portfolio.glyphPoints(5000) : [];
    const dust = makeDust(pts.concat(glyph));
    body.classList.add('is-dissolving');
    transition = { kind: 'toAbout', t0: performance.now(), dust, swapped: false, formed: false };
    kick();
  }

  function goHome() {
    if (reduce) {
      setView('home');
      leaveAbout();
      window.Portfolio && window.Portfolio.replayIntro();
      return;
    }
    busy = true;
    readColor();
    const shown = scene.milestones.flatMap((m) => m.els.filter((e, k) => e && m.ops[k] > 0.5));
    const visible = [titleEl, backEl, ...shown, about.querySelector('.about__footer')];
    const pts = sampleText(visible.filter((e) => !e.classList.contains('is-gone')), 0.5, 6000);
    // the travelling dot dissolves too
    if (scene.dotOn) {
      for (let i = 0; i < 80; i++) pts.push(scene.dotX + (Math.random() - 0.5) * 8, scene.dotY - scrollY + (Math.random() - 0.5) * 8);
    }
    const dust = makeDust(pts);
    about.classList.add('is-dissolving');
    leaveAbout();
    transition = { kind: 'toHome', t0: performance.now(), dust, swapped: false };
    kick();
  }

  function route() {
    if (busy) return;
    const want = location.hash === '#about' ? 'about' : 'home';
    if (want === view) return;
    if (want === 'about') goAbout(); else goHome();
  }
  window.addEventListener('hashchange', route);

  function finishTransition() {
    transition = null;
    busy = false;
    route();                      // in case the hash changed mid-transition
  }

  // Timings (ms)
  const OUT = 800, QUIET = 600, FORM = 1300, FADE = 450;

  function stepTransition(now) {
    const tr = transition;
    const d = tr.dust;
    const t = now - tr.t0;

    // Dissolve physics (always running; targeted particles override below)
    for (let i = 0; i < d.n; i++) {
      if (d.hasTarget[i]) continue;
      d.x[i] += d.vx[i]; d.y[i] += d.vy[i];
      d.vx[i] *= 0.965; d.vy[i] = d.vy[i] * 0.965 - 0.01;
      // Most dust fades out; ~8% lingers as faint specks
      const k = clamp01(t / OUT);
      d.a[i] = d.seed[i] < 0.08 ? lerp(1, 0.14, k) : lerp(1, 0, easeOut(k));
    }

    if (tr.kind === 'toAbout') {
      if (!tr.swapped && t >= OUT) {
        tr.swapped = true;
        body.classList.remove('is-dissolving');
        resetScene();                     // never show cards from the last visit
        setView('about');
        about.classList.add('is-forming');
        measure();
        // Targets: heading + back link
        const tp = sampleText([titleEl, backEl], 0.55, 3000);
        const m = tp.length / 2;
        // Reuse lingering specks first, then any particles, as formers
        const order = [...Array(d.n).keys()].sort((a, b) => d.seed[a] - d.seed[b]);
        for (let j = 0; j < Math.min(m, d.n); j++) {
          const i = order[j];
          d.hasTarget[i] = 1;
          d.tx[i] = tp[j * 2]; d.ty[i] = tp[j * 2 + 1];
        }
        tr.formStart = tr.t0 + OUT + QUIET;
      }
      if (tr.swapped) {
        const ft = (now - tr.formStart) / FORM;
        for (let i = 0; i < d.n; i++) {
          if (!d.hasTarget[i]) continue;
          if (ft <= 0) {
            // still drifting with the specks
            d.x[i] += d.vx[i]; d.y[i] += d.vy[i];
            d.vx[i] *= 0.965; d.vy[i] *= 0.965;
            d.a[i] = Math.max(d.a[i] * 0.97, 0.08);
            d.fx[i] = d.x[i]; d.fy[i] = d.y[i];
            continue;
          }
          const q = smooth(clamp01(ft * 1.4 - d.seed[i] * 0.4));
          const wob = (1 - q) * 6;
          d.x[i] = lerp(d.fx[i], d.tx[i], q) + Math.sin(now * 0.004 + d.seed[i] * 40) * wob;
          d.y[i] = lerp(d.fy[i], d.ty[i], q) + Math.cos(now * 0.005 + d.seed[i] * 70) * wob;
          d.a[i] = lerp(0.12, 0.95, q);
        }
        if (!tr.formed && ft >= 1) {
          tr.formed = true;
          tr.fadeStart = now;
          about.classList.remove('is-forming');   // DOM text cross-fades in
          enterAbout(false);
        }
        if (tr.formed) {
          const f = clamp01((now - tr.fadeStart) / FADE);
          drawDust(d, 1 - f);
          if (f >= 1) finishTransition();
          return;
        }
      }
      drawDust(d);
      return;
    }

    // toHome
    if (!tr.swapped && t >= OUT * 0.8) {
      tr.swapped = true;
      about.classList.remove('is-dissolving');
      setView('home');
      window.Portfolio && window.Portfolio.replayIntro();
    }
    drawDust(d, tr.swapped ? 1 - clamp01((t - OUT * 0.8) / 400) : 1);
    if (t > OUT * 0.8 + 400) finishTransition();
  }

  /* ==========================================================
     6. About scene
     ----------------------------------------------------------
     Every animation here is a progress value that moves toward a
     goal (0 or 1). Scrolling forward sets the goal to 1, scrolling
     back sets it to 0, so everything plays in reverse cleanly.

       • Intro: "Who am I?" centred on screen, with a star field.
         The dotted trunk starts right under it, in the centre.
       • h (title → orb, ~1 s): letters break into particles and
         collapse into a glowing orb on the trunk.
       • The orb rides the trunk ~20% from the top (exp. easing).
       • Each milestone "throws" its card in 0.8 s (reverse 0.5 s):
           0.00–0.10  branch grows out of the orb (down, then out)
           0.10–0.27  particles leave the tip in a cone
           0.27–0.40  they stretch sideways…
           0.40–0.60  …into one bar per line of text
           0.60–0.80  bars settle into letters; real text fades in
                      (year → city → sentence → keywords)
     ========================================================== */
  const scene = {
    active: false,
    spineTop: 0, spineEnd: 0, baseX: 0, mobile: false,
    titleCX: 0, titleCY: 0,
    head: null, stars: null,
    h: 0,
    milestones: [],
    dotX: 0, dotY: 0, dotOn: false,
    pile: null,
    last: 0,
  };

  const T_THROW = 0.8, T_BACK = 0.5;      // seconds
  const T_ORB = 1.0;                      // title → orb
  const BRANCH_DOWN = 24, BRANCH_OUT = 20, CARD_GAP = 35;
  // When each text element fades in (seconds into the throw)
  const WIN = [[0.60, 0.67], [0.67, 0.73], [0.73, 0.77], [0.77, 0.80]];
  const PARTICLES = 5000;
  const smoothstep = (a, b, x) => smooth(clamp01((x - a) / (b - a)));

  const wave = (y) => scene.mobile
    ? Math.sin(y * 0.006) * 1.5
    : Math.sin(y * 0.0045) * 2 + Math.sin(y * 0.011 + 1.3) * 1;
  // Anchored so the trunk starts exactly under the title's centre
  const spineX = (y) => scene.baseX + wave(y) - wave(scene.spineTop);

  // Cheap deterministic noise for the trunk's irregular dots
  const hash = (i) => {
    const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
  };

  function measure() {
    const sy = scrollY;
    scene.mobile = innerWidth < 760;
    const tr = titleEl.getBoundingClientRect();
    scene.titleCX = tr.left + tr.width / 2;
    scene.titleCY = tr.top + sy + tr.height / 2;
    scene.baseX = scene.mobile ? 26 : scene.titleCX;
    scene.spineTop = tr.bottom + sy + 14;

    const prev = scene.milestones;
    scene.milestones = [...about.querySelectorAll('.milestone')].map((li, i) => {
      const card = li.querySelector('.milestone__body');
      const cr = card.getBoundingClientRect();
      const right = scene.mobile || li.classList.contains('milestone--right');
      const y0 = cr.top + sy - 7;                      // orb height that triggers it
      const els = [
        li.querySelector('.milestone__year'),
        li.querySelector('.milestone__city'),
        li.querySelector('.milestone__text'),
        li.querySelector('.milestone__tags'),
      ];
      const old = prev[i] || {};
      return {
        li, card, right, els, y0,
        thumbs: li.querySelector('.milestone__thumbs'),
        p: old.p || 0,
        parts: null,                                   // rebuilt lazily after layout changes
        ops: old.ops || [0, 0, 0, 0],
      };
    });
    const last = scene.milestones[scene.milestones.length - 1];
    scene.spineEnd = last ? last.y0 + BRANCH_DOWN + innerHeight * 0.3 : scene.spineTop + innerHeight;
  }

  /* --- Intro star field: ~200 dots, elliptical, dense near the title --- */
  function makeStars() {
    const n = 200;
    const rx = Math.min(innerWidth * 0.46, 480), ry = rx * 0.62;
    const S = { n, x: new Float32Array(n), y: new Float32Array(n), z: new Float32Array(n), ph: new Float32Array(n), edge: new Float32Array(n) };
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.pow(Math.random(), 1.7);
      S.x[i] = Math.cos(a) * r * rx;
      S.y[i] = Math.sin(a) * r * ry;
      S.z[i] = 0.25 + Math.random() * 0.75;
      S.ph[i] = Math.random() * Math.PI * 2;
      S.edge[i] = 1 - Math.pow(r, 1.6);
    }
    scene.stars = S;
  }

  function setOp(m, k, v) {
    const r = Math.round(v * 100) / 100;
    if (m.ops[k] === r) return;
    m.ops[k] = r;
    if (m.els[k]) m.els[k].style.opacity = String(r);
    if (k === 0 && m.thumbs) m.thumbs.style.opacity = String(r);
  }

  /* Put every milestone back to "not revealed" — used whenever the
     About view is left or re-entered, so nothing stale flashes in. */
  function resetScene() {
    scene.h = 0;
    scene.pile = null;
    scene.dotOn = false;
    titleEl.classList.remove('is-gone');
    for (const li of about.querySelectorAll('.milestone')) {
      li.classList.remove('is-revealed');
      li.querySelectorAll('.milestone__year, .milestone__city, .milestone__thumbs, .milestone__text, .milestone__tags')
        .forEach((e) => { e.style.opacity = '0'; });
    }
    scene.milestones.forEach((m) => { m.p = 0; m.parts = null; m.ops = [0, 0, 0, 0]; });
  }

  function enterAbout() {
    resetScene();
    scene.active = true;
    readColor();
    measure();
    makeStars();
    scene.dotY = scene.spineTop;
    scene.dotX = spineX(scene.spineTop);
    scene.last = performance.now();
    // Title particles (stored in doc coords)
    const hp = sampleText([titleEl], 0.7, 1100);
    const n = hp.length / 2;
    scene.head = { n, x: new Float32Array(n), y: new Float32Array(n), jx: new Float32Array(n), jy: new Float32Array(n), s: new Float32Array(n) };
    for (let i = 0; i < n; i++) {
      scene.head.x[i] = hp[i * 2];
      scene.head.y[i] = hp[i * 2 + 1] + scrollY;
      scene.head.jx[i] = (Math.random() - 0.5) * 2;
      scene.head.jy[i] = (Math.random() - 0.5) * 2;
      scene.head.s[i] = Math.random();
    }
    kick();
  }

  function leaveAbout() {
    scene.active = false;
    resetScene();
  }

  /* --- A milestone's particles, shaped by the card's own text ---
     Segments: year, city, each line of the sentence, keywords.
     ~5,000 particles are shared out by ink area. */
  function buildParts(m) {
    const sy = scrollY;
    const segs = [];                                    // { k (element), pts, order }
    let ink = 0;
    m.els.forEach((el, k) => {
      if (!el) return;
      const pts = sampleText([el], 1, 40000);
      if (!pts.length) return;
      if (k === 2) {
        // split the sentence into its rendered lines
        const rng = document.createRange();
        rng.selectNodeContents(el);
        const tops = [];
        for (const r of rng.getClientRects()) {
          if (r.width < 1) continue;
          if (!tops.some((t) => Math.abs(t.top - r.top) < 4)) tops.push({ top: r.top, bottom: r.bottom });
        }
        tops.sort((a, b) => a.top - b.top);
        const lines = tops.map(() => []);
        for (let i = 0; i < pts.length; i += 2) {
          let li = tops.findIndex((t) => pts[i + 1] <= t.bottom + 1);
          if (li < 0) li = tops.length - 1;
          lines[Math.max(0, li)].push(pts[i], pts[i + 1]);
        }
        lines.forEach((l) => { if (l.length) { segs.push({ k, pts: l }); ink += l.length / 2; } });
      } else {
        segs.push({ k, pts });
        ink += pts.length / 2;
      }
    });
    // up to 5,000, but never denser than ~1 particle per 2 ink pixels
    const budget = Math.min(PARTICLES, ink * 0.5);
    const share = (sg) => Math.max(12, Math.round(budget * (sg.pts.length / 2) / ink));
    const n = segs.reduce((a, sg) => a + share(sg), 0);
    const P = {
      n,
      k: new Uint8Array(n), tx: new Float32Array(n), ty: new Float32Array(n),
      a: new Float32Array(n), sz: new Uint8Array(n), d: new Float32Array(n),
      rx: new Float32Array(n), ry: new Float32Array(n),
    };
    let i = 0;
    segs.forEach((s, order) => {
      const count = share(s);
      const avail = s.pts.length / 2;
      for (let c = 0; c < count && i < n; c++, i++) {
        const j = Math.floor(Math.random() * avail) * 2;
        P.k[i] = s.k;
        P.tx[i] = s.pts[j];
        P.ty[i] = s.pts[j + 1] + sy;
        P.a[i] = 0.35 + Math.random() * 0.65;
        P.sz[i] = 1 + Math.floor(Math.random() * 3);   // 1–3 device px
        P.d[i] = Math.min(0.12, order * 0.012 + Math.random() * 0.05);
        P.rx[i] = Math.random() * 2 - 1;
        P.ry[i] = Math.random() * 2 - 1;
      }
    });
    P.n = i;
    m.parts = P;
  }

  function drawMilestone(m, sy, vh, s, lighter) {
    const t = m.p * T_THROW;                            // seconds into the throw
    const sx0 = spineX(m.y0);
    const dir = m.right ? 1 : -1;
    const tipX = sx0 + dir * BRANCH_OUT, tipY = m.y0 + BRANCH_DOWN;

    if (reduce) {
      for (let k = 0; k < 4; k++) setOp(m, k, m.p);
      return;
    }

    /* Branch: quarter curve out of the orb — down, then out.
       Bright and thick while throwing, then a dim dotted twig. */
    const bp = clamp01(t / 0.10);
    const dim = smoothstep(0.27, 0.45, t);
    const steps = 40;
    const stride = dim > 0.5 ? 3 : 1;
    const bs = dim > 0.5 ? s : s + 1;
    ctx.globalAlpha = lerp(0.95, 0.3, dim);
    for (let k = 0; k <= steps * bp; k += stride) {
      const u = k / steps;
      const ix = (1 - u) * (1 - u) * sx0 + 2 * (1 - u) * u * sx0 + u * u * tipX;
      const iy = (1 - u) * (1 - u) * m.y0 + 2 * (1 - u) * u * tipY + u * u * tipY;
      const yy = iy - sy;
      if (yy > -10 && yy < vh + 10) dot(ix, yy, bs);
    }

    /* Real text fades in per element, in order */
    for (let k = 0; k < 4; k++) setOp(m, k, smoothstep(WIN[k][0], WIN[k][1], t));

    if (t <= 0.10) return;
    if (!m.parts) buildParts(m);
    const P = m.parts;
    if (m.ops.every((o, k) => o >= 1 || !m.els[k])) return;

    const settle = smoothstep(0.35, 0.75, t);
    const spreadX = lerp(20, 1, settle), spreadY = lerp(7, 0.25, settle);
    const glow = lighter ? 0.5 : 0.8;                  // additive light stacks up fast
    if (lighter) ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < P.n; i++) {
      const op = m.ops[P.k[i]];
      if (op >= 1) continue;
      const u = clamp01((t - 0.10 - P.d[i]) / 0.38);
      if (u <= 0) continue;
      const e = easeOut(u);
      const Tx = P.tx[i], Ty = P.ty[i];
      // quadratic Bézier: tip → target, control biased toward the tip's height
      const cx = lerp(tipX, Tx, 0.5), cy = lerp(tipY, Ty, 0.15);
      const a1 = 1 - e;
      const x = a1 * a1 * tipX + 2 * a1 * e * cx + e * e * Tx + P.rx[i] * spreadX * e;
      const y = a1 * a1 * tipY + 2 * a1 * e * cy + e * e * Ty + P.ry[i] * spreadY * e;
      const yy = y - sy;
      if (yy < -20 || yy > vh + 20) continue;
      ctx.globalAlpha = P.a[i] * glow * (1 - op) * Math.min(1, u * 6);
      ctx.fillRect((x * DPR) | 0, (yy * DPR) | 0, P.sz[i], P.sz[i]);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawScene(now) {
    const dt = Math.min(0.05, (now - scene.last) / 1000);
    scene.last = now;
    const sy = scrollY, vh = innerHeight;
    const s = DS();
    const lighter = root.dataset.theme !== 'light';
    ctx.fillStyle = color;

    /* ---- Title → orb progress (time-driven, reversible) ---- */
    const wantOrb = !reduce && (sy > 4 || scene.dotY > scene.spineTop + 20);
    scene.h = clamp01(scene.h + (wantOrb ? dt : -dt * 1.3) / T_ORB);
    const h = scene.h;
    titleEl.classList.toggle('is-gone', h > 0.001);

    /* ---- Intro star field (fades out as the title dissolves) ---- */
    const starFade = 1 - smooth(clamp01(h / 0.4));
    if (scene.stars && starFade > 0.01) {
      const S = scene.stars, tt = now / 1000;
      const breathe = 1 + Math.sin(tt * 0.12) * 0.025;
      for (let i = 0; i < S.n; i++) {
        const z = S.z[i];
        const x = scene.titleCX + S.x[i] * breathe * (0.9 + z * 0.1) + Math.sin(tt * 0.07 + S.ph[i]) * 6 * z;
        const y = scene.titleCY + S.y[i] * breathe * (0.9 + z * 0.1) + Math.cos(tt * 0.05 + S.ph[i] * 1.7) * 4 * z - sy * (0.08 * (1 - z));
        const tw = 0.55 + 0.45 * Math.sin(tt * (0.5 + z * 0.6) + S.ph[i]);
        ctx.globalAlpha = Math.min(1, (0.25 + 0.85 * z) * tw * (0.35 + 0.65 * S.edge[i]) * starFade);
        dot(x, y - sy, z > 0.8 ? s + 1 : s);
      }
    }

    /* ---- Title particles: break → squeeze → collapse into the orb ---- */
    const orbX0 = spineX(scene.spineTop);
    if (scene.head && h > 0.001 && h < 0.999) {
      const H = scene.head;
      const a = smooth(clamp01(h / 0.2));
      const b = smooth(clamp01((h - 0.2) / 0.4));
      const c = smooth(clamp01((h - 0.6) / 0.4));
      const cy = lerp(scene.titleCY, scene.spineTop, b * 0.5);
      for (let i = 0; i < H.n; i++) {
        let x = H.x[i] + H.jx[i] * 2.5 * a;
        let y = H.y[i] + H.jy[i] * 2.5 * a;
        x = scene.titleCX + (x - scene.titleCX) * lerp(1, 0.22, b);
        y = cy + (y - scene.titleCY) * lerp(1, 0.22, b);
        x = lerp(x, orbX0, c);
        y = lerp(y, scene.spineTop, c);
        ctx.globalAlpha = (0.45 + 0.55 * H.s[i]) * (1 - c * 0.6);
        dot(x, y - sy, s);
      }
    }

    /* ---- Orb motion: rides the trunk ~20% from the top ---- */
    const target = Math.min(Math.max(sy + vh * 0.2, scene.spineTop), scene.spineEnd);
    if (h < 0.999 || reduce) scene.dotY = lerp(scene.dotY, scene.spineTop, 0.2);
    else scene.dotY += (target - scene.dotY) * (1 - Math.exp(-dt * 10));
    scene.dotX = spineX(scene.dotY);
    const orbAlpha = reduce ? 0 : smooth(clamp01((h - 0.75) / 0.25));
    scene.dotOn = orbAlpha > 0.5 && !scene.pile;
    const litTo = orbAlpha > 0 ? scene.dotY : -Infinity;

    /* ---- Trunk: irregular dots, fixed in page space.
       Behind the orb: bright, dense, with glow spots. Ahead: faint, sparse. ---- */
    const y0 = Math.max(scene.spineTop, sy - 10);
    const y1 = Math.min(scene.spineEnd, sy + vh + 10);
    for (let y = Math.ceil(y0 / 2.5) * 2.5; y <= y1; y += 2.5) {
      const i = Math.round(y / 2.5);
      const r = hash(i);
      const lit = y < litTo;
      if (!lit && r < 0.55) continue;                  // sparser ahead
      const jx = (hash(i + 7.3) - 0.5) * 1.6;
      const jy = (hash(i + 3.1) - 0.5) * 1.6;
      const x = spineX(y) + jx, yy = y - sy + jy;
      if (lit) {
        ctx.globalAlpha = 0.6 + 0.3 * r;
        dot(x, yy, s);
        if (r > 0.93) {                                // glow spot
          ctx.globalAlpha = 0.18;
          dot(x - 1.5, yy - 1.5, s + Math.round(3 * DPR));
        }
      } else {
        ctx.globalAlpha = 0.15 + 0.12 * r;
        dot(x, yy, s);
      }
    }

    /* ---- Milestones ---- */
    for (const m of scene.milestones) {
      // trigger from the scroll position too, not just the (lagging) orb
      const lead = Math.max(scene.dotY, target);
      const on = reduce ? sy + vh * 0.7 >= m.y0 : scene.dotOn && lead >= m.y0 - 1;
      if (reduce) m.p = clamp01(m.p + (on ? dt : -dt) / 0.4);
      else m.p = clamp01(m.p + (on ? dt / T_THROW : -dt / T_BACK));
      if (m.p <= 0) {
        if (m.ops.some((o) => o !== 0)) for (let k = 0; k < 4; k++) setOp(m, k, 0);
        continue;
      }
      m.li.classList.toggle('is-revealed', m.p >= 1);
      drawMilestone(m, sy, vh, s, lighter);
    }
    ctx.fillStyle = color;

    /* ---- End of the trunk: the orb bursts into a fan-shaped pile ---- */
    if (!reduce && orbAlpha > 0) {
      if (!scene.pile && scene.dotY >= scene.spineEnd - 1.5) {
        const n = 260, P = { n, t0: now, tx: new Float32Array(n), ty: new Float32Array(n), d: new Float32Array(n) };
        const ex = spineX(scene.spineEnd);
        for (let i = 0; i < n; i++) {
          const ang = Math.PI / 2 + (Math.random() - 0.5) * 1.3;
          const r = Math.sqrt(Math.random()) * 46;
          P.tx[i] = ex + Math.cos(ang) * r * 1.5;
          P.ty[i] = scene.spineEnd + 4 + Math.sin(ang) * r * 0.55;
          P.d[i] = Math.random() * 120;
        }
        scene.pile = P;
      } else if (scene.pile && target < scene.spineEnd - 30) {
        scene.pile = null;
      }
      const P = scene.pile;
      if (P) {
        const ex = spineX(scene.spineEnd);
        for (let i = 0; i < P.n; i++) {
          const q = easeOut(clamp01((now - P.t0 - P.d[i]) / 520));
          ctx.globalAlpha = 0.35 + 0.5 * q;
          dot(lerp(ex, P.tx[i], q) + Math.sin(now * 0.002 + i) * 0.4, lerp(scene.spineEnd, P.ty[i], q) - sy, s);
        }
      }
    }

    /* ---- The orb: soft halo + ~60 jittering particles ---- */
    if (orbAlpha > 0 && !scene.pile) {
      const x = scene.dotX * DPR, y = (scene.dotY - sy) * DPR;
      const R = 17.5 * DPR;
      const g = ctx.createRadialGradient(x, y, 0, x, y, R);
      g.addColorStop(0, color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.35 * orbAlpha;
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = color;
      const ps = Math.max(1, Math.round(DPR));
      for (let k = 0; k < 60; k++) {
        const a = Math.random() * Math.PI * 2;
        const r = 5 * Math.pow(Math.random(), 0.8);
        ctx.globalAlpha = (0.45 + 0.55 * Math.random()) * orbAlpha;
        ctx.fillRect(x + Math.cos(a) * r * DPR, y + Math.sin(a) * r * DPR, ps + (k % 4 === 0 ? 1 : 0), ps + (k % 4 === 0 ? 1 : 0));
      }
    }
    ctx.globalAlpha = 1;
  }

  /* ==========================================================
     7. Loop — runs only while there is something to draw
     ========================================================== */
  let looping = false;
  function kick() {
    if (looping) return;
    looping = true;
    requestAnimationFrame(frame);
  }
  function frame(now) {
    ctx.clearRect(0, 0, fx.width, fx.height);
    if (scene.active && view === 'about') drawScene(now);
    if (transition) stepTransition(now);
    if (transition || (scene.active && view === 'about')) requestAnimationFrame(frame);
    else { looping = false; ctx.clearRect(0, 0, fx.width, fx.height); }
  }

  let rt;
  window.addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(() => { sizeFx(); if (scene.active) measure(); }, 120);
  });
  // Theme changes (Mode toggle) → particle colour
  new MutationObserver(readColor).observe(root, { attributes: true, attributeFilter: ['data-theme'] });

  /* ---------- Boot: deep link straight to #about ---------- */
  body.dataset.view = 'home';
  if (location.hash === '#about') {
    setView('about');
    const start = () => enterAbout(true);
    document.fonts && document.fonts.ready ? document.fonts.ready.then(start) : start();
  }
})();
