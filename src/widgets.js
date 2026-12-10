// Shared widget catalog + renderers (used by the desktop overlay and the control panel).
(function () {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const $ = (el, sel) => el.querySelector(sel);
  const pad = (n) => String(n).padStart(2, '0');
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  function bytes(n) {
    if (!n || n < 0) return '0 B';
    const u = ['B', 'KB', 'MB', 'GB', 'TB'];
    let i = 0;
    while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
    return (n >= 100 || i === 0 ? Math.round(n) : n.toFixed(1)) + ' ' + u[i];
  }

  function wmo(code) {
    if (code === 0) return ['☀️', 'Clear'];
    if (code <= 2) return ['🌤️', 'Partly cloudy'];
    if (code === 3) return ['☁️', 'Overcast'];
    if (code <= 48) return ['🌫️', 'Fog'];
    if (code <= 57) return ['🌦️', 'Drizzle'];
    if (code <= 67) return ['🌧️', 'Rain'];
    if (code <= 77) return ['🌨️', 'Snow'];
    if (code <= 82) return ['🌧️', 'Showers'];
    if (code <= 86) return ['🌨️', 'Snow showers'];
    return ['⛈️', 'Thunderstorm'];
  }

  const C = 2 * Math.PI * 34;
  const ring = (key, label) =>
    `<div class="ring" data-k="${key}"><svg viewBox="0 0 80 80"><circle class="rt" cx="40" cy="40" r="34"/>` +
    `<circle class="rv" cx="40" cy="40" r="34" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${C.toFixed(1)}"/></svg>` +
    `<div class="rc"><b>–</b><span>${label}</span></div></div>`;
  function setRing(el, key, pct, text) {
    const r = $(el, `.ring[data-k="${key}"]`);
    if (!r) return;
    const p = Math.min(100, Math.max(0, pct || 0));
    $(r, '.rv').setAttribute('stroke-dashoffset', (C * (1 - p / 100)).toFixed(1));
    $(r, 'b').textContent = text != null ? text : Math.round(p) + '%';
  }

  const CATALOG = {
    clock: {
      name: 'Digital Clock', desc: 'Large time readout', w: 330,
      defaults: { h24: false, seconds: false },
      fields: [{ k: 'h24', label: '24-hour time', type: 'bool' }, { k: 'seconds', label: 'Show seconds', type: 'bool' }],
      html: () => `<div class="clk"><span class="t">--:--</span><span class="ap"></span></div><div class="sub"></div>`,
      update(el, w, ctx) {
        const d = ctx.now; let h = d.getHours(); let ap = '';
        if (!w.opts.h24) { ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; }
        $(el, '.t').textContent = (w.opts.h24 ? pad(h) : h) + ':' + pad(d.getMinutes()) + (w.opts.seconds ? ':' + pad(d.getSeconds()) : '');
        $(el, '.ap').textContent = ap;
        $(el, '.sub').textContent = DAYS[d.getDay()] + ', ' + d.getDate() + ' ' + MONTHS[d.getMonth()];
      }
    },
    analog: {
      name: 'Analog Clock', desc: 'Classic clock face', w: 200, defaults: {}, fields: [],
      html() {
        let ticks = '';
        for (let i = 0; i < 12; i++) ticks += `<line class="tick${i % 3 ? '' : ' major'}" x1="80" y1="10" x2="80" y2="${i % 3 ? 16 : 20}" transform="rotate(${i * 30} 80 80)"/>`;
        return `<svg class="analog" viewBox="0 0 160 160"><circle class="face" cx="80" cy="80" r="76"/>${ticks}` +
          `<line class="hh" x1="80" y1="80" x2="80" y2="42"/><line class="mh" x1="80" y1="80" x2="80" y2="24"/>` +
          `<line class="sh" x1="80" y1="92" x2="80" y2="20"/><circle class="pin" cx="80" cy="80" r="4"/></svg>`;
      },
      update(el, w, ctx) {
        const d = ctx.now; const s = d.getSeconds(); const m = d.getMinutes() + s / 60; const h = (d.getHours() % 12) + m / 60;
        $(el, '.hh').setAttribute('transform', `rotate(${h * 30} 80 80)`);
        $(el, '.mh').setAttribute('transform', `rotate(${m * 6} 80 80)`);
        $(el, '.sh').setAttribute('transform', `rotate(${s * 6} 80 80)`);
      }
    },
    date: {
      name: 'Date', desc: 'Day, date and month', w: 230, defaults: {}, fields: [],
      html: () => `<div class="dow"></div><div class="dnum"></div><div class="mon"></div>`,
      update(el, w, ctx) {
        const d = ctx.now;
        $(el, '.dow').textContent = DAYS[d.getDay()];
        $(el, '.dnum').textContent = d.getDate();
        $(el, '.mon').textContent = MONTHS[d.getMonth()] + ' ' + d.getFullYear();
      }
    },
    calendar: {
      name: 'Calendar', desc: 'This month at a glance', w: 290,
      defaults: { monday: true },
      fields: [{ k: 'monday', label: 'Week starts on Monday', type: 'bool' }],
      html: () => `<div class="cal-h"></div><div class="cal-g"></div>`,
      update(el, w, ctx) {
        const d = ctx.now; const key = d.toDateString() + w.opts.monday;
        if (el._key === key) return; el._key = key;
        $(el, '.cal-h').textContent = MONTHS[d.getMonth()] + ' ' + d.getFullYear();
        const names = w.opts.monday ? ['M', 'T', 'W', 'T', 'F', 'S', 'S'] : ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
        let first = new Date(d.getFullYear(), d.getMonth(), 1).getDay();
        if (w.opts.monday) first = (first + 6) % 7;
        const days = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
        let h = names.map((n) => `<i class="hd">${n}</i>`).join('');
        for (let i = 0; i < first; i++) h += '<i></i>';
        for (let i = 1; i <= days; i++) h += `<i class="${i === d.getDate() ? 'today' : ''}">${i}</i>`;
        $(el, '.cal-g').innerHTML = h;
      }
    },
    system: {
      name: 'System Rings', desc: 'CPU, memory and disk', w: 330, defaults: {}, fields: [],
      html: () => `<div class="rings">${ring('cpu', 'CPU')}${ring('mem', 'RAM')}${ring('disk', 'DISK')}</div><div class="sub sys-sub"></div>`,
      update(el, w, ctx) {
        const s = ctx.stats; if (!s) return;
        setRing(el, 'cpu', s.cpu);
        setRing(el, 'mem', s.memTotal ? (s.memUsed / s.memTotal) * 100 : 0);
        setRing(el, 'disk', s.diskTotal ? (s.diskUsed / s.diskTotal) * 100 : 0);
        $(el, '.sys-sub').textContent = bytes(s.memUsed) + ' of ' + bytes(s.memTotal) + ' memory · ' + bytes(Math.max(0, s.diskTotal - s.diskUsed)) + ' free';
      }
    },
    cpugraph: {
      name: 'CPU Graph', desc: 'Live load history and cores', w: 320, defaults: {}, fields: [],
      html: () => `<div class="row"><span class="lbl">CPU</span><b class="big cpu-v">–</b></div><canvas class="spark" width="560" height="120"></canvas><div class="cores"></div>`,
      update(el, w, ctx) {
        const s = ctx.stats; if (!s) return;
        el._hist = el._hist || [];
        el._hist.push(s.cpu); if (el._hist.length > 60) el._hist.shift();
        $(el, '.cpu-v').textContent = s.cpu + '%';
        const cv = $(el, '.spark'); const g = cv.getContext('2d'); const W = cv.width; const H = cv.height;
        const accent = getComputedStyle(el).getPropertyValue('--accent').trim() || '#5ee6c8';
        g.clearRect(0, 0, W, H);
        g.beginPath();
        el._hist.forEach((v, i) => {
          const x = W - (el._hist.length - 1 - i) * (W / 59); const y = H - 4 - (v / 100) * (H - 8);
          if (i) g.lineTo(x, y); else g.moveTo(x, y);
        });
        g.strokeStyle = accent; g.lineWidth = 4; g.lineJoin = 'round'; g.stroke();
        g.lineTo(W, H); g.lineTo(W - (el._hist.length - 1) * (W / 59), H); g.closePath();
        g.globalAlpha = 0.16; g.fillStyle = accent; g.fill(); g.globalAlpha = 1;
        const cores = s.cores.slice(0, 16);
        const box = $(el, '.cores');
        if (box.children.length !== cores.length) box.innerHTML = cores.map(() => '<i><u></u></i>').join('');
        cores.forEach((v, i) => { box.children[i].firstChild.style.height = Math.max(4, v) + '%'; });
      }
    },
    battery: {
      name: 'Battery', desc: 'Charge and time remaining', w: 270, defaults: {}, fields: [],
      html: () => `<div class="row"><span class="lbl">BATTERY</span><b class="big bat-v">–</b></div><div class="bar"><u class="bat-b"></u></div><div class="sub bat-s"></div>`,
      update(el, w, ctx) {
        const b = ctx.stats && ctx.stats.battery;
        if (!b) { $(el, '.bat-v').textContent = '—'; $(el, '.bat-s').textContent = 'No battery detected'; $(el, '.bat-b').style.width = '0%'; return; }
        $(el, '.bat-v').textContent = b.percent + '%';
        const bar = $(el, '.bat-b'); bar.style.width = b.percent + '%'; bar.classList.toggle('low', b.percent <= 20 && !b.ac);
        const st = b.state.charAt(0).toUpperCase() + b.state.slice(1);
        $(el, '.bat-s').textContent = (b.ac ? 'On power · ' : '') + st + (b.time && b.time !== '0:00' ? ' · ' + b.time + ' left' : '');
      }
    },
    network: {
      name: 'Network', desc: 'Download and upload speed', w: 270, defaults: {}, fields: [],
      html: () => `<div class="lbl">NETWORK</div><div class="net"><div><span class="ar">↓</span><b class="nd">–</b></div><div><span class="ar up">↑</span><b class="nu">–</b></div></div>`,
      update(el, w, ctx) {
        const s = ctx.stats; if (!s) return;
        $(el, '.nd').textContent = bytes(s.netDown) + '/s';
        $(el, '.nu').textContent = bytes(s.netUp) + '/s';
      }
    },
    weather: {
      name: 'Weather', desc: 'Now plus a 3-day outlook', w: 300,
      defaults: { city: 'New Delhi', unit: 'C' },
      fields: [{ k: 'city', label: 'City', type: 'text' }, { k: 'unit', label: 'Unit', type: 'select', options: [['C', 'Celsius'], ['F', 'Fahrenheit']] }],
      html: () => `<div class="wx-top"><span class="wx-i"></span><b class="wx-t">–</b><div class="wx-m"><div class="wx-c"></div><div class="sub wx-d"></div></div></div><div class="wx-days"></div>`,
      update(el, w, ctx) {
        const data = ctx.weather[(w.opts.city || '').toLowerCase()];
        const key = JSON.stringify(data || null) + w.opts.unit;
        if (el._key === key) return; el._key = key;
        const conv = (t) => (w.opts.unit === 'F' ? Math.round(t * 9 / 5 + 32) : t) + '°';
        if (!data || data.error) {
          $(el, '.wx-i').textContent = '🌡️'; $(el, '.wx-t').textContent = '–';
          $(el, '.wx-c').textContent = w.opts.city || 'Weather';
          $(el, '.wx-d').textContent = data ? data.error : 'Loading…'; $(el, '.wx-days').innerHTML = '';
          return;
        }
        const [icon, text] = wmo(data.code);
        $(el, '.wx-i').textContent = icon; $(el, '.wx-t').textContent = conv(data.temp);
        $(el, '.wx-c').textContent = data.city; $(el, '.wx-d').textContent = text + ' · feels ' + conv(data.feels);
        $(el, '.wx-days').innerHTML = data.days.map((d) => {
          const day = DAYS[new Date(d.date + 'T12:00:00').getDay()].slice(0, 3);
          return `<div><span>${day}</span><em>${wmo(d.code)[0]}</em><b>${conv(d.max)}</b><span>${conv(d.min)}</span></div>`;
        }).join('');
      }
    },
    note: {
      name: 'Sticky Note', desc: 'A line or two of your own text', w: 280,
      defaults: { text: 'Build something new.' },
      fields: [{ k: 'text', label: 'Text', type: 'textarea' }],
      html: (w) => `<div class="note">${esc(w.opts.text)}</div>`,
      update() {}
    },
    nowplaying: {
      name: 'Now Playing', desc: 'Current track from Music or Spotify', w: 300, defaults: {}, fields: [],
      html: () => `<div class="np"><div class="np-art"><i></i><i></i><i></i></div><div class="np-m"><b class="np-t"></b><div class="sub np-a"></div></div></div>`,
      update(el, w, ctx) {
        const n = ctx.stats && ctx.stats.nowPlaying;
        $(el, '.np').classList.toggle('on', !!n);
        $(el, '.np-t').textContent = n ? n.title : 'Nothing playing';
        $(el, '.np-a').textContent = n ? n.artist + ' · ' + n.app : 'Play something in Music or Spotify';
      }
    }
  };

  const FONTS = {
    system: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Helvetica Neue", "Segoe UI", sans-serif',
    rounded: 'ui-rounded, "SF Pro Rounded", "Nunito", -apple-system, sans-serif',
    mono: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace',
    serif: 'ui-serif, "New York", Georgia, serif'
  };

  function applyTheme(root, theme) {
    root.style.setProperty('--accent', theme.accent || '#5ee6c8');
    root.style.setProperty('--wfont', FONTS[theme.font] || FONTS.system);
    root.dataset.text = theme.text === 'dark' ? 'dark' : 'light';
    root.dataset.style = ['card', 'bare', 'outline'].includes(theme.style) ? theme.style : 'card';
  }

  function defFor(type, skins) {
    if (type.startsWith('skin:')) {
      const s = (skins || []).find((x) => 'skin:' + x.id === type);
      return s ? { skin: s, name: s.name, desc: s.desc, w: s.w, defaults: {}, fields: [] } : null;
    }
    return CATALOG[type] || null;
  }

  // Build the inner DOM of a widget. `el` is the .w-inner node.
  function mount(el, w, skins) {
    const def = defFor(w.type, skins);
    el._key = null; el._hist = null;
    if (!def) { el.innerHTML = '<div class="sub">Missing skin</div>'; el.style.width = '180px'; return; }
    if (def.skin) {
      el.classList.add('is-skin');
      el.style.width = def.skin.w + 'px'; el.style.height = def.skin.h + 'px';
      const f = document.createElement('iframe');
      f.setAttribute('sandbox', 'allow-scripts');
      f.src = def.skin.url;
      el.replaceChildren(f);
      return;
    }
    el.style.width = def.w + 'px';
    w.opts = Object.assign({}, def.defaults, w.opts);
    el.innerHTML = def.html(w);
  }

  function update(el, w, ctx, skins) {
    const def = defFor(w.type, skins);
    if (!def) return;
    if (def.skin) {
      const f = el.firstChild;
      if (f && f.contentWindow) {
        f.contentWindow.postMessage({ type: 'glint', now: ctx.now.getTime(), stats: ctx.stats, accent: getComputedStyle(el).getPropertyValue('--accent').trim() }, '*');
      }
      return;
    }
    try { def.update(el, w, ctx); } catch (e) { console.error('widget ' + w.type, e); }
  }

  window.GlintWidgets = { CATALOG, FONTS, applyTheme, defFor, mount, update, esc };
})();
