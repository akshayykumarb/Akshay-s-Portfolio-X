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
    window.scrollTo(0, 0);
  }

  function homeTextElements() {
    return [...document.querySelectorAll('.hero .hud, .nav, .mode > span:last-child')];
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
    const visible = [titleEl, backEl, ...about.querySelectorAll('.milestone.is-revealed .milestone__body'), about.querySelector('.about__footer')];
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
  const OUT = 600, QUIET = 400, FORM = 650, FADE = 220;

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
     6. About scene: heading collapse, spine, travelling dot,
        branches, particle→text reveals, end pile
     ========================================================== */
  const scene = {
    active: false,
    spineTop: 0, spineEnd: 0, baseX: 0, mobile: false,
    head: null,            // heading particles (doc coords)
    milestones: [],
    dotX: 0, dotY: 0, dotOn: false,
    pile: null,
  };

  function spineX(y) {
    if (scene.mobile) return scene.baseX;
    return scene.baseX + Math.sin(y * 0.0045) * 5 + Math.sin(y * 0.011 + 1.3) * 2;
  }

  function measure() {
    const sy = scrollY;
    scene.mobile = innerWidth < 760;
    scene.baseX = scene.mobile ? 26 : innerWidth / 2;
    const tr = titleEl.getBoundingClientRect();
    scene.spineTop = tr.top + sy + tr.height / 2;

    const items = [...about.querySelectorAll('.milestone')];
    const prev = scene.milestones;
    scene.milestones = items.map((li, i) => {
      const card = li.querySelector('.milestone__body').getBoundingClientRect();
      const yr = li.querySelector('.milestone__year').getBoundingClientRect();
      const right = scene.mobile || li.classList.contains('milestone--right');
      const tipY = yr.top + sy + yr.height / 2;
      const old = prev[i] || {};
      return {
        li, right, tipY,
        tipX: right ? card.left - 12 : card.right + 12,
        y0: tipY - Math.min(70, innerHeight * 0.08),
        t0: old.t0 || 0, burst: old.burst || null, revealed: old.revealed || false,
      };
    });
    const last = scene.milestones[scene.milestones.length - 1];
    scene.spineEnd = last ? last.tipY + innerHeight * 0.3 : scene.spineTop + innerHeight;
  }

  function enterAbout() {
    scene.active = true;
    readColor();
    measure();
    scene.dotX = spineX(scene.spineTop);
    scene.dotY = scene.spineTop;
    scene.pile = null;
    scene.milestones.forEach((m) => { m.t0 = 0; m.burst = null; m.revealed = false; m.li.classList.remove('is-revealed'); });
    titleEl.classList.remove('is-gone');
    // heading particles, captured at scroll 0, stored in doc coords
    const hp = sampleText([titleEl], 0.6, 2000);
    const n = hp.length / 2;
    scene.head = { n, x: new Float32Array(n), y: new Float32Array(n), jx: new Float32Array(n), jy: new Float32Array(n), s: new Float32Array(n) };
    for (let i = 0; i < n; i++) {
      scene.head.x[i] = hp[i * 2];
      scene.head.y[i] = hp[i * 2 + 1] + scrollY;
      scene.head.jx[i] = (Math.random() - 0.5) * 2;
      scene.head.jy[i] = (Math.random() - 0.5) * 2;
      scene.head.s[i] = Math.random();
    }
    if (reduce) {
      scene.milestones.forEach((m) => { m.revealed = true; m.t0 = 1; m.li.classList.add('is-revealed'); });
    }
    kick();
  }

  function leaveAbout() {
    scene.active = false;
  }

  /* --- Milestone burst: spray from the branch tip, condense into text --- */
  const BRANCH = 350, BURST = 560, REVEAL_AT = BRANCH + 600;

  function trigger(m, now) {
    m.t0 = now;
    const card = m.li.querySelector('.milestone__body');
    const year = m.li.querySelector('.milestone__year');
    const sy = scrollY;
    const yp = sampleText([year], 0.6, 900);
    const bp = sampleText([...card.querySelectorAll('.milestone__city, .milestone__text, .milestone__tags')], 0.45, 2600);
    const ny = yp.length / 2, nb = bp.length / 2, n = ny + nb;
    const b = {
      n, sx: new Float32Array(n), sy: new Float32Array(n),
      tx: new Float32Array(n), ty: new Float32Array(n), delay: new Float32Array(n),
    };
    const dir = m.right ? 0 : Math.PI;
    for (let i = 0; i < n; i++) {
      const src = i < ny ? yp : bp;
      const k = (i < ny ? i : i - ny) * 2;
      b.tx[i] = src[k]; b.ty[i] = src[k + 1] + sy;
      const ang = dir + (Math.random() - 0.5) * 1.9;
      const r = 20 + Math.random() * 90;
      b.sx[i] = m.tipX + Math.cos(ang) * r;
      b.sy[i] = m.tipY + Math.sin(ang) * r * 0.8;
      b.delay[i] = i < ny ? Math.random() * 60 : 110 + Math.random() * 200;   // year first
    }
    m.burst = b;
  }

  function drawScene(now) {
    const sy = scrollY, vh = innerHeight;
    const s = DS();
    ctx.fillStyle = color;

    /* Heading collapse — scroll 0 → 22% of the viewport */
    const h = reduce ? 0 : clamp01(sy / (vh * 0.22));
    titleEl.classList.toggle('is-gone', h > 0.001);
    const startX = spineX(scene.spineTop);
    if (scene.head && h > 0.001 && h < 0.999) {
      const H = scene.head;
      const c = smooth(clamp01((h - 0.3) / 0.7));
      for (let i = 0; i < H.n; i++) {
        const lift = -50 * h;
        const sx = H.x[i] + H.jx[i] * 26 * h;
        const syy = H.y[i] + lift + H.jy[i] * 18 * h;
        const px = lerp(sx, startX, c);
        const py = lerp(syy, scene.spineTop, c);
        ctx.globalAlpha = 0.4 + 0.6 * H.s[i];
        dot(px, py - sy, s);
      }
      ctx.globalAlpha = 1;
    }

    /* Travelling dot — follows scroll with smoothing lag, sits ~45% down */
    scene.dotOn = !reduce && h >= 0.999 && !scene.pile;
    const target = Math.min(Math.max(sy + vh * 0.45, scene.spineTop), scene.spineEnd);
    if (h < 0.999 || reduce) scene.dotY = scene.spineTop;
    else scene.dotY += (target - scene.dotY) * 0.1;
    scene.dotX = spineX(scene.dotY);
    const dotY = reduce ? scene.spineEnd : scene.dotY;   // reduced motion: whole spine lit

    /* Spine — dotted, bright behind the dot, faint ahead */
    const y0 = Math.max(scene.spineTop, sy - 10);
    const y1 = Math.min(scene.spineEnd, sy + vh + 10);
    const startI = Math.ceil(y0 / 4), endI = Math.floor(y1 / 4);
    for (let i = startI; i <= endI; i++) {
      const y = i * 4;
      const jit = (((i * 9301 + 49297) % 233280) / 233280 - 0.5) * 1.4;
      ctx.globalAlpha = y < dotY ? 0.5 : 0.1;
      dot(spineX(y) + jit, y - sy, s);
    }

    /* Milestones */
    for (const m of scene.milestones) {
      if (!m.t0 && h >= 0.999 && scene.dotY >= m.y0) trigger(m, now);
      if (!m.t0) continue;
      const age = reduce ? 1e9 : now - m.t0;
      const sx0 = spineX(m.y0);

      // Branch: quadratic curve from the spine out to the text
      const bp = clamp01(age / BRANCH);
      const steps = 28;
      ctx.globalAlpha = bp < 1 ? 0.85 : 0.3;
      for (let k = 0; k <= steps * bp; k++) {
        const u = k / steps;
        const ix = (1 - u) * (1 - u) * sx0 + 2 * (1 - u) * u * sx0 + u * u * m.tipX;
        const iy = (1 - u) * (1 - u) * m.y0 + 2 * (1 - u) * u * m.tipY + u * u * m.tipY;
        if (iy - sy > -10 && iy - sy < vh + 10) dot(ix, iy - sy, s);
      }

      // Burst particles
      const b = m.burst;
      if (b && !reduce) {
        const fade = 1 - clamp01((age - REVEAL_AT) / 260);
        if (fade <= 0) { m.burst = null; }
        else {
          for (let i = 0; i < b.n; i++) {
            const q = clamp01((age - BRANCH + 40 - b.delay[i]) / BURST);
            if (q <= 0) continue;
            const e = easeOut(q);
            // quadratic arc: tip → spray point → final text pixel
            const px = (1 - e) * (1 - e) * m.tipX + 2 * (1 - e) * e * b.sx[i] + e * e * b.tx[i];
            const py = (1 - e) * (1 - e) * m.tipY + 2 * (1 - e) * e * b.sy[i] + e * e * b.ty[i];
            ctx.globalAlpha = (0.35 + 0.65 * q) * fade;
            dot(px, py - sy, s);
          }
        }
      }
      if (!m.revealed && age >= REVEAL_AT) {
        m.revealed = true;
        m.li.classList.add('is-revealed');
      }
    }

    /* End of the spine: the dot bursts into a fan-shaped pile */
    if (!reduce && h >= 0.999) {
      if (!scene.pile && scene.dotY >= scene.spineEnd - 1.5) {
        const n = 260, P = { n, t0: now, tx: new Float32Array(n), ty: new Float32Array(n), d: new Float32Array(n) };
        const ex = spineX(scene.spineEnd);
        for (let i = 0; i < n; i++) {
          const ang = Math.PI / 2 + (Math.random() - 0.5) * 1.3;   // downward fan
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
          const jit = Math.sin(now * 0.002 + i) * 0.4;
          ctx.globalAlpha = 0.35 + 0.5 * q;
          dot(lerp(ex, P.tx[i], q) + jit, lerp(scene.spineEnd, P.ty[i], q) - sy, s);
        }
      }
    }
    ctx.globalAlpha = 1;

    /* The dot itself: soft halo + bright core */
    if (scene.dotOn) {
      const x = scene.dotX * DPR, y = (scene.dotY - sy) * DPR;
      const R = 16 * DPR;
      const g = ctx.createRadialGradient(x, y, 0, x, y, R);
      g.addColorStop(0, color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(x, y, 3.5 * DPR, 0, Math.PI * 2); ctx.fill();
    }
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
