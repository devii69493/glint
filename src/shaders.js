// Live shader wallpapers: drawn in real time on the GPU, crisp at any resolution, a few KB each.
(function () {
  const HEAD = `
precision highp float;
uniform vec2 R; uniform float T; uniform vec3 A; uniform float S;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y); }
float fbm(vec2 p){ float v = 0.0, a = 0.5; mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = m * p; a *= 0.5; } return v; }
float stars(vec2 p, float d){ vec2 g = p * d; vec2 id = floor(g); vec2 f = fract(g) - 0.5; float h = hash(id);
  vec2 o = (vec2(hash(id + 1.3), hash(id + 7.1)) - 0.5) * 0.7; float s = smoothstep(0.08, 0.0, length(f - o));
  return s * step(0.92, h) * (0.55 + 0.45 * sin(T * 1.7 + h * 50.0)); }
`;

  const SHADERS = {
    aurora: { name: 'Aurora', desc: 'Northern lights over silent peaks', scale: 0.5, src: `
void main(){
  vec2 uv = gl_FragCoord.xy / R; vec2 p = (gl_FragCoord.xy - 0.5 * R) / R.y;
  vec3 col = mix(vec3(0.03, 0.07, 0.13), vec3(0.004, 0.01, 0.035), smoothstep(0.0, 0.9, uv.y));
  col += stars(p, 70.0) * vec3(0.85, 0.92, 1.0) * smoothstep(0.2, 0.6, uv.y);
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float x = p.x * 1.1 + fi * 1.7;
    float wave = fbm(vec2(x * 1.4 + T * 0.04 * (1.0 + fi * 0.3), fi * 3.0 + T * 0.015)) * 0.38;
    float base = 0.3 + fi * 0.07 + wave * 0.7;
    float d = uv.y - base;
    float band = smoothstep(-0.06, 0.02, d) * exp(-max(d, 0.0) * (4.0 - fi * 0.8));
    float rays = 0.45 + 0.55 * fbm(vec2(x * 14.0, T * 0.12 + fi * 2.0));
    vec3 c = mix(vec3(0.15, 1.0, 0.6), vec3(0.55, 0.25, 1.0), clamp(d * 3.0 + fi * 0.25, 0.0, 1.0));
    col += c * band * rays * (0.85 - fi * 0.18);
  }
  float m1 = 0.1 + 0.11 * fbm(vec2(p.x * 1.8, 1.0));
  float m2 = 0.04 + 0.06 * fbm(vec2(p.x * 3.4 + 5.0, 2.0));
  col = mix(col, vec3(0.012, 0.02, 0.04) + col * 0.15, smoothstep(m1 + 0.002, m1 - 0.002, uv.y));
  col = mix(col, vec3(0.004, 0.006, 0.012), smoothstep(m2 + 0.002, m2 - 0.002, uv.y));
  gl_FragColor = vec4(col, 1.0);
}` },
    nebula: { name: 'Nebula', desc: 'Drifting clouds of a distant galaxy', scale: 0.5, src: `
void main(){
  vec2 p = (gl_FragCoord.xy - 0.5 * R) / R.y;
  vec2 q = p * 2.4 + vec2(T * 0.008, T * 0.004);
  vec2 w = vec2(fbm(q + vec2(0.0, T * 0.015)), fbm(q + vec2(5.2, 1.3) - T * 0.01));
  float n = smoothstep(0.2, 0.8, fbm(q + 2.2 * w));
  vec3 col = mix(vec3(0.02, 0.01, 0.06), vec3(0.55, 0.12, 0.7), smoothstep(0.25, 0.85, n));
  col = mix(col, vec3(0.06, 0.6, 0.85), smoothstep(0.45, 0.85, w.x) * 0.75);
  col = mix(col, vec3(1.0, 0.6, 0.4), smoothstep(0.55, 0.9, n) * 0.6);
  col *= 0.3 + 1.15 * n;
  col += stars(p, 110.0) * 0.9 + stars(p + 3.0, 45.0) * 0.7;
  col *= 1.0 - 0.45 * dot(p, p);
  gl_FragColor = vec4(col, 1.0);
}` },
    silk: { name: 'Silk', desc: 'Flowing satin in your accent colour', scale: 0.4, src: `
void main(){
  vec2 uv = gl_FragCoord.xy / R;
  vec2 p = uv * vec2(R.x / R.y, 1.0) * 2.4;
  float t = T * 0.07;
  for (int i = 1; i < 6; i++) {
    float fi = float(i);
    p.x += 0.38 / fi * sin(fi * 2.4 * p.y + t * 1.3 + 0.3 * fi);
    p.y += 0.38 / fi * cos(fi * 1.6 * p.x + t + 0.7 * fi);
  }
  float r1 = abs(sin(p.x * 1.2 + p.y * 0.9));
  float r2 = abs(sin(p.y * 1.4 - p.x * 0.5 + t * 0.6));
  float fold1 = pow(1.0 - r1, 4.0);
  float fold2 = pow(1.0 - r2, 6.0);
  float body = 0.5 + 0.5 * sin(p.x + p.y);
  vec3 deep = vec3(0.012, 0.012, 0.03);
  vec3 col = deep + A * 0.16 * body * body;
  col += A * fold1 * 0.7;
  col += mix(A.zxy, vec3(1.0), 0.35) * fold2 * 0.4;
  col += vec3(1.0) * pow(fold1 * fold2, 0.8) * 0.25;
  vec2 c = uv - 0.5; col *= 1.0 - 0.5 * dot(c, c);
  gl_FragColor = vec4(col, 1.0);
}` },
    synthwave: { name: 'Synthwave', desc: 'Retro sun over an endless neon grid', scale: 0.6, src: `
void main(){
  vec2 p = (gl_FragCoord.xy - 0.5 * R) / R.y;
  float h = -0.08;
  vec3 col;
  if (p.y > h) {
    col = mix(vec3(0.85, 0.22, 0.5), vec3(0.05, 0.01, 0.14), clamp((p.y - h) * 2.0, 0.0, 1.0));
    col += stars(p, 80.0) * smoothstep(0.15, 0.45, p.y);
    vec2 c = vec2(0.0, h + 0.2); float r = 0.25; float d = length(p - c);
    float sun = smoothstep(r, r - 0.004, d);
    float k = (c.y - p.y) / r;
    if (p.y < c.y) sun *= step(0.0, sin(p.y * 95.0 + T * 1.5) + 1.0 - k * 1.9);
    vec3 sc = mix(vec3(1.0, 0.85, 0.3), vec3(1.0, 0.2, 0.55), clamp((c.y + r - p.y) / (2.0 * r), 0.0, 1.0));
    col = mix(col, sc, sun);
    col += vec3(1.0, 0.3, 0.6) * 0.22 * exp(-d * 4.0);
    float m = h + 0.035 + 0.075 * fbm(vec2(p.x * 2.6, 3.0)) * smoothstep(0.05, 0.6, abs(p.x));
    col = mix(col, vec3(0.08, 0.02, 0.16), smoothstep(m + 0.002, m - 0.002, p.y));
  } else {
    float z = 0.22 / (h - p.y + 0.002);
    vec2 g = vec2(p.x * z * 1.6, z + T * 0.9);
    float lx = 1.0 - smoothstep(0.0, 0.035 * z, abs(fract(g.x + 0.5) - 0.5));
    float lz = 1.0 - smoothstep(0.0, 0.05 * z, abs(fract(g.y + 0.5) - 0.5));
    float fade = exp(-z * 0.09);
    col = vec3(0.04, 0.0, 0.08) + vec3(1.0, 0.15, 0.75) * max(lx, lz) * fade;
    col += vec3(1.0, 0.3, 0.6) * 0.35 * exp(-(h - p.y) * 18.0);
  }
  gl_FragColor = vec4(col, 1.0);
}` },
    horizon: { name: 'Event Horizon', desc: 'A black hole bending starlight', scale: 0.5, src: `
void main(){
  vec2 p = (gl_FragCoord.xy - 0.5 * R) / R.y;
  float r = length(p);
  vec2 sp = p * (1.0 + 0.05 / (r * r + 0.015));
  vec3 col = vec3(stars(sp, 90.0) + stars(sp + 2.0, 40.0) * 0.6) * vec3(0.9, 0.93, 1.0);
  col += vec3(0.12, 0.05, 0.02) * exp(-r * 2.5);
  vec2 q = vec2(p.x, p.y * 3.4);
  float rr = length(q);
  float ang = atan(q.y, q.x) - T * 0.12 + 0.6 / (rr + 0.1);
  float sw = fbm(vec2(cos(ang), sin(ang)) * (2.0 + rr * 5.0) + 7.0);
  float band = exp(-pow((rr - 0.5) / 0.16, 2.0));
  vec3 dc = mix(vec3(1.0, 0.35, 0.08), vec3(1.0, 0.9, 0.7), sw);
  float a = atan(p.y, p.x);
  float halo = exp(-pow((r - 0.255) / 0.05, 2.0)) * smoothstep(-0.12, 0.12, p.y) * (0.5 + 0.6 * fbm(vec2(cos(a + T * 0.08), sin(a + T * 0.08)) * (3.0 + r * 6.0)));
  float back = smoothstep(-0.03, 0.03, p.y);
  col += band * dc * (0.35 + sw) * back * 1.2;
  col += halo * vec3(1.0, 0.55, 0.2);
  col += vec3(1.0, 0.75, 0.45) * exp(-pow((r - 0.205) / 0.01, 2.0)) * 1.1;
  col *= smoothstep(0.188, 0.2, r);
  col += band * dc * (0.35 + sw) * (1.0 - back) * 1.3;
  gl_FragColor = vec4(col, 1.0);
}` },
    sea: { name: 'Moonlit Sea', desc: 'Silver light on a calm night ocean', scale: 0.5, src: `
void main(){
  vec2 p = (gl_FragCoord.xy - 0.5 * R) / R.y;
  float h = -0.06; vec2 moon = vec2(0.42, 0.24);
  vec3 col;
  if (p.y > h) {
    col = mix(vec3(0.04, 0.07, 0.16), vec3(0.008, 0.015, 0.05), clamp((p.y - h) * 2.2, 0.0, 1.0));
    col += stars(p, 85.0) * 0.8 * smoothstep(0.0, 0.3, p.y);
    float d = length(p - moon);
    col += vec3(0.95, 0.93, 0.85) * smoothstep(0.062, 0.058, d) * (0.85 + 0.15 * fbm(p * 30.0));
    col += vec3(0.5, 0.6, 0.8) * 0.3 * exp(-d * 6.0);
    float cl = fbm(vec2(p.x * 2.0 + T * 0.01, p.y * 6.0));
    col = mix(col, vec3(0.08, 0.1, 0.18), smoothstep(0.55, 0.8, cl) * 0.6 * smoothstep(h, h + 0.3, p.y));
  } else {
    float z = 0.25 / (h - p.y + 0.002);
    vec2 sp = vec2(p.x * z, z);
    float w = sin(sp.x * 1.3 + sp.y * 2.0 + T * 0.7) * 0.5 + sin(-sp.x * 2.1 + sp.y * 3.1 + T * 1.05) * 0.3 + noise(sp * 3.0 + vec2(0.0, T * 0.4)) * 0.6;
    float spread = 0.05 + (h - p.y) * 0.5;
    float path = exp(-pow((p.x - moon.x) / spread, 2.0));
    float glit = pow(max(0.0, sin(w * 5.0 + sp.x * 3.0)), 14.0);
    col = mix(vec3(0.01, 0.025, 0.06), vec3(0.03, 0.06, 0.12), smoothstep(-0.5, 0.0, p.y));
    col += vec3(0.85, 0.88, 0.95) * path * (0.12 + glit * 0.9) * exp(-(h - p.y) * 2.5);
    col += vec3(0.1, 0.15, 0.25) * 0.15 * w * exp(-(h - p.y) * 4.0);
  }
  gl_FragColor = vec4(col, 1.0);
}` },
    lava: { name: 'Lava Lamp', desc: 'Slow glowing blobs in your accent colour', scale: 0.4, src: `
void main(){
  vec2 uv = gl_FragCoord.xy / R;
  vec2 p = (gl_FragCoord.xy - 0.5 * R) / R.y;
  float asp = R.x / R.y;
  float f = 0.0;
  for (int i = 0; i < 8; i++) {
    float fi = float(i);
    vec2 c = vec2(sin(T * 0.11 * (1.0 + fi * 0.17) + fi * 2.1) * 0.42 * asp, cos(T * 0.09 * (1.0 + fi * 0.21) + fi * 1.3) * 0.42);
    float r = 0.1 + 0.05 * sin(fi * 1.7);
    vec2 d = p - c;
    f += r * r / dot(d, d);
  }
  vec3 blob = mix(A, A.zxy * 0.9 + 0.1, uv.y);
  vec3 bg = mix(vec3(0.03, 0.02, 0.06), vec3(0.06, 0.03, 0.1), uv.y);
  float m = smoothstep(0.92, 1.08, f);
  vec3 col = mix(bg, blob * (0.55 + 0.45 * clamp((f - 1.0) * 0.4, 0.0, 1.0)), m);
  col += blob * 0.2 * smoothstep(0.35, 1.0, f) * (1.0 - m);
  gl_FragColor = vec4(col * 0.9, 1.0);
}` },
    matrix: { name: 'Code Rain', desc: 'Falling glyphs for the hacker in you', scale: 1.0, src: `
void main(){
  float cell = 18.0 * S;
  vec2 g = gl_FragCoord.xy / cell; vec2 id = floor(g); vec2 f = fract(g);
  float sp = 0.5 + hash(vec2(id.x, 1.0)) * 1.4;
  float L = 18.0 + hash(vec2(id.x, 2.0)) * 22.0;
  float b = 1.0 - fract((id.y + T * sp * 7.0 + hash(vec2(id.x, 3.0)) * 100.0) / L);
  vec2 gp = floor(f * vec2(4.0, 5.0));
  float bit = step(0.45, hash(id * 7.0 + gp + floor(T * (1.0 + hash(id) * 3.0))));
  float inside = step(0.18, f.x) * step(f.x, 0.82) * step(0.1, f.y) * step(f.y, 0.9);
  vec3 col = vec3(0.0, 0.025, 0.012);
  float k = bit * inside;
  col += vec3(0.15, 1.0, 0.45) * k * pow(b, 2.6) * 0.9;
  col = mix(col, vec3(0.8, 1.0, 0.88) * k, step(0.965, b) * k);
  gl_FragColor = vec4(col, 1.0);
}` }
  };

  const VERT = 'attribute vec2 v; void main(){ gl_Position = vec4(v, 0.0, 1.0); }';
  const hexToRgb = (hex) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); const n = m ? parseInt(m[1], 16) : 0x5ee6c8;
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  };

  function program(gl, id) {
    const mk = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(id + ': ' + gl.getShaderInfoLog(s)); return s; };
    const p = gl.createProgram();
    gl.attachShader(p, mk(gl.VERTEX_SHADER, VERT));
    gl.attachShader(p, mk(gl.FRAGMENT_SHADER, HEAD + SHADERS[id].src));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(id + ': ' + gl.getProgramInfoLog(p));
    return p;
  }
  function setup(gl, id) {
    const p = program(gl, id);
    gl.useProgram(p);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(p, 'v');
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    return { R: gl.getUniformLocation(p, 'R'), T: gl.getUniformLocation(p, 'T'), A: gl.getUniformLocation(p, 'A'), S: gl.getUniformLocation(p, 'S') };
  }
  function draw(gl, u, w, h, t, accent, s) {
    gl.viewport(0, 0, w, h);
    gl.uniform2f(u.R, w, h); gl.uniform1f(u.T, t); gl.uniform3f(u.A, accent[0], accent[1], accent[2]); gl.uniform1f(u.S, s);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // Full-screen wallpaper. Renders below native resolution (these images are soft by nature) and at up to 30 fps.
  const failed = () => { const f = () => {}; f.failed = true; return f; };
  function start(canvas, id, opts) {
    if (!SHADERS[id]) return failed();
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power', preserveDrawingBuffer: false });
    if (!gl) return failed(); // no usable GPU: the caller shows the still image instead
    let u;
    try { u = setup(gl, id); } catch (e) { console.error(e); return failed(); }
    const dpr = window.devicePixelRatio || 1;
    const W = Math.max(2, Math.round(opts.width * dpr * SHADERS[id].scale)); const H = Math.max(2, Math.round(opts.height * dpr * SHADERS[id].scale));
    canvas.width = W; canvas.height = H;
    const accent = hexToRgb(opts.accent); const speed = opts.speed || 1;
    const t0 = performance.now() - (opts.offset || 0) * 1000;
    let raf = 0; let last = 0; let stopped = false;
    const frame = (now) => {
      if (stopped) return;
      raf = requestAnimationFrame(frame);
      if (now - last < 32) return; // ~30 fps is plenty for slow motion
      last = now;
      draw(gl, u, W, H, ((now - t0) / 1000) * speed, accent, dpr * SHADERS[id].scale);
    };
    raf = requestAnimationFrame(frame);
    return () => { stopped = true; cancelAnimationFrame(raf); const ext = gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext(); };
  }

  // Still frames for the panel, drawn once on a shared offscreen context and cached as images.
  const thumbs = {};
  let tgl = null; let tcanvas = null;
  function thumb(id, accent) {
    const key = id + accent;
    if (thumbs[key]) return thumbs[key];
    try {
      if (!tgl) { tcanvas = document.createElement('canvas'); tcanvas.width = 480; tcanvas.height = 270; tgl = tcanvas.getContext('webgl', { preserveDrawingBuffer: true }); }
      if (!tgl) return '';
      const u = setup(tgl, id);
      draw(tgl, u, 480, 270, 37.0, hexToRgb(accent), 0.5);
      thumbs[key] = tcanvas.toDataURL('image/jpeg', 0.85);
      return thumbs[key];
    } catch (e) { console.error(e); return ''; }
  }

  const still = (id) => '../assets/shaders/' + id + '.jpg';
  window.GlintShaders = { still, LIST: Object.entries(SHADERS).map(([id, s]) => ({ id, name: s.name, desc: s.desc })), start, thumb, still };
})();
