/* ==========================================================
   Scene shapes — every shape the particle field can become.
   ----------------------------------------------------------
   Coordinates are CSS px around the screen centre: x right,
   y down, z toward the viewer (z = 0 is the focal plane).
   Each builder returns a scene:
     { x, y, z }   base positions, one per particle (Float32Array N)
     yaw           degrees the shape is turned (left side nearer)
     still         true → base positions are the whole shape
     fill(T, t, q) optional: write live targets for time t (s)
                   and in-scene scroll progress q (0–1) into T
   T holds x, y, z, a (alpha), h (0 = ink colour, 1 = r/g/b), r, g, b.
   ========================================================== */
(() => {
  'use strict';

  const TAU = Math.PI * 2;
  const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (t) => t * t * (3 - 2 * t);
  const smoothstep = (a, b, x) => smooth(clamp01((x - a) / (b - a)));
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const F = (n) => new Float32Array(n);

  const hex = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];

  /* ---------- Raster helpers: draw offscreen, sample filled pixels ---------- */
  function filledPixels(w, h, draw) {
    w = Math.max(2, Math.ceil(w)); h = Math.max(2, Math.ceil(h));
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const o = c.getContext('2d', { willReadFrequently: true });
    o.fillStyle = o.strokeStyle = '#fff';
    draw(o, w, h);
    const d = o.getImageData(0, 0, w, h).data;
    const out = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 110) out.push(x, y);
    }
    return { px: out, w, h };
  }

  // n random filled pixels → X/Y from `off`, centred on the raster's middle
  function scatterInto(r, n, X, Y, off = 0, jitter = 0.5) {
    const cnt = r.px.length / 2;
    for (let i = 0; i < n; i++) {
      const k = cnt ? ((Math.random() * cnt) | 0) * 2 : 0;
      X[off + i] = (cnt ? r.px[k] : r.w / 2) - r.w / 2 + (Math.random() - 0.5) * jitter * 2;
      Y[off + i] = (cnt ? r.px[k + 1] : r.h / 2) - r.h / 2 + (Math.random() - 0.5) * jitter * 2;
    }
  }

  function rrPath(o, x, y, w, h, r) {
    o.beginPath();
    if (o.roundRect) o.roundRect(x, y, w, h, r);
    else o.rect(x, y, w, h);
  }

  // Point on a rounded rectangle's outline (centred, half sizes hw/hh, radius r), s in 0–1
  function rrPoint(hw, hh, r, s, out) {
    r = Math.min(r, hw, hh);
    const sw = 2 * (hw - r), sh = 2 * (hh - r), arc = (Math.PI / 2) * r;
    const per = 2 * sw + 2 * sh + 4 * arc;
    let d = s * per;
    const seg = [sw, arc, sh, arc, sw, arc, sh, arc];
    let k = 0;
    while (k < 7 && d > seg[k]) { d -= seg[k]; k++; }
    switch (k) {
      case 0: out[0] = -hw + r + d; out[1] = -hh; break;
      case 1: { const a = -Math.PI / 2 + d / Math.max(r, 1e-6); out[0] = hw - r + Math.cos(a) * r; out[1] = -hh + r + Math.sin(a) * r; break; }
      case 2: out[0] = hw; out[1] = -hh + r + d; break;
      case 3: { const a = d / Math.max(r, 1e-6); out[0] = hw - r + Math.cos(a) * r; out[1] = hh - r + Math.sin(a) * r; break; }
      case 4: out[0] = hw - r - d; out[1] = hh; break;
      case 5: { const a = Math.PI / 2 + d / Math.max(r, 1e-6); out[0] = -hw + r + Math.cos(a) * r; out[1] = hh - r + Math.sin(a) * r; break; }
      case 6: out[0] = -hw; out[1] = hh - r - d; break;
      default: { const a = Math.PI + d / Math.max(r, 1e-6); out[0] = -hw + r + Math.cos(a) * r; out[1] = -hh + r + Math.sin(a) * r; }
    }
    return per;
  }

  function scene(N, extra = {}) {
    return Object.assign({ x: F(N), y: F(N), z: F(N), yaw: 14, still: true }, extra);
  }

  /* ==========================================================
     Monogram glyphs (custom marks; anything else uses the font)
     ========================================================== */
  const MARKS = {
    // Block "a": top bar, full-height right stroke, open upper slot on the
    // left, closed lower counter, bottom bar.
    a(o, s) {
      const w = s * 0.94, h = w * 0.9;
      const x = (s - w) / 2, y = (s - h) / 2;
      const X = (v) => x + v * w, Y = (v) => y + v * h;
      rrPath(o, X(0), Y(0), w, h, w * 0.045); o.fill();
      o.globalCompositeOperation = 'destination-out';
      rrPath(o, X(-0.1), Y(0.29), w * 0.88, h * 0.115, [0, h * 0.035, h * 0.035, 0]); o.fill();
      rrPath(o, X(0.195), Y(0.62), w * 0.585, h * 0.165, h * 0.03); o.fill();
      o.globalCompositeOperation = 'source-over';
    },
  };

  function glyphPixels(mark, size) {
    const s = Math.ceil(size);
    const r = filledPixels(s, s, (o) => {
      if (MARKS[mark]) return MARKS[mark](o, s);
      o.textAlign = 'center';
      o.textBaseline = 'middle';
      o.lineJoin = 'round';
      o.lineWidth = s * 0.05;
      o.font = `800 ${s * 0.92}px Urbanist, system-ui, sans-serif`;
      o.fillText(mark, s / 2, s / 2);
      o.strokeText(mark, s / 2, s / 2);
    });
    // centre on the ink's bounding box
    let minX = s, minY = s, maxX = 0, maxY = 0;
    for (let i = 0; i < r.px.length; i += 2) {
      minX = Math.min(minX, r.px[i]); maxX = Math.max(maxX, r.px[i]);
      minY = Math.min(minY, r.px[i + 1]); maxY = Math.max(maxY, r.px[i + 1]);
    }
    const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
    for (let i = 0; i < r.px.length; i += 2) { r.px[i] -= cx; r.px[i + 1] -= cy; }
    return r.px;
  }

  /* 1 — Monogram. Feathered edge + a few strays. */
  function mono(C) {
    const S = scene(C.N, { yaw: 0, size: C.glyphSize, halfW: 0, halfH: 0 });
    const pts = glyphPixels(C.glyph, C.glyphSize);
    const n = pts.length / 2;
    for (let j = 0; j < pts.length; j += 2) {
      S.halfW = Math.max(S.halfW, Math.abs(pts[j]));
      S.halfH = Math.max(S.halfH, Math.abs(pts[j + 1]));
    }
    const sz = C.glyphSize;
    for (let i = 0; i < C.N; i++) {
      const k = ((Math.random() * n) | 0) * 2;
      let px = pts[k] + Math.random() - 0.5, py = pts[k + 1] + Math.random() - 0.5;
      const r = Math.random();
      if (r < 0.24) { px += gauss() * sz * 0.022; py += gauss() * sz * 0.022; }
      else if (r > 0.994) { px += gauss() * sz * 0.08; py += gauss() * sz * 0.08; }
      S.x[i] = px; S.y[i] = py; S.z[i] = 0;
    }
    return S;
  }

  /* 2 — The same mark, camera pushing in: bigger, looser, volumetric */
  function monoZoom(C, M) {
    const S = scene(C.N, { yaw: 0 });
    const s = C.glyphSize;
    for (let i = 0; i < C.N; i++) {
      S.x[i] = M.x[i] * 2.1 + gauss() * s * 0.26;
      S.y[i] = M.y[i] * 2.1 + gauss() * s * 0.26;
      S.z[i] = s * 0.5 + gauss() * s * 0.45;
    }
    return S;
  }

  /* 3 — Noise: a deep starfield the camera flies through */
  function noise(C) {
    const S = scene(C.N, { yaw: 0, still: false });
    const D = C.D, zFar = -3 * D, zNear = 0.8 * D, L = zNear - zFar, v = 0.45 * D;
    const x0 = F(C.N), y0 = F(C.N), z0 = F(C.N);
    for (let i = 0; i < C.N; i++) {
      x0[i] = (Math.random() * 2 - 1) * 1.4 * C.W;
      y0[i] = (Math.random() * 2 - 1) * 1.4 * C.H;
      z0[i] = Math.random();
      S.x[i] = x0[i]; S.y[i] = y0[i]; S.z[i] = zFar + z0[i] * L;
    }
    S.fill = (T, t) => {
      for (let i = 0; i < C.N; i++) {
        const f = z0[i] + (t * v) / L;
        const z = zFar + (f - Math.floor(f)) * L;
        T.x[i] = x0[i]; T.y[i] = y0[i]; T.z[i] = z;
        T.a[i] = smoothstep(zFar, zFar + 0.7 * D, z) * (1 - smoothstep(0.5 * D, zNear, z));
        T.h[i] = 0;
      }
    };
    return S;
  }

  /* 4 — Sphere shell with travelling dents and a flat facet */
  function sphere(C) {
    const S = scene(C.N, { yaw: 0, still: false });
    const R = Math.min(0.315 * C.H, 0.42 * C.W);
    const nx = F(C.N), ny = F(C.N), nz = F(C.N), rr = F(C.N);
    for (let i = 0; i < C.N; i++) {
      const y = 1 - (2 * (i + 0.5)) / C.N, r = Math.sqrt(1 - y * y), phi = i * 2.399963;
      nx[i] = Math.cos(phi) * r; ny[i] = y; nz[i] = Math.sin(phi) * r;
      rr[i] = 1 + gauss() * 0.015;
      S.x[i] = nx[i] * R; S.y[i] = ny[i] * R; S.z[i] = nz[i] * R;
    }
    const dir = (a, b) => [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)];
    S.fill = (T, t) => {
      const ra = t * 0.22, ca = Math.cos(ra), sa = Math.sin(ra);
      const tilt = 0.35, ct = Math.cos(tilt), st = Math.sin(tilt);
      const d1 = dir(t * 0.5, 0.4 * Math.sin(t * 0.3)), d2 = dir(-t * 0.37 + 2.2, -0.5 + 0.3 * Math.cos(t * 0.4));
      const fc = dir(t * 0.28 + 4.1, 0.2 * Math.sin(t * 0.21));
      for (let i = 0; i < C.N; i++) {
        const x = nx[i], y = ny[i], z = nz[i];
        let r = R * rr[i];
        let d = x * d1[0] + y * d1[1] + z * d1[2];
        if (d > 0.82) r *= 1 - 0.1 * smooth((d - 0.82) / 0.18);
        d = x * d2[0] + y * d2[1] + z * d2[2];
        if (d > 0.88) r *= 1 - 0.07 * smooth((d - 0.88) / 0.12);
        d = x * fc[0] + y * fc[1] + z * fc[2];
        if (d > 0.9) r = Math.min(r, (R * 0.9) / d);
        // spin about Y, then tilt about X
        const px = (x * ca + z * sa) * r, pz = (-x * sa + z * ca) * r, py = y * r;
        T.x[i] = px; T.y[i] = py * ct - pz * st; T.z[i] = py * st + pz * ct;
        T.a[i] = 1; T.h[i] = 0;
      }
    };
    return S;
  }

  /* 5 — Grid of UI cards (n × n). Each card: outline, icon, two text lines, button. */
  function cards(C, n) {
    const S = scene(C.N);
    const base = Math.min(0.34 * C.H, 0.4 * C.W);
    const cw = base * Math.pow(0.62, Math.log2(n / 2));
    const ch = cw * 0.78, gap = cw * 0.12;
    const gw = n * cw + (n - 1) * gap, gh = n * ch + (n - 1) * gap;
    const lw = Math.max(1.4, cw * 0.012);
    const r = filledPixels(gw + 8, gh + 8, (o) => {
      o.lineWidth = lw;
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          const x = 4 + i * (cw + gap), y = 4 + j * (ch + gap);
          rrPath(o, x, y, cw, ch, cw * 0.07); o.stroke();
          const p = cw * 0.1;
          rrPath(o, x + p, y + p, cw * 0.18, cw * 0.18, cw * 0.03); o.fill();
          rrPath(o, x + p, y + ch * 0.48, cw * 0.56, Math.max(1.5, cw * 0.035), 2); o.fill();
          rrPath(o, x + p, y + ch * 0.48 + cw * 0.08, cw * 0.38, Math.max(1.5, cw * 0.035), 2); o.fill();
          rrPath(o, x + cw - p - cw * 0.28, y + ch - p - cw * 0.12, cw * 0.28, cw * 0.12, cw * 0.06); o.fill();
        }
      }
    });
    scatterInto(r, C.N, S.x, S.y, 0, 0.6);
    return S;
  }

  /* 6 — Pointer arrow, three resolutions: coarse squares → fine squares → smooth */
  const ARROW = [[0, 0], [0, 1], [0.25, 0.77], [0.41, 1.12], [0.56, 1.05], [0.41, 0.72], [0.72, 0.72]];
  function arrow(C, level) {
    const S = scene(C.N);
    const total = Math.min(0.44 * C.H, 0.62 * C.W);
    const k = total / 1.12, pad = 6;
    const w = 0.72 * k + pad * 2, h = 1.12 * k + pad * 2;
    const r = filledPixels(w, h, (o) => {
      const path = new Path2D();
      ARROW.forEach(([x, y], i) => (i ? path.lineTo(pad + x * k, pad + y * k) : path.moveTo(pad + x * k, pad + y * k)));
      path.closePath();
      if (level === 2) { o.fill(path); return; }
      const cell = total / (level === 0 ? 6 : 15.5), g = cell * (level === 0 ? 0.09 : 0.12);
      for (let y = pad; y < h - pad; y += cell) {
        for (let x = pad; x < w - pad; x += cell) {
          if (o.isPointInPath(path, x + cell / 2, y + cell / 2)) {
            rrPath(o, x + g / 2, y + g / 2, cell - g, cell - g, cell * 0.08); o.fill();
          }
        }
      }
    });
    scatterInto(r, C.N, S.x, S.y, 0, 0.6);
    return S;
  }

  /* 7 — Wave surface: ~20 dotted lines receding in perspective.
         flat = true lies still; otherwise a decaying sine (a loss curve). */
  function waveLayout(C) {
    const L = 20, per = Math.ceil(C.N / L);
    const x0 = F(C.N), z = F(C.N);
    for (let i = 0; i < C.N; i++) {
      const k = i % L, j = (i / L) | 0;
      x0[i] = ((j + Math.random() * 0.6) / per) * 2 - 1;
      z[i] = lerp(0.12 * C.D, -1.8 * C.D, k / (L - 1));
    }
    return { x0, z };
  }
  function wave(C, lay, flat) {
    const S = scene(C.N, { still: false, layout: lay });
    const y0 = 0.22 * C.H, A = 0.26 * C.H;
    S.fill = (T, t) => {
      for (let i = 0; i < C.N; i++) {
        const z = lay.z[i];
        const xr = (C.W / 2) * ((C.D - z) / C.D) * 0.86;
        const u = (lay.x0[i] + 1) / 2;
        const h = flat ? 0 : A * Math.exp(-3.2 * u) * (0.5 + 0.5 * Math.cos(TAU * (3.5 * u - 0.06 * t)));
        T.x[i] = lay.x0[i] * xr * 0.9 + C.W * 0.07; T.y[i] = y0 - h; T.z[i] = z;
        T.a[i] = 1; T.h[i] = 0;
      }
    };
    S.fill({ x: S.x, y: S.y, z: S.z, a: F(C.N), h: F(C.N) }, 0);
    return S;
  }

  /* 8 — Code block, typed by a cursor made of dots (q = typing progress) */
  function code(C, text) {
    const S = scene(C.N, { yaw: 8, still: false });
    const lines = String(text || '').replace(/\s+$/, '').split('\n');
    const chars = Math.max(10, ...lines.map((l) => l.length));
    const fs = Math.max(9, Math.min(24, Math.min(840, 0.86 * C.W) / (chars * 0.6)));
    const lh = fs * 1.6, pad = 4;
    const font = `500 ${fs}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
    const mc = document.createElement('canvas').getContext('2d');
    mc.font = font;
    let charW = mc.measureText('M').width || fs * 0.6;
    const width = Math.max(...lines.map((l) => mc.measureText(l).width), charW);
    const r = filledPixels(width + pad * 2, lines.length * lh + pad * 2, (o) => {
      o.font = font;
      o.textBaseline = 'middle';
      charW = o.measureText('M').width || charW;
      lines.forEach((l, i) => o.fillText(l, pad, pad + i * lh + lh / 2));
    });
    const starts = [];
    let acc = 0;
    lines.forEach((l) => { starts.push(acc); acc += l.length + 1; });
    const total = acc;
    // the block sits just below the centred caption, so both stay readable
    const shift = Math.min(r.h / 2 + 34, C.H * 0.5 - r.h / 2 - 16);
    const ox = -r.w / 2 + pad, oy = -r.h / 2 + pad + shift;
    const CUR = Math.min(160, (C.N * 0.03) | 0);
    const tx = F(C.N), ty = F(C.N), dx = F(C.N), dy = F(C.N), key = F(C.N), ux = F(C.N), uy = F(C.N);
    const cnt = r.px.length / 2;
    for (let i = 0; i < C.N; i++) {
      ux[i] = Math.random(); uy[i] = Math.random();
      const k = cnt ? ((Math.random() * cnt) | 0) * 2 : 0;
      const px = cnt ? r.px[k] : 0, py = cnt ? r.px[k + 1] : 0;
      const li = Math.min(lines.length - 1, Math.max(0, Math.floor((py - pad) / lh)));
      tx[i] = px - r.w / 2 + Math.random() - 0.5;
      ty[i] = py - r.h / 2 + shift + Math.random() - 0.5;
      key[i] = starts[li] + (px - pad) / charW;
      dx[i] = gauss() * 40; dy[i] = gauss() * 22;
      S.x[i] = tx[i] + dx[i]; S.y[i] = ty[i] + dy[i];
    }
    S.fill = (T, t, q) => {
      const typed = q * (total + 3);
      let li = 0;
      while (li < lines.length - 1 && typed >= starts[li + 1]) li++;
      const col = Math.min(lines[li].length, Math.max(0, typed - starts[li]));
      const done = typed >= total;
      const cx = ox + Math.floor(col) * charW, cy = oy + li * lh + lh * 0.08;
      const blink = done ? (Math.sin(t * 7) > 0 ? 1 : 0.12) : 1;
      for (let i = 0; i < C.N; i++) {
        T.z[i] = 0; T.h[i] = 0;
        if (i < CUR) {
          T.x[i] = cx + ux[i] * charW; T.y[i] = cy + uy[i] * lh * 0.84; T.a[i] = blink;
          continue;
        }
        const e = easeOut(clamp01((typed - key[i]) / 2.5));
        T.x[i] = tx[i] + dx[i] * (1 - e);
        T.y[i] = ty[i] + dy[i] * (1 - e);
        T.a[i] = 0.1 + 0.9 * e;
      }
    };
    return S;
  }

  /* 9 — Tunnel of nested rounded rectangles, each ring its own hue */
  const TUNNEL_HUES = ['#8E6BEF', '#5B8DEF', '#3FC1C9', '#6FD08C', '#E2C45A', '#E57BB4'].map(hex);
  function tunnel(C) {
    const S = scene(C.N, { yaw: 0, still: false });
    const RINGS = 9, D = C.D, sp = 0.7 * D, Lz = RINGS * sp, zNear = 0.9 * D, v = 0.5 * D;
    const ring = new Uint8Array(C.N), s = F(C.N), th = F(C.N);
    const hw = C.W * 0.51, hh = C.H * 0.51, rad = 0.09 * C.H, tmp = [0, 0];
    for (let i = 0; i < C.N; i++) {
      ring[i] = i % RINGS; s[i] = Math.random(); th[i] = gauss() * 1.6;
      rrPoint(hw, hh, rad, s[i], tmp);
      S.x[i] = tmp[0]; S.y[i] = tmp[1]; S.z[i] = zNear - ring[i] * sp;
    }
    S.fill = (T, t) => {
      for (let i = 0; i < C.N; i++) {
        const m = ring[i] * sp - v * t;
        const z = zNear - (m - Math.floor(m / Lz) * Lz);
        rrPoint(hw, hh, rad, s[i], tmp);
        T.x[i] = tmp[0] + th[i]; T.y[i] = tmp[1] + th[i]; T.z[i] = z;
        T.a[i] = 1.8 * smoothstep(zNear - Lz, zNear - Lz + 1.5 * sp, z) * (1 - smoothstep(0.55 * D, zNear, z));
        const c = TUNNEL_HUES[ring[i] % 6];
        T.h[i] = 1; T.r[i] = c[0]; T.g[i] = c[1]; T.b[i] = c[2];
      }
    };
    return S;
  }

  /* ==========================================================
     Project scenes — colour is a left → right gradient
     ========================================================== */
  const PROJECT_HUES = [
    ['#DD69CE', '#9D4DF0'], ['#6FE0A0', '#4A9BC4'], ['#E3F370', '#8DED6E'], ['#80E0C0', '#B3A0F4'],
    ['#6DA3E5', '#8A5CF0'], ['#D68379', '#922A51'], ['#70E89D', '#3FCDA0'], ['#D3B156', '#D9673C'],
  ].map(([l, r]) => [hex(l), hex(r)]);

  function tint(S, C, T, hues) {
    const [L, R] = hues, ext = C.W * 0.45;
    for (let i = 0; i < C.N; i++) {
      const u = clamp01((T.x[i] / ext) * 0.5 + 0.5);
      T.h[i] = 1;
      T.r[i] = lerp(L[0], R[0], u); T.g[i] = lerp(L[1], R[1], u); T.b[i] = lerp(L[2], R[2], u);
    }
  }

  /* P1 — two panels on a hinge, the right one folding toward the viewer */
  function pHinge(C) {
    const S = scene(C.N, { still: false });
    const w = Math.min(0.3 * C.H, 0.36 * C.W), h = 0.46 * C.H, rad = 0.03 * C.H;
    const panel = new Uint8Array(C.N), lx = F(C.N), ly = F(C.N), al = F(C.N), tmp = [0, 0];
    const g = w / 11, cols = Math.floor(w / g) - 1, rows = Math.floor(h / g) - 1, nodes = cols * rows;
    const nOut = Math.round(C.N * 0.42);
    for (let i = 0; i < C.N; i++) {
      panel[i] = i % 2;
      const sgn = panel[i] ? 1 : -1;
      if (i < nOut) {
        rrPoint(w / 2, h / 2, rad, Math.random(), tmp);
        lx[i] = sgn * (w / 2 + tmp[0]) + (Math.random() - 0.5) * 0.8;
        ly[i] = tmp[1] + (Math.random() - 0.5) * 0.8;
        al[i] = 1;
      } else {
        const nd = ((i - nOut) >> 1) % nodes;
        lx[i] = sgn * (g + (nd % cols) * g);
        ly[i] = -h / 2 + g + Math.floor(nd / cols) * g;
        al[i] = 0.45;
      }
    }
    S.fill = (T, t) => {
      const ang = 0.55 + 0.3 * Math.sin(t * 0.5), ca = Math.cos(ang), sa = Math.sin(ang);
      for (let i = 0; i < C.N; i++) {
        if (panel[i]) { T.x[i] = lx[i] * ca; T.z[i] = lx[i] * sa; }
        else { T.x[i] = lx[i]; T.z[i] = 0; }
        T.y[i] = ly[i]; T.a[i] = al[i];
      }
      tint(S, C, T, S.hues);
    };
    return S;
  }

  /* P2 — nine concentric rounded rectangles; corner radius grows outward */
  function pRings(C) {
    const S = scene(C.N, { still: false });
    const K = 9, hh = [], hw = [], rad = [], per = [];
    let sum = 0;
    for (let k = 0; k < K; k++) {
      hh[k] = 0.06 * C.H + k * 0.068 * C.H;
      hw[k] = Math.min(hh[k] * 1.5, hh[k] + k * 0.06 * C.W);
      rad[k] = k ? Math.min(hh[k] * 0.9, k * 0.028 * C.H) : 0;
      per[k] = 4 * (hw[k] + hh[k]);
      sum += per[k];
    }
    const ring = new Uint8Array(C.N), s = F(C.N), tmp = [0, 0];
    let i = 0;
    for (let k = 0; k < K; k++) {
      const n = k === K - 1 ? C.N - i : Math.round((C.N * per[k]) / sum);
      for (let j = 0; j < n && i < C.N; j++, i++) { ring[i] = k; s[i] = Math.random(); }
    }
    S.fill = (T, t) => {
      for (let i = 0; i < C.N; i++) {
        const k = ring[i], sc = 1 + 0.018 * Math.sin(t * 1.3 - k * 0.55);
        rrPoint(hw[k] * sc, hh[k] * sc, rad[k] * sc, s[i], tmp);
        T.x[i] = tmp[0]; T.y[i] = tmp[1]; T.z[i] = 0; T.a[i] = 1 - k * 0.06;
      }
      tint(S, C, T, S.hues);
    };
    return S;
  }

  /* P3 — five line icons orbiting the title on a slow ellipse */
  const ICONS = [
    (o, s) => { // database
      o.beginPath(); o.ellipse(s / 2, s * 0.22, s * 0.34, s * 0.11, 0, 0, TAU); o.stroke();
      o.beginPath(); o.moveTo(s * 0.16, s * 0.22); o.lineTo(s * 0.16, s * 0.78); o.moveTo(s * 0.84, s * 0.22); o.lineTo(s * 0.84, s * 0.78); o.stroke();
      o.beginPath(); o.ellipse(s / 2, s * 0.78, s * 0.34, s * 0.11, 0, 0, Math.PI); o.stroke();
      o.beginPath(); o.ellipse(s / 2, s * 0.5, s * 0.34, s * 0.11, 0, 0, Math.PI); o.stroke();
    },
    (o, s) => { // bar chart
      o.beginPath(); o.moveTo(s * 0.14, s * 0.12); o.lineTo(s * 0.14, s * 0.86); o.lineTo(s * 0.88, s * 0.86); o.stroke();
      [[0.26, 0.5], [0.46, 0.3], [0.66, 0.62]].forEach(([x, y]) => { o.strokeRect(s * x, s * y, s * 0.13, s * (0.78 - y)); });
    },
    (o, s) => { // code brackets
      o.beginPath(); o.moveTo(s * 0.34, s * 0.26); o.lineTo(s * 0.12, s * 0.5); o.lineTo(s * 0.34, s * 0.74);
      o.moveTo(s * 0.66, s * 0.26); o.lineTo(s * 0.88, s * 0.5); o.lineTo(s * 0.66, s * 0.74);
      o.moveTo(s * 0.56, s * 0.2); o.lineTo(s * 0.44, s * 0.8); o.stroke();
    },
    (o, s) => { // document
      o.beginPath(); o.moveTo(s * 0.22, s * 0.1); o.lineTo(s * 0.62, s * 0.1); o.lineTo(s * 0.8, s * 0.28); o.lineTo(s * 0.8, s * 0.9); o.lineTo(s * 0.22, s * 0.9); o.closePath();
      o.moveTo(s * 0.62, s * 0.1); o.lineTo(s * 0.62, s * 0.28); o.lineTo(s * 0.8, s * 0.28);
      [0.46, 0.6, 0.74].forEach((y) => { o.moveTo(s * 0.33, s * y); o.lineTo(s * 0.68, s * y); });
      o.stroke();
    },
    (o, s) => { // gear
      o.beginPath(); o.arc(s / 2, s / 2, s * 0.26, 0, TAU); o.stroke();
      o.beginPath(); o.arc(s / 2, s / 2, s * 0.1, 0, TAU); o.stroke();
      o.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * TAU;
        o.moveTo(s / 2 + Math.cos(a) * s * 0.3, s / 2 + Math.sin(a) * s * 0.3);
        o.lineTo(s / 2 + Math.cos(a) * s * 0.4, s / 2 + Math.sin(a) * s * 0.4);
      }
      o.stroke();
    },
  ];
  function pIcons(C) {
    const S = scene(C.N, { still: false });
    const ic = Math.min(150, 0.17 * C.W);
    const icon = new Uint8Array(C.N), lx = F(C.N), ly = F(C.N);
    const per = Math.ceil(C.N / 5);
    for (let k = 0; k < 5; k++) {
      const r = filledPixels(ic, ic, (o) => { o.lineWidth = 1.6; o.lineCap = o.lineJoin = 'round'; ICONS[k](o, ic); });
      const n = Math.min(per, C.N - k * per);
      scatterInto(r, n, lx, ly, k * per, 0.4);
      for (let j = 0; j < n; j++) icon[k * per + j] = k;
    }
    const rx = Math.min(0.38 * C.W, 0.62 * C.H), ry = 0.3 * C.H;
    S.fill = (T, t) => {
      for (let i = 0; i < C.N; i++) {
        const a = (icon[i] / 5) * TAU + t * 0.16;
        T.x[i] = lx[i] + Math.cos(a) * rx; T.y[i] = ly[i] + Math.sin(a) * ry; T.z[i] = Math.sin(a) * 0.3 * C.D;
        T.a[i] = 1;
      }
      tint(S, C, T, S.hues);
    };
    return S;
  }

  /* P4 — faint dot grid; a capsule lens drifts across, magnifying it */
  function pLens(C) {
    const S = scene(C.N, { still: false });
    const gw = C.W * 1.3, gh = C.H * 1.15;
    const g = Math.sqrt((gw * gh) / C.N);
    const cols = Math.floor(gw / g), rows = Math.floor(gh / g);
    const gx = F(C.N), gy = F(C.N);
    for (let i = 0; i < C.N; i++) {
      const nd = i % (cols * rows);
      gx[i] = -gw / 2 + (nd % cols) * g + g / 2;
      gy[i] = -gh / 2 + Math.floor(nd / cols) * g + g / 2;
    }
    const Lw = Math.min(325, 0.4 * C.W), Lh = Math.min(145, 0.17 * C.H);
    S.fill = (T, t) => {
      const cx = Math.sin(t * 0.22) * 0.28 * C.W, cy = Math.cos(t * 0.17) * 0.12 * C.H;
      for (let i = 0; i < C.N; i++) {
        const px = gx[i] - cx, py = gy[i] - cy;
        const qx = Math.abs(px) - (Lw - Lh), qy = Math.abs(py);
        const d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - Lh;
        const k = smoothstep(0, 1, clamp01(-d / Lh));
        const m = 1 + 0.32 * k;
        T.x[i] = cx + px * m; T.y[i] = cy + py * m; T.z[i] = 0;
        T.a[i] = 0.4 + 0.6 * smoothstep(6, -10, d);
      }
      tint(S, C, T, S.hues);
    };
    return S;
  }

  const PROJECT_SHAPES = [pHinge, pRings, pIcons, pLens];
  function project(C, j) {
    const S = PROJECT_SHAPES[j % PROJECT_SHAPES.length](C);
    S.hues = PROJECT_HUES[j % PROJECT_HUES.length];
    return S;
  }

  /* ---------- Sweep pairing: match particles by rank along the sweep axis,
                so each dot travels a short way ---------- */
  function pairByRank(A, B, dir, N) {
    if (!B.still) return;
    const ka = F(N), kb = F(N);
    for (let i = 0; i < N; i++) {
      ka[i] = A.x[i] * dir[0] + A.y[i] * dir[1] + A.z[i] * dir[2];
      kb[i] = B.x[i] * dir[0] + B.y[i] * dir[1] + B.z[i] * dir[2];
    }
    const oa = [...Array(N).keys()].sort((p, q) => ka[p] - ka[q]);
    const ob = [...Array(N).keys()].sort((p, q) => kb[p] - kb[q]);
    const x = F(N), y = F(N), z = F(N);
    for (let r = 0; r < N; r++) {
      x[oa[r]] = B.x[ob[r]]; y[oa[r]] = B.y[ob[r]]; z[oa[r]] = B.z[ob[r]];
    }
    B.x = x; B.y = y; B.z = z;
  }

  window.Shapes = {
    mono, monoZoom, noise, sphere, cards, arrow, waveLayout, wave, code, tunnel, project,
    pairByRank, PROJECT_HUES, glyphPixels,
  };
})();
