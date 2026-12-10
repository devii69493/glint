// Control panel: gallery, active widgets, appearance, skins.
(async function () {
  const GW = window.GlintWidgets;
  const RT = window.GlintRuntime;
  const $ = (s) => document.querySelector(s);

  let cfg = await window.glint.invoke('config:get');
  let skins = await window.glint.invoke('skins:list');
  let editing = await window.glint.invoke('edit:get');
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
    custom.addEventListener('input', () => { cfg.theme.accent = custom.value; commit(); renderLook(); });
    sw.replaceChildren(...SWATCHES.map((c) => {
      const b = document.createElement('button');
      b.style.background = c; b.setAttribute('aria-label', 'Accent ' + c);
      b.classList.toggle('on', cfg.theme.accent.toLowerCase() === c);
      b.addEventListener('click', () => { cfg.theme.accent = c; commit(); renderLook(); });
      return b;
    }), custom);
    document.querySelectorAll('.seg').forEach((seg) => {
      seg.querySelectorAll('button').forEach((b) => {
        b.classList.toggle('on', cfg.theme[seg.dataset.key] === b.dataset.v);
        b.onclick = () => { cfg.theme[seg.dataset.key] = b.dataset.v; commit(); renderLook(); };
      });
    });
    $('#login').checked = !!cfg.launchAtLogin;
  }
  $('#login').addEventListener('change', (e) => { cfg.launchAtLogin = e.target.checked; commit(); });

  /* ---------- skins ---------- */
  function renderSkins() {
    const list = $('#skinlist');
    if (!skins.length) { list.innerHTML = '<div class="empty">No skins found. Open the skins folder to add one.</div>'; return; }
    list.replaceChildren(...skins.map((s) => card('skin:' + s.id, { name: s.name, desc: s.desc })));
  }
  $('#openSkins').addEventListener('click', () => window.glint.invoke('skins:open'));
  $('#reloadSkins').addEventListener('click', async () => { skins = await window.glint.invoke('skins:list'); renderSkins(); });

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
  window.glint.on('edit', (on) => { editing = on; showEditing(); });
  window.glint.on('config', (next) => { cfg = next; renderLook(); renderActive(); });

  /* ---------- boot ---------- */
  renderGallery();
  renderPresets();
  renderSkins();
  $('#lookStage').append(makePreview('clock', {}, 300, 150), makePreview('system', {}, 300, 150));
  renderLook();
  renderActive();
  showEditing();

  RT.start(
    () => ['New Delhi'],
    (ctx) => { for (const p of previews) if (p.inner.isConnected) GW.update(p.inner, p.w, ctx, skins); }
  );
})();
