// Animated wallpapers drawn on a canvas. Each maker returns draw(t) where t is seconds.
(function () {
  function rgb(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    const n = m ? parseInt(m[1], 16) : 0x5ee6c8;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const rnd = (a, b) => a + Math.random() * (b - a);

  const MAKERS = {
    aurora(g, W, H, acc) {
      const cols = [acc, [109, 92, 255], [31, 182, 255], [255, 95, 162], acc];
      return (t) => {
        g.globalCompositeOperation = 'source-over';
        g.fillStyle = '#070b14'; g.fillRect(0, 0, W, H);
        g.globalCompositeOperation = 'lighter';
        cols.forEach((c, i) => {
          const x = W * (0.5 + 0.42 * Math.sin(t * 0.11 * (i + 1) * 0.6 + i * 1.7));
          const y = H * (0.5 + 0.38 * Math.cos(t * 0.09 * (i + 1) * 0.5 + i * 2.3));
          const r = Math.max(W, H) * (0.38 + 0.08 * Math.sin(t * 0.2 + i));
          const gr = g.createRadialGradient(x, y, 0, x, y, r);
          gr.addColorStop(0, rgba(c, 0.5)); gr.addColorStop(1, rgba(c, 0));
          g.fillStyle = gr; g.fillRect(0, 0, W, H);
        });
        g.globalCompositeOperation = 'source-over';
      };
    },

    starfield(g, W, H, acc) {
      const n = Math.max(70, Math.round((W * H) / 7000));
      const stars = Array.from({ length: n }, () => ({ x: Math.random() * W, y: Math.random() * H, z: rnd(0.2, 1), p: rnd(0, 6.28) }));
      let shoot = null; let next = 4;
      const bg = g.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#04050c'); bg.addColorStop(1, '#101432');
      return (t, dt) => {
        g.fillStyle = bg; g.fillRect(0, 0, W, H);
        for (const s of stars) {
          s.x -= s.z * 6 * dt; if (s.x < -2) { s.x = W + 2; s.y = Math.random() * H; }
          const a = 0.35 + 0.65 * Math.abs(Math.sin(t * (0.6 + s.z) + s.p));
          g.fillStyle = `rgba(255,255,255,${(a * s.z).toFixed(3)})`;
          g.beginPath(); g.arc(s.x, s.y, s.z * 1.5, 0, 6.283); g.fill();
        }
        if (!shoot && t > next) shoot = { x: rnd(W * 0.2, W), y: rnd(0, H * 0.4), life: 0 };
        if (shoot) {
          shoot.life += dt; shoot.x -= 700 * dt; shoot.y += 260 * dt;
          const a = Math.max(0, 1 - shoot.life / 0.9);
          const gr = g.createLinearGradient(shoot.x, shoot.y, shoot.x + 150, shoot.y - 56);
          gr.addColorStop(0, rgba(acc, a)); gr.addColorStop(1, rgba(acc, 0));
          g.strokeStyle = gr; g.lineWidth = 2; g.beginPath(); g.moveTo(shoot.x, shoot.y); g.lineTo(shoot.x + 150, shoot.y - 56); g.stroke();
          if (a <= 0) { shoot = null; next = t + rnd(5, 11); }
        }
      };
    },

    waves(g, W, H, acc) {
      const bg = g.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#0a1024'); bg.addColorStop(1, '#05070f');
      return (t) => {
        g.fillStyle = bg; g.fillRect(0, 0, W, H);
        for (let i = 0; i < 5; i++) {
          const base = H * (0.46 + i * 0.11); const amp = H * (0.07 - i * 0.008);
          g.beginPath(); g.moveTo(0, H);
          for (let x = 0; x <= W; x += 12) {
            const y = base + Math.sin(x / W * 6.283 * (1.2 + i * 0.35) + t * (0.5 + i * 0.13) + i) * amp
              + Math.sin(x / W * 6.283 * 3.1 - t * 0.3 + i * 2) * amp * 0.35;
            g.lineTo(x, y);
          }
          g.lineTo(W, H); g.closePath();
          g.fillStyle = rgba(acc, 0.1 + i * 0.07); g.fill();
        }
      };
    },

    particles(g, W, H, acc) {
      const n = Math.max(26, Math.min(110, Math.round((W * H) / 18000)));
      const link = Math.max(90, Math.min(W, H) * 0.16);
      const pts = Array.from({ length: n }, () => ({ x: Math.random() * W, y: Math.random() * H, vx: rnd(-14, 14), vy: rnd(-14, 14) }));
      return (t, dt) => {
        g.fillStyle = '#0a0d14'; g.fillRect(0, 0, W, H);
        for (const p of pts) {
          p.x += p.vx * dt; p.y += p.vy * dt;
          if (p.x < 0) p.x += W; if (p.x > W) p.x -= W; if (p.y < 0) p.y += H; if (p.y > H) p.y -= H;
        }
        g.lineWidth = 1;
        for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
          const dx = pts[i].x - pts[j].x; const dy = pts[i].y - pts[j].y; const d = Math.hypot(dx, dy);
          if (d < link) { g.strokeStyle = rgba(acc, 0.35 * (1 - d / link)); g.beginPath(); g.moveTo(pts[i].x, pts[i].y); g.lineTo(pts[j].x, pts[j].y); g.stroke(); }
        }
        g.fillStyle = rgba(acc, 0.9);
        for (const p of pts) { g.beginPath(); g.arc(p.x, p.y, 2, 0, 6.283); g.fill(); }
      };
    },

    rain(g, W, H, acc) {
      const size = W < 500 ? 10 : 18;
      const cols = Math.ceil(W / size);
      const heads = Array.from({ length: cols }, () => rnd(-H, 0));
      const speed = Array.from({ length: cols }, () => rnd(90, 260));
      const glyphs = 'アイウエオカキクケコサシスセソタチツテトナニヌネノ0123456789';
      g.fillStyle = '#020604'; g.fillRect(0, 0, W, H);
      return (t, dt) => {
        g.fillStyle = 'rgba(2,6,4,0.12)'; g.fillRect(0, 0, W, H);
        g.font = size + 'px ui-monospace, Menlo, monospace'; g.textBaseline = 'top';
        for (let i = 0; i < cols; i++) {
          const prev = heads[i]; heads[i] += speed[i] * dt;
          if (Math.floor(prev / size) !== Math.floor(heads[i] / size)) {
            const y = Math.floor(heads[i] / size) * size;
            g.fillStyle = rgba(acc, 0.85);
            g.fillText(glyphs[(Math.random() * glyphs.length) | 0], i * size, y - size);
            g.fillStyle = 'rgba(255,255,255,0.9)';
            g.fillText(glyphs[(Math.random() * glyphs.length) | 0], i * size, y);
          }
          if (heads[i] > H + rnd(0, H)) { heads[i] = rnd(-H * 0.5, 0); speed[i] = rnd(90, 260); }
        }
      };
    },

    bokeh(g, W, H, acc) {
      const cols = [acc, [255, 140, 200], [140, 150, 255], [255, 210, 130]];
      const dots = Array.from({ length: 26 }, (_, i) => ({ x: Math.random() * W, y: Math.random() * H, r: rnd(0.04, 0.13) * Math.max(W, H), v: rnd(4, 14), c: cols[i % cols.length], p: rnd(0, 6.28) }));
      const bg = g.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, '#150c2a'); bg.addColorStop(1, '#070a1c');
      return (t, dt) => {
        g.globalCompositeOperation = 'source-over'; g.fillStyle = bg; g.fillRect(0, 0, W, H);
        g.globalCompositeOperation = 'lighter';
        for (const d of dots) {
          d.y -= d.v * dt * (H / 600); if (d.y < -d.r) { d.y = H + d.r; d.x = Math.random() * W; }
          const x = d.x + Math.sin(t * 0.3 + d.p) * W * 0.02;
          const gr = g.createRadialGradient(x, d.y, 0, x, d.y, d.r);
          gr.addColorStop(0, rgba(d.c, 0.26)); gr.addColorStop(0.7, rgba(d.c, 0.12)); gr.addColorStop(1, rgba(d.c, 0));
          g.fillStyle = gr; g.beginPath(); g.arc(x, d.y, d.r, 0, 6.283); g.fill();
        }
        g.globalCompositeOperation = 'source-over';
      };
    },

    flow(g, W, H) {
      return (t) => {
        const a = t * 0.08; const h = (t * 6) % 360;
        const gr = g.createLinearGradient(W / 2 + Math.cos(a) * W, H / 2 + Math.sin(a) * H, W / 2 - Math.cos(a) * W, H / 2 - Math.sin(a) * H);
        gr.addColorStop(0, `hsl(${h},65%,38%)`); gr.addColorStop(0.5, `hsl(${(h + 60) % 360},60%,28%)`); gr.addColorStop(1, `hsl(${(h + 140) % 360},65%,34%)`);
        g.fillStyle = gr; g.fillRect(0, 0, W, H);
      };
    },

    retro(g, W, H) {
      const hz = H * 0.56;
      const sky = g.createLinearGradient(0, 0, 0, hz);
      sky.addColorStop(0, '#12062e'); sky.addColorStop(0.6, '#4a1263'); sky.addColorStop(1, '#ff4f9a');
      return (t) => {
        g.fillStyle = sky; g.fillRect(0, 0, W, hz);
        const r = Math.min(W, H) * 0.2; const cx = W / 2; const cy = hz - r * 0.35;
        const sun = g.createLinearGradient(0, cy - r, 0, cy + r);
        sun.addColorStop(0, '#ffe45c'); sun.addColorStop(1, '#ff3d81');
        g.save(); g.beginPath(); g.rect(0, 0, W, hz); g.clip();
        g.fillStyle = sun; g.beginPath(); g.arc(cx, cy, r, 0, 6.283); g.fill();
        g.fillStyle = '#4a1263';
        for (let i = 0; i < 6; i++) { const y = cy + r * (0.1 + i * 0.16); g.fillRect(cx - r, y, r * 2, r * (0.02 + i * 0.012)); }
        g.restore();
        g.fillStyle = '#0b0420'; g.fillRect(0, hz, W, H - hz);
        g.strokeStyle = 'rgba(77,225,255,0.75)'; g.lineWidth = Math.max(1, W / 900);
        const n = 14; const f = (t * 0.35) % 1;
        for (let i = 0; i < n; i++) { const k = (i + f) / n; const y = hz + (H - hz) * k * k; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
        for (let i = -16; i <= 16; i++) { g.beginPath(); g.moveTo(cx + i * W * 0.012, hz); g.lineTo(cx + i * W * 0.16, H); g.stroke(); }
      };
    }
  };

  const LIST = [
    { id: 'aurora', name: 'Aurora', desc: 'Slow drifting colour', scale: 0.2 },
    { id: 'starfield', name: 'Starfield', desc: 'Twinkling stars, shooting stars', scale: 1 },
    { id: 'waves', name: 'Waves', desc: 'Layered rolling waves', scale: 1 },
    { id: 'particles', name: 'Constellation', desc: 'Linked drifting points', scale: 1 },
    { id: 'rain', name: 'Digital Rain', desc: 'Falling glyph columns', scale: 1 },
    { id: 'bokeh', name: 'Bokeh', desc: 'Soft floating lights', scale: 0.3 },
    { id: 'flow', name: 'Flow', desc: 'Shifting gradient, lightest on battery', scale: 0.1 },
    { id: 'retro', name: 'Retro Grid', desc: 'Sunset and moving grid', scale: 1 }
  ];

  // Starts an animation on `canvas`. Returns a stop() function.
  function start(canvas, id, opts) {
    const meta = LIST.find((x) => x.id === id);
    if (!meta || !MAKERS[id]) return () => {};
    const cssW = opts.width; const cssH = opts.height;
    const scale = opts.small ? 1 : meta.scale * Math.min(1, 1920 / cssW);
    const W = Math.max(40, Math.round(cssW * scale)); const H = Math.max(30, Math.round(cssH * scale));
    canvas.width = W; canvas.height = H;
    const g = canvas.getContext('2d');
    const draw = MAKERS[id](g, W, H, rgb(opts.accent));
    const speed = Math.min(3, Math.max(0.2, Number(opts.speed) || 1));
    const still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0; let last = 0; let t = 0; let stopped = false;
    function frame(now) {
      if (stopped) return;
      raf = requestAnimationFrame(frame);
      if (now - last < 32) return; // ~30 fps cap
      const dt = Math.min(0.1, last ? (now - last) / 1000 : 0.033) * speed;
      last = now; t += dt;
      draw(t, dt);
    }
    if (still) { for (let i = 0; i < 40; i++) draw(i * 0.05, 0.05); } else raf = requestAnimationFrame(frame);
    return () => { stopped = true; cancelAnimationFrame(raf); };
  }

  window.GlintWallpapers = { LIST, start };
})();
