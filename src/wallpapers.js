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

  Object.assign(MAKERS, {
    snow(g, W, H) {
      const n = Math.max(70, Math.round((W * H) / 9000));
      const fl = Array.from({ length: n }, () => ({ x: Math.random() * W, y: Math.random() * H, r: rnd(0.8, 3.2), p: rnd(0, 6.28) }));
      const bg = g.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#0a1424'); bg.addColorStop(1, '#22344f');
      return (t, dt) => {
        g.fillStyle = bg; g.fillRect(0, 0, W, H);
        for (const f of fl) {
          f.y += (18 + f.r * 16) * dt; f.x += Math.sin(t * 0.7 + f.p) * 12 * dt + 6 * dt;
          if (f.y > H + 4) { f.y = -4; f.x = Math.random() * W; } if (f.x > W + 4) f.x = -4;
          g.fillStyle = `rgba(255,255,255,${(0.25 + f.r / 4.5).toFixed(2)})`;
          g.beginPath(); g.arc(f.x, f.y, f.r, 0, 6.283); g.fill();
        }
      };
    },

    fireflies(g, W, H, acc) {
      const cols = [[214, 255, 122], acc, [255, 226, 130]];
      const fs = Array.from({ length: 46 }, (_, i) => ({ x: Math.random() * W, y: Math.random() * H, a: rnd(0, 6.28), p: rnd(0, 6.28), s: rnd(0.6, 1.4), c: cols[i % 3] }));
      const bg = g.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#03100d'); bg.addColorStop(1, '#0b1d22');
      const R = Math.max(W, H) * 0.035;
      return (t, dt) => {
        g.globalCompositeOperation = 'source-over'; g.fillStyle = bg; g.fillRect(0, 0, W, H);
        g.globalCompositeOperation = 'lighter';
        for (const f of fs) {
          f.a += rnd(-1.6, 1.6) * dt; f.x += Math.cos(f.a) * 16 * f.s * dt * (W / 900); f.y += Math.sin(f.a) * 12 * f.s * dt * (W / 900);
          if (f.x < 0) f.x += W; if (f.x > W) f.x -= W; if (f.y < 0) f.y += H; if (f.y > H) f.y -= H;
          const a = 0.15 + 0.85 * Math.pow(Math.abs(Math.sin(t * 0.9 * f.s + f.p)), 3);
          const gr = g.createRadialGradient(f.x, f.y, 0, f.x, f.y, R);
          gr.addColorStop(0, rgba(f.c, 0.9 * a)); gr.addColorStop(0.15, rgba(f.c, 0.35 * a)); gr.addColorStop(1, rgba(f.c, 0));
          g.fillStyle = gr; g.beginPath(); g.arc(f.x, f.y, R, 0, 6.283); g.fill();
        }
        g.globalCompositeOperation = 'source-over';
      };
    },

    warp(g, W, H, acc) {
      const n = Math.max(120, Math.round((W * H) / 5200));
      const st = Array.from({ length: n }, () => ({ a: rnd(0, 6.283), d: Math.random(), s: rnd(0.25, 1) }));
      const cx = W / 2; const cy = H / 2; const R = Math.hypot(cx, cy);
      g.fillStyle = '#03040a'; g.fillRect(0, 0, W, H);
      return (t, dt) => {
        g.fillStyle = 'rgba(3,4,10,0.4)'; g.fillRect(0, 0, W, H);
        g.lineCap = 'round';
        for (const s of st) {
          const d0 = s.d; s.d += (0.08 + s.d * 0.9) * s.s * dt;
          if (s.d > 1.05) { s.d = rnd(0.01, 0.12); s.a = rnd(0, 6.283); continue; }
          const c = Math.cos(s.a); const si = Math.sin(s.a);
          g.strokeStyle = s.s > 0.8 ? rgba(acc, Math.min(1, s.d * 1.6)) : `rgba(255,255,255,${Math.min(1, s.d * 1.4).toFixed(2)})`;
          g.lineWidth = 0.6 + s.d * 2.2;
          g.beginPath(); g.moveTo(cx + c * d0 * R, cy + si * d0 * R); g.lineTo(cx + c * s.d * R, cy + si * s.d * R); g.stroke();
        }
      };
    },

    lava(g, W, H, acc) {
      const cols = [acc, [255, 96, 120], [255, 170, 70], acc, [150, 90, 255], [255, 96, 120], acc];
      const bl = cols.map((c, i) => ({ c, x: (i + 0.5) / cols.length, p: i * 1.9, r: rnd(0.16, 0.26), v: rnd(0.05, 0.11) }));
      return (t) => {
        g.globalCompositeOperation = 'source-over'; g.fillStyle = '#12060f'; g.fillRect(0, 0, W, H);
        g.globalCompositeOperation = 'lighter';
        for (const b of bl) {
          const x = W * (b.x + 0.08 * Math.sin(t * 0.13 + b.p)); const y = H * (0.5 + 0.48 * Math.sin(t * b.v + b.p));
          const r = Math.min(W, H) * b.r * (1 + 0.15 * Math.sin(t * 0.4 + b.p));
          const gr = g.createRadialGradient(x, y, 0, x, y, r);
          gr.addColorStop(0, rgba(b.c, 0.85)); gr.addColorStop(0.55, rgba(b.c, 0.7)); gr.addColorStop(1, rgba(b.c, 0));
          g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill();
        }
        g.globalCompositeOperation = 'source-over';
      };
    },

    sunset(g, W, H) {
      const hz = H * 0.6;
      const sky = g.createLinearGradient(0, 0, 0, hz);
      sky.addColorStop(0, '#1a1036'); sky.addColorStop(0.55, '#b5446e'); sky.addColorStop(0.85, '#ff8a55'); sky.addColorStop(1, '#ffd58a');
      const sea = g.createLinearGradient(0, hz, 0, H);
      sea.addColorStop(0, '#3a2350'); sea.addColorStop(1, '#0b0a1e');
      return (t) => {
        g.fillStyle = sky; g.fillRect(0, 0, W, hz);
        const r = Math.min(W, H) * 0.11; const cx = W * 0.5; const cy = hz - r * 0.25;
        const glow = g.createRadialGradient(cx, cy, r * 0.6, cx, cy, r * 3.2);
        glow.addColorStop(0, 'rgba(255,225,160,0.55)'); glow.addColorStop(1, 'rgba(255,225,160,0)');
        g.fillStyle = glow; g.fillRect(0, 0, W, hz);
        g.save(); g.beginPath(); g.rect(0, 0, W, hz); g.clip();
        g.fillStyle = '#fff1c4'; g.beginPath(); g.arc(cx, cy, r, 0, 6.283); g.fill(); g.restore();
        g.fillStyle = sea; g.fillRect(0, hz, W, H - hz);
        const rows = 42;
        for (let i = 0; i < rows; i++) {
          const k = i / rows; const y = hz + (H - hz) * k * k; const h = Math.max(1, (H - hz) * (2 * k + 0.3) / rows * 0.55);
          const w = r * (1.2 + k * 5) * (0.75 + 0.25 * Math.sin(t * 1.6 + i * 1.3));
          const x = cx + Math.sin(t * 0.9 + i * 0.7) * r * 0.35 * (0.3 + k);
          g.fillStyle = `rgba(255,${200 - k * 60 | 0},${130 - k * 40 | 0},${(0.55 * (1 - k * 0.6)).toFixed(2)})`;
          g.fillRect(x - w / 2, y, w, h);
        }
      };
    },

    peaks(g, W, H, acc) {
      const sky = g.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#060a1c'); sky.addColorStop(0.7, '#1c2a52'); sky.addColorStop(1, '#3b4b7a');
      const stars = Array.from({ length: Math.max(60, Math.round(W * H / 11000)) }, () => ({ x: Math.random() * W, y: Math.random() * H * 0.6, p: rnd(0, 6.28), r: rnd(0.5, 1.4) }));
      const ridge = (seed, rough) => { const a = []; let y = 0.5; for (let i = 0; i <= 64; i++) { y += (Math.sin(i * seed) * 0.5 + Math.sin(i * seed * 2.7 + 1) * 0.5) * rough; y = Math.max(0.1, Math.min(0.9, y)); a.push(y); } a[64] = a[0]; return a; };
      const layers = [
        { pts: ridge(1.37, 0.16), base: 0.52, amp: 0.26, v: 4, col: '#27345f' },
        { pts: ridge(2.11, 0.13), base: 0.64, amp: 0.22, v: 9, col: '#182445' },
        { pts: ridge(0.83, 0.11), base: 0.78, amp: 0.18, v: 18, col: '#0b1228' }
      ];
      return (t) => {
        g.fillStyle = sky; g.fillRect(0, 0, W, H);
        for (const s of stars) { g.fillStyle = `rgba(255,255,255,${(0.3 + 0.7 * Math.abs(Math.sin(t * 0.8 + s.p))).toFixed(2)})`; g.beginPath(); g.arc(s.x, s.y, s.r, 0, 6.283); g.fill(); }
        const mr = Math.min(W, H) * 0.06; const mx = W * 0.76; const my = H * 0.22;
        const halo = g.createRadialGradient(mx, my, mr * 0.5, mx, my, mr * 4);
        halo.addColorStop(0, rgba(acc, 0.3)); halo.addColorStop(1, rgba(acc, 0));
        g.fillStyle = halo; g.fillRect(mx - mr * 4, my - mr * 4, mr * 8, mr * 8);
        g.fillStyle = '#f3f1e4'; g.beginPath(); g.arc(mx, my, mr, 0, 6.283); g.fill();
        for (const L of layers) {
          const seg = (W * 1.6) / 64; const off = (t * L.v) % (W * 1.6);
          g.fillStyle = L.col; g.beginPath(); g.moveTo(0, H);
          for (let x = -seg; x <= W + seg; x += seg / 2) {
            const u = ((x + off) / seg) % 64; const i = Math.floor((u + 64) % 64); const f = ((u + 64) % 64) - i;
            const a = L.pts[i]; const b = L.pts[(i + 1) % 64];
            g.lineTo(x, H * (L.base - L.amp * (a + (b - a) * f - 0.5)));
          }
          g.lineTo(W, H); g.closePath(); g.fill();
        }
        const mist = g.createLinearGradient(0, H * 0.72, 0, H);
        mist.addColorStop(0, 'rgba(160,180,230,0)'); mist.addColorStop(1, `rgba(160,180,230,${(0.14 + 0.05 * Math.sin(t * 0.3)).toFixed(3)})`);
        g.fillStyle = mist; g.fillRect(0, H * 0.72, W, H * 0.28);
      };
    },

    city(g, W, H, acc, k) {
      const off = document.createElement('canvas'); off.width = Math.round(W * k); off.height = Math.round(H * k);
      const o = off.getContext('2d'); o.setTransform(k, 0, 0, k, 0, 0);
      const sky = o.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#070818'); sky.addColorStop(0.75, '#231a44'); sky.addColorStop(1, '#5b2f5e');
      o.fillStyle = sky; o.fillRect(0, 0, W, H);
      for (let i = 0; i < W * H / 14000; i++) { o.fillStyle = `rgba(255,255,255,${rnd(0.2, 0.8).toFixed(2)})`; o.fillRect(Math.random() * W, Math.random() * H * 0.5, 1.2, 1.2); }
      const wins = []; const u = Math.max(3, W / 320);
      for (const [shade, hMin, hMax] of [['#141330', 0.25, 0.62], ['#0a0a1c', 0.12, 0.42]]) {
        let x = -rnd(0, 20);
        while (x < W) {
          const bw = rnd(8, 20) * u; const bh = H * rnd(hMin, hMax); const y = H - bh;
          o.fillStyle = shade; o.fillRect(x, y, bw, bh);
          for (let wy = y + u * 2; wy < H - u * 2; wy += u * 2.4) for (let wx = x + u * 1.2; wx < x + bw - u * 1.6; wx += u * 2.2) wins.push({ x: wx, y: wy, on: Math.random() < 0.42, shade, hue: Math.random() < 0.18 });
          x += bw + rnd(0, 3) * u;
        }
      }
      const paint = (w) => { o.fillStyle = w.on ? (w.hue ? rgba(acc, 0.9) : 'rgba(255,214,130,0.9)') : w.shade; o.fillRect(w.x, w.y, u * 1.1, u * 1.3); };
      wins.forEach(paint);
      let acc2 = 0;
      return (t, dt) => {
        acc2 += dt;
        if (acc2 > 0.25) { acc2 = 0; for (let i = 0; i < 3; i++) { const w = wins[(Math.random() * wins.length) | 0]; if (w) { w.on = !w.on; paint(w); } } }
        g.drawImage(off, 0, 0, W, H);
        g.fillStyle = `rgba(255,70,70,${(0.5 + 0.5 * Math.sin(t * 3)).toFixed(2)})`;
        g.beginPath(); g.arc(W * 0.31, H * 0.36, u * 0.7, 0, 6.283); g.fill();
      };
    },

    petals(g, W, H) {
      const n = Math.max(36, Math.round((W * H) / 26000));
      const cols = ['255,183,213', '255,214,232', '250,160,196'];
      const ps = Array.from({ length: n }, (_, i) => ({ x: Math.random() * W, y: Math.random() * H, s: rnd(5, 12) * Math.max(1, W / 1400), a: rnd(0, 6.28), w: rnd(0.6, 2), p: rnd(0, 6.28), c: cols[i % 3] }));
      const bg = g.createLinearGradient(0, 0, W * 0.4, H);
      bg.addColorStop(0, '#2a1838'); bg.addColorStop(1, '#7a3f63');
      return (t, dt) => {
        g.fillStyle = bg; g.fillRect(0, 0, W, H);
        for (const p of ps) {
          p.y += (26 + p.s * 2.2) * dt; p.x += (14 + Math.sin(t * 0.8 + p.p) * 26) * dt; p.a += p.w * dt;
          if (p.y > H + 20) { p.y = -20; p.x = Math.random() * W; } if (p.x > W + 20) p.x = -20;
          g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.scale(1, 0.45 + 0.4 * Math.abs(Math.sin(t * 1.3 + p.p)));
          g.fillStyle = `rgba(${p.c},0.85)`;
          g.beginPath(); g.moveTo(0, -p.s); g.quadraticCurveTo(p.s * 0.9, -p.s * 0.2, 0, p.s); g.quadraticCurveTo(-p.s * 0.9, -p.s * 0.2, 0, -p.s); g.fill();
          g.restore();
        }
      };
    }
  });

  const LIST = [
    { id: 'aurora', name: 'Aurora', desc: 'Slow drifting colour', scale: 0.2 },
    { id: 'starfield', name: 'Starfield', desc: 'Twinkling stars, shooting stars', scale: 1 },
    { id: 'waves', name: 'Waves', desc: 'Layered rolling waves', scale: 1 },
    { id: 'particles', name: 'Constellation', desc: 'Linked drifting points', scale: 1 },
    { id: 'rain', name: 'Digital Rain', desc: 'Falling glyph columns', scale: 1 },
    { id: 'bokeh', name: 'Bokeh', desc: 'Soft floating lights', scale: 0.3 },
    { id: 'flow', name: 'Flow', desc: 'Shifting gradient, lightest on battery', scale: 0.1 },
    { id: 'retro', name: 'Retro Grid', desc: 'Sunset and moving grid', scale: 1 },
    { id: 'peaks', name: 'Moonlit Peaks', desc: 'Drifting mountain ridges at night', scale: 1 },
    { id: 'sunset', name: 'Ocean Sunset', desc: 'Sun melting into shimmering water', scale: 1 },
    { id: 'city', name: 'City Lights', desc: 'Night skyline with flickering windows', scale: 1 },
    { id: 'snow', name: 'Snowfall', desc: 'Quiet drifting snow', scale: 1 },
    { id: 'petals', name: 'Sakura Petals', desc: 'Petals tumbling on the wind', scale: 1 },
    { id: 'fireflies', name: 'Fireflies', desc: 'Glowing lights in the dark', scale: 0.5 },
    { id: 'warp', name: 'Warp Speed', desc: 'Stars streaking past', scale: 1 },
    { id: 'lava', name: 'Lava Lamp', desc: 'Slow molten blobs', scale: 0.12 }
  ];

  // Starts an animation on `canvas`. Returns a stop() function.
  function start(canvas, id, opts) {
    const meta = LIST.find((x) => x.id === id);
    if (!meta || !MAKERS[id]) return () => {};
    const cssW = opts.width; const cssH = opts.height;
    const g = canvas.getContext('2d');
    let W; let H; let k = 1;
    if (opts.small) { W = cssW; H = cssH; canvas.width = W; canvas.height = H; }
    else if (meta.scale >= 1) {
      // Crisp scenes draw at the screen's real pixel density (up to 4K wide), in screen-point coordinates.
      k = Math.min(2, window.devicePixelRatio || 1, 3840 / cssW);
      W = cssW; H = cssH; canvas.width = Math.round(W * k); canvas.height = Math.round(H * k);
      g.setTransform(k, 0, 0, k, 0, 0);
    } else {
      // Soft scenes are drawn small and smoothed by upscaling, which keeps them cheap.
      const sc = meta.scale * Math.min(1, 1920 / cssW);
      W = Math.max(40, Math.round(cssW * sc)); H = Math.max(30, Math.round(cssH * sc));
      canvas.width = W; canvas.height = H;
    }
    const draw = MAKERS[id](g, W, H, rgb(opts.accent), k);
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
