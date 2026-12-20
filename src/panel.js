// Control panel: gallery, desktop widgets, scenes, themes, wallpapers, focus, skins, settings, Pro.
(async function () {
  const GW = window.GlintWidgets;
  const RT = window.GlintRuntime;
  const $ = (s) => document.querySelector(s);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  let cfg = await window.glint.invoke('config:get');
  let skins = await window.glint.invoke('skins:list');
  let editing = await window.glint.invoke('edit:get');
  const library = await window.glint.invoke('library:list');
  let lic = await window.glint.invoke('license:get');
  const info = await window.glint.invoke('app:info');
  let update = await window.glint.invoke('update:get');
  let updateDismissed = '';
  function renderUpdate() {
    const show = !!update && update.version !== updateDismissed;
    $('#updateBar').hidden = !show;
    if (show) { $('#updateTitle').textContent = 'Glint ' + update.version + ' is available'; $('#updateHave').textContent = info.version; }
  }
  window.glint.on('update', (u) => { update = u; renderUpdate(); });
  const FREE_WP = ['none', 'lib:stone-sentinel', 'gl:silk', 'gl:lava', 'gl:aurora'];
  const FREE_THEMES = ['mint', 'midnight', 'sunset', 'ocean', 'mono', 'paper'];
  const NEW_TYPES = ['flipclock', 'wordclock', 'binary', 'worldclock', 'countdown', 'progress', 'focus', 'todo', 'greeting', 'quote', 'headline', 'photo', 'moon', 'sun', 'processes', 'sysinfo', 'memgraph'];
  const wpLocked = (type) => !lic.pro && !FREE_WP.includes(type);
  const themeLocked = (id) => !lic.pro && !!id && !FREE_THEMES.includes(id);
  const lockChip = () => el('span', 'probadge lockchip', 'PRO');
  const goTab = (tab) => { const t = document.querySelector('[data-tab="' + tab + '"]'); if (t) t.click(); };
  const goPro = () => goTab('pro');
  const area = await window.glint.invoke('screen:size');
  const previews = []; // { inner, w }

  const commit = () => window.glint.invoke('config:set', cfg);
  const newId = () => 'w' + Date.now().toString(36) + Math.floor(Math.random() * 1e3);
  const nameOf = (type) => { const d = GW.defFor(type, skins); return d ? d.name : 'Missing skin'; };
  const posterOf = (type) => { const v = String(type || '').startsWith('lib:') && library.find((x) => 'lib:' + x.id === type); return v ? v.poster : ''; };
  $('#ver').textContent = 'Glint ' + info.version;

  function makePreview(type, opts, maxW, maxH) {
    const def = GW.defFor(type, skins);
    const w = { id: 'p', type, opts: Object.assign({}, def && def.defaults, opts) };
    const inner = el('div', 'w-inner');
    GW.mount(inner, w, skins);
    const dw = def ? (def.skin ? def.skin.w : def.w) : 200;
    const dh = def && def.skin ? def.skin.h : (GW.PREVIEW_H[type] || 190);
    inner.style.zoom = Math.min(1, maxW / dw, maxH / dh).toFixed(2);
    previews.push({ inner, w });
    GW.update(inner, w, RT.ctx, skins);
    return inner;
  }

  /* ---------- gallery ---------- */
  let cat = 'all';
  function card(type, def) {
    const c = el('div', 'card');
    const stage = el('div', 'stage');
    stage.appendChild(makePreview(type, {}, 230, 140));
    if (NEW_TYPES.includes(type)) c.appendChild(el('span', 'new', 'NEW'));
    const meta = el('div', 'meta');
    meta.innerHTML = `<div><b>${GW.esc(def.name)}</b><small>${GW.esc(def.desc)}</small></div>`;
    const btn = el('button', '', 'Add');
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
    cfg.widgets.push({ id: newId(), type, x: 64 + n * 32, y: 64 + n * 32, scale: 1, opacity: 1, opts: JSON.parse(JSON.stringify(def.defaults || {})) });
    commit();
    renderActive();
  }

  function renderCats() {
    $('#cats').replaceChildren(...GW.CATEGORIES.map(([id, label]) => {
      const b = el('button', cat === id ? 'on' : '', label);
      b.addEventListener('click', () => { cat = id; renderCats(); renderGallery(); });
      return b;
    }));
  }
  function renderGallery() {
    const q = $('#search').value.trim().toLowerCase();
    const list = Object.entries(GW.CATALOG)
      .filter(([, d]) => cat === 'all' || d.cat === cat)
      .filter(([, d]) => !q || (d.name + ' ' + d.desc).toLowerCase().includes(q));
    $('#gallery').replaceChildren(...(list.length ? list.map(([type, def]) => card(type, def)) : [el('div', 'empty', 'No widgets match “' + q + '”.')]));
  }
  $('#search').addEventListener('input', renderGallery);

  function renderWelcome() { $('#welcome').hidden = !!cfg.prefs.welcomed; }
  $('#updateGet').addEventListener('click', () => window.glint.invoke('update:open'));
  $('#updateClose').addEventListener('click', () => { updateDismissed = update ? update.version : ''; renderUpdate(); });
  renderUpdate();
  $('#welcomeClose').addEventListener('click', () => { cfg.prefs.welcomed = true; commit(); renderWelcome(); });
  $('#welcomeScenes').addEventListener('click', () => { cfg.prefs.welcomed = true; commit(); renderWelcome(); goTab('scenes'); });

  /* ---------- active widgets ---------- */
  function slider(label, min, max, step, value, fmt, onInput) {
    const wrap = el('div');
    const l = el('label');
    const inp = el('input');
    inp.type = 'range'; inp.min = min; inp.max = max; inp.step = step; inp.value = value;
    inp.setAttribute('aria-label', label);
    const show = () => { l.textContent = label + ' · ' + fmt(Number(inp.value)); };
    show();
    inp.addEventListener('input', () => { show(); onInput(Number(inp.value)); });
    wrap.append(l, inp);
    return wrap;
  }

  function todoEditor(w, f) {
    const wrap = el('div', 'todoed');
    wrap.appendChild(el('label', '', f.label));
    const ul = el('ul');
    const items = () => (Array.isArray(w.opts.items) ? w.opts.items : (w.opts.items = []));
    const draw = () => {
      ul.replaceChildren(...items().map((it, i) => {
        const li = el('li');
        const cb = el('input'); cb.type = 'checkbox'; cb.checked = !!it.done; cb.setAttribute('aria-label', 'Done: ' + it.t);
        cb.addEventListener('change', () => { it.done = cb.checked; commit(); });
        const t = el('input'); t.type = 'text'; t.value = it.t; t.maxLength = 80; t.setAttribute('aria-label', 'Item ' + (i + 1));
        t.addEventListener('change', () => { it.t = t.value; commit(); });
        const x = el('button', '', '✕'); x.setAttribute('aria-label', 'Delete ' + it.t);
        x.addEventListener('click', () => { items().splice(i, 1); commit(); draw(); });
        li.append(cb, t, x);
        return li;
      }));
    };
    draw();
    const row = el('div', 'addrow');
    const inp = el('input'); inp.type = 'text'; inp.placeholder = 'Add an item'; inp.maxLength = 80; inp.setAttribute('aria-label', 'New item');
    const add = el('button', 'ghost', 'Add');
    const go = () => { const v = inp.value.trim(); if (!v || items().length >= 12) return; items().push({ t: v, done: false }); inp.value = ''; commit(); draw(); };
    add.addEventListener('click', go);
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    const clear = el('button', 'ghost', 'Clear done');
    clear.addEventListener('click', () => { w.opts.items = items().filter((x) => !x.done); commit(); draw(); });
    row.append(inp, add, clear);
    wrap.append(ul, row);
    return wrap;
  }

  function fieldEl(w, f) {
    if (f.type === 'todo') return todoEditor(w, f);
    const wrap = el('div');
    if (f.type === 'bool') {
      const l = el('label', 'check');
      const inp = el('input'); inp.type = 'checkbox'; inp.checked = !!w.opts[f.k];
      inp.addEventListener('change', () => { w.opts[f.k] = inp.checked; commit(); });
      l.append(inp, ' ' + f.label); wrap.appendChild(l); wrap.style.display = 'flex';
      return wrap;
    }
    const l = el('label', '', f.label);
    if (f.type === 'image') {
      const row = el('div', 'imgpick');
      const b = el('button', 'ghost', w.opts.src ? 'Change…' : 'Choose…');
      const name = el('span', '', w.opts.srcName || (w.opts.src ? 'Picture chosen' : 'No picture yet'));
      b.addEventListener('click', async () => {
        const r = await window.glint.invoke('image:pick');
        if (r) { w.opts.src = r.url; w.opts.srcName = r.name; name.textContent = r.name; b.textContent = 'Change…'; commit(); }
      });
      row.append(b, name); wrap.append(l, row);
      return wrap;
    }
    let inp;
    if (f.type === 'select') {
      inp = el('select');
      for (const [v, t] of f.options) { const o = el('option', '', t); o.value = v; inp.appendChild(o); }
    } else if (f.type === 'textarea') {
      inp = el('textarea'); inp.maxLength = 400;
    } else if (f.type === 'datetime') {
      inp = el('input'); inp.type = 'datetime-local';
    } else {
      inp = el('input'); inp.type = 'text'; inp.maxLength = 120;
    }
    inp.value = w.opts[f.k] == null ? '' : w.opts[f.k];
    inp.setAttribute('aria-label', f.label);
    inp.addEventListener(f.type === 'text' || f.type === 'datetime' ? 'change' : 'input', () => { w.opts[f.k] = inp.value; commit(); });
    wrap.append(l, inp);
    return wrap;
  }

  function renderActive() {
    $('#count').textContent = cfg.widgets.length ? cfg.widgets.length : '';
    const box = $('#active');
    if (!cfg.widgets.length) {
      box.innerHTML = '<div class="empty">Nothing on the desktop yet. Add a widget from the Gallery, or apply a scene.</div>';
      return;
    }
    if (box.contains(document.activeElement) && document.activeElement.matches('input[type="text"], textarea, input[type="datetime-local"]')) return; // don't rebuild under the cursor
    box.replaceChildren(...cfg.widgets.map((w) => {
      const def = GW.defFor(w.type, skins);
      const row = el('div', 'wrow');
      const top = el('div', 'top');
      const b = el('b', '', nameOf(w.type));
      const dup = el('button', 'rm', 'Duplicate'); dup.style.color = '#c5ccd8';
      dup.addEventListener('click', () => {
        const c = JSON.parse(JSON.stringify(w)); c.id = newId(); c.x += 32; c.y += 32;
        cfg.widgets.push(c); commit(); renderActive();
      });
      const rm = el('button', 'rm', 'Remove');
      rm.setAttribute('aria-label', 'Remove ' + nameOf(w.type));
      rm.addEventListener('click', () => { cfg.widgets = cfg.widgets.filter((x) => x.id !== w.id); commit(); renderActive(); });
      top.append(b, dup, rm);
      const opts = el('div', 'opts');
      opts.append(
        slider('Size', 0.4, 3, 0.05, w.scale, (v) => Math.round(v * 100) + '%', (v) => { w.scale = v; commit(); }),
        slider('Opacity', 0.15, 1, 0.05, w.opacity, (v) => Math.round(v * 100) + '%', (v) => { w.opacity = v; commit(); })
      );
      if (def) { w.opts = Object.assign({}, def.defaults, w.opts); for (const f of def.fields) opts.appendChild(fieldEl(w, f)); }
      if (w.type === 'focus') { const go = el('button', 'ghost', 'Open Focus controls'); go.addEventListener('click', () => goTab('focus')); opts.appendChild(go); }
      row.append(top, opts);
      return row;
    }));
  }

  /* ---------- scenes ---------- */
  const W = area.width; const H = area.height;
  const R = (type, pad = 56) => Math.max(40, W - GW.CATALOG[type].w - pad);
  const B = (px) => Math.max(40, H - px);
  const STARTERS = [
    { id: 'sentinel', name: 'Sentinel', desc: 'Calm mornings, clear plans', wp: 'lib:stone-sentinel', theme: 'mint',
      make: () => [['greeting', 56, 56], ['weather', 56, 190], ['focus', R('focus'), 56], ['calendar', R('calendar'), 400]] },
    { id: 'silk', name: 'Silk & Time', desc: 'A living accent-coloured backdrop', wp: 'gl:silk', theme: 'mono',
      make: () => [['clock', 56, 56], ['date', 56, 230], ['quote', R('quote'), B(260)]] },
    { id: 'lofi', name: 'Lofi Night', desc: 'Rain, music and a to-do list', wp: 'lib:rainy-study', theme: 'mocha',
      make: () => [['nowplaying', 56, 56], ['focus', 56, 190], ['todo', R('todo'), 56], ['weather', R('weather'), 330]] },
    { id: 'diwali', name: 'Festival of Lights', desc: 'Diyas, greetings and a countdown', wp: 'lib:diya-stepwell', theme: 'royal',
      make: () => [['greeting', 56, 56], ['countdown', 56, 200], ['quote', R('quote'), 56], ['calendar', R('calendar'), 290]] },
    { id: 'neon', name: 'Neon City', desc: 'Cyberpunk stats in the rain', wp: 'lib:neon-rain', theme: 'synthwave',
      make: () => [['flipclock', 56, 56], ['system', 56, 250], ['worldclock', R('worldclock'), 56], ['network', R('network'), 330]] },
    { id: 'synth', name: 'Outrun', desc: 'An endless neon grid', wp: 'gl:synthwave', theme: 'neon',
      make: () => [['binary', 56, 56], ['nowplaying', 56, 330], ['headline', R('headline'), B(220)]] },
    { id: 'deepwork', name: 'Deep Work', desc: 'Your own wallpaper, a timer and a list', wp: 'none', theme: 'midnight',
      make: () => [['focus', 56, 56], ['todo', 56, 400], ['progress', R('progress'), 56], ['clock', R('clock'), 330]] },
    { id: 'hoard', name: 'Dragon’s Hoard', desc: 'Flip clock, weather and the moon', wp: 'lib:black-dragon', theme: 'dragonfire',
      make: () => [['flipclock', 56, 56], ['quote', 56, 250], ['weather', R('weather'), 56], ['moon', R('moon'), 300]] },
    { id: 'frost', name: 'Frost Throne', desc: 'Word clock and the world in glass', wp: 'lib:frost-throne', theme: 'aurora',
      make: () => [['wordclock', R('wordclock'), 56], ['worldclock', 56, 56], ['sun', 56, 360]] },
    { id: 'forge', name: 'The Forge', desc: 'Every system stat, running hot', wp: 'lib:forge-of-ash', theme: 'ember',
      make: () => [['system', 56, 56], ['cpugraph', 56, 250], ['processes', R('processes'), 56], ['network', R('network'), 330], ['memgraph', R('memgraph'), 560]] },
    { id: 'cathedral', name: 'Candlelight', desc: 'Analog time and quiet words', wp: 'lib:drowned-cathedral', theme: 'rosegold',
      make: () => [['greeting', 56, 56], ['quote', 56, B(300)], ['analog', R('analog'), 56], ['calendar', R('calendar'), 320]] },
    { id: 'hollow', name: 'Wisp Hollow', desc: 'Breathe, focus, follow the moon', wp: 'lib:wisp-hollow', theme: 'obsidian',
      make: () => [['headline', 56, B(240)], ['focus', R('focus'), 56], ['moon', R('moon'), 400]] },
    { id: 'bastion', name: 'Sky Bastion', desc: 'Binary time, a countdown, your music', wp: 'lib:sky-bastion', theme: 'synthwave',
      make: () => [['binary', 56, 56], ['countdown', 56, 330], ['nowplaying', R('nowplaying'), 56], ['progress', R('progress'), 200]] }
  ];
  const themeById = (id) => GW.THEMES.find((t) => t.id === id);

  function starterLocked(s) { return wpLocked(s.wp) || themeLocked(s.theme); }
  function applyStarter(s) {
    const t = Object.assign({}, themeById(s.theme)); delete t.name;
    cfg.theme = t;
    cfg.wallpaper = Object.assign({}, cfg.wallpaper, { type: s.wp, dim: s.wp === 'none' ? cfg.wallpaper.dim : 0.12 });
    cfg.widgets = s.make().map(([type, x, y]) => ({ id: newId(), type, x: Math.round(x), y: Math.round(y), scale: 1, opacity: 1, opts: JSON.parse(JSON.stringify(GW.CATALOG[type].defaults || {})) }));
    commit(); refreshLook();
  }
  function confirmBtn(btn, label, run) {
    let armed = false;
    btn.addEventListener('click', () => {
      if (cfg.widgets.length && !armed) { armed = true; btn.textContent = 'Replace layout?'; setTimeout(() => { armed = false; btn.textContent = label; }, 3000); return; }
      armed = false; btn.textContent = 'Applied ✓'; run(); setTimeout(() => { btn.textContent = label; }, 1500);
    });
  }
  function renderScenes() {
    $('#starters').replaceChildren(...STARTERS.map((s) => {
      const c = el('div', 'card');
      const st = el('div', 'stage');
      const p = posterOf(s.wp);
      if (p) st.style.backgroundImage = 'url("' + p + '")';
      else { const t = themeById(s.theme); GW.applyTheme(st, t); st.style.background = 'var(--stage)'; }
      const chips = el('div', 'chipset');
      for (const [type] of s.make()) chips.appendChild(el('span', '', GW.CATALOG[type].name));
      st.appendChild(chips);
      const meta = el('div', 'meta');
      meta.innerHTML = `<div><b>${GW.esc(s.name)}</b><small>${GW.esc(s.desc)}</small></div>`;
      const locked = starterLocked(s);
      const btn = el('button', locked ? 'unlock' : '', locked ? 'Unlock' : 'Apply');
      btn.setAttribute('aria-label', (locked ? 'Unlock ' : 'Apply ') + s.name);
      if (locked) { c.classList.add('locked'); c.appendChild(lockChip()); btn.addEventListener('click', goPro); }
      else confirmBtn(btn, 'Apply', () => applyStarter(s));
      meta.appendChild(btn);
      c.append(st, meta);
      return c;
    }));
    const box = $('#myscenes');
    if (!cfg.scenes.length) { box.innerHTML = '<div class="empty">No saved scenes yet. Set things up the way you like, then save the look above.</div>'; return; }
    box.replaceChildren(...cfg.scenes.map((sc) => {
      const row = el('div', 'srow');
      const sw = el('span', 'sw'); const p = posterOf(sc.wallpaper && sc.wallpaper.type);
      if (p) sw.style.backgroundImage = 'url("' + p + '")'; else if (sc.theme) sw.style.background = sc.theme.accent;
      const m = el('div'); m.append(el('b', '', sc.name), el('small', '', sc.widgets.length + ' widgets · ' + ((sc.theme && themeById(sc.theme.id)) ? themeById(sc.theme.id).name : 'custom theme')));
      const go = el('button', 'go', 'Apply');
      go.addEventListener('click', () => {
        cfg.widgets = JSON.parse(JSON.stringify(sc.widgets)); if (sc.theme) cfg.theme = Object.assign({}, sc.theme);
        if (sc.wallpaper) cfg.wallpaper = Object.assign({}, cfg.wallpaper, sc.wallpaper);
        commit(); refreshLook(); go.textContent = 'Applied ✓'; setTimeout(() => { go.textContent = 'Apply'; }, 1500);
      });
      const up = el('button', '', 'Update');
      up.title = 'Replace this scene with the current look';
      up.addEventListener('click', () => { Object.assign(sc, snapshot(sc.name)); sc.id = sc.id || newId(); commit(); renderScenes(); });
      const rm = el('button', 'rm', 'Delete');
      rm.addEventListener('click', () => { cfg.scenes = cfg.scenes.filter((x) => x !== sc); commit(); renderScenes(); });
      row.append(sw, m, go, up, rm);
      return row;
    }));
  }
  const snapshot = (name) => ({ id: newId(), name, widgets: JSON.parse(JSON.stringify(cfg.widgets)), theme: Object.assign({}, cfg.theme), wallpaper: { type: cfg.wallpaper.type, dim: cfg.wallpaper.dim } });
  function saveScene() {
    const name = $('#sceneName').value.trim() || 'Scene ' + (cfg.scenes.length + 1);
    const same = cfg.scenes.find((x) => x.name.toLowerCase() === name.toLowerCase());
    if (same) Object.assign(same, snapshot(name), { id: same.id });
    else cfg.scenes.push(snapshot(name));
    $('#sceneName').value = ''; commit(); renderScenes();
  }
  $('#saveScene').addEventListener('click', saveScene);
  $('#sceneName').addEventListener('keydown', (e) => { if (e.key === 'Enter') saveScene(); });

  /* ---------- appearance ---------- */
  const SWATCHES = ['#5ee6c8', '#7aa8ff', '#ff8a5c', '#ffd166', '#f472b6', '#b79cff', '#ffffff'];

  function renderLook() {
    GW.applyTheme(document.documentElement, cfg.theme);
    const sw = $('#swatches');
    const custom = el('input');
    custom.type = 'color'; custom.value = /^#[0-9a-f]{6}$/i.test(cfg.theme.accent) ? cfg.theme.accent : '#5ee6c8';
    custom.setAttribute('aria-label', 'Custom accent colour');
    custom.addEventListener('input', () => { cfg.theme.accent = custom.value; delete cfg.theme.id; commit(); renderLook(); });
    sw.replaceChildren(...SWATCHES.map((c) => {
      const b = el('button');
      b.style.background = c; b.setAttribute('aria-label', 'Accent ' + c);
      b.classList.toggle('on', String(cfg.theme.accent).toLowerCase() === c);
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
    const rad = cfg.theme.radius == null ? 20 : cfg.theme.radius;
    $('#radius').value = rad; $('#radiusLabel').textContent = 'Corner radius · ' + rad + 'px';
    $('#glass').checked = !!cfg.theme.glass;
    document.querySelectorAll('.tcard').forEach((c) => c.classList.toggle('on', c.dataset.id === cfg.theme.id));
  }
  $('#radius').addEventListener('input', (e) => { cfg.theme.radius = Number(e.target.value); delete cfg.theme.id; commit(); renderLook(); });
  $('#glass').addEventListener('change', (e) => { cfg.theme.glass = e.target.checked; delete cfg.theme.id; commit(); renderLook(); });

  function renderThemes() {
    $('#themes').replaceChildren(...GW.THEMES.map((t) => {
      const b = el('button', 'tcard'); b.dataset.id = t.id; b.setAttribute('aria-label', t.name + ' theme');
      GW.applyTheme(b, t);
      const stage = el('div', 'stage');
      stage.appendChild(makePreview('clock', {}, 150, 84));
      const name = el('div', 'tname');
      const dot = el('i'); dot.style.background = t.accent;
      name.append(dot, t.name);
      b.append(stage, name);
      if (themeLocked(t.id)) { b.classList.add('locked'); b.appendChild(lockChip()); b.setAttribute('aria-label', t.name + ' theme, Pro'); }
      b.addEventListener('click', () => { if (themeLocked(t.id)) { goPro(); return; } cfg.theme = Object.assign({}, t); delete cfg.theme.name; commit(); renderLook(); });
      return b;
    }));
  }

  /* ---------- wallpapers ---------- */
  function setWallpaper(patch) { cfg.wallpaper = Object.assign({}, cfg.wallpaper, patch); commit(); renderWallpapers(); }

  function wpCard(id, name, desc, stageEl, action) {
    if (wpLocked(id)) action = { label: 'Unlock', run: goPro, locked: true };
    const c = el('div', 'card wcard');
    if (action.locked) { c.classList.add('locked'); c.appendChild(lockChip()); }
    const on = cfg.wallpaper.type === id; c.classList.toggle('on', on);
    const meta = el('div', 'meta');
    meta.innerHTML = `<div><b>${GW.esc(name)}</b><small>${GW.esc(desc)}</small></div>`;
    const btn = el('button', '', action.label || (on ? 'In use' : 'Use')); btn.classList.toggle('on', on && !action.label);
    btn.setAttribute('aria-label', (action.label || 'Use') + ' ' + name);
    if (action.locked) btn.classList.add('unlock');
    btn.addEventListener('click', action.run);
    meta.appendChild(btn); c.append(stageEl, meta);
    return c;
  }

  function renderWallpapers() {
    const wp = cfg.wallpaper;
    const cards = [];
    const none = el('div', 'stage none', 'Your normal wallpaper');
    cards.push(wpCard('none', 'None', 'Keep the macOS wallpaper', none, { run: () => setWallpaper({ type: 'none' }) }));
    for (const v of library) {
      const st = el('div', 'stage lib');
      if (v.poster) st.style.backgroundImage = 'url("' + v.poster + '")';
      // Hover to preview the wallpaper in motion.
      const play = () => {
        let vid = st.querySelector('video');
        if (!vid) { vid = el('video'); vid.muted = true; vid.loop = true; vid.playsInline = true; vid.preload = 'auto'; vid.src = v.url; st.appendChild(vid); }
        vid.play().then(() => st.classList.add('playing')).catch(() => {});
      };
      const stop = () => { const vid = st.querySelector('video'); if (vid) vid.pause(); st.classList.remove('playing'); };
      st.addEventListener('mouseenter', play); st.addEventListener('mouseleave', stop);
      cards.push(wpCard('lib:' + v.id, v.name, v.desc, st, { run: () => setWallpaper({ type: 'lib:' + v.id }) }));
    }
    const shaderCards = window.GlintShaders.LIST.map((s) => {
      const st = el('div', 'stage lib');
      const img = window.GlintShaders.still(s.id);
      if (img) st.style.backgroundImage = 'url("' + img + '")';
      return wpCard('gl:' + s.id, s.name, s.desc, st, { run: () => setWallpaper({ type: 'gl:' + s.id }) });
    });
    $('#shaderwalls').replaceChildren(...shaderCards);
    const own = [];
    const vs = el('div', 'stage video', wp.videoName ? wp.videoName : 'MP4, MOV or WebM from your Mac');
    if (wp.video) {
      // Show the file's real resolution next to the screen's, so it is clear whether the source is sharp enough.
      const probe = el('video'); probe.preload = 'metadata'; probe.muted = true;
      probe.addEventListener('loadedmetadata', () => {
        const sw = Math.round(area.fullWidth * area.scale); const sh = Math.round(area.fullHeight * area.scale);
        const low = probe.videoWidth < sw * 0.95;
        const d = el('div', '', low ? 'Lower than your screen, so it is stretched and looks soft' : 'Matches or exceeds your screen');
        d.style.color = low ? '#ffb86b' : '#86efac';
        vs.replaceChildren(el('div', '', wp.videoName), el('div', '', 'Video: ' + probe.videoWidth + ' × ' + probe.videoHeight + ' px'), el('div', '', 'Screen: ' + sw + ' × ' + sh + ' px'), d);
      });
      probe.src = wp.video;
    }
    const pick = async () => { const f = await window.glint.invoke('wallpaper:pick'); if (f) setWallpaper({ type: 'video', video: f.url, videoName: f.name }); };
    own.push(wpCard('video', 'Your own video', 'Loops silently behind your widgets', vs,
      wp.video && wp.type !== 'video' ? { run: () => setWallpaper({ type: 'video' }) } : { label: wp.type === 'video' ? 'Change…' : 'Choose…', run: pick }));
    const ys = el('div', 'stage yt');
    if (wp.youtube) ys.style.backgroundImage = 'url(https://i.ytimg.com/vi/' + wp.youtube + '/hqdefault.jpg)';
    else ys.textContent = 'Paste a YouTube link below';
    const yin = el('input');
    const yc = wpCard('youtube', 'YouTube video', 'Streams muted and looped. Needs internet.', ys,
      wp.youtube && wp.type !== 'youtube' ? { run: () => setWallpaper({ type: 'youtube' }) } : { label: wp.type === 'youtube' ? 'In use' : 'Paste link', run: () => yin.focus() });
    const row = el('div', 'ytrow');
    yin.type = 'text'; yin.placeholder = 'https://www.youtube.com/watch?v=…';
    yin.setAttribute('aria-label', 'YouTube link'); yin.value = wp.youtube ? 'https://youtu.be/' + wp.youtube : '';
    const ygo = el('button', '', 'Set');
    const apply = () => {
      const m = /(?:v=|youtu\.be\/|embed\/|shorts\/|live\/)([A-Za-z0-9_-]{11})/.exec(yin.value) || /^([A-Za-z0-9_-]{11})$/.exec(yin.value.trim());
      if (!m) { yin.value = ''; yin.placeholder = 'That does not look like a YouTube link'; return; }
      setWallpaper({ type: 'youtube', youtube: m[1] });
    };
    ygo.addEventListener('click', apply);
    yin.addEventListener('keydown', (e) => { if (e.key === 'Enter') apply(); });
    row.append(yin, ygo); if (!wpLocked('youtube')) yc.appendChild(row);
    own.push(yc);
    $('#wallpapers').replaceChildren(...cards);
    $('#ownwalls').replaceChildren(...own);
    $('#dim').value = wp.dim; $('#dimLabel').textContent = 'Dim · ' + Math.round(wp.dim * 100) + '%';
    $('#speed').value = wp.speed; $('#speedLabel').textContent = 'Speed · ' + Number(wp.speed).toFixed(1) + '×';
    $('#shuffle').value = String(cfg.prefs.shuffle || 0);
    $('#shuffle').disabled = !lic.pro; $('#shufflePro').hidden = lic.pro;
  }
  $('#dim').addEventListener('input', (e) => { cfg.wallpaper.dim = Number(e.target.value); commit(); $('#dimLabel').textContent = 'Dim · ' + Math.round(cfg.wallpaper.dim * 100) + '%'; });
  $('#speed').addEventListener('change', (e) => setWallpaper({ speed: Number(e.target.value) }));
  $('#shuffle').addEventListener('change', (e) => { cfg.prefs.shuffle = Number(e.target.value); commit(); });

  /* ---------- focus ---------- */
  const focusPrev = makePreview('focus', {}, 300, 300);
  $('#focusStage').appendChild(focusPrev);
  function renderFocusCtl() {
    const f = (RT.ctx.stats && RT.ctx.stats.focus) || { state: 'idle' };
    const t = $('#fToggle');
    t.textContent = f.state === 'idle' ? 'Start focus' : f.state === 'paused' ? 'Resume' : 'Pause';
    $('#fSkip').hidden = f.state === 'idle'; $('#fStop').hidden = f.state === 'idle';
    $('#fSkip').textContent = (f.state === 'break' || f.mode === 'break') ? 'Skip break' : 'Finish early';
    const mini = $('#miniFocus');
    if (f.state === 'idle') { if (mini.childElementCount) mini.replaceChildren(); return; }
    const left = f.state === 'paused' ? f.left : Math.max(0, f.endAt - Date.now());
    const s = Math.round(left / 1000);
    const b = mini.firstChild || (() => { const x = el('button'); x.addEventListener('click', () => goTab('focus')); mini.appendChild(x); return x; })();
    b.innerHTML = `${f.mode === 'break' ? 'BREAK' : 'FOCUS'}${f.state === 'paused' ? ' · PAUSED' : ''}<b>${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}</b>`;
  }
  $('#fToggle').addEventListener('click', () => window.glint.invoke('focus:cmd', 'toggle'));
  $('#fSkip').addEventListener('click', () => window.glint.invoke('focus:cmd', 'skip'));
  $('#fStop').addEventListener('click', () => window.glint.invoke('focus:cmd', 'stop'));
  $('#fAdd').addEventListener('click', () => {
    if (!cfg.widgets.some((w) => w.type === 'focus')) addWidget('focus');
    $('#fAdd').textContent = 'It is on your desktop ✓';
  });
  function renderFocusPrefs() {
    $('#fWork').value = cfg.prefs.focusWork; $('#fWorkLabel').textContent = 'Focus length · ' + cfg.prefs.focusWork + ' min';
    $('#fBreak').value = cfg.prefs.focusBreak; $('#fBreakLabel').textContent = 'Break length · ' + cfg.prefs.focusBreak + ' min';
    $('#fAuto').checked = !!cfg.prefs.autoBreak;
  }
  $('#fWork').addEventListener('input', (e) => { cfg.prefs.focusWork = Number(e.target.value); renderFocusPrefs(); commit(); });
  $('#fBreak').addEventListener('input', (e) => { cfg.prefs.focusBreak = Number(e.target.value); renderFocusPrefs(); commit(); });
  $('#fAuto').addEventListener('change', (e) => { cfg.prefs.autoBreak = e.target.checked; commit(); });

  /* ---------- skins ---------- */
  function renderSkins() {
    const list = $('#skinlist');
    if (!skins.length) { list.innerHTML = '<div class="empty">No skins found. Open the skins folder to add one.</div>'; return; }
    list.replaceChildren(...skins.map((s) => card('skin:' + s.id, { name: s.name, desc: s.desc })));
  }
  $('#openSkins').addEventListener('click', () => window.glint.invoke('skins:open'));
  $('#reloadSkins').addEventListener('click', async () => { skins = await window.glint.invoke('skins:list'); renderSkins(); });

  /* ---------- settings ---------- */
  function renderSettings() {
    $('#login').checked = !!cfg.launchAtLogin;
    $('#menubar').value = cfg.prefs.menubar;
    $('#saver').checked = !!cfg.prefs.saverBattery;
    $('#shortcuts').checked = !!cfg.prefs.shortcuts;
  }
  $('#login').addEventListener('change', (e) => { cfg.launchAtLogin = e.target.checked; commit(); });
  $('#menubar').addEventListener('change', (e) => { cfg.prefs.menubar = e.target.value; commit(); });
  $('#saver').addEventListener('change', (e) => { cfg.prefs.saverBattery = e.target.checked; commit(); });
  $('#shortcuts').addEventListener('change', (e) => { cfg.prefs.shortcuts = e.target.checked; commit(); });
  const setupMsg = (t, ok) => { const m = $('#setupMsg'); m.className = 'msg ' + (ok ? 'ok' : 'err'); m.textContent = t; };
  $('#exportBtn').addEventListener('click', async () => { const n = await window.glint.invoke('setup:export'); if (n) setupMsg('Saved ' + n + '.', true); });
  $('#importBtn').addEventListener('click', async () => {
    const r = await window.glint.invoke('setup:import');
    if (r.ok) setupMsg('Setup imported.', true); else if (r.error) setupMsg(r.error, false);
  });
  let resetArmed = false;
  $('#resetBtn').addEventListener('click', async () => {
    if (!resetArmed) { resetArmed = true; $('#resetBtn').textContent = 'Click again to reset'; setTimeout(() => { resetArmed = false; $('#resetBtn').textContent = 'Reset to the starting layout'; }, 3000); return; }
    resetArmed = false; $('#resetBtn').textContent = 'Reset to the starting layout';
    await window.glint.invoke('setup:reset'); setupMsg('Back to the starting layout. Your scenes are kept.', true);
  });

  /* ---------- pro ---------- */
  function renderPro() {
    $('#upgrade').hidden = lic.pro; $('#proBadge').hidden = !lic.pro;
    $('#upgrade').textContent = lic.comingSoon ? 'Pro · Coming soon' : 'Upgrade · ' + lic.price;
    $('#proPrice').textContent = lic.price;
    $('#buyBtn').textContent = 'Buy Glint Pro · ' + lic.price;
    $('#proBuy').hidden = lic.pro; $('#proOwned').hidden = !lic.pro;
    $('#proTitle').textContent = lic.pro ? 'You have Glint Pro' : 'Unlock everything in Glint';
    $('#testNote').hidden = !lic.testMode || !!lic.comingSoon;
    $('#buyBtn').disabled = !lic.canBuy;
    if (lic.comingSoon) {
      $('#buyBtn').textContent = 'Glint Pro · Coming soon';
      $('#buyNote').textContent = 'Glint Pro launches soon for ' + lic.price + ', one-time. Everything in the free plan is yours to keep. Already have a licence key? Paste it below.';
      if (!lic.pro) { $('#proTitle').textContent = 'Glint Pro is coming soon'; $('#proLead').textContent = 'One payment, yours to keep. No subscription.'; }
    } else if (!lic.canBuy) $('#buyNote').textContent = 'The store link is not set up yet. If you already have a licence key, paste it below.';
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
  function refreshLook() { renderLook(); renderActive(); renderWallpapers(); renderScenes(); }
  function refreshAll() { renderPro(); renderThemes(); refreshLook(); }
  window.glint.on('license', (s) => { lic = s; refreshAll(); });
  window.glint.on('open-tab', (tab) => goTab(tab));

  /* ---------- tabs + header ---------- */
  document.querySelectorAll('nav [role="tab"]').forEach((t) => {
    t.addEventListener('click', () => {
      document.querySelectorAll('nav [role="tab"]').forEach((x) => x.setAttribute('aria-selected', String(x === t)));
      document.querySelectorAll('main > section').forEach((s) => { s.hidden = s.id !== 'tab-' + t.dataset.tab; });
      if (t.dataset.tab === 'active') renderActive();
      $('main').scrollTop = 0;
    });
  });

  const arrange = $('#arrange');
  function showEditing() {
    arrange.textContent = editing ? 'Done arranging' : 'Arrange widgets';
    arrange.classList.toggle('on', editing);
  }
  arrange.addEventListener('click', async () => { editing = await window.glint.invoke('edit:set', !editing); showEditing(); });
  function showHidden() { $('#hideBtn').textContent = cfg.hidden ? 'Show widgets' : 'Hide widgets'; $('#hideBtn').classList.toggle('on', !!cfg.hidden); }
  $('#hideBtn').addEventListener('click', () => { cfg.hidden = !cfg.hidden; commit(); showHidden(); });
  window.glint.on('edit', (on) => { editing = on; showEditing(); });
  window.glint.on('config', (next) => { cfg = next; refreshLook(); renderSettings(); renderFocusPrefs(); showHidden(); renderWelcome(); });

  /* ---------- boot ---------- */
  renderCats();
  renderGallery();
  renderWelcome();
  renderSkins();
  renderThemes();
  renderScenes();
  renderWallpapers();
  renderPro();
  renderSettings();
  renderFocusPrefs();
  showHidden();
  $('#lookStage').append(makePreview('clock', {}, 300, 150), makePreview('system', {}, 300, 150));
  renderLook();
  renderActive();
  showEditing();

  RT.start(
    () => ['New Delhi'],
    (ctx) => {
      if (previews.length > 400) previews.splice(0, previews.length, ...previews.filter((p) => p.inner.isConnected));
      for (const p of previews) if (p.inner.isConnected && p.inner.offsetParent !== null) GW.update(p.inner, p.w, ctx, skins);
      renderFocusCtl();
    }
  );
})();
