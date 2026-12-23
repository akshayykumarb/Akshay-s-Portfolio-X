/* ==========================================================
   Point renderer — WebGL2, with a Canvas 2D fallback.
   ----------------------------------------------------------
   Every point is 7 floats: x, y (CSS px), size (CSS px),
   alpha, r, g, b (0–1). Positions are computed on the CPU, so
   this only draws: one draw call per batch, round anti-aliased
   dots, normal (premultiplied) alpha blending — no glow.
   ========================================================== */
(() => {
  'use strict';

  const STRIDE = 7;

  const VS = `#version 300 es
in vec2 aPos; in float aSize; in float aAlpha; in vec3 aCol;
uniform vec2 uRes; uniform float uDpr;
out vec3 vCol; out float vA; out float vPx;
void main(){
  vec2 c = aPos / uRes * 2.0 - 1.0;
  gl_Position = vec4(c.x, -c.y, 0.0, 1.0);
  vPx = max(aSize * uDpr, 0.6);
  gl_PointSize = vPx + 1.5;
  vA = aAlpha; vCol = aCol;
}`;

  const FS = `#version 300 es
precision highp float;
in vec3 vCol; in float vA; in float vPx; out vec4 o;
void main(){
  float d = length(gl_PointCoord - 0.5) * (vPx + 1.5);
  float a = clamp(vPx * 0.5 - d + 0.5, 0.0, 1.0) * clamp(vA, 0.0, 1.0);
  if (a < 0.004) discard;
  o = vec4(vCol * a, a);
}`;

  function compile(gl, type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }

  function createGL(canvas) {
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'high-performance' });
    if (!gl) return null;
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    const uRes = gl.getUniformLocation(prog, 'uRes');
    const uDpr = gl.getUniformLocation(prog, 'uDpr');
    const loc = ['aPos', 'aSize', 'aAlpha', 'aCol'].map((n) => gl.getAttribLocation(prog, n));
    const sizes = [2, 1, 1, 3];

    // One buffer + VAO per batch ("slot"), so batches never stall each other
    const slots = new Map();
    function slot(name) {
      let s = slots.get(name);
      if (s) return s;
      const vao = gl.createVertexArray();
      const buf = gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      let off = 0;
      loc.forEach((l, k) => {
        gl.enableVertexAttribArray(l);
        gl.vertexAttribPointer(l, sizes[k], gl.FLOAT, false, STRIDE * 4, off * 4);
        off += sizes[k];
      });
      gl.bindVertexArray(null);
      s = { vao, buf, cap: 0 };
      slots.set(name, s);
      return s;
    }

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.DEPTH_TEST);

    let W = 1, H = 1, DPR = 1;
    return {
      webgl: true,
      gl,                       // shared with story.js (same canvas, one loop)
      resize(w, h, dpr) {
        W = w; H = h; DPR = dpr;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        gl.viewport(0, 0, canvas.width, canvas.height);
      },
      clear() {
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
      },
      draw(name, data, count) {
        if (!count) return;
        const s = slot(name);
        gl.bindBuffer(gl.ARRAY_BUFFER, s.buf);
        if (s.cap < data.length) {
          gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
          s.cap = data.length;
        }
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, count * STRIDE);
        gl.useProgram(prog);
        gl.uniform2f(uRes, W, H);
        gl.uniform1f(uDpr, DPR);
        gl.bindVertexArray(s.vao);
        gl.drawArrays(gl.POINTS, 0, count);
        gl.bindVertexArray(null);
      },
    };
  }

  // Fallback: same data, drawn as small squares
  function create2D(canvas) {
    const ctx = canvas.getContext('2d');
    let DPR = 1;
    return {
      webgl: false,
      resize(w, h, dpr) {
        DPR = dpr;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      },
      clear() { ctx.clearRect(0, 0, canvas.width, canvas.height); },
      draw(name, d, count) {
        let last = '';
        for (let i = 0; i < count; i++) {
          const o = i * STRIDE;
          const a = d[o + 3];
          if (a < 0.02) continue;
          const col = `rgb(${(d[o + 4] * 255) | 0},${(d[o + 5] * 255) | 0},${(d[o + 6] * 255) | 0})`;
          if (col !== last) { ctx.fillStyle = col; last = col; }
          ctx.globalAlpha = Math.min(1, a);
          const s = Math.max(1, Math.round(d[o + 2] * DPR));
          ctx.fillRect((d[o] * DPR) | 0, (d[o + 1] * DPR) | 0, s, s);
        }
        ctx.globalAlpha = 1;
      },
    };
  }

  window.FieldRenderer = {
    STRIDE,
    create(canvas) {
      try {
        const r = createGL(canvas);
        if (r) return r;
      } catch (e) {
        console.warn('WebGL2 unavailable, using 2D canvas', e);
      }
      return create2D(canvas);
    },
  };
})();
