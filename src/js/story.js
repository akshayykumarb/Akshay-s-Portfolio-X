/* ==========================================================
   Story: everything after the first scroll.
   ----------------------------------------------------------
   Port of portfolio-preview.html. Scenes 1–21 run on the GPU,
   with caption dust, the page dust transition, project pages
   and the password page. Scene 0 is the landing "a": the same
   points main.js draws, so the handover is invisible.

   One canvas (.glyph) and one loop: main.js calls Story.frame()
   every frame. It returns true when this file drew the frame.
   ========================================================== */
(() => {
  'use strict';

  const SITE = window.SITE || {};
  const PROJECTS = window.PROJECTS || {};
  const PF = window.Portfolio || {};
  const gl = PF.renderer && PF.renderer.gl;
  const root = document.documentElement, body = document.body;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s, r = document) => r.querySelector(s);
  const MAIL = (SITE.profile && SITE.profile.email) || '';
  const GH = (SITE.profile && SITE.profile.links && SITE.profile.links.github) || '';
  const CAPS = (SITE.story && SITE.story.captions) || [];
  const smooth01 = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
  const sstep = (a, b, x) => smooth01((x - a) / (b - a));

  /* ───────── 1. SCENE DATA: generated once, uploaded once ───────── */
  const N = 8192, TW = 128, ROWS = N / TW, TAU = Math.PI * 2;
  let sd = 7;
  const rnd = () => { sd = (sd * 1664525 + 1013904223) >>> 0; return sd / 4294967296; };
  const J = (a) => (rnd() - 0.5) * a;
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const line = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, (a[2] || 0) + ((b[2] || 0) - (a[2] || 0)) * u];
  function rrect(cx, cy, w, h, r, s) { // point at fraction s of a rounded-rect outline
    const a = w - 2 * r, b = h - 2 * r, q = Math.PI * r / 2; let d = s * (2 * a + 2 * b + 4 * q);
    const arc = (x, y, t0) => [cx + x + r * Math.cos(t0 - d / r), cy + y + r * Math.sin(t0 - d / r)];
    if (d < a) return [cx - a / 2 + d, cy + h / 2]; d -= a; if (d < q) return arc(a / 2, b / 2, Math.PI / 2); d -= q;
    if (d < b) return [cx + w / 2, cy + b / 2 - d]; d -= b; if (d < q) return arc(a / 2, -b / 2, 0); d -= q;
    if (d < a) return [cx + a / 2 - d, cy - h / 2]; d -= a; if (d < q) return arc(-a / 2, -b / 2, -Math.PI / 2); d -= q;
    if (d < b) return [cx - w / 2, cy - b / 2 + d]; d -= b; return arc(-a / 2, b / 2, Math.PI);
  }
  function raster(w, h, draw, size) { // sample filled pixels of any 2D drawing
    let p = null, k = 0;
    const build = () => {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = x.strokeStyle = '#fff'; draw(x);
      const d = x.getImageData(0, 0, w, h).data; p = [];
      for (let i = 0; i < w * h; i++) if (d[i * 4 + 3] > 128) p.push(i);
      k = size / h;
    };
    return () => { if (!p) build(); const i = pick(p); return [(i % w + rnd() - w / 2) * k, -(Math.floor(i / w) + rnd() - h / 2) * k]; };
  }
  const many = (f) => Array.from({ length: N }, (_, i) => f(i));
  const shieldPath = (x) => { x.beginPath(); x.moveTo(250, 20); x.lineTo(440, 90); x.lineTo(440, 260); x.bezierCurveTo(440, 380, 350, 450, 250, 490); x.bezierCurveTo(150, 450, 60, 380, 60, 260); x.lineTo(60, 90); x.closePath(); };
  const shieldFill = raster(500, 500, (x) => { shieldPath(x); x.fill(); x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.arc(250, 215, 46, 0, TAU); x.fill(); x.beginPath(); x.moveTo(232, 235); x.lineTo(268, 235); x.lineTo(284, 345); x.lineTo(216, 345); x.fill(); }, 2.7);
  const shieldEdge = raster(500, 500, (x) => { x.lineWidth = 5; shieldPath(x); x.stroke(); x.beginPath(); x.arc(250, 215, 46, 2.0, 1.14); x.stroke(); x.beginPath(); x.moveTo(231, 257); x.lineTo(216, 345); x.lineTo(284, 345); x.lineTo(269, 257); x.stroke(); }, 2.7);
  const quant = (p, c) => { const f = (v) => (Math.floor(v / c) + 0.5) * c + J(c * 0.8); return [f(p[0]), f(p[1])]; };
  const code = `def test_model_beats_baseline():
    model = train(X_train, y_train)
    score = evaluate(model, X_val)
    assert score > baseline

def test_rejects_bad_token(client):
    r = client.get("/admin",
        headers={"Auth": "forged"})
    assert r.status_code == 401`;
  const codePts = raster(1000, 520, (x) => { x.font = '500 30px ui-monospace,Menlo,Consolas,monospace'; x.textBaseline = 'top'; code.split('\n').forEach((l, i) => x.fillText(l, 30, 30 + i * 51)); }, 2.35);
  function testGrid(n) {
    const W = 4.6 / n, H = 2.9 / n;
    return () => {
      const k = Math.floor(rnd() * n * n), cx = (k % n - (n - 1) / 2) * W, cy = ((n - 1) / 2 - Math.floor(k / n)) * H, w = W * 0.84, h = H * 0.8, u = rnd(); let q;
      if (u < 0.5) q = rrect(cx, cy, w, h, h * 0.17, rnd());
      else if (u < 0.68) q = line([cx - w * 0.36, cy + h * 0.2], [cx + w * (0.18 + 0.16 * ((k * 7) % 5) / 5), cy + h * 0.2], rnd());
      else if (u < 0.76) q = line([cx - w * 0.36, cy + h * 0.02], [cx + w * 0.02, cy + h * 0.02], rnd());
      else { const s = h * 0.13, ox = cx + w * 0.3, oy = cy - h * 0.2, v = rnd(); q = v < 0.33 ? line([ox - s, oy], [ox - s * 0.25, oy - s * 0.75], v * 3) : line([ox - s * 0.25, oy - s * 0.75], [ox + s * 1.1, oy + s * 0.85], (v - 0.33) / 0.67); }
      return [q[0] + J(0.02), q[1] + J(0.02), J(0.02), (k + 0.5) / (n * n)];
    };
  }
  // neural net
  const LAY = [5, 8, 8, 6, 3], nodes = LAY.map((n, l) => Array.from({ length: n }, (_, i) => [(l - 2) * 1.02, (i - (n - 1) / 2) * (2.7 / 8), 0]));
  const neural = () => {
    const l = Math.floor(rnd() * 4), a = pick(nodes[l]), b = pick(nodes[l + 1]);
    if (rnd() < 0.4) { const n = pick(nodes[Math.floor(rnd() * 5)]), t = rnd() * TAU, r = 0.085 * Math.sqrt(rnd()); return [n[0] + r * Math.cos(t), n[1] + r * Math.sin(t), J(0.05), (n[0] + 2.1) / 4.3]; }
    const u = rnd(), p = line(a, b, u); return [p[0], p[1], J(0.01), (p[0] + 2.1) / 4.3];
  };
  // network topology: hubs with leaves, packets run along links
  const hubs = [[0, 0, 0], [-1.45, 0.75, 0.3], [1.4, 0.85, -0.3], [-1.3, -0.85, -0.2], [1.5, -0.7, 0.3]], links = [];
  hubs.forEach((h, i) => { if (i) links.push([hubs[0], h]); for (let k = 0; k < (i ? 6 : 0); k++) { const t = k / 6 * TAU + i; links.push([h, [h[0] + 0.62 * Math.cos(t), h[1] + 0.42 * Math.sin(t), h[2] + J(0.5)]]); } });
  links.push([hubs[1], hubs[2]], [hubs[3], hubs[4]], [hubs[1], hubs[3]], [hubs[2], hubs[4]]);
  const topo = () => {
    if (rnd() < 0.36) { const big = rnd() < 0.55, c = big ? pick(hubs) : pick(links)[1], r = big ? 0.15 : 0.06, t = rnd() * TAU, z = rnd() * 2 - 1, s = Math.sqrt(1 - z * z); return [c[0] + r * s * Math.cos(t), c[1] + r * s * Math.sin(t), c[2] + r * z, 0.02]; }
    const l = pick(links), u = rnd(), p = line(l[0], l[1], u); return [p[0] + J(0.008), p[1] + J(0.008), p[2], u];
  };
  const plane = (i) => { const r = i % 22, u = rnd(); return [-3.4 + 6.8 * u, -0.75, 1.7 - r * 0.2, u]; };
  const heart = (t) => [16 * Math.sin(t) ** 3, 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)];

  // The landing "a" in world units (filled from main.js; index i = landing particle i)
  let MX = new Float32Array(1), MY = new Float32Array(1), MN = 1;
  const monoAt = (i) => { const k = i % MN; return [MX[k], MY[k]]; };

  // kind: 0 still 1 sphere 2 noise 3 wave 4 tunnel 5 lens 6 shards 7 rings 8 beat 9 typing-dots
  const C = [ // [name, generator, {kind, yaw, tilt, pulse, sweep:[x,y], len, col:[a,b], mono}]
    /* YOUR FINISHED "A": scene 0 is the landing "a" itself, point for point. Scenes 1 and 21 reuse it. */
    ['A', (i) => { const p = monoAt(i); return [p[0], p[1], 0, 0]; }, { len: 0.8, mono: 1 }],
    ['A near', (i) => { const p = monoAt(i); return [p[0] * 1.55 + J(0.3), p[1] * 1.55 + J(0.3), J(1.1), 0]; }, { mono: 1 }],
    ['noise', () => [J(9), J(5.4), J(8), 0], { kind: 2 }],
    ['sphere', (i) => { const y = 1 - 2 * (i + 0.5) / N, r = Math.sqrt(1 - y * y), t = i * 2.399963; return [1.26 * r * Math.cos(t), 1.26 * y, 1.26 * r * Math.sin(t), 0]; }, { kind: 1 }],
    ['neural', neural, { yaw: 14, pulse: 1, sweep: [-1, 0] }],
    ['plane', (i) => plane(i), { kind: 3, tilt: 14, yaw: 12, amp: 0, len: 0.5 }],
    ['wave', (i) => plane(i), { kind: 3, tilt: 14, yaw: 12, amp: 1, pulse: 0.7, sweep: [1, 0] }],
    ['topology', topo, { yaw: 16, pulse: 1.6, spin: 0.12 }],
    ['shield 1', () => [...quant(shieldFill(), 0.34), J(0.02), 0], { len: 0.5 }],
    ['shield 2', () => [...quant(shieldFill(), 0.115), J(0.02), 0], { sweep: [0, -1], len: 0.5 }],
    ['shield 3', () => { const p = rnd() < 0.4 ? shieldEdge() : shieldFill(); return [p[0], p[1], J(0.02), 0.5 - p[1] / 2.8]; }, { sweep: [0, -1], pulse: 0.9 }],
    ['tests 2', testGrid(2), { yaw: 12, sweep: [-1, 0], len: 0.5 }],
    ['tests 4', testGrid(4), { yaw: 12, len: 0.5 }],
    ['tests 8', testGrid(8), { yaw: 12, pulse: 1.4 }],
    ['code', () => { const p = codePts(); return [p[0] + 0.15, p[1], J(0.01), Math.min(0.999, (1.17 - p[1]) / 2.35)]; }, { yaw: 9, pulse: 0.8, sweep: [0, -1] }],
    ['tunnel', (i) => { const k = i % 12, q = rrect(0, 0, 3.6, 2.1, 0.3, rnd()); return [q[0] + J(0.02), q[1] + J(0.02), -k, 0]; }, { kind: 4, col: 'rainbow' }],
    ['True Lens', (i) => [(i % 128 - 63.5) * 0.056, (Math.floor(i / 128) - 31.5) * 0.066, 0, 0], { kind: 5, yaw: 6, col: ['#80E0C0', '#B3A0F4'] }],
    ['Sharding', () => { const t = rnd() * TAU, v = rnd(), y = (Math.floor(rnd() * 9) / 8 - 0.5) * 2, cap = rnd() < 0.3; const r = cap ? Math.sqrt(rnd()) : 1; return [1.05 * r * Math.cos(t), cap ? (rnd() < 0.5 ? 1 : -1) : (v < 0.75 ? y : J(2)), 1.05 * r * Math.sin(t), (y + 1) / 2]; }, { kind: 6, tilt: 20, spin: 0.25, pulse: 0.6, col: ['#DD69CE', '#9D4DF0'] }],
    ['Espion', () => { const u = rnd(); if (u < 0.07) { const q = rrect(0, 1.02, 0.34, 0.09, 0.045, rnd()); return [q[0] + J(0.012), q[1] + J(0.012), 0.02, 0]; } if (u < 0.34) { const q = rrect(0, 0, 1.25, 2.35, 0.2, rnd()); return [q[0] + J(0.016), q[1] + J(0.016), 0, 0]; } const k = 1 + Math.floor(Math.sqrt(rnd()) * 6), q = rrect(0, 0, 1.25 + k * 0.62, 2.35 + k * 0.24, 0.2 + k * 0.13, rnd()); return [q[0] + J(0.012), q[1] + J(0.012), -k * 0.05, k / 7]; }, { kind: 7, yaw: 8, pulse: 1.4, col: ['#E3F370', '#6FE08E'] }],
    ['Heart', () => { const k = 1 - Math.floor(rnd() * 7) * 0.13, h = heart(rnd() * TAU); return [h[0] * 0.082 * k + J(0.018), (h[1] + 2.5) * 0.082 * k + J(0.018), (1 - k) * 0.9, 1 - k]; }, { kind: 8, yaw: 10, pulse: 1.1, col: ['#F08A7C', '#B42A5E'] }],
    ['GenAI', () => { const u = rnd(); let q, w = 0; if (u < 0.34) q = rrect(-0.55, 1.0, 2.6, 1.1, 0.4, rnd()); else if (u < 0.68) { const l = Math.floor(rnd() * 3); q = [-1.5 + [1.75, 1.95, 1.1][l] * rnd(), 1.24 - l * 0.25 + J(0.05)]; w = (l + rnd()) / 3; } else if (u < 0.85) q = rrect(0.95, -1.0, 1.25, 0.62, 0.31, rnd()); else { const k = Math.floor(rnd() * 3), t = rnd() * TAU, r = 0.075 * Math.sqrt(rnd()); return [0.7 + k * 0.25 + r * Math.cos(t), -1 + r * Math.sin(t), 0.001 * (k + 1) + 0.5, 0]; } return [q[0] + J(0.014), q[1] + J(0.014), 0, w]; }, { kind: 9, yaw: 8, pulse: 0.8, col: ['#5FA8E8', '#8A5CF0'] }],
    ['footer', (i) => { if (i % 4) { const u = rnd(), r = (i >> 2) % 24; return [-4 + 8 * u, -1.12, 2.2 - r * 0.28, u]; } const p = monoAt(i); return [p[0] * 0.36 + J(0.02), p[1] * 0.36 + 1.02 + J(0.02), J(0.05), 0]; }, { kind: 0, tilt: 4, pulse: 0.7, mono: 1 }],
  ];
  const S = C.length, o = (i) => C[i][2];
  const CAP = (i) => CAPS[i] || '';
  const BY = {};
  for (const k in PROJECTS) BY[PROJECTS[k].scene] = k;

  const POS = new Float32Array(S * N * 4), COL = new Uint8Array(S * N * 4);
  const HUES = ['#B07CF0', '#5F8CF0', '#4FC8C0', '#7FE08A', '#E0D860', '#F08AB8'].map(hex);
  function genScene(s) {
    const op = o(s); const pts = many(C[s][1]);
    // rank-pair neighbours on sweeps so dots travel short distances
    const nx = o(Math.min(S - 1, s + 1));
    if (op.sweep || nx.sweep) { const w = op.sweep || nx.sweep, ax = w[0] ? 0 : 1; pts.sort((a, b) => a[ax] - b[ax]); }
    pts.forEach((p, i) => {
      const j = (s * N + i) * 4; POS.set(p, j); let c = null;
      if (op.col === 'rainbow') c = HUES[((-p[2]) % 6 + 6) % 6 | 0];
      else if (op.col) { const a = hex(op.col[0]), b = hex(op.col[1]), u = Math.min(1, Math.max(0, p[0] / 3.4 + 0.5)); c = a.map((v, k) => v + (b[k] - v) * u); }
      if (c) { COL[j] = c[0] * 255; COL[j + 1] = c[1] * 255; COL[j + 2] = c[2] * 255; COL[j + 3] = 255; }
      else COL[j + 3] = 0; // alpha 0 = theme ink (dark or light mode)
    });
  }

  /* ───────── 2. GL ───────── */
  const FRAG = 'in vec3 vC;in float vA,vPx;out vec4 o;void main(){float d=length(gl_PointCoord-.5)*(vPx+1.5);float a=clamp(vPx*.5-d+.5,0.,1.)*min(vA,1.);if(a<.004)discard;o=vec4(vC*a,a);}';
  const FIELD_VS = `
uniform sampler2D uPos,uCol,uLand,uOff;uniform float uP,uJ,uT,uDpr,uAsp,uH,uOut,uLk,uOk,uMf,uHue;uniform ivec3 uS;uniform vec2 uSweep,uM,uBox,uShift;uniform vec3 uInk;
uniform vec4 uO[3];/*kind,yaw,tilt,pulse*/uniform vec2 uO2[3];/*amp,spin*/
out vec3 vC;out float vA,vPx;
float hash(float n){return fract(sin(n)*43758.5453);}
float ease(float t){return t<.5?4.*t*t*t:1.-pow(-2.*t+2.,3.)/2.;}
vec3 colAt(int s,ivec2 tc){vec4 c=texelFetch(uCol,tc+ivec2(0,s*${ROWS}),0);return c.a<.5?uInk:c.rgb*uHue;}
vec4 pose(int k,vec4 sd){
  int s=uS[k],id=gl_VertexID;vec4 d=texelFetch(uPos,ivec2(id%${TW},s*${ROWS}+id/${TW}),0);vec3 p=d.xyz;float l=1.;int kind=int(uO[k].x);
  if(kind==1){float w=sin(dot(p,vec3(2.1,1.3,1.7))+uT*.9)*sin(dot(p,vec3(-1.2,2.3,.8))-uT*.7);p*=1.+.07*w-.10*smoothstep(.55,1.,dot(normalize(p),normalize(vec3(sin(uT*.5),cos(uT*.37),.7))));}
  else if(kind==2){p.z=mod(p.z+uT*.35+4.,8.)-4.;}
  else if(kind==3){float x=p.x+3.4;p.y+=uO2[k].x*(1.5*exp(-x*.42)*(.5+.5*cos(x*3.6-uT*.25))-.05);}
  else if(kind==4){p.z=mod(p.z+uT*.8,12.)-8.;l=smoothstep(-8.,-3.,p.z)*.8+.12;p.xy+=.05*vec2(sin(p.z+uT),cos(p.z*.7+uT));}
  else if(kind==5){vec2 c=vec2(sin(uT*.35)*1.3,.72*cos(uT*.27)),q=(p.xy-c)/vec2(1.05,.52);float m=pow(pow(abs(q.x),3.)+pow(abs(q.y),3.),1./3.);l=.5;if(m<1.){p.xy=c+(p.xy-c)*mix(1.28,1.,m*m*m);l=2.1;p.z+=.25*(1.-m);}}
  else if(kind==6){p.xz+=sign(p.xz)*(.13+.11*sin(uT*.8));}
  else if(kind==7){l=mix(1.,.45,d.w);}
  else if(kind==8){float b=pow(max(0.,sin(uT*3.2)),12.)+.6*pow(max(0.,sin(uT*3.2-.7)),12.);p.xy*=1.+.05*b*(1.-d.w*.6);l=mix(1.,.4,d.w);}
  else if(kind==9&&p.z>.4){p.y+=.05*sin(uT*4.-(p.z-.5)*900.);p.z=0.;}
  float f=fract(uT*.28)*1.3-.15;l+=uO[k].w*exp(-pow((d.w-f)*11.,2.));
  float y=radians(uO[k].y)+uT*uO2[k].y,c=cos(y),n=sin(y);p.xz=vec2(c*p.x+n*p.z,-n*p.x+c*p.z);
  y=radians(uO[k].z);c=cos(y);n=sin(y);p.yz=vec2(c*p.y-n*p.z,n*p.y+c*p.z);
  return vec4(p+.006*(1.-uLk)*sin(uT*vec3(.9,.8,.7)+sd.xyz*40.),l);}
vec3 dirOf(vec4 s){float t=s.y*6.2831853,z=s.z*2.-1.;return vec3(sqrt(1.-z*z)*vec2(cos(t),sin(t)),z);}
vec4 morph(vec4 a,vec4 b,float t,vec4 s,vec2 sw){float on=step(.01,dot(sw,sw)),fr=clamp(dot(b.xy,sw)/4.6+.5,0.,1.);
  float dl=mix(s.x*.25,fr*.7+s.x*.05,on),r=clamp((t-dl)/mix(.75,.25,on),0.,1.),air=sin(r*3.14159265);vec4 p=mix(a,b,ease(r));
  p.xyz+=dirOf(s)*mix(1.5,.16,on)*air*(.2+.8*s.w*s.w);p.w*=1.+.8*air*on;return p;}
void main(){float id=float(gl_VertexID);vec4 s=vec4(hash(id*.137+1.),hash(id*.071+2.),hash(id*.213+3.),hash(id*.317+4.));
  ivec2 tc=ivec2(gl_VertexID%${TW},gl_VertexID/${TW});vec4 a=pose(0,s),p=a;vec3 col=colAt(uS.x,tc);
  if(uP>0.){p=morph(a,pose(1,s),uP,s,uSweep);col=mix(col,colAt(uS.y,tc),smoothstep(.2,.8,uP));}
  if(uJ>0.){p=morph(p,pose(2,s),uJ,s,vec2(0));col=mix(col,colAt(uS.z,tc),smoothstep(.2,.8,uJ));}
  float F=3.1716,z=6.3-p.z;vec2 n=p.xy*F/z;/*35deg fov*/float fit=min(1.,uAsp/1.25);n*=fit;
  vec2 q=n-uM;float dm=length(q);n+=q/max(dm,.001)*uMf*.11*smoothstep(.34,0.,dm);
  float ou=clamp((uOut-s.x*.3)/.7,0.,1.);ou=ou*ou*(3.-2.*ou);n+=dirOf(s).xy*(.03+.3*s.y*s.y)*ou;
  vec2 off=texelFetch(uOff,tc,0).xy*uOk;
  gl_Position=vec4(n.x/uAsp+uShift.x+off.x*2./(uAsp*uH),n.y+uShift.y-off.y*2./uH,0.,1.);if(z<.25)gl_Position=vec4(2,2,2,1);
  float dep=6.3/max(z,.05),cl=uBox.x>0.?smoothstep(.8,1.45,length(n/uBox)):1.;
  float pxP=clamp(mix(1.2,2.6,s.w*s.w)*dep*uH/914.*(.85+.15*p.w),.9,5.5),aP=clamp(.22+.55*dep*dep,.12,1.)*mix(.3,1.,cl)*p.w;
  vec2 L=texelFetch(uLand,tc,0).xy;/*landing dot: seed for size, brightness tier*/
  float pxL=clamp((1.+1.3*L.x*L.x)*min(dep,2.6),.5,6.),aL=max(.15,min(1.,.3+.7*dep*dep))*L.y;
  vPx=max(mix(pxP,pxL,uLk)*uDpr,.6);gl_PointSize=vPx+1.5;vA=mix(aP,aL,uLk)*pow(1.-ou,1.6);vC=col;}`;
  const M = 6144, MR = M / TW;
  const DUST_VS = `uniform sampler2D uTxt;uniform float uT,uDpr;uniform vec2 uR;uniform ivec2 uAB;uniform vec3 uC,uInk;uniform vec4 uL;out vec3 vC;out float vA,vPx;
float hash(float n){return fract(sin(n)*43758.5453);}
void main(){float i=float(gl_VertexID);ivec2 t=ivec2(gl_VertexID%${TW},gl_VertexID/${TW});vec2 a=texelFetch(uTxt,t+ivec2(0,uAB.x*${MR}),0).xy,b=texelFetch(uTxt,t+ivec2(0,uAB.y*${MR}),0).xy;
  float r=sqrt(-2.*log(max(hash(i*.17+1.),.0001))),th=6.2831853*hash(i*.29+2.);vec2 g=clamp(r*vec2(cos(th),sin(th)),-2.6,2.6);
  float m=smoothstep(.25,.75,uT);vec2 c=g*mix(uL.xy,uL.zw,m);float k=smoothstep(.14,.46,uT)*(1.-smoothstep(.54,.86,uT)),fr=smoothstep(0.,.14,uT)*(1.-smoothstep(.86,1.,uT));
  bool na=uL.x<1.,nb=uL.z<1.;vec2 e=uT<.5?(na?c:a):(nb?c:b);vec2 p=mix(e+g*1.3*fr,c,k);
  gl_Position=vec4(p*2./uR,0,1);gl_Position.y*=-1.;vPx=mix(1.,1.25,k)*uDpr;gl_PointSize=vPx+1.5;vA=mix(1.,.34,k)*(na?smoothstep(.1,.5,uT):1.)*(nb?1.-smoothstep(.5,.9,uT):1.);vC=mix(uInk,uC,k);}`;
  const Q = 16384;
  const PD_VS = `uniform sampler2D uD,uK;uniform float uO,uI,uFade,uDpr,uW;uniform vec2 uR,uOrg;out vec3 vC;out float vA,vPx;
float hash(float n){return fract(sin(n)*43758.5453);}
void main(){ivec2 t=ivec2(gl_VertexID%128,gl_VertexID/128);vec4 d=texelFetch(uD,t,0);float i=float(gl_VertexID),h=hash(i*.17+1.),a=6.2831853*hash(i*.31+2.);
  vec2 dr=vec2(cos(a),sin(a))*(10.+130.*h*h);float dl=h*.3,o=clamp((uO-dl)/.7,0.,1.),n=clamp((uI-dl)/.7,0.,1.);o=o*o*(3.-2.*o);n=1.-pow(1.-n,3.);
  vec2 wob=dr*.22*(1.-exp(-uW*.7))+vec2(sin(uW*.9+h*20.),cos(uW*.7+h*13.))*4.*min(uW,1.);/*keeps drifting while the next page loads*/
  vec2 from=d.xy+dr*o+wob,p=uI>0.?mix(d.xy+dr+wob,d.zw,n):from;float al=uI>0.?mix(.10,1.,n*n):mix(1.,.10,o);
  vec4 A=texelFetch(uK,t,0),B=texelFetch(uK,t+ivec2(0,128),0);float has=uI>0.?mix(A.a,B.a,smoothstep(0.,.4,uI)):A.a;
  vec2 c=p-uOrg;gl_Position=vec4(c.x/uR.x*2.-1.,1.-c.y/uR.y*2.,0,1);vPx=1.35*uDpr;gl_PointSize=vPx+1.5;vC=mix(A.rgb,B.rgb,smoothstep(0.,.6,uI));vA=al*uFade*has;}`;

  let field = null, dust = null, pd = null, vao = null;
  function prog(v, f) {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) {
      const h = gl.createShader(t);
      gl.shaderSource(h, '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;\n' + s);
      gl.compileShader(h);
      if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(h));
      gl.attachShader(p, h);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[a] = gl.getUniformLocation(p, a); }
    return { p, u };
  }
  // Texture units: 0 scene positions, 1 scene colours, 2 caption text, 3+4 page dust, 5 landing dot attributes, 6 handover offsets
  const tex = (unit, ifmt, fmt, type, w, h, data) => {
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, type, data);
  };
  const LAND = new Float32Array(N * 2), OFF = new Float32Array(N * 2);
  const MONO_SCENES = C.map((c, i) => (c[2].mono ? i : -1)).filter((i) => i >= 0);
  const ROW = N * 4;

  function initGL() {
    field = prog(FIELD_VS, FRAG); dust = prog(DUST_VS, FRAG); pd = prog(PD_VS, FRAG);
    vao = gl.createVertexArray();
    tex(5, gl.RG32F, gl.RG, gl.FLOAT, TW, ROWS, LAND);
    tex(6, gl.RG32F, gl.RG, gl.FLOAT, TW, ROWS, OFF);
    for (const u of [3, 4]) { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); }
  }
  function uploadScenes() {
    tex(0, gl.RGBA32F, gl.RGBA, gl.FLOAT, TW, S * ROWS, POS);
    tex(1, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, TW, S * ROWS, COL);
  }

  // The landing "a" changed (first frame, resize): rebuild scenes 0, 1, 21 and the dot attributes
  let monoV = -1;
  function syncMono(env) {
    const W = env.W, H = env.H, fit = Math.min(1, (W / H) / 1.25), K = (3.1716 / 6.3) * fit * H / 2;
    MN = env.N; MX = new Float32Array(MN); MY = new Float32Array(MN);
    for (let i = 0; i < MN; i++) { MX[i] = env.mono.x[i] / K; MY[i] = -env.mono.y[i] / K; }
    for (const s of MONO_SCENES) genScene(s);
    for (let i = 0; i < N; i++) { const on = i < MN; LAND[i * 2] = on ? env.seedW[i] : 0; LAND[i * 2 + 1] = on ? env.bright[i] : 0; }
    if (gl && field) {
      gl.activeTexture(gl.TEXTURE0);
      for (const s of MONO_SCENES) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, s * ROWS, TW, ROWS, gl.RGBA, gl.FLOAT, POS.subarray(s * ROW, (s + 1) * ROW));
      gl.activeTexture(gl.TEXTURE1);
      for (const s of MONO_SCENES) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, s * ROWS, TW, ROWS, gl.RGBA, gl.UNSIGNED_BYTE, COL.subarray(s * ROW, (s + 1) * ROW));
      gl.activeTexture(gl.TEXTURE5);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, TW, ROWS, gl.RG, gl.FLOAT, LAND);
    }
    monoV = env.monoV;
  }
  // Handover: where the landing dots are right now, relative to the resting "a"
  function captureOffsets(env) {
    OFF.fill(0);
    const n = Math.min(env.N, N), mx = env.mono.x, my = env.mono.y;
    for (let i = 0; i < n; i++) { OFF[i * 2] = env.px[i] - (env.cx + mx[i]); OFF[i * 2 + 1] = env.py[i] - (env.cy + my[i]); }
    gl.activeTexture(gl.TEXTURE6);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, TW, ROWS, gl.RG, gl.FLOAT, OFF);
  }

  /* ───────── 3. CAPTIONS: sampled at load and on resize, cached in a texture ───────── */
  const cap = $('.caption');
  const half = [], boxes = [];
  const TXT = new Float32Array(S * M * 2);
  let txtMade = false;
  function bakeOne(s, fs, lh, ff) {
    const t = CAP(s);
    if (!t) { half[s] = [0.5, 0.5]; boxes[s] = [0, 0]; return; }
    const ls = t.split('\n'), k = 2, W = 820, H = 120, c = document.createElement('canvas'); c.width = W * k; c.height = H * k;
    const x = c.getContext('2d', { willReadFrequently: true }); x.scale(k, k); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
    let w = 0; const pj = s > 15 && s < 21, ls2 = innerWidth <= 760 ? 15 : 16;
    ls.forEach((l, i) => {
      const z = pj && i ? ls2 : fs; x.font = `${pj && i ? 400 : 500} ${z}px ${ff}`; x.letterSpacing = -0.024 * z + 'px';
      x.fillText(l, W / 2, H / 2 + (pj ? (i ? 16 : -15) : (i - (ls.length - 1) / 2) * lh)); w = Math.max(w, x.measureText(l).width);
    });
    const d = x.getImageData(0, 0, W * k, H * k).data, p = [];
    for (let i = 0; i < W * H * k * k; i++) if (d[i * 4 + 3] > 110) p.push(i);
    for (let i = 0; i < M; i++) { const q = p[Math.floor(i * p.length / M)] || 0; TXT[(s * M + i) * 2] = (q % (W * k) + rnd()) / k - W / 2; TXT[(s * M + i) * 2 + 1] = (Math.floor(q / (W * k)) + rnd()) / k - H / 2; }
    half[s] = [w * 0.24, 12 + ls.length * 3]; boxes[s] = [w, ls.length * lh];
  }
  const capMetrics = () => { const cs = getComputedStyle(cap); return [parseFloat(cs.fontSize) || 22, parseFloat(cs.lineHeight) || 28.5, cs.fontFamily]; };
  function uploadText() { if (gl && field) { tex(2, gl.RG32F, gl.RG, gl.FLOAT, TW, S * MR, TXT); txtMade = true; } }
  function bakeAll() { const [fs, lh, ff] = capMetrics(); for (let s = 0; s < S; s++) bakeOne(s, fs, lh, ff); uploadText(); }
  function setCap(i) {
    const [t, ...l] = CAP(i).split('\n');
    if (i > 15 && i < 21) {
      cap.textContent = '';
      const a = document.createElement('span'), b = document.createElement('span');
      a.className = 't'; b.className = 'l'; a.textContent = t; b.textContent = l.join(' ');
      cap.append(a, b);
    } else cap.textContent = CAP(i);
  }

  /* ───────── 4. TIMELINE: position is a pure function of scroll ───────── */
  const track = $('.story__track');
  const starts = [0];
  C.forEach((c, i) => starts.push(starts[i] + (c[2].len || 1)));
  const HOLD = 0.42;
  let UNIT = innerHeight * 0.95;
  const top = (i) => starts[i] * UNIT;
  const fromTl = (v) => { const i = Math.min(S - 1, Math.floor(v)), f = v - i, len = starts[i + 1] - starts[i]; return (starts[i] + (f ? len * (HOLD + (1 - HOLD) * f) : 0)) * UNIT; };
  function readTl() {
    const y = sy / UNIT; let i = 0;
    while (i < S - 2 && y >= starts[i + 1]) i++;
    const f = (y - starts[i]) / (starts[i + 1] - starts[i]);
    return i + Math.min(1, Math.max(0, (f - HOLD) / (1 - HOLD)));
  }
  function layout() {
    UNIT = innerHeight * 0.95;
    track.style.height = `${Math.round(starts[S - 1] * UNIT + innerHeight)}px`;
    if (tl && body.dataset.view !== 'about') scrollTo(0, fromTl(Math.round(jump ? jump.to : tl)));
  }

  let tl = 0, lastScroll = 0, jump = null, from = 0, to = 0, dt0 = 1, time = 0, cost = 0;
  let mx = 9, my = 9, tx = 9, ty = 9, mf = 0, mt = 0, cxp = -1, cyp = -1;
  let introGate = true, ready = false, owning = false, offT = 9, E = null;
  let sy = scrollY; // cached: reading scrollY inside the frame could force a layout
  addEventListener('scroll', () => { sy = scrollY; lastScroll = performance.now(); }, { passive: true });
  addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') return; cxp = e.clientX; cyp = e.clientY; mt = 1; }, { passive: true });
  document.addEventListener('pointerleave', () => { mt = 0; });

  const go = (i) => {
    if (jump || Math.abs(tl - i) < 0.02 || view || nav) return;
    introGate = false;
    jump = { a: tl, to: i, t: 0 };
    scrollTo({ top: top(i), behavior: 'instant' }); // scroll moves instantly, dots travel
  };

  const O4 = new Float32Array(12), O2 = new Float32Array(6);
  const setO = (k, s) => { const q = o(s); O4[k * 4] = q.kind || 0; O4[k * 4 + 1] = q.yaw || 0; O4[k * 4 + 2] = q.tilt || 0; O4[k * 4 + 3] = q.pulse || 0; O2[k * 2] = q.amp || 0; O2[k * 2 + 1] = q.spin || 0; };
  const landOf = (v) => 1 - sstep(0, 0.5, v);

  function drawField(env, out) {
    const W = env.W, H = env.H;
    const v = jump ? jump.a : tl, a = Math.min(S - 1, Math.floor(v)), b = Math.min(S - 1, a + 1), p = v - a;
    let lk = landOf(v);
    if (jump) lk = lk + (landOf(jump.to) - lk) * sstep(0.2, 0.9, jump.t);
    const ok = Math.exp(-offT / 0.3);
    const u = field.u;
    gl.useProgram(field.p); setO(0, a); setO(1, b); setO(2, jump ? jump.to : b);
    gl.uniform1i(u.uPos, 0); gl.uniform1i(u.uCol, 1); gl.uniform1i(u.uLand, 5); gl.uniform1i(u.uOff, 6);
    gl.uniform3i(u.uS, a, b, jump ? jump.to : b); gl.uniform1f(u.uP, p); gl.uniform1f(u.uJ, jump ? jump.t : 0);
    gl.uniform1f(u.uT, time); gl.uniform1f(u.uDpr, env.DPR); gl.uniform1f(u.uAsp, W / H); gl.uniform1f(u.uH, H);
    gl.uniform1f(u.uLk, lk); gl.uniform1f(u.uOk, ok > 0.002 ? ok : 0);
    const sw = o(b).sweep || [0, 0]; gl.uniform2f(u.uSweep, sw[0], sw[1]);
    gl.uniform2f(u.uM, mx, my); gl.uniform1f(u.uMf, still ? 0 : mf * (1 - lk));
    gl.uniform4fv(u.uO, O4); gl.uniform2fv(u.uO2, O2);
    const bx = boxes[to] || [0, 0]; gl.uniform2f(u.uBox, bx[0] / H * 1.15, bx[1] / H * 1.7);
    gl.uniform2f(u.uShift, env.gX * 2 / W, -env.gY * 2 / H);
    gl.uniform3f(u.uInk, env.ink[0], env.ink[1], env.ink[2]); gl.uniform1f(u.uHue, env.light ? 0.62 : 1);
    gl.uniform1f(u.uOut, out);
    gl.drawArrays(gl.POINTS, 0, N);
  }
  function drawCaptionDust(env) {
    const u = dust.u; gl.useProgram(dust.p);
    gl.uniform1i(u.uTxt, 2); gl.uniform1f(u.uT, dt0); gl.uniform1f(u.uDpr, env.DPR); gl.uniform2f(u.uR, env.W, env.H); gl.uniform2i(u.uAB, from, to);
    const q = o(to).col, h = Array.isArray(q) ? hex(q[0]).map((c) => c * (env.light ? 0.62 : 1)) : env.ink;
    gl.uniform3f(u.uC, h[0], h[1], h[2]); gl.uniform3f(u.uInk, env.ink[0], env.ink[1], env.ink[2]);
    gl.uniform4f(u.uL, half[from][0], half[from][1], half[to][0], half[to][1]);
    gl.drawArrays(gl.POINTS, 0, M);
  }

  /* ───────── 5. FRAME: called by main.js once per frame ───────── */
  let chromeT = 0;
  function frame(now, dt, env) {
    const c0 = performance.now();
    E = env;
    if (env.introDone) introGate = false;
    if (!ready) { if (view) return true; return false; }
    if (env.monoV !== monoV) syncMono(env);
    time += still ? 0 : dt;

    // follow scroll with frame-rate independent damping; settle to the nearest shape when idle
    let want = introGate ? 0 : readTl();
    if (now - lastScroll > 180) { const f = want - Math.floor(want); if (f > 0 && f < 1) want = Math.round(want); }
    if (jump) { jump.t += dt / 0.95; if (jump.t >= 1) { tl = jump.to; jump = null; } }
    else if (!view && !nav) { tl += (want - tl) * (1 - Math.exp(-dt / 0.11)); if (Math.abs(want - tl) < 0.0005) tl = want; }
    const cur = jump ? jump.to : Math.round(tl);

    // pointer, in the field's own units
    if (cxp >= 0) { const lx = cxp - env.orgX, ly = cyp - env.orgY; tx = (lx / env.W * 2 - 1) * env.W / env.H; ty = 1 - ly / env.H * 2; if (mx > 8) { mx = tx; my = ty; } }
    mx += (tx - mx) * (1 - Math.exp(-dt / 0.08)); my += (ty - my) * (1 - Math.exp(-dt / 0.08)); mf += (mt - mf) * (1 - Math.exp(-dt / 0.25));

    // captions run on time, not scroll; only the latest request is kept
    if (dt0 >= 1 && CAP(cur) !== CAP(to)) { from = to; to = cur; dt0 = 0; cap.style.opacity = 0; }
    else if (dt0 >= 1) to = cur;
    if (dt0 < 1) { dt0 = Math.min(1, dt0 + dt / 0.62); if (dt0 >= 1) { setCap(to); cap.style.opacity = 1; } }

    chromeT += dt;
    if (chromeT > 0.09 && !view) { chromeT = 0; chrome(); }
    if (gateTick) gateTick(now, dt);

    const owns = tl > 1e-4 || !!jump || !!nav || !!view || dt0 < 1;
    if (!owns) { owning = false; cost += (performance.now() - c0 - cost) * 0.05; return false; }
    if (!gl || !field) return !!(view || nav);

    if (!owning) { captureOffsets(env); offT = 0; owning = true; }
    offT += dt;
    gl.bindVertexArray(vao);
    const out = navStep(env, dt, true);
    if (out < 1) drawField(env, out);
    if (dt0 < 1 && out <= 0 && txtMade) drawCaptionDust(env);
    navStep(env, dt, false);
    cost += (performance.now() - c0 - cost) * 0.05;
    return true;
  }

  /* ───────── 6. PROJECT PAGES: dust transition, password gate, case studies ───────── */
  const page = $('#page');
  const homeRoots = [$('.hero .stage'), $('.chrome')];
  let unlocked = false, view = null, nav = null, queued = null, gateStop = null, gateTick = null;
  const T_OUT = still ? 0.25 : 0.62, T_IN = still ? 0.3 : 0.78, T_FADE = still ? 0.12 : 0.28;

  const homeHide = (on) => {
    if (!on && body.classList.contains('home-hide')) {
      body.classList.add('home-snap');
      requestAnimationFrame(() => requestAnimationFrame(() => body.classList.remove('home-snap')));
    }
    body.classList.toggle('home-hide', on);
  };
  const homeGone = (on) => body.classList.toggle('home-gone', on);

  /* page dust: the whole screen breaks into points, then the next screen forms from them */
  const DP = new Float32Array(Q * 4), DK = new Uint8Array(Q * 8), scv = [0, 1].map(() => document.createElement('canvas'));
  const inkCss = () => getComputedStyle(root).getPropertyValue('--text').trim() || '#f2f2f0';
  const skip = (el) => !!(el.closest('.sr-only, .is-gone, .foot:not(.on), .open-link') || (el.closest('.caption') && cap.style.opacity === '0'));
  function sampleDom(roots, slot) { // slot 0 = leaving, 1 = arriving. Runs once per navigation, never while scrolling.
    const W = innerWidth, H = innerHeight, [bx, tx2] = scv.map((c) => { c.width = W; c.height = H; return c.getContext('2d', { willReadFrequently: true }); });
    const vis = (r) => r.width > 0 && r.bottom > 0 && r.top < H && r.right > 0 && r.left < W;
    const ink = inkCss();
    for (const rt of roots) {
      rt.querySelectorAll('[data-box]').forEach((e) => {
        const r = e.getBoundingClientRect(), s = getComputedStyle(e);
        if (!vis(r) || s.visibility === 'hidden' || skip(e)) return;
        bx.fillStyle = s.backgroundColor; bx.beginPath(); bx.roundRect(r.left, r.top, r.width, r.height, parseFloat(s.borderRadius) || 0); bx.fill();
      });
      if (rt === page) rt.querySelectorAll('canvas').forEach((c) => { const r = c.getBoundingClientRect(); if (vis(r) && c.width) tx2.drawImage(c, r.left, r.top, r.width, r.height); });
      const w = document.createTreeWalker(rt, NodeFilter.SHOW_TEXT), g = document.createRange(); let n;
      while ((n = w.nextNode())) {
        if (!n.data.trim()) continue;
        const el = n.parentElement, s = getComputedStyle(el);
        if (s.visibility === 'hidden' || s.display === 'none' || skip(el)) continue;
        tx2.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`; tx2.letterSpacing = s.letterSpacing === 'normal' ? '0px' : s.letterSpacing;
        tx2.fillStyle = /^rgba\(.*,\s*0\)$/.test(s.color) || s.color === 'transparent' ? ink : s.color;
        const asc = tx2.measureText('x').fontBoundingBoxAscent;
        for (const m of n.data.matchAll(/\S+/g)) { g.setStart(n, m.index); g.setEnd(n, m.index + m[0].length); const r = g.getBoundingClientRect(); if (vis(r)) tx2.fillText(m[0], r.left, r.top + asc); }
      }
    }
    const pick2 = (c, th) => { const d = c.getImageData(0, 0, W, H).data, p = []; for (let i = 3; i < d.length; i += 4) if (d[i] > th) p.push(i >> 2); return [d, p]; };
    const [dt, pt] = pick2(tx2, 90), [db, pb] = pick2(bx, 90), nt = pt.length ? (pb.length ? 10000 : Q) : 0;
    for (let i = 0; i < Q; i++) {
      const j = (i * 7919) % Q, isT = j < nt, [d, p] = isT ? [dt, pt] : [db, pb], k = p.length ? p[Math.floor(Math.random() * p.length)] : -1, q = slot * Q + i;
      if (k < 0) { DP[i * 4 + slot * 2] = Math.random() * W; DP[i * 4 + slot * 2 + 1] = Math.random() * H; DK[q * 4 + 3] = 0; continue; }
      DP[i * 4 + slot * 2] = k % W + Math.random(); DP[i * 4 + slot * 2 + 1] = Math.floor(k / W) + Math.random();
      const f = isT ? 1 : (d[k * 4] < 60 ? 2.2 : 1); for (let c = 0; c < 3; c++) DK[q * 4 + c] = Math.min(255, d[k * 4 + c] * f); DK[q * 4 + 3] = 255;
    }
  }
  const upload = () => {
    gl.activeTexture(gl.TEXTURE3); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 128, 128, 0, gl.RGBA, gl.FLOAT, DP);
    gl.activeTexture(gl.TEXTURE4); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 128, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, DK);
  };
  const srcRoots = () => (view ? [page] : homeRoots);
  function arrive(toHome) {
    if (toHome) { homeGone(false); page.classList.add('gone'); }
    else { page.classList.remove('gone'); page.classList.add('hide'); homeGone(true); }
  }
  function finish() {
    if (view) {
      const p = page.querySelector('input[type=password]');
      if (p) p.focus({ preventScroll: true }); else page.focus({ preventScroll: true });
    }
    if (queued) { const q = queued; queued = null; q(); }
  }
  function transition(render, toHome, wait) {
    if (nav) return;
    if (!gl || !field || !ready) { // no GPU: plain swap
      const src = srcRoots();
      Promise.resolve(wait).then(() => {
        render(); arrive(toHome);
        if (toHome) homeHide(false); else page.classList.remove('hide');
        if (src[0] === page && !toHome) page.classList.remove('hide');
        finish();
      });
      if (!toHome && !view) homeHide(true);
      return;
    }
    const src = srcRoots();
    sampleDom(src, 0);
    const n = { t: 0, phase: 0, render, toHome, fromHome: !view, ready: !wait, w: 0, shown: false };
    if (wait) Promise.resolve(wait).then(() => { n.ready = true; }, () => { n.ready = true; });
    nav = n;
    upload();
    if (src[0] === page) page.classList.add('hide'); else homeHide(true);
  }
  // Runs inside frame(): first call returns the field's "out" amount, second call draws the dust
  function navStep(env, dt, pre) {
    if (!nav) return view ? 1 : 0;
    if (pre) {
      nav.t += dt;
      if (nav.phase === 0 && nav.t >= T_OUT) {
        if (!nav.ready) { nav.w += dt; nav.t = T_OUT; } // the dust keeps drifting while the next page loads
        else {
          nav.render(); arrive(nav.toHome);
          sampleDom(nav.toHome ? homeRoots : [page], 1); upload(); nav.phase = 1; nav.t = T_OUT;
        }
      }
      const o0 = Math.min(1, nav.t / T_OUT), n0 = nav.phase ? Math.min(1, (nav.t - T_OUT) / T_IN) : 0;
      nav.o = o0; nav.n = n0;
      if (n0 > 0.74 && !nav.shown) { nav.shown = true; if (nav.toHome) homeHide(false); else page.classList.remove('hide'); }
      return nav.fromHome ? o0 : nav.toHome ? 1 - n0 : 1;
    }
    const f = nav.n < 1 ? 1 : Math.max(0, 1 - (nav.t - T_OUT - T_IN) / T_FADE);
    const u = pd.u; gl.useProgram(pd.p);
    gl.uniform1i(u.uD, 3); gl.uniform1i(u.uK, 4); gl.uniform1f(u.uO, nav.o); gl.uniform1f(u.uI, Math.max(nav.phase ? 0.0001 : 0, nav.n));
    gl.uniform1f(u.uFade, f); gl.uniform1f(u.uDpr, env.DPR); gl.uniform1f(u.uW, nav.w);
    gl.uniform2f(u.uR, env.W, env.H); gl.uniform2f(u.uOrg, env.orgX, env.orgY);
    gl.drawArrays(gl.POINTS, 0, Q);
    if (f <= 0) { nav = null; finish(); }
    return 0;
  }

  /* page markup */
  const ok = (v) => v != null && v !== '' && !String(v).includes('[[');
  const ext = (href, text) => `<a href="${href}" target="_blank" rel="noopener">${text}</a>`;
  const lab = (l, h, ...r) => r.filter(Boolean).map((x) => (Array.isArray(x) ? (ok(x[0]) && ok(x[1]) ? `<h3>${x[0]}</h3><p>${x[1]}</p>` : '') : ok(x) ? `<div class="panel" data-box>${x}</div>` : '')).join('');
  function html(k) {
    const p = PROJECTS[k], lock = p.locked && !(unlocked && p.full);
    const meta = Object.entries((lock ? { Role: p.meta.Role, Period: p.meta.Period } : p.meta) || {}).filter(([a, b]) => ok(a) && ok(b));
    const secs = lock ? [] : (p.sections || []).filter((s) => ok(s[0]) && ok(s[1]));
    const head = `<header id="s0"><h1>${p.name}</h1><div class="subt">${p.line}</div><dl>${meta.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl></header>`;
    const pn = `<nav class="pnav" aria-label="Project"><button type="button" class="back">Back</button>${lock ? '' : ['Intro', ...secs.map((s) => s[0])].map((x, i) => `<button type="button" data-s="${i}">${x}</button>`).join('')}</nav>`;
    const mail = `mailto:${MAIL}?subject=${encodeURIComponent('Password request: ' + p.name)}&body=${encodeURIComponent('Hi Akshay,\n\nI would like to see this project.\n\nName:\nCompany:\nReason:\n')}`;
    if (lock) return pn + `<div class="col">${head}<div class="panel gate" data-box><canvas></canvas><div class="pw">Password</div><div class="hint" role="status"></div><input type="password" aria-label="Password" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go"></div><p class="note">${p.locked} One password opens every protected project. <a href="${mail}">Email me</a> if you need it.</p></div>`;
    return pn + `<div class="col">${head}${ok(p.hero) ? `<div class="panel" data-box>${p.hero}</div>` : ''}${secs.map((s, i) => `<canvas class="hr" width="1440" height="10" aria-hidden="true"></canvas><section id="s${i + 1}"><div class="lab">${s[0]}</div><h2>${s[1]}</h2>${lab(...s)}</section>`).join('')}${p.repo ? `<section><p class="links">${ext(p.repo, 'View on GitHub →')}</p></section>` : ''}<footer><span>ML · Security · Networks · Testing</span><span>${GH ? ext(GH, 'GitHub') + ' · ' : ''}<a href="mailto:${MAIL}">Email</a></span></footer></div>`;
  }
  function mount(k) {
    if (gateStop) gateStop(); gateStop = null;
    view = k; page.innerHTML = k ? html(k) : ''; page.scrollTop = 0;
    root.style.overflow = k ? 'hidden' : '';
    page.toggleAttribute('aria-hidden', !k);
    if (!k) return;
    $('.back', page).onclick = () => (history.state && history.state.k ? history.back() : show(null));
    page.querySelectorAll('.hr').forEach((c) => { const x = c.getContext('2d'); for (let i = 0; i < 520; i++) { x.fillStyle = `rgba(170,169,174,${0.15 + Math.random() * 0.6})`; x.fillRect(Math.random() * 1440, 3 + Math.random() * 4, 1 + Math.random() * 4, 1.6); } });
    const bs = [...page.querySelectorAll('[data-s]')], secs = bs.map((_, i) => $('#s' + i, page));
    const spy = () => {
      let a = 0; secs.forEach((s, i) => { if (s && s.getBoundingClientRect().top < innerHeight * 0.55) a = i; });
      if (page.scrollTop + page.clientHeight > page.scrollHeight - 4) a = secs.length - 1; if (page.scrollTop < 4) a = 0;
      bs.forEach((b, i) => (i === a ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')));
    };
    if (bs.length) { page.onscroll = spy; spy(); bs.forEach((b, i) => { b.onclick = () => page.scrollTo({ top: i ? secs[i].getBoundingClientRect().top + page.scrollTop - 90 : 0, behavior: still ? 'auto' : 'smooth' }); }); }
    else page.onscroll = null;
    const g = $('.gate', page); if (g) gateStop = gate(g, k);
    const h = $('#heart', page);
    if (h) {
      const r = $('.eq input', page), d = () => { h.width = 1440; h.height = 960; const x = h.getContext('2d'), m = +r.value; for (let i = 0; i <= m; i++) { const p = heart(i / 1000 * TAU); x.fillStyle = `hsl(${8 - i * 0.035} 78% 68%)`; x.beginPath(); x.arc(720 + p[0] * 20 + (Math.random() - 0.5) * 5, 400 - p[1] * 20 + (Math.random() - 0.5) * 5, 2.6, 0, TAU); x.fill(); } };
      d(); r.oninput = d;
    }
    const cm = $('#cmd', page), cmds = PROJECTS[k].cmds;
    if (cm && Array.isArray(cmds)) {
      const b = page.querySelectorAll('[data-cmd]');
      const s = (i) => { b.forEach((y, j) => y.setAttribute('aria-pressed', String(i === j))); cm.innerHTML = `<em># ${cmds[i][0]}</em>\n${String(cmds[i][1]).replace(/</g, '&lt;')}`; };
      b.forEach((y, i) => { y.onclick = () => s(i); }); s(0);
    }
  }

  /* server: password check and locked content */
  async function unlock(pw) {
    const r = await fetch('/api/unlock', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: pw }), credentials: 'same-origin', cache: 'no-store' });
    if (r.status === 200) return 'ok';
    if (r.status === 401) return 'wrong';
    if (r.status === 429) return 'limited';
    return 'err';
  }
  async function loadPrivate(k) {
    const p = PROJECTS[k];
    if (!p.locked || p.full) return;
    const r = await fetch('/api/project?slug=' + encodeURIComponent(k), { credentials: 'same-origin', cache: 'no-store' });
    if (r.status === 401) { unlocked = false; refreshFaces(); throw new Error('locked'); }
    if (!r.ok) throw new Error('load ' + r.status);
    const d = await r.json();
    Object.assign(p, { meta: d.meta || p.meta, hero: d.hero || '', sections: d.sections || [], cmds: d.cmds, repo: d.repo, full: true });
  }

  /* password panel: every typed character gathers from loose dots */
  function gate(el, k) {
    const cv2 = $('canvas', el), x = cv2.getContext('2d'), inp = $('input', el), lab2 = $('.pw', el), hint = $('.hint', el);
    const ink = inkCss();
    let W = 1, H = 1, run = true, dots = [], loose = [], len = 0, car = 0, kick = 0, busy = false, burst = 0;
    const D = Math.min(2, devicePixelRatio || 1);
    const size = () => { W = el.clientWidth; H = el.clientHeight; cv2.width = W * D; cv2.height = H * D; };
    size(); addEventListener('resize', size);
    const stars = Array.from({ length: 170 }, () => ({ x: Math.random(), y: Math.random(), r: 0.5 + Math.random() * 0.65, a: 0.18 + Math.random() ** 2.4 * 0.8, v: (Math.random() - 0.5) * 0.006, w: (Math.random() - 0.5) * 0.004, p: Math.random() * TAU }));
    const GAP = 15, PER = 22, cx = (i) => W / 2 + (i - (len - 1) / 2) * GAP - 4;
    const sync = () => {
      const n = Math.min(28, inp.value.length);
      if (n > len) { for (let i = len; i < n; i++) for (let j = 0; j < PER; j++) { const a = Math.random() * TAU, r = 24 + Math.random() ** 2 * 110, t = Math.random() * TAU, q = Math.sqrt(Math.random()); dots.push({ i, ox: 3 * q * Math.cos(t), oy: 2 * q * Math.sin(t), dx: Math.cos(a) * r, dy: Math.sin(a) * r * 0.75, t: 0, s: 0.75 + Math.random() * 0.9 }); } }
      else if (n < len) { dots = dots.filter((d) => { if (d.i < n) return true; loose.push({ x: cx(d.i) + d.ox, y: H / 2 + d.oy, vx: (Math.random() - 0.5) * 150, vy: (Math.random() - 0.5) * 110, l: 1 }); return false; }); }
      len = n; kick = 1; lab2.style.opacity = n ? 0 : 1; hint.classList.remove('bad'); hint.textContent = n || document.activeElement === inp ? 'Press Enter to unlock' : '';
    };
    inp.oninput = () => { if (!busy) sync(); };
    inp.onfocus = () => { if (!hint.classList.contains('bad')) hint.textContent = 'Press Enter to unlock'; };
    const scatter = (sp) => { dots.forEach((d) => { const a = Math.random() * TAU, v = sp * (0.15 + Math.random()); loose.push({ x: cx(d.i) + d.ox, y: H / 2 + d.oy, vx: Math.cos(a) * v * 1.5, vy: Math.sin(a) * v, l: 1 }); }); dots = []; };
    const MSG = { wrong: 'Wrong password. Try again.', limited: 'Too many tries. Wait a few minutes.', load: 'Could not open the project. Try again.', err: 'Could not check. Try again.' };
    inp.onkeydown = async (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') { $('.back', page).click(); return; }
      if (e.key !== 'Enter' || busy || !inp.value) return;
      busy = true; hint.classList.remove('bad'); hint.textContent = 'Checking';
      let res;
      try { res = await unlock(inp.value); } catch (err) { res = 'err'; }
      if (res === 'ok') { unlocked = true; refreshFaces(); try { await loadPrivate(k); } catch (err) { res = 'load'; } }
      if (!run) return;
      inp.value = '';
      if (res === 'ok') {
        scatter(620); burst = 0.001; hint.textContent = '';
        setTimeout(() => { if (run) transition(() => mount(k), false); }, 330);
      } else {
        scatter(300); len = 0; car = 0; lab2.style.opacity = 1;
        hint.textContent = MSG[res] || MSG.err; hint.classList.add('bad'); busy = false;
      }
    };
    gateTick = (now, dt) => {
      if (!run) return;
      x.setTransform(D, 0, 0, D, 0, 0); x.clearRect(0, 0, W, H); x.fillStyle = ink; if (burst) burst += dt;
      for (const s of stars) {
        if (!still) { s.x = (s.x + s.v * dt + 1) % 1; s.y = (s.y + s.w * dt + 1) % 1; }
        let px = s.x * W, py = s.y * H; if (burst) { const e = 1 + burst * burst * 14; px = W / 2 + (px - W / 2) * e; py = H / 2 + (py - H / 2) * e; }
        x.globalAlpha = s.a * (0.75 + 0.25 * Math.sin(now / 900 + s.p)); x.beginPath(); x.arc(px, py, s.r * (burst ? 1.6 : 1), 0, TAU); x.fill();
      }
      for (const d of dots) { d.t = Math.min(1, d.t + dt / (0.34 + 0.16 * d.s)); const e = (1 - d.t) ** 3; x.globalAlpha = 0.35 + 0.65 * d.t; x.beginPath(); x.arc(cx(d.i) + d.ox + d.dx * e, H / 2 + d.oy + d.dy * e, d.s * (1 - 0.15 * d.t), 0, TAU); x.fill(); }
      loose = loose.filter((d) => { d.l -= dt / 0.85; const f = Math.exp(-dt * 3.2); d.vx *= f; d.vy *= f; d.x += d.vx * dt; d.y += d.vy * dt; if (d.l <= 0) return false; x.globalAlpha = d.l * 0.6; x.beginPath(); x.arc(d.x, d.y, 0.8, 0, TAU); x.fill(); return true; });
      if (document.activeElement === inp && !busy) {
        const target = len ? cx(len - 1) + 12 : W / 2; if (!car) car = W / 2;
        car += (target - car) * (1 - Math.exp(-dt / 0.05));
        kick *= Math.exp(-dt / 0.13);
        x.globalAlpha = kick > 0.05 ? 1 : 0.5 + 0.5 * Math.sin(now / 230); x.strokeStyle = ink; x.lineWidth = 1.6; x.beginPath();
        for (let i = 0; i <= 10; i++) { const y = H / 2 - 9 + i * 1.8; x.lineTo(car + Math.sin(i * 1.5 + now / 28) * 2.4 * kick, y); }
        x.stroke();
      }
    };
    return () => { run = false; gateTick = null; removeEventListener('resize', size); };
  }

  /* routing: browser Back and refresh both work */
  function show(k, push = true) {
    if (nav) { queued = () => show(k, push); return; } // only the latest request is kept, and it always plays
    if (k === view) { // already there: just make sure the address matches what is on screen
      const want = k ? '#/work/' + k : '';
      if (location.hash !== want) history.pushState({ k }, '', k ? want : location.pathname + location.search);
      return;
    }
    if (push) history.pushState({ k }, '', k ? '#/work/' + k : location.pathname + location.search);
    if (!k) { transition(() => mount(null), true); return; }
    const p = PROJECTS[k];
    const wait = p.locked && unlocked && !p.full ? loadPrivate(k).catch(() => {}) : null;
    transition(() => mount(k), false, wait);
  }
  addEventListener('popstate', () => {
    if (location.hash === '#about' || body.dataset.view === 'about') return;
    const m = location.hash.match(/^#\/work\/([\w-]+)/);
    show(m && PROJECTS[m[1]] ? m[1] : null, false);
  });
  addEventListener('keydown', (e) => {
    if (body.dataset.view === 'about' || e.altKey || e.ctrlKey || e.metaKey) return;
    if (view) { if (e.key === 'Escape') { const b = $('.back', page); if (b) b.click(); } return; }
    if (nav) return;
    if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable="true"]')) return;
    const d = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 }[e.key];
    if (d) { e.preventDefault(); go(Math.max(0, Math.min(S - 1, Math.round(tl) + d))); return; }
    const ae = document.activeElement;
    if (e.key === 'Enter' && (!ae || ae === body || ae === root)) { const k = BY[Math.round(tl)]; if (k) show(k); }
  });

  /* ───────── 7. HOME CHROME: nav, corner text, footer, whole-screen link ───────── */
  const navEl = $('.nav'), navHome = $('.nav [data-section=home]'), navWork = $('.nav [data-section=work]');
  const navInner = $('.nav__work-inner');
  const openLink = $('.open-link'), foot = $('.foot');
  const faces = {
    tlHome: $('.hud--tl .hud__face--home'), tlProj: $('.hud--tl .hud__face--proj'),
    trHome: $('.hud--tr .hud__face--home'), trProj: $('.hud--tr .hud__face--proj'),
    br: $('.hud--br .hud__face'),
  };
  // Work groups → projects, each group with a rail
  const groups = [];
  Object.keys(PROJECTS).sort((a, b) => PROJECTS[a].scene - PROJECTS[b].scene).forEach((k) => {
    const p = PROJECTS[k], name = p.group || 'Work';
    let g = groups.find((x) => x.name === name);
    if (!g) {
      const el = document.createElement('div'); el.className = 'nav__group';
      const label = document.createElement('span'); label.className = 'nav__glabel'; label.textContent = name;
      const rail = document.createElement('span'); rail.className = 'nav__rail'; rail.setAttribute('aria-hidden', 'true');
      el.append(label, rail); navInner.appendChild(el);
      g = { name, el, rail, items: [] }; groups.push(g);
    }
    const a = document.createElement('a');
    a.className = 'nav__sub'; a.href = '#/work/' + k; a.dataset.go = String(p.scene); a.textContent = p.name;
    g.el.appendChild(a); g.items.push({ s: p.scene, a });
    if (PF.bindPill) PF.bindPill(a);
  });
  navEl.addEventListener('click', (e) => {
    const a = e.target.closest('a'); if (!a) return;
    if (a.dataset.section === 'home') { e.preventDefault(); go(0); }
    else if (a.dataset.section === 'work') { e.preventDefault(); go(15); }
    else if (a.dataset.go) { e.preventDefault(); go(+a.dataset.go); }
    else if (a.getAttribute('href') === '#') e.preventDefault();
  });
  const cue = $('.scroll-cue');
  cue.addEventListener('click', (e) => { e.preventDefault(); go(1); });
  foot.querySelector('[data-top]').addEventListener('click', () => go(0));
  openLink.addEventListener('click', (e) => { e.preventDefault(); const k = BY[Math.round(jump ? jump.to : tl)]; if (k) show(k); });

  function setFace(el, on) { if (!el) return; el.classList.toggle('is-out', !on); el.setAttribute('aria-hidden', String(!on)); }
  function fillProj(p) {
    const put = (el, a, b) => { const ps = el.querySelectorAll('p'); ps[0].textContent = a || ''; ps[1].textContent = b || ''; };
    put(faces.tlProj, p.name, ok(p.meta && p.meta.Role) ? p.meta.Role : p.line);
    put(faces.trProj, p.year, p.locked ? (unlocked ? 'Unlocked' : 'Password protected') : 'View project');
  }
  let faceKey = null, faceTimer = 0, lastI = -1;
  const refreshFaces = () => { faceKey = '-'; };
  function chrome() {
    const i = Math.round(jump ? jump.to : tl), k = BY[i] || '';
    const work = i >= 15 && i < 21;
    body.classList.toggle('is-work', work);
    navHome.classList.toggle('is-active', i < 15);
    navWork.classList.toggle('is-active', work);
    foot.classList.toggle('on', i === 21 && dt0 >= 1);
    body.classList.toggle('at-foot', i === 21);
    openLink.classList.toggle('on', !!k && !view);
    if (k) { openLink.href = '#/work/' + k; openLink.setAttribute('aria-label', 'Open ' + PROJECTS[k].name); }
    if (i !== lastI) {
      lastI = i;
      const gi = groups.findIndex((g) => g.items.some((it) => it.s === i));
      groups.forEach((g, n) => {
        g.el.classList.toggle('is-current', n === gi); g.el.classList.toggle('is-done', gi >= 0 && n < gi);
        g.items.forEach((it) => it.a.classList.toggle('is-active', it.s === i));
      });
      if (gi >= 0) requestAnimationFrame(() => {
        const g = groups[gi], it = g.items.find((x) => x.s === i), rr = g.rail.getBoundingClientRect(), ar = it.a.getBoundingClientRect();
        g.rail.style.setProperty('--fill', `${Math.max(0, ar.top + ar.height / 2 - rr.top)}px`);
      });
    }
    // corner text: old slides out toward its corner, new returns
    const key = `${k}|${i < 16}`;
    if (key === faceKey) return;
    const first = faceKey === null;
    faceKey = key;
    clearTimeout(faceTimer);
    const apply = () => {
      if (k) fillProj(PROJECTS[k]);
      setFace(faces.tlHome, !k); setFace(faces.trHome, !k); setFace(faces.br, i < 16);
      setFace(faces.tlProj, !!k); setFace(faces.trProj, !!k);
    };
    if (first) { apply(); return; }
    Object.values(faces).forEach((f) => setFace(f, false));
    faceTimer = setTimeout(apply, 170);
  }

  // Screen-reader / search copy of the story
  const srCaps = $('.sr-captions');
  [...new Set(CAPS.slice(1, 16).filter(Boolean))].forEach((c) => { const li = document.createElement('li'); li.textContent = c.replace(/\n/g, ' '); srCaps.appendChild(li); });
  const srProj = $('.sr-projects');
  Object.keys(PROJECTS).forEach((k) => {
    const p = PROJECTS[k], li = document.createElement('li'), a = document.createElement('a');
    a.href = '#/work/' + k; a.textContent = p.name;
    a.addEventListener('click', (e) => { e.preventDefault(); show(k); });
    li.append(a, document.createTextNode(` — ${p.line}${p.locked ? ' (password protected)' : ''}`));
    srProj.appendChild(li);
  });

  /* ───────── 8. BOOT: build in idle time so the landing intro never stutters ───────── */
  layout();
  let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { layout(); if (ready) bakeAll(); }, 150); });
  const session = fetch('/api/session', { credentials: 'same-origin', cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : {})).then((d) => { unlocked = !!(d && d.unlocked); refreshFaces(); }).catch(() => {});
  const fonts = Promise.race([document.fonts ? document.fonts.load(`500 22px ${getComputedStyle(cap).fontFamily}`) : null, new Promise((r) => setTimeout(r, 1500))]).catch(() => {});

  const tasks = [];
  if (gl) tasks.push(initGL);
  for (let s = 0; s < S; s++) if (!o(s).mono) tasks.push(() => genScene(s));
  if (gl) tasks.push(uploadScenes);
  tasks.push(() => fonts);
  { const m = []; tasks.push(() => { m.push(...capMetrics()); }); for (let s = 0; s < S; s++) tasks.push(() => bakeOne(s, m[0], m[1], m[2])); }
  tasks.push(uploadText);
  const idle = window.requestIdleCallback ? (f) => requestIdleCallback(f, { timeout: 400 }) : (f) => setTimeout(f, 16);
  const runTasks = () => idle(async (dl) => {
    try {
      do {
        const t = tasks.shift(); if (!t) break;
        const r = t(); if (r && r.then) { await r; break; }
      } while (tasks.length && dl && dl.timeRemaining && dl.timeRemaining() > 6);
    } catch (err) { console.error('Story init failed', err); field = null; tasks.length = 0; }
    if (tasks.length) runTasks(); else { ready = true; setCap(Math.round(tl)); }
  });
  runTasks();

  // Direct link to a project page
  const deep = location.hash.match(/^#\/work\/([\w-]+)/);
  if (deep && PROJECTS[deep[1]]) {
    const k = deep[1], s = PROJECTS[k].scene;
    introGate = false; tl = s; to = from = s; setCap(s); scrollTo(0, top(s));
    homeHide(true); homeGone(true); view = k; root.style.overflow = 'hidden';
    session.then(() => (PROJECTS[k].locked && unlocked ? loadPrivate(k).catch(() => {}) : null)).then(() => {
      mount(k); page.classList.remove('gone', 'hide'); finish();
    });
  }

  window.Story = {
    frame,
    go,
    show,
    get calm() { return !!(nav || view); },
    reset() { // back on Home from About: the story starts again at the "a"
      if (nav || view) return;
      jump = null; tl = 0; from = to = 0; dt0 = 1; introGate = true; owning = false;
      cap.style.opacity = 1; setCap(0); faceKey = null; lastI = -1; chrome();
    },
    get debug() { return { tl, cost, view, nav: !!nav, ready, unlocked, S, owning }; },
    scrollFor: fromTl,
  };
})();
