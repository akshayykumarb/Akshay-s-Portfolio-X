/* ==========================================================
   The landing monogram: the "a" as a set of points.
   ----------------------------------------------------------
   Coordinates are CSS px around the screen centre (x right,
   y down). story.js reuses these exact points as scene 0.
   ========================================================== */
(() => {
  'use strict';

  const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
  const F = (n) => new Float32Array(n);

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

  function rrPath(o, x, y, w, h, r) {
    o.beginPath();
    if (o.roundRect) o.roundRect(x, y, w, h, r);
    else o.rect(x, y, w, h);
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

  window.Shapes = { mono };
})();
