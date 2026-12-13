// Desktop overlay: draws the wallpaper and widgets; in edit mode lets you drag, resize and remove them.
(async function () {
  const GW = window.GlintWidgets;
  const WP = window.GlintWallpapers;
  const RT = window.GlintRuntime;
  const params = new URLSearchParams(location.search);
  const num = (k) => Number(params.get(k)) || 0;
  const EDIT = params.get('edit') === '1';
  const root = document.getElementById('root');
  document.body.classList.toggle('edit', EDIT);
  document.body.classList.toggle('test', params.get('test') === '1');

  // Geometry from the main process: where the usable desktop (root) and the full screen (wallpaper) sit in this window.
  const place4 = (el, x, y, w, h) => Object.assign(el.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
  const wpCanvas = document.getElementById('wp');
  let wpGl = document.getElementById('wpgl');
  let wpVideo = document.getElementById('wpv');
  const wpDim = document.getElementById('wpdim');
  const wpYt = document.getElementById('wpyt');
  const wpRect = [0, 0, window.innerWidth, window.innerHeight];
  function applyGeo(g) {
    place4(root, g.rx || 0, g.ry || 0, g.rw || window.innerWidth, g.rh || window.innerHeight);
    const sized = wpRect[2] !== g.ww || wpRect[3] !== g.wh;
    wpRect[0] = g.wx || 0; wpRect[1] = g.wy || 0; wpRect[2] = g.ww || window.innerWidth; wpRect[3] = g.wh || window.innerHeight;
    for (const el of [wpCanvas, wpGl, ...document.querySelectorAll('.wpv'), wpDim, document.getElementById('wpclip')]) place4(el, ...wpRect);
    // YouTube player: sized to cover the screen at 16:9, with extra height so the player's title bar and logo fall off-screen.
    const W = wpRect[2]; const H = wpRect[3]; const PAD = 140;
    const cw = Math.max(W, H * 16 / 9); const ch = cw * 9 / 16;
    place4(wpYt, (W - cw) / 2, (H - ch) / 2 - PAD, cw, ch + PAD * 2);
    return sized;
  }
  applyGeo({ rx: num('rx'), ry: num('ry'), rw: num('rw'), rh: num('rh'), wx: num('wx'), wy: num('wy'), ww: num('ww'), wh: num('wh') });
  wpVideo.addEventListener('loadeddata', () => wpVideo.classList.add('ready'));

  // Swap video wallpapers with a crossfade: the new one loads on top and fades in, then the old one goes.
  function swapVideo(src) {
    const old = wpVideo;
    if (!old.getAttribute('src')) { old.classList.remove('ready'); old.src = src; return old; }
    const v = document.createElement('video');
    v.className = 'wpv'; v.muted = true; v.loop = true; v.autoplay = true; v.playsInline = true;
    place4(v, ...wpRect);
    old.after(v);
    v.addEventListener('loadeddata', () => {
      v.classList.add('ready');
      setTimeout(() => { if (old !== wpVideo) { old.removeAttribute('src'); old.load(); old.remove(); } }, 1300);
    }, { once: true });
    v.src = src;
    wpVideo = v;
    return v;
  }

  let cfg = await window.glint.invoke('config:get');
  let skins = await window.glint.invoke('skins:list');
  const library = await window.glint.invoke('library:list');
  const nodes = new Map(); // id -> { el, inner, key }
  let selected = null;

  const keyOf = (w) => w.type + '|' + JSON.stringify(w.opts || {});
  const commit = () => window.glint.invoke('config:set', cfg);

  /* ----- wallpaper ----- */
  let stopWp = null; let wpKey = ''; let paused = false;
  // Battery saver / locked screen: freeze the wallpaper on its current frame.
  function setPaused(p) {
    if (p === paused) return;
    paused = p;
    document.body.classList.toggle('wp-paused', p);
    if (p) wpVideo.pause(); else if (wpVideo.getAttribute('src')) wpVideo.play().catch(() => {});
    if (stopWp && p) { stopWp(); stopWp = null; wpKey = 'paused'; } else if (!p && wpKey === 'paused') { wpKey = ''; renderWallpaper(); }
  }
  function renderWallpaper() {
    const wp = cfg.wallpaper || { type: 'none' };
    const key = [wp.type, wp.video, wp.youtube, wp.speed, cfg.theme.accent].join('|');
    wpDim.style.opacity = wp.dim || 0;
    if (key === wpKey) return;
    wpKey = key;
    if (stopWp) { stopWp(); stopWp = null; }
    const lib = String(wp.type).startsWith('lib:') ? library.find((x) => 'lib:' + x.id === wp.type) : null;
    const videoSrc = lib ? lib.url : (wp.type === 'video' ? wp.video : '');
    const isVideo = !!videoSrc;
    const isYt = wp.type === 'youtube' && /^[A-Za-z0-9_-]{11}$/.test(wp.youtube || '');
    const glId = String(wp.type).startsWith('gl:') ? wp.type.slice(3) : '';
    const isGl = !!glId && window.GlintShaders.LIST.some((x) => x.id === glId);
    const isCanvas = !isVideo && !isYt && !isGl && wp.type !== 'none' && WP.LIST.some((x) => x.id === wp.type);
    document.body.classList.toggle('wp-gl', isGl);
    document.body.classList.toggle('wp-yt', isYt);
    const ytSrc = isYt ? 'https://www.youtube-nocookie.com/embed/' + wp.youtube + '?autoplay=1&mute=1&loop=1&playlist=' + wp.youtube +
      '&controls=0&playsinline=1&rel=0&iv_load_policy=3&disablekb=1&fs=0&enablejsapi=1' : 'about:blank';
    if (wpYt.dataset.src !== ytSrc) { wpYt.dataset.src = ytSrc; wpYt.src = ytSrc; }
    document.body.classList.toggle('wp-video', !!isVideo);
    document.body.classList.toggle('wp-canvas', !!isCanvas);
    if (isVideo) {
      if (wpVideo.src !== videoSrc) swapVideo(videoSrc);
      wpVideo.playbackRate = Math.min(2, Math.max(0.25, wp.speed || 1));
      if (!paused) wpVideo.play().catch(() => {});
    } else {
      for (const v of [...document.querySelectorAll('.wpv')]) { if (v !== wpVideo) v.remove(); }
      wpVideo.removeAttribute('src'); wpVideo.load(); wpVideo.classList.remove('ready');
    }
    if (isCanvas) stopWp = WP.start(wpCanvas, wp.type, { width: wpRect[2], height: wpRect[3], accent: cfg.theme.accent, speed: wp.speed });
    if (isGl && !paused) {
      // A fresh canvas each time: a WebGL context cannot be reused after it is released.
      const c = document.createElement('canvas'); c.id = 'wpgl'; wpGl.replaceWith(c); wpGl = c; place4(c, ...wpRect);
      stopWp = window.GlintShaders.start(c, glId, { width: wpRect[2], height: wpRect[3], accent: cfg.theme.accent, speed: wp.speed });
      if (stopWp.failed) { c.style.background = 'url("' + window.GlintShaders.still(glId) + '") center / cover no-repeat'; }
    }
  }

  // YouTube pauses or shows its play button whenever it thinks nobody is watching; keep telling it to play, muted.
  setInterval(() => {
    if (!document.body.classList.contains('wp-yt') || !wpYt.contentWindow) return;
    for (const func of ['mute', 'playVideo']) {
      wpYt.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args: [] }), 'https://www.youtube-nocookie.com');
    }
  }, 1500);

  /* ----- widgets ----- */
  function place(n, w) {
    n.el.style.transform = `translate(${w.x}px, ${w.y}px)`;
    n.inner.style.zoom = w.scale;
    n.inner.style.opacity = w.opacity;
    n.el.classList.toggle('below', w.y < 70);
    const pct = n.el.querySelector('.tools span');
    if (pct) pct.textContent = Math.round(w.scale * 100) + '%';
  }

  function build(w) {
    const el = document.createElement('div');
    el.className = 'w';
    el.dataset.id = w.id;
    const inner = document.createElement('div');
    inner.className = 'w-inner';
    GW.mount(inner, w, skins);
    el.appendChild(inner);
    if (EDIT) {
      const grab = document.createElement('div');
      grab.className = 'grab';
      const tools = document.createElement('div');
      tools.className = 'tools';
      tools.innerHTML = '<button data-a="smaller" aria-label="Smaller">−</button><span></span>' +
        '<button data-a="bigger" aria-label="Bigger">+</button><button data-a="dup" aria-label="Duplicate widget" title="Duplicate (⌘D)">⧉</button>' +
        '<button data-a="front" aria-label="Bring to front" title="Bring to front">⤒</button><button class="del" data-a="remove" aria-label="Remove widget">✕</button>';
      el.append(grab, tools);
    }
    root.appendChild(el);
    return { el, inner, key: keyOf(w) };
  }

  function render() {
    GW.applyTheme(document.documentElement, cfg.theme);
    document.body.classList.toggle('hide-widgets', !!cfg.hidden && !EDIT);
    renderWallpaper();
    const seen = new Set();
    for (const w of cfg.widgets) {
      const def = GW.defFor(w.type, skins);
      if (def) w.opts = Object.assign({}, def.defaults, w.opts);
      seen.add(w.id);
      let n = nodes.get(w.id);
      if (n && n.key !== keyOf(w)) { n.el.remove(); n = null; }
      if (!n) { n = build(w); nodes.set(w.id, n); }
      place(n, w);
      n.el.classList.toggle('sel', selected === w.id);
      GW.update(n.inner, w, RT.ctx, skins);
    }
    for (const [id, n] of nodes) if (!seen.has(id)) { n.el.remove(); nodes.delete(id); }
  }

  window.glint.on('config', async (next) => {
    const missing = next.widgets.some((w) => w.type.startsWith('skin:') && !GW.defFor(w.type, skins));
    if (missing) skins = await window.glint.invoke('skins:list');
    cfg = next;
    render();
  });

  window.glint.on('geometry', (g) => { if (applyGeo(g)) { wpKey = ''; renderWallpaper(); } });

  render();
  RT.start(
    () => cfg.widgets.filter((w) => w.type === 'weather' || w.type === 'sun').map((w) => (w.opts && w.opts.city) || ''),
    (ctx) => {
      setPaused(!!(ctx.stats && ctx.stats.paused));
      if (document.body.classList.contains('hide-widgets')) return;
      for (const w of cfg.widgets) { const n = nodes.get(w.id); if (n) GW.update(n.inner, w, ctx, skins); }
    }
  );

  if (!EDIT) return;

  /* ----- edit mode ----- */
  const history = [];
  const snap = () => { history.push(JSON.stringify(cfg.widgets)); if (history.length > 50) history.shift(); };
  function undo() {
    const prev = history.pop(); if (!prev) return;
    cfg.widgets = JSON.parse(prev); selected = null; render(); commit();
  }
  function duplicate(w) {
    snap();
    const copy = JSON.parse(JSON.stringify(w));
    copy.id = 'w' + Date.now().toString(36) + Math.floor(Math.random() * 1e3);
    copy.x = w.x + 32; copy.y = w.y + 32;
    cfg.widgets.push(copy); selected = copy.id; render(); commit();
  }
  const SNAP = 8;      // loose grid
  const NEAR = 7;      // px within which a guide grabs the widget
  let drag = null;
  let guides = [];

  function clearGuides() { for (const g of guides) g.remove(); guides = []; }
  function addGuide(dir, pos) {
    const g = document.createElement('div');
    g.className = 'guide ' + dir;
    g.style[dir === 'v' ? 'left' : 'top'] = pos + 'px';
    root.appendChild(g); guides.push(g);
  }

  function select(id) {
    selected = id;
    for (const [wid, n] of nodes) n.el.classList.toggle('sel', wid === id);
  }

  // Alignment targets for one axis: centre of the desktop, other widgets' edges/centres, and their mirror images.
  function targets(axis, size, others) {
    const out = [size / 2];
    for (const o of others) {
      const a = axis === 'x' ? o.left : o.top; const b = axis === 'x' ? o.right : o.bottom;
      out.push(a, (a + b) / 2, b, size - a, size - b, size - (a + b) / 2);
    }
    return out;
  }

  function snapAxis(pos, len, list) {
    let best = null;
    for (const off of [0, len / 2, len]) {
      for (const v of list) {
        const d = v - (pos + off);
        if (Math.abs(d) <= NEAR && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, line: v };
      }
    }
    return best;
  }

  root.addEventListener('mousedown', (e) => {
    const el = e.target.closest('.w');
    if (!el) { select(null); return; }
    if (e.target.closest('.tools')) return;
    const w = cfg.widgets.find((x) => x.id === el.dataset.id);
    if (!w) return;
    select(w.id);
    const rr = root.getBoundingClientRect();
    const mine = nodes.get(w.id).inner.getBoundingClientRect();
    const others = [];
    for (const [id, n] of nodes) {
      if (id === w.id) continue;
      const r = n.inner.getBoundingClientRect();
      others.push({ left: r.left - rr.left, right: r.right - rr.left, top: r.top - rr.top, bottom: r.bottom - rr.top });
    }
    snap();
    drag = {
      w, el, dx: e.clientX - w.x, dy: e.clientY - w.y, moved: false, bw: mine.width, bh: mine.height,
      tx: targets('x', rr.width, others), ty: targets('y', rr.height, others), W: rr.width, H: rr.height
    };
    el.classList.add('drag');
    e.preventDefault();
  });

  document.addEventListener('mousemove', (e) => {
    if (!drag) return;
    let x = Math.round((e.clientX - drag.dx) / SNAP) * SNAP;
    let y = Math.round((e.clientY - drag.dy) / SNAP) * SNAP;
    clearGuides();
    if (!e.altKey) { // hold Option to move freely
      const sx = snapAxis(x, drag.bw, drag.tx);
      const sy = snapAxis(y, drag.bh, drag.ty);
      if (sx) { x = Math.round(x + sx.d); addGuide('v', sx.line); }
      if (sy) { y = Math.round(y + sy.d); addGuide('h', sy.line); }
    }
    x = Math.max(0, Math.min(drag.W - Math.min(drag.bw, 80), x));
    y = Math.max(0, Math.min(drag.H - Math.min(drag.bh, 60), y));
    if (x !== drag.w.x || y !== drag.w.y) drag.moved = true;
    drag.w.x = x; drag.w.y = y;
    place(nodes.get(drag.w.id), drag.w);
  });

  document.addEventListener('mouseup', () => {
    if (!drag) return;
    drag.el.classList.remove('drag');
    clearGuides();
    if (drag.moved) commit(); else history.pop();
    drag = null;
  });

  root.addEventListener('click', (e) => {
    const b = e.target.closest('.tools button');
    if (!b) return;
    const id = b.closest('.w').dataset.id;
    const w = cfg.widgets.find((x) => x.id === id);
    if (!w) return;
    if (b.dataset.a === 'dup') { duplicate(w); return; }
    snap();
    if (b.dataset.a === 'front') { cfg.widgets = cfg.widgets.filter((x) => x.id !== id).concat(w); for (const n of nodes.values()) n.el.remove(); nodes.clear(); }
    if (b.dataset.a === 'remove') { cfg.widgets = cfg.widgets.filter((x) => x.id !== id); selected = null; }
    if (b.dataset.a === 'bigger') w.scale = Math.min(3, +(w.scale + 0.1).toFixed(2));
    if (b.dataset.a === 'smaller') w.scale = Math.max(0.4, +(w.scale - 0.1).toFixed(2));
    render();
    commit();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { window.glint.invoke('edit:set', false); return; }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { undo(); e.preventDefault(); return; }
    const w = cfg.widgets.find((x) => x.id === selected);
    if (!w) return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd') { duplicate(w); e.preventDefault(); return; }
    const step = e.shiftKey ? 40 : SNAP;
    const move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (move) { snap(); w.x = Math.max(0, w.x + move[0]); w.y = Math.max(0, w.y + move[1]); render(); commit(); e.preventDefault(); }
    if (e.key === 'Backspace' || e.key === 'Delete') { snap(); cfg.widgets = cfg.widgets.filter((x) => x.id !== w.id); selected = null; render(); commit(); }
  });

  document.getElementById('done').addEventListener('click', () => window.glint.invoke('edit:set', false));
  document.getElementById('more').addEventListener('click', () => window.glint.invoke('panel:open'));
})();
