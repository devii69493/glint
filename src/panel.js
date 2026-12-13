// Control panel: gallery, active widgets, appearance, skins.
(async function () {
  const GW = window.GlintWidgets;
  const RT = window.GlintRuntime;
  const WP = window.GlintWallpapers;
  const $ = (s) => document.querySelector(s);

  let cfg = await window.glint.invoke('config:get');
  let skins = await window.glint.invoke('skins:list');
  let editing = await window.glint.invoke('edit:get');
  const library = await window.glint.invoke('library:list');
  let lic = await window.glint.invoke('license:get');
  const FREE_WP = ['none', 'lib:stone-sentinel'];
  const FREE_THEMES = ['mint', 'midnight', 'sunset', 'ocean', 'mono', 'paper'];
  const wpLocked = (type) => !lic.pro && !FREE_WP.includes(type);
  const themeLocked = (id) => !lic.pro && !FREE_THEMES.includes(id);
  const lockChip = () => { const s = document.createElement('span'); s.className = 'probadge lockchip'; s.textContent = 'PRO'; return s; };
  const goPro = () => document.querySelector('[data-tab="pro"]').click();
  const area = await window.glint.invoke('screen:size');
  const previews = []; // { inner, w }

  const commit = () => window.glint.invoke('config:set', cfg);
  const newId = () => 'w' + Date.now().toString(36) + Math.floor(Math.random() * 1e3);
  const nameOf = (type) => { const d = GW.defFor(type, skins); return d ? d.name : 'Missing skin'; };

  function makePreview(type, opts, maxW, maxH) {
    const def = GW.defFor(type, skins);
    const w = { id: 'p', type, opts: Object.assign({}, def && def.defaults, opts) };
    const inner = document.createElement('div');
    inner.className = 'w-inner';
    GW.mount(inner, w, skins);
    const dw = def ? (def.skin ? def.skin.w : def.w) : 200;
    const H = { clock: 140, analog: 200, date: 180, calendar: 270, system: 155, cpugraph: 175, battery: 110, network: 95, weather: 185, note: 90, nowplaying: 90 };
    const dh = def && def.skin ? def.skin.h : (H[type] || 190);
    inner.style.zoom = Math.min(1, maxW / dw, maxH / dh).toFixed(2);
    previews.push({ inner, w });
    return inner;
  }

  /* ---------- gallery ---------- */
  function card(type, def) {
    const c = document.createElement('div');
    c.className = 'card';
    const stage = document.createElement('div');
    stage.className = 'stage';
    stage.appendChild(makePreview(type, {}, 230, 140));
    const meta = document.createElement('div');
    meta.className = 'meta';
    meta.innerHTML = `<div><b>${GW.esc(def.name)}</b><small>${GW.esc(def.desc)}</small></div>`;
    const btn = document.createElement('button');
    btn.textContent = 'Add';
    btn.setAttribute('aria-label', 'Add ' + def.name);
    btn.addEventListener('click', () => {
      addWidget(type);
      btn.textContent = 'Added ✓';
      setTimeout(() => { btn.textContent = 'Add'; }, 1200);
    });
    meta.appendChild(btn);
    c.append(stage, meta);
    return c;
  }

  function addWidget(type) {
    const def = GW.defFor(type, skins);
    if (!def) return;
    const n = cfg.widgets.length % 8;
    cfg.widgets.push({ id: newId(), type, x: 64 + n * 32, y: 64 + n * 32, scale: 1, opacity: 1, opts: Object.assign({}, def.defaults) });
    commit();
    renderActive();
  }

  function renderGallery() {
    const g = $('#gallery');
    g.replaceChildren(...Object.entries(GW.CATALOG).map(([type, def]) => card(type, def)));
  }

  const PRESETS = [
    { name: 'Minimal', desc: 'Clock and date', make: () => [['clock', 56, 56], ['date', 56, 210]] },
    { name: 'Monitor', desc: 'CPU, memory, network, battery', make: (r) => [['system', r, 56], ['cpugraph', r, 250], ['network', r, 440], ['battery', r, 560]] },
    { name: 'Daily', desc: 'Clock, calendar, weather, note', make: (r) => [['clock', 56, 56], ['note', 56, 220], ['weather', r, 56], ['calendar', r, 260]] }
  ];

  function renderPresets() {
    $('#presets').replaceChildren(...PRESETS.map((p) => {
      const b = document.createElement('button');
      const label = () => { b.innerHTML = `${p.name}<small>${p.desc}</small>`; };
      label();
      let armed = false;
      b.addEventListener('click', () => {
        if (cfg.widgets.length && !armed) {
          armed = true; b.innerHTML = 'Replace current layout?<small>Click again to confirm</small>';
          setTimeout(() => { armed = false; label(); }, 3000);
          return;
        }
        armed = false; label();
        const right = Math.max(420, area.width - 390);
        cfg.widgets = p.make(right).map(([type, x, y]) => ({ id: newId(), type, x, y, scale: 1, opacity: 1, opts: Object.assign({}, GW.CATALOG[type].defaults) }));
        commit(); renderActive();
      });
      return b;
    }));
  }

  /* ---------- active widgets ---------- */
  function slider(label, min, max, step, value, fmt, onInput) {
    const wrap = document.createElement('div');
    const l = document.createElement('label');
    const inp = document.createElement('input');
    inp.type = 'range'; inp.min = min; inp.max = max; inp.step = step; inp.value = value;
    inp.setAttribute('aria-label', label);
    const show = () => { l.textContent = label + ' · ' + fmt(Number(inp.value)); };
    show();
    inp.addEventListener('input', () => { show(); onInput(Number(inp.value)); });
    wrap.append(l, inp);
    return wrap;
  }

  function fieldEl(w, f) {
    const wrap = document.createElement('div');
    if (f.type === 'bool') {
      const l = document.createElement('label'); l.className = 'check';
      const inp = document.createElement('input'); inp.type = 'checkbox'; inp.checked = !!w.opts[f.k];
      inp.addEventListener('change', () => { w.opts[f.k] = inp.checked; commit(); });
      l.append(inp, ' ' + f.label); wrap.appendChild(l); wrap.style.display = 'flex';
      return wrap;
    }
    const l = document.createElement('label'); l.textContent = f.label;
    let inp;
    if (f.type === 'select') {
      inp = document.createElement('select');
      for (const [v, t] of f.options) { const o = document.createElement('option'); o.value = v; o.textContent = t; inp.appendChild(o); }
    } else if (f.type === 'textarea') {
      inp = document.createElement('textarea'); inp.maxLength = 400;
    } else {
      inp = document.createElement('input'); inp.type = 'text'; inp.maxLength = 80;
    }
    inp.value = w.opts[f.k] == null ? '' : w.opts[f.k];
    inp.setAttribute('aria-label', f.label);
    inp.addEventListener(f.type === 'text' ? 'change' : 'input', () => { w.opts[f.k] = inp.value; commit(); });
    wrap.append(l, inp);
    return wrap;
  }

  function renderActive() {
    $('#count').textContent = cfg.widgets.length ? cfg.widgets.length : '';
    const box = $('#active');
    if (!cfg.widgets.length) {
      box.innerHTML = '<div class="empty">Nothing on the desktop yet. Add a widget from the Gallery.</div>';
      return;
    }
    box.replaceChildren(...cfg.widgets.map((w) => {
      const def = GW.defFor(w.type, skins);
      const row = document.createElement('div'); row.className = 'wrow';
      const top = document.createElement('div'); top.className = 'top';
      const b = document.createElement('b'); b.textContent = nameOf(w.type);
      const rm = document.createElement('button'); rm.className = 'rm'; rm.textContent = 'Remove';
      rm.setAttribute('aria-label', 'Remove ' + nameOf(w.type));
      rm.addEventListener('click', () => { cfg.widgets = cfg.widgets.filter((x) => x.id !== w.id); commit(); renderActive(); });
      top.append(b, rm);
      const opts = document.createElement('div'); opts.className = 'opts';
      opts.append(
        slider('Size', 0.4, 3, 0.05, w.scale, (v) => Math.round(v * 100) + '%', (v) => { w.scale = v; commit(); }),
        slider('Opacity', 0.15, 1, 0.05, w.opacity, (v) => Math.round(v * 100) + '%', (v) => { w.opacity = v; commit(); })
      );
      if (def) { w.opts = Object.assign({}, def.defaults, w.opts); for (const f of def.fields) opts.appendChild(fieldEl(w, f)); }
      row.append(top, opts);
      return row;
    }));
  }

  /* ---------- appearance ---------- */
  const SWATCHES = ['#5ee6c8', '#7aa8ff', '#ff8a5c', '#ffd166', '#f472b6', '#b79cff', '#ffffff'];

  function renderLook() {
    GW.applyTheme(document.documentElement, cfg.theme);
    const sw = $('#swatches');
    const custom = document.createElement('input');
    custom.type = 'color'; custom.value = /^#[0-9a-f]{6}$/i.test(cfg.theme.accent) ? cfg.theme.accent : '#5ee6c8';
    custom.setAttribute('aria-label', 'Custom accent colour');
    custom.addEventListener('input', () => { cfg.theme.accent = custom.value; delete cfg.theme.id; commit(); renderLook(); });
    sw.replaceChildren(...SWATCHES.map((c) => {
      const b = document.createElement('button');
      b.style.background = c; b.setAttribute('aria-label', 'Accent ' + c);
      b.classList.toggle('on', cfg.theme.accent.toLowerCase() === c);
      b.addEventListener('click', () => { cfg.theme.accent = c; delete cfg.theme.id; commit(); renderLook(); });
      return b;
    }), custom);
    document.querySelectorAll('.seg').forEach((seg) => {
      seg.querySelectorAll('button').forEach((b) => {
        b.classList.toggle('on', cfg.theme[seg.dataset.key] === b.dataset.v);
        b.onclick = () => {
          cfg.theme[seg.dataset.key] = b.dataset.v; delete cfg.theme.id;
          if (seg.dataset.key === 'text') { delete cfg.theme.bg; delete cfg.theme.fg; }
          commit(); renderLook();
        };
      });
    });
    $('#login').checked = !!cfg.launchAtLogin;
    const rad = cfg.theme.radius == null ? 20 : cfg.theme.radius;
    $('#radius').value = rad; $('#radiusLabel').textContent = 'Corner radius · ' + rad + 'px';
    document.querySelectorAll('.tcard').forEach((el) => el.classList.toggle('on', el.dataset.id === cfg.theme.id));
  }
  $('#radius').addEventListener('input', (e) => { cfg.theme.radius = Number(e.target.value); delete cfg.theme.id; commit(); renderLook(); });

  function renderThemes() {
    $('#themes').replaceChildren(...GW.THEMES.map((t) => {
      const b = document.createElement('button');
      b.className = 'tcard'; b.dataset.id = t.id; b.setAttribute('aria-label', t.name + ' theme');
      GW.applyTheme(b, t);
      const stage = document.createElement('div'); stage.className = 'stage';
      stage.appendChild(makePreview('clock', {}, 150, 84));
      const name = document.createElement('div'); name.className = 'tname';
      const dot = document.createElement('i'); dot.style.background = t.accent;
      name.append(dot, t.name);
      b.append(stage, name);
      if (themeLocked(t.id)) { b.classList.add('locked'); b.appendChild(lockChip()); b.setAttribute('aria-label', t.name + ' theme, Pro'); }
      b.addEventListener('click', () => { if (themeLocked(t.id)) { goPro(); return; } cfg.theme = Object.assign({}, t); delete cfg.theme.name; commit(); renderLook(); });
      return b;
    }));
  }

  /* ---------- wallpapers ---------- */
  let wpStops = [];
  function stopWpPreviews() { for (const s of wpStops) s(); wpStops = []; }
  function setWallpaper(patch) { cfg.wallpaper = Object.assign({}, cfg.wallpaper, patch); commit(); renderWallpapers(); }

  function wpCard(id, name, desc, stageEl, action) {
    if (wpLocked(id)) action = { label: 'Unlock', run: goPro, locked: true };
    const c = document.createElement('div'); c.className = 'card wcard';
    if (action.locked) { c.classList.add('locked'); c.appendChild(lockChip()); }
    const on = cfg.wallpaper.type === id; c.classList.toggle('on', on);
    const meta = document.createElement('div'); meta.className = 'meta';
    meta.innerHTML = `<div><b>${GW.esc(name)}</b><small>${GW.esc(desc)}</small></div>`;
    const btn = document.createElement('button');
    btn.textContent = action.label || (on ? 'In use' : 'Use'); btn.classList.toggle('on', on && !action.label);
    btn.setAttribute('aria-label', (action.label || 'Use') + ' ' + name);
    if (action.locked) btn.classList.add('unlock');
    btn.addEventListener('click', action.run);
    meta.appendChild(btn); c.append(stageEl, meta);
    return c;
  }

  function renderWallpapers() {
    stopWpPreviews();
    const wp = cfg.wallpaper;
    const visible = !$('#tab-wallpaper').hidden;
    const cards = [];
    const none = document.createElement('div'); none.className = 'stage none'; none.textContent = 'Your normal wallpaper';
    cards.push(wpCard('none', 'None', 'Keep the macOS wallpaper', none, { run: () => setWallpaper({ type: 'none' }) }));
    for (const v of library) {
      const st = document.createElement('div'); st.className = 'stage lib';
      if (v.poster) st.style.backgroundImage = 'url("' + v.poster + '")';
      cards.push(wpCard('lib:' + v.id, v.name, v.desc, st, { run: () => setWallpaper({ type: 'lib:' + v.id }) }));
    }
    const vs = document.createElement('div'); vs.className = 'stage video';
    vs.textContent = wp.videoName ? wp.videoName : 'MP4, MOV or WebM from your Mac';
    if (wp.video) {
      // Show the file's real resolution next to the screen's, so it is clear whether the source is sharp enough.
      const probe = document.createElement('video'); probe.preload = 'metadata'; probe.muted = true;
      probe.addEventListener('loadedmetadata', () => {
        const sw = Math.round(area.fullWidth * area.scale); const sh = Math.round(area.fullHeight * area.scale);
        const low = probe.videoWidth < sw * 0.95;
        vs.innerHTML = '';
        const a = document.createElement('div'); a.textContent = wp.videoName;
        const b = document.createElement('div'); b.textContent = 'Video: ' + probe.videoWidth + ' × ' + probe.videoHeight + ' px';
        const c = document.createElement('div'); c.textContent = 'Screen: ' + sw + ' × ' + sh + ' px';
        const d = document.createElement('div'); d.textContent = low ? 'Lower than your screen, so it is stretched and looks soft' : 'Matches or exceeds your screen';
        d.style.color = low ? '#ffb86b' : '#86efac';
        vs.append(a, b, c, d);
      });
      probe.src = wp.video;
    }
    const pick = async () => { const f = await window.glint.invoke('wallpaper:pick'); if (f) setWallpaper({ type: 'video', video: f.url, videoName: f.name }); };
    cards.push(wpCard('video', 'Your own video', 'Loops silently behind your widgets', vs,
      wp.video && wp.type !== 'video' ? { run: () => setWallpaper({ type: 'video' }) } : { label: wp.type === 'video' ? 'Change…' : 'Choose…', run: pick }));
    // YouTube
    const ys = document.createElement('div'); ys.className = 'stage yt';
    if (wp.youtube) ys.style.backgroundImage = 'url(https://i.ytimg.com/vi/' + wp.youtube + '/hqdefault.jpg)';
    else ys.textContent = 'Paste a YouTube link below';
    const yc = wpCard('youtube', 'YouTube video', 'Streams muted and looped. Needs internet.', ys,
      wp.youtube && wp.type !== 'youtube' ? { run: () => setWallpaper({ type: 'youtube' }) } : { label: wp.type === 'youtube' ? 'In use' : 'Paste link', run: () => yin.focus() });
    const row = document.createElement('div'); row.className = 'ytrow';
    const yin = document.createElement('input'); yin.type = 'text'; yin.placeholder = 'https://www.youtube.com/watch?v=…';
    yin.setAttribute('aria-label', 'YouTube link'); yin.value = wp.youtube ? 'https://youtu.be/' + wp.youtube : '';
    const ygo = document.createElement('button'); ygo.textContent = 'Set';
    const apply = () => {
      const m = /(?:v=|youtu\.be\/|embed\/|shorts\/|live\/)([A-Za-z0-9_-]{11})/.exec(yin.value) || /^([A-Za-z0-9_-]{11})$/.exec(yin.value.trim());
      if (!m) { yin.value = ''; yin.placeholder = 'That does not look like a YouTube link'; return; }
      setWallpaper({ type: 'youtube', youtube: m[1] });
    };
    ygo.addEventListener('click', apply);
    yin.addEventListener('keydown', (e) => { if (e.key === 'Enter') apply(); });
    row.append(yin, ygo); if (!wpLocked('youtube')) yc.appendChild(row);
    cards.push(yc);
    $('#wallpapers').replaceChildren(...cards);
    $('#dim').value = wp.dim; $('#dimLabel').textContent = 'Dim · ' + Math.round(wp.dim * 100) + '%';
    $('#speed').value = wp.speed; $('#speedLabel').textContent = 'Speed · ' + Number(wp.speed).toFixed(1) + '×';
  }
  $('#dim').addEventListener('input', (e) => { cfg.wallpaper.dim = Number(e.target.value); commit(); $('#dimLabel').textContent = 'Dim · ' + Math.round(cfg.wallpaper.dim * 100) + '%'; });
  $('#speed').addEventListener('change', (e) => setWallpaper({ speed: Number(e.target.value) }));
  $('#login').addEventListener('change', (e) => { cfg.launchAtLogin = e.target.checked; commit(); });

  /* ---------- skins ---------- */
  function renderSkins() {
    const list = $('#skinlist');
    if (!skins.length) { list.innerHTML = '<div class="empty">No skins found. Open the skins folder to add one.</div>'; return; }
    list.replaceChildren(...skins.map((s) => card('skin:' + s.id, { name: s.name, desc: s.desc })));
  }
  $('#openSkins').addEventListener('click', () => window.glint.invoke('skins:open'));
  $('#reloadSkins').addEventListener('click', async () => { skins = await window.glint.invoke('skins:list'); renderSkins(); });

  /* ---------- pro ---------- */
  function renderPro() {
    $('#upgrade').hidden = lic.pro; $('#proBadge').hidden = !lic.pro;
    $('#upgrade').textContent = 'Upgrade · ' + lic.price;
    $('#proPrice').textContent = lic.price;
    $('#buyBtn').textContent = 'Buy Glint Pro · ' + lic.price;
    $('#proBuy').hidden = lic.pro; $('#proOwned').hidden = !lic.pro;
    $('#proTitle').textContent = lic.pro ? 'You have Glint Pro' : 'Unlock everything in Glint';
    $('#testNote').hidden = !lic.testMode;
    $('#buyBtn').disabled = !lic.canBuy;
    if (!lic.canBuy) $('#buyNote').textContent = 'The store link is not set up yet. If you already have a licence key, paste it below.';
    if (lic.pro) {
      const when = lic.activatedAt ? new Date(lic.activatedAt).toLocaleDateString() : '';
      $('#ownedInfo').textContent = 'Key ' + lic.key + (lic.device ? ' · activated on ' + lic.device : '') + (when ? ' · ' + when : '');
    }
    if (lic.status === 'revoked' && !lic.pro) { $('#keyMsg').className = 'msg err'; $('#keyMsg').textContent = 'Your licence is no longer active (for example after a refund).'; }
  }
  $('#upgrade').addEventListener('click', goPro);
  $('#buyBtn').addEventListener('click', () => window.glint.invoke('license:buy'));
  async function doActivate() {
    const btn = $('#activateBtn'); const msg = $('#keyMsg');
    btn.disabled = true; btn.textContent = 'Checking…'; msg.className = 'msg'; msg.textContent = '';
    const r = await window.glint.invoke('license:activate', $('#keyInput').value);
    btn.disabled = false; btn.textContent = 'Activate';
    if (r.ok) { lic = r.state; $('#keyInput').value = ''; msg.className = 'msg ok'; msg.textContent = 'Glint Pro is unlocked. Enjoy!'; refreshAll(); }
    else { msg.className = 'msg err'; msg.textContent = r.error; }
  }
  $('#activateBtn').addEventListener('click', doActivate);
  $('#keyInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') doActivate(); });
  $('#deactivateBtn').addEventListener('click', async () => { lic = await window.glint.invoke('license:deactivate'); refreshAll(); });
  function refreshAll() { renderPro(); renderThemes(); renderLook(); renderWallpapers(); }
  window.glint.on('license', (s) => { lic = s; refreshAll(); });
  window.glint.on('open-tab', (tab) => { const el = document.querySelector('[data-tab="' + tab + '"]'); if (el) el.click(); });

  /* ---------- tabs + header ---------- */
  document.querySelectorAll('nav [role="tab"]').forEach((t) => {
    t.addEventListener('click', () => {
      document.querySelectorAll('nav [role="tab"]').forEach((x) => x.setAttribute('aria-selected', String(x === t)));
      document.querySelectorAll('main > section').forEach((s) => { s.hidden = s.id !== 'tab-' + t.dataset.tab; });
      if (t.dataset.tab === 'active') renderActive();
      renderWallpapers(); // starts previews only while the Wallpapers tab is showing
      $('main').scrollTop = 0;
    });
  });

  const arrange = $('#arrange');
  function showEditing() {
    arrange.textContent = editing ? 'Done arranging' : 'Arrange widgets';
    arrange.classList.toggle('on', editing);
  }
  arrange.addEventListener('click', async () => { editing = await window.glint.invoke('edit:set', !editing); showEditing(); });
  window.glint.on('edit', (on) => { editing = on; showEditing(); });
  window.glint.on('config', (next) => { cfg = next; renderLook(); renderActive(); renderWallpapers(); });

  /* ---------- boot ---------- */
  renderGallery();
  renderPresets();
  renderSkins();
  renderThemes();
  renderWallpapers();
  renderPro();
  $('#lookStage').append(makePreview('clock', {}, 300, 150), makePreview('system', {}, 300, 150));
  renderLook();
  renderActive();
  showEditing();

  RT.start(
    () => ['New Delhi'],
    (ctx) => { for (const p of previews) if (p.inner.isConnected) GW.update(p.inner, p.w, ctx, skins); }
  );
})();
