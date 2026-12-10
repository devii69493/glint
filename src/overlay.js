// Desktop overlay: draws the widgets; in edit mode lets you drag, resize and remove them.
(async function () {
  const GW = window.GlintWidgets;
  const RT = window.GlintRuntime;
  const params = new URLSearchParams(location.search);
  const EDIT = params.get('edit') === '1';
  const root = document.getElementById('root');
  document.body.classList.toggle('edit', EDIT);
  document.body.classList.toggle('test', params.get('test') === '1');

  let cfg = await window.glint.invoke('config:get');
  let skins = await window.glint.invoke('skins:list');
  const nodes = new Map(); // id -> { el, inner, key }
  let selected = null;

  const keyOf = (w) => w.type + '|' + JSON.stringify(w.opts || {});
  const commit = () => window.glint.invoke('config:set', cfg);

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
        '<button data-a="bigger" aria-label="Bigger">+</button><button class="del" data-a="remove" aria-label="Remove widget">✕</button>';
      el.append(grab, tools);
    }
    root.appendChild(el);
    return { el, inner, key: keyOf(w) };
  }

  function render() {
    GW.applyTheme(document.documentElement, cfg.theme);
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
    const hadSkin = next.widgets.some((w) => w.type.startsWith('skin:') && !GW.defFor(w.type, skins));
    if (hadSkin) skins = await window.glint.invoke('skins:list');
    cfg = next;
    render();
  });

  render();
  RT.start(
    () => cfg.widgets.filter((w) => w.type === 'weather').map((w) => (w.opts && w.opts.city) || ''),
    (ctx) => { for (const w of cfg.widgets) { const n = nodes.get(w.id); if (n) GW.update(n.inner, w, ctx, skins); } }
  );

  if (!EDIT) return;

  /* ----- edit mode ----- */
  const SNAP = 8;
  let drag = null;

  function select(id) {
    selected = id;
    for (const [wid, n] of nodes) n.el.classList.toggle('sel', wid === id);
  }

  root.addEventListener('mousedown', (e) => {
    const el = e.target.closest('.w');
    if (!el) { select(null); return; }
    if (e.target.closest('.tools')) return;
    const w = cfg.widgets.find((x) => x.id === el.dataset.id);
    if (!w) return;
    select(w.id);
    drag = { w, el, dx: e.clientX - w.x, dy: e.clientY - w.y, moved: false };
    el.classList.add('drag');
    e.preventDefault();
  });

  document.addEventListener('mousemove', (e) => {
    if (!drag) return;
    const r = drag.el.getBoundingClientRect();
    let x = Math.round((e.clientX - drag.dx) / SNAP) * SNAP;
    let y = Math.round((e.clientY - drag.dy) / SNAP) * SNAP;
    x = Math.max(0, Math.min(window.innerWidth - Math.min(r.width, 80), x));
    y = Math.max(0, Math.min(window.innerHeight - Math.min(r.height, 60), y));
    if (x !== drag.w.x || y !== drag.w.y) drag.moved = true;
    drag.w.x = x; drag.w.y = y;
    place(nodes.get(drag.w.id), drag.w);
  });

  document.addEventListener('mouseup', () => {
    if (!drag) return;
    drag.el.classList.remove('drag');
    if (drag.moved) commit();
    drag = null;
  });

  root.addEventListener('click', (e) => {
    const b = e.target.closest('.tools button');
    if (!b) return;
    const id = b.closest('.w').dataset.id;
    const w = cfg.widgets.find((x) => x.id === id);
    if (!w) return;
    if (b.dataset.a === 'remove') { cfg.widgets = cfg.widgets.filter((x) => x.id !== id); selected = null; }
    if (b.dataset.a === 'bigger') w.scale = Math.min(3, +(w.scale + 0.1).toFixed(2));
    if (b.dataset.a === 'smaller') w.scale = Math.max(0.4, +(w.scale - 0.1).toFixed(2));
    render();
    commit();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { window.glint.invoke('edit:set', false); return; }
    const w = cfg.widgets.find((x) => x.id === selected);
    if (!w) return;
    const step = e.shiftKey ? 40 : SNAP;
    const move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (move) { w.x = Math.max(0, w.x + move[0]); w.y = Math.max(0, w.y + move[1]); render(); commit(); e.preventDefault(); }
    if (e.key === 'Backspace' || e.key === 'Delete') { cfg.widgets = cfg.widgets.filter((x) => x.id !== w.id); selected = null; render(); commit(); }
  });

  document.getElementById('done').addEventListener('click', () => window.glint.invoke('edit:set', false));
  document.getElementById('more').addEventListener('click', () => window.glint.invoke('panel:open'));
})();
