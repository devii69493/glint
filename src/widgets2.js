// Glint 0.8 widget pack: adds to GlintWidgets.CATALOG (loaded after widgets.js).
(function () {
  const GW = window.GlintWidgets;
  const esc = GW.esc;
  const $ = (el, sel) => el.querySelector(sel);
  const pad = (n) => String(n).padStart(2, '0');
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  /* ---------- world clocks ---------- */
  const CITY_TZ = {
    'new delhi': 'Asia/Kolkata', delhi: 'Asia/Kolkata', mumbai: 'Asia/Kolkata', bengaluru: 'Asia/Kolkata', bangalore: 'Asia/Kolkata',
    kolkata: 'Asia/Kolkata', chennai: 'Asia/Kolkata', hyderabad: 'Asia/Kolkata', pune: 'Asia/Kolkata', india: 'Asia/Kolkata',
    london: 'Europe/London', dublin: 'Europe/Dublin', lisbon: 'Europe/Lisbon', paris: 'Europe/Paris', berlin: 'Europe/Berlin',
    madrid: 'Europe/Madrid', rome: 'Europe/Rome', amsterdam: 'Europe/Amsterdam', zurich: 'Europe/Zurich', stockholm: 'Europe/Stockholm',
    athens: 'Europe/Athens', istanbul: 'Europe/Istanbul', moscow: 'Europe/Moscow', kyiv: 'Europe/Kyiv', warsaw: 'Europe/Warsaw',
    dubai: 'Asia/Dubai', 'abu dhabi': 'Asia/Dubai', doha: 'Asia/Qatar', riyadh: 'Asia/Riyadh', tehran: 'Asia/Tehran',
    karachi: 'Asia/Karachi', lahore: 'Asia/Karachi', dhaka: 'Asia/Dhaka', kathmandu: 'Asia/Kathmandu', colombo: 'Asia/Colombo',
    bangkok: 'Asia/Bangkok', jakarta: 'Asia/Jakarta', singapore: 'Asia/Singapore', 'kuala lumpur': 'Asia/Kuala_Lumpur',
    'hong kong': 'Asia/Hong_Kong', shanghai: 'Asia/Shanghai', beijing: 'Asia/Shanghai', taipei: 'Asia/Taipei', manila: 'Asia/Manila',
    seoul: 'Asia/Seoul', tokyo: 'Asia/Tokyo', osaka: 'Asia/Tokyo', sydney: 'Australia/Sydney', melbourne: 'Australia/Melbourne',
    perth: 'Australia/Perth', brisbane: 'Australia/Brisbane', auckland: 'Pacific/Auckland', honolulu: 'Pacific/Honolulu',
    'los angeles': 'America/Los_Angeles', 'san francisco': 'America/Los_Angeles', seattle: 'America/Los_Angeles',
    vancouver: 'America/Vancouver', denver: 'America/Denver', phoenix: 'America/Phoenix', chicago: 'America/Chicago',
    dallas: 'America/Chicago', houston: 'America/Chicago', 'mexico city': 'America/Mexico_City', toronto: 'America/Toronto',
    'new york': 'America/New_York', nyc: 'America/New_York', boston: 'America/New_York', miami: 'America/New_York',
    washington: 'America/New_York', bogota: 'America/Bogota', lima: 'America/Lima', santiago: 'America/Santiago',
    'buenos aires': 'America/Argentina/Buenos_Aires', 'sao paulo': 'America/Sao_Paulo', 'rio de janeiro': 'America/Sao_Paulo',
    cairo: 'Africa/Cairo', lagos: 'Africa/Lagos', nairobi: 'Africa/Nairobi', johannesburg: 'Africa/Johannesburg',
    'cape town': 'Africa/Johannesburg', casablanca: 'Africa/Casablanca', utc: 'UTC', gmt: 'UTC'
  };
  function tzOf(name) {
    const n = String(name || '').trim();
    if (!n) return null;
    if (n.includes('/')) return n;
    return CITY_TZ[n.toLowerCase()] || null;
  }
  function partsIn(tz, d) {
    try {
      const f = new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' });
      const o = {}; for (const p of f.formatToParts(d)) o[p.type] = Number(p.value);
      return o;
    } catch (e) { return null; }
  }

  /* ---------- moon ---------- */
  const SYNODIC = 29.530588853;
  const NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);
  function moonAge(t) { return (((t - NEW_MOON) / 86400000) % SYNODIC + SYNODIC) % SYNODIC; }
  function moonName(a) {
    const names = ['New Moon', 'Waxing Crescent', 'First Quarter', 'Waxing Gibbous', 'Full Moon', 'Waning Gibbous', 'Last Quarter', 'Waning Crescent'];
    return names[Math.floor(((a / SYNODIC) * 8 + 0.5)) % 8];
  }
  // Lit part of a moon disc of radius r at (r, r), as an SVG path.
  function moonPath(a, r) {
    const p = a / SYNODIC; // 0 new, .5 full
    const k = Math.cos(2 * Math.PI * p); // 1 at new, -1 at full
    const rx = Math.abs(k) * r;
    const waxing = p < 0.5;
    // outer edge on the lit side, then the terminator back
    const outerSweep = waxing ? 1 : 0;
    const termSweep = (k > 0) === waxing ? 0 : 1;
    return `M ${r} 0 A ${r} ${r} 0 0 ${outerSweep} ${r} ${2 * r} A ${rx.toFixed(2)} ${r} 0 0 ${termSweep} ${r} 0 Z`;
  }

  /* ---------- word clock ---------- */
  const WC_ROWS = ['ITLISASAMPM', 'ACQUARTERDC', 'TWENTYFIVEX', 'HALFSTENFTO', 'PASTERUNINE', 'ONESIXTHREE', 'FOURFIVETWO', 'EIGHTELEVEN', 'SEVENTWELVE', 'TENSEOCLOCK'];
  const WC = {
    IT: [0, 0, 2], IS: [0, 3, 2], A: [1, 0, 1], QUARTER: [1, 2, 7], TWENTY: [2, 0, 6], FIVEM: [2, 6, 4], HALF: [3, 0, 4], TENM: [3, 5, 3],
    TO: [3, 9, 2], PAST: [4, 0, 4], OCLOCK: [9, 5, 6],
    H: [[8, 5, 6], [5, 0, 3], [6, 8, 3], [5, 6, 5], [6, 0, 4], [6, 4, 4], [5, 3, 3], [8, 0, 5], [7, 0, 5], [4, 7, 4], [9, 0, 3], [7, 5, 6]]
  };
  function wordsFor(d) {
    const m = d.getMinutes(); const m5 = Math.floor(m / 5) * 5;
    let h = d.getHours() % 12; if (m5 > 30) h = (h + 1) % 12;
    const w = [WC.IT, WC.IS];
    const mins = { 5: ['FIVEM', 'PAST'], 10: ['TENM', 'PAST'], 15: ['A', 'QUARTER', 'PAST'], 20: ['TWENTY', 'PAST'], 25: ['TWENTY', 'FIVEM', 'PAST'], 30: ['HALF', 'PAST'],
      35: ['TWENTY', 'FIVEM', 'TO'], 40: ['TWENTY', 'TO'], 45: ['A', 'QUARTER', 'TO'], 50: ['TENM', 'TO'], 55: ['FIVEM', 'TO'] }[m5];
    if (mins) for (const k of mins) w.push(WC[k]);
    w.push(WC.H[h]);
    if (!m5) w.push(WC.OCLOCK);
    return { lit: w, dots: m - m5 };
  }

  /* ---------- quotes (all published before 1929) ---------- */
  const QUOTES = [
    ['Waste no more time arguing what a good man should be. Be one.', 'Marcus Aurelius'],
    ['The impediment to action advances action. What stands in the way becomes the way.', 'Marcus Aurelius'],
    ['Very little is needed to make a happy life.', 'Marcus Aurelius'],
    ['We suffer more often in imagination than in reality.', 'Seneca'],
    ['While we are postponing, life speeds by.', 'Seneca'],
    ['Begin at once to live.', 'Seneca'],
    ['No man is free who is not master of himself.', 'Epictetus'],
    ['First say to yourself what you would be; and then do what you have to do.', 'Epictetus'],
    ['Well begun is half done.', 'Aristotle'],
    ['Knowing is not enough; we must apply. Willing is not enough; we must do.', 'Goethe'],
    ['The best way out is always through.', 'Robert Frost'],
    ['Do what you can, with what you have, where you are.', 'Theodore Roosevelt'],
    ['Arise, awake, and stop not till the goal is reached.', 'Swami Vivekananda'],
    ['Take up one idea. Make that one idea your life.', 'Swami Vivekananda'],
    ['You have a right to your actions, but never to the fruits of your actions.', 'Bhagavad Gita'],
    ['Faith is the bird that feels the light when the dawn is still dark.', 'Rabindranath Tagore'],
    ['Let your life lightly dance on the edges of Time like dew on the tip of a leaf.', 'Rabindranath Tagore'],
    ['Strength does not come from physical capacity. It comes from an indomitable will.', 'Mahatma Gandhi'],
    ['An ounce of practice is worth more than tons of preaching.', 'Mahatma Gandhi'],
    ['Energy and persistence conquer all things.', 'Benjamin Franklin'],
    ['Lost time is never found again.', 'Benjamin Franklin'],
    ['Well done is better than well said.', 'Benjamin Franklin'],
    ['Genius is one per cent inspiration and ninety-nine per cent perspiration.', 'Thomas Edison'],
    ['The journey of a thousand miles begins with a single step.', 'Laozi'],
    ['Fall seven times, stand up eight.', 'Japanese proverb'],
    ['Little by little, one travels far.', 'Spanish proverb'],
    ['He who has a why to live can bear almost any how.', 'Friedrich Nietzsche'],
    ['It is not enough to be busy. The question is: what are we busy about?', 'Henry David Thoreau'],
    ['Go confidently in the direction of your dreams.', 'Henry David Thoreau'],
    ['What we think, we become.', 'The Dhammapada']
  ];

  function fmtTime(d, h24, sec) {
    let h = d.getHours(); let ap = '';
    if (!h24) { ap = h >= 12 ? ' PM' : ' AM'; h = h % 12 || 12; }
    return (h24 ? pad(h) : h) + ':' + pad(d.getMinutes()) + (sec ? ':' + pad(d.getSeconds()) : '') + ap;
  }
  function dur(ms) {
    const s = Math.max(0, Math.round(ms / 1000));
    return pad(Math.floor(s / 60)) + ':' + pad(s % 60);
  }
  const ring = (cls) => {
    const C = 2 * Math.PI * 70;
    return `<svg class="${cls}" viewBox="0 0 160 160"><circle class="rt" cx="80" cy="80" r="70"/><circle class="rv" cx="80" cy="80" r="70" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${C.toFixed(1)}"/></svg>`;
  };
  const setBig = (el, frac) => { const C = 2 * Math.PI * 70; el.setAttribute('stroke-dashoffset', (C * (1 - Math.min(1, Math.max(0, frac)))).toFixed(1)); };

  function hhmm(iso) { const m = /T(\d\d):(\d\d)/.exec(iso || ''); return m ? m[1] + ':' + m[2] : '–'; }
  function naiveMs(iso) { const m = /^(\d+)-(\d+)-(\d+)T(\d+):(\d+)/.exec(iso || ''); return m ? Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5]) : NaN; }

  Object.assign(GW.CATALOG, {
    flipclock: {
      name: 'Flip Clock', desc: 'Retro split-flap digits', w: 360, cat: 'time',
      defaults: { h24: false, seconds: false },
      fields: [{ k: 'h24', label: '24-hour time', type: 'bool' }, { k: 'seconds', label: 'Show seconds', type: 'bool' }],
      html: (w) => `<div class="flip">${'<b></b><b></b><s>:</s><b></b><b></b>' + (w.opts.seconds ? '<s>:</s><b></b><b></b>' : '')}</div><div class="sub flip-sub"></div>`,
      update(el, w, ctx) {
        const d = ctx.now; let h = d.getHours();
        if (!w.opts.h24) h = h % 12 || 12;
        const str = pad(h) + pad(d.getMinutes()) + (w.opts.seconds ? pad(d.getSeconds()) : '');
        el.querySelectorAll('.flip b').forEach((b, i) => {
          if (b.textContent !== str[i]) { b.textContent = str[i]; b.classList.remove('go'); void b.offsetWidth; b.classList.add('go'); }
        });
        $(el, '.flip-sub').textContent = (w.opts.h24 ? '' : (d.getHours() >= 12 ? 'PM · ' : 'AM · ')) + DAYS[d.getDay()];
      }
    },
    wordclock: {
      name: 'Word Clock', desc: 'Tells the time in words', w: 330, cat: 'time', defaults: {}, fields: [],
      html: () => `<div class="wc">${WC_ROWS.map((r, y) => r.split('').map((c, x) => `<i data-p="${y}-${x}">${c}</i>`).join('')).join('')}</div><div class="wc-dots"><u></u><u></u><u></u><u></u></div>`,
      update(el, w, ctx) {
        const key = ctx.now.getHours() + ':' + ctx.now.getMinutes();
        if (el._key === key) return; el._key = key;
        const { lit, dots } = wordsFor(ctx.now);
        const on = new Set();
        for (const [r, c, n] of lit) for (let i = 0; i < n; i++) on.add(r + '-' + (c + i));
        el.querySelectorAll('.wc i').forEach((i) => i.classList.toggle('on', on.has(i.dataset.p)));
        el.querySelectorAll('.wc-dots u').forEach((u, i) => u.classList.toggle('on', i < dots));
      }
    },
    binary: {
      name: 'Binary Clock', desc: 'Hours, minutes, seconds in bits', w: 250, cat: 'time', defaults: {}, fields: [],
      html: () => `<div class="bin">${[2, 4, 3, 4, 3, 4].map((n, c) => `<div>${Array.from({ length: 4 }, (_, r) => `<i class="${3 - r < n ? '' : 'x'}" data-c="${c}" data-b="${3 - r}"></i>`).join('')}</div>`).join('')}</div><div class="sub bin-t"></div>`,
      update(el, w, ctx) {
        const d = ctx.now; const s = pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds());
        el.querySelectorAll('.bin i').forEach((i) => i.classList.toggle('on', ((+s[i.dataset.c]) >> i.dataset.b) & 1));
        $(el, '.bin-t').textContent = s.slice(0, 2) + ':' + s.slice(2, 4) + ':' + s.slice(4);
      }
    },
    worldclock: {
      name: 'World Clocks', desc: 'Time in up to five cities', w: 300, cat: 'time',
      defaults: { cities: 'London, New York, Tokyo, Dubai', h24: false },
      fields: [{ k: 'cities', label: 'Cities (comma separated)', type: 'text' }, { k: 'h24', label: '24-hour time', type: 'bool' }],
      html: () => `<div class="lbl">WORLD</div><div class="wcl"></div>`,
      update(el, w, ctx) {
        const d = ctx.now; const key = d.getMinutes() + w.opts.cities + w.opts.h24;
        if (el._key === key) return; el._key = key;
        const here = partsIn(Intl.DateTimeFormat().resolvedOptions().timeZone, d);
        const rows = String(w.opts.cities || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 5).map((city) => {
          const tz = tzOf(city); const p = tz && partsIn(tz, d);
          if (!p) return `<div><span>${esc(city)}</span><em>unknown city</em></div>`;
          let h = p.hour; let ap = '';
          if (!w.opts.h24) { ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; }
          const dayDiff = Date.UTC(p.year, p.month - 1, p.day) - Date.UTC(here.year, here.month - 1, here.day);
          const rel = dayDiff > 0 ? 'Tomorrow' : dayDiff < 0 ? 'Yesterday' : 'Today';
          const night = p.hour < 6 || p.hour >= 19;
          return `<div><span>${night ? '☾' : '☀'} ${esc(city.replace(/^.*\//, '').replace(/_/g, ' '))}<small>${rel}</small></span><b>${w.opts.h24 ? pad(h) : h}:${pad(p.minute)}<small>${ap}</small></b></div>`;
        });
        $(el, '.wcl').innerHTML = rows.join('') || '<div><span>Add cities in Glint</span></div>';
      }
    },
    countdown: {
      name: 'Countdown', desc: 'Days until something big', w: 320, cat: 'personal',
      defaults: { label: 'New Year', date: '2027-01-01T00:00' },
      fields: [{ k: 'label', label: 'What', type: 'text' }, { k: 'date', label: 'When', type: 'datetime' }],
      html: (w) => `<div class="lbl cd-l">${esc(String(w.opts.label || '').toUpperCase())}</div><div class="cd"><div><b>0</b><span>days</span></div><div><b>0</b><span>hours</span></div><div><b>0</b><span>min</span></div><div><b>0</b><span>sec</span></div></div><div class="sub cd-s"></div>`,
      update(el, w, ctx) {
        const t = new Date(w.opts.date).getTime();
        const b = el.querySelectorAll('.cd b');
        if (!Number.isFinite(t)) { $(el, '.cd-s').textContent = 'Set a date in Glint'; return; }
        let s = Math.round((t - ctx.now.getTime()) / 1000); const past = s < 0; s = Math.abs(s);
        const v = [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60];
        v.forEach((n, i) => { b[i].textContent = i ? pad(n) : n; });
        const d = new Date(t);
        $(el, '.cd-s').textContent = (past ? 'Since ' : '') + DAYS[d.getDay()].slice(0, 3) + ' ' + d.getDate() + ' ' + MON[d.getMonth()] + ' ' + d.getFullYear();
      }
    },
    progress: {
      name: 'Life Progress', desc: 'How much of the day, week, month and year is gone', w: 300, cat: 'time',
      defaults: {}, fields: [],
      html: () => ['Day', 'Week', 'Month', 'Year'].map((n) => `<div class="pg"><div class="row"><span class="lbl">${n.toUpperCase()}</span><b></b></div><div class="bar"><u></u></div></div>`).join(''),
      update(el, w, ctx) {
        const d = ctx.now; const y = d.getFullYear(); const t = d.getTime();
        const day0 = new Date(y, d.getMonth(), d.getDate()).getTime();
        const wk0 = day0 - ((d.getDay() + 6) % 7) * 86400000;
        const m0 = new Date(y, d.getMonth(), 1).getTime(); const m1 = new Date(y, d.getMonth() + 1, 1).getTime();
        const y0 = new Date(y, 0, 1).getTime(); const y1 = new Date(y + 1, 0, 1).getTime();
        const f = [(t - day0) / 86400000, (t - wk0) / (7 * 86400000), (t - m0) / (m1 - m0), (t - y0) / (y1 - y0)];
        el.querySelectorAll('.pg').forEach((p, i) => {
          const pct = Math.min(100, f[i] * 100);
          p.querySelector('b').textContent = (pct < 10 ? pct.toFixed(1) : Math.floor(pct)) + '%';
          p.querySelector('u').style.width = pct.toFixed(2) + '%';
        });
      }
    },
    focus: {
      name: 'Focus Timer', desc: 'Pomodoro sessions, run from the menu bar', w: 240, cat: 'personal', defaults: {}, fields: [],
      html: () => `<div class="fo">${ring('fo-r')}<div class="fo-c"><b class="fo-t">25:00</b><span class="fo-m">READY</span></div></div><div class="fo-d"></div><div class="sub fo-s">⌃⌥F to start</div>`,
      update(el, w, ctx) {
        const f = (ctx.stats && ctx.stats.focus) || { state: 'idle', work: 25, done: 0 };
        const total = (f.state === 'break' ? f.brk : f.work) * 60000 || 1;
        const left = f.state === 'idle' ? f.work * 60000 : f.state === 'paused' ? f.left : Math.max(0, f.endAt - Date.now());
        $(el, '.fo-t').textContent = dur(left);
        $(el, '.fo-m').textContent = { idle: 'READY', focus: 'FOCUS', break: 'BREAK', paused: 'PAUSED' }[f.state] || '';
        setBig($(el, '.rv'), f.state === 'idle' ? 0 : 1 - left / total);
        el.classList.toggle('fo-brk', f.state === 'break' || (f.state === 'paused' && f.mode === 'break'));
        const n = Math.min(8, f.done || 0);
        const dk = 'd' + n; if (el._dk !== dk) { el._dk = dk; $(el, '.fo-d').innerHTML = Array.from({ length: Math.max(4, n) }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join(''); }
        $(el, '.fo-s').textContent = f.state === 'idle' ? (n ? n + ' done today · ⌃⌥F to start' : '⌃⌥F to start') : f.state === 'paused' ? '⌃⌥F to resume' : 'Ends ' + fmtTime(new Date(f.endAt), false);
      }
    },
    todo: {
      name: 'To-do List', desc: 'Tick things off from the Glint panel', w: 290, cat: 'personal',
      defaults: { title: 'Today', items: [{ t: 'Ship something', done: false }, { t: 'Reply to emails', done: true }, { t: 'Go for a walk', done: false }] },
      fields: [{ k: 'title', label: 'Title', type: 'text' }, { k: 'items', label: 'Items', type: 'todo' }],
      html: (w) => {
        const items = Array.isArray(w.opts.items) ? w.opts.items.slice(0, 12) : [];
        const done = items.filter((x) => x && x.done).length;
        return `<div class="row"><span class="lbl">${esc(String(w.opts.title || '').toUpperCase())}</span><span class="sub td-n">${done}/${items.length}</span></div>` +
          `<ul class="td">${items.map((x) => `<li class="${x.done ? 'done' : ''}"><i></i><span>${esc(x.t)}</span></li>`).join('') || '<li><span class="sub">Add items in Glint</span></li>'}</ul>`;
      },
      update() {}
    },
    greeting: {
      name: 'Greeting', desc: 'Good morning, with your name', w: 420, cat: 'personal',
      defaults: { name: '', line: '' },
      fields: [{ k: 'name', label: 'Your name (blank uses your Mac account)', type: 'text' }, { k: 'line', label: 'Second line (blank shows the date)', type: 'text' }],
      html: () => `<div class="gr"></div><div class="sub gr-s"></div>`,
      update(el, w, ctx) {
        const h = ctx.now.getHours();
        const part = h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : h < 22 ? 'Good evening' : 'Good night';
        const name = String(w.opts.name || (ctx.stats && ctx.stats.userName) || '').trim();
        $(el, '.gr').textContent = part + (name ? ', ' + name : '') + '.';
        $(el, '.gr-s').textContent = w.opts.line || (DAYS[ctx.now.getDay()] + ', ' + ctx.now.getDate() + ' ' + MON[ctx.now.getMonth()]);
      }
    },
    quote: {
      name: 'Daily Quote', desc: 'A line of wisdom that changes each day', w: 340, cat: 'personal',
      defaults: { every: 'day' },
      fields: [{ k: 'every', label: 'New quote every', type: 'select', options: [['day', 'Day'], ['hour', 'Hour']] }],
      html: () => `<div class="qt"><span class="qm">“</span><p></p><cite></cite></div>`,
      update(el, w, ctx) {
        const d = ctx.now;
        const n = w.opts.every === 'hour' ? Math.floor(d.getTime() / 3600000) : Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000);
        if (el._key === n) return; el._key = n;
        const q = QUOTES[((n * 7) % QUOTES.length + QUOTES.length) % QUOTES.length];
        $(el, 'p').textContent = q[0]; $(el, 'cite').textContent = '— ' + q[1];
      }
    },
    headline: {
      name: 'Headline', desc: 'Big words to live by', w: 520, cat: 'personal',
      defaults: { text: 'STAY FOCUSED', size: 'l', align: 'left', accent: true },
      fields: [{ k: 'text', label: 'Text', type: 'text' }, { k: 'size', label: 'Size', type: 'select', options: [['m', 'Medium'], ['l', 'Large'], ['xl', 'Huge']] },
        { k: 'align', label: 'Align', type: 'select', options: [['left', 'Left'], ['center', 'Centre'], ['right', 'Right']] }, { k: 'accent', label: 'Accent colour', type: 'bool' }],
      html: (w) => `<div class="hl hl-${esc(w.opts.size)}${w.opts.accent ? ' acc' : ''}" style="text-align:${['left', 'center', 'right'].includes(w.opts.align) ? w.opts.align : 'left'}">${esc(w.opts.text)}</div>`,
      update() {}
    },
    photo: {
      name: 'Photo Frame', desc: 'A favourite picture on your desktop', w: 300, cat: 'personal',
      defaults: { src: '', shape: 'land' },
      fields: [{ k: 'src', label: 'Picture', type: 'image' }, { k: 'shape', label: 'Shape', type: 'select', options: [['land', 'Landscape'], ['square', 'Square'], ['port', 'Portrait'], ['circle', 'Circle']] }],
      html: (w) => /^file:\/\//.test(w.opts.src || '')
        ? `<div class="ph ph-${esc(w.opts.shape)}" style="background-image:url('${String(w.opts.src).replace(/['"\\()]/g, encodeURIComponent)}')"></div>`
        : `<div class="ph ph-${esc(w.opts.shape)} ph-empty">Choose a picture in Glint</div>`,
      update() {}
    },
    moon: {
      name: 'Moon Phase', desc: 'Tonight’s moon and the next full moon', w: 280, cat: 'info', defaults: {}, fields: [],
      html: () => `<div class="mo"><svg viewBox="-2 -2 104 104"><circle class="mo-d" cx="50" cy="50" r="50"/><path class="mo-l"/></svg><div><b class="mo-n"></b><div class="sub mo-i"></div><div class="sub mo-f"></div></div></div>`,
      update(el, w, ctx) {
        const t = ctx.now.getTime(); const key = Math.floor(t / 600000);
        if (el._key === key) return; el._key = key;
        const a = moonAge(t);
        $(el, '.mo-l').setAttribute('d', moonPath(a, 50));
        $(el, '.mo-n').textContent = moonName(a);
        $(el, '.mo-i').textContent = Math.round((1 - Math.cos(2 * Math.PI * a / SYNODIC)) / 2 * 100) + '% lit';
        let toFull = SYNODIC / 2 - a; if (toFull < 0.5) toFull += SYNODIC;
        const fd = new Date(t + toFull * 86400000);
        $(el, '.mo-f').textContent = 'Full moon ' + fd.getDate() + ' ' + MON[fd.getMonth()];
      }
    },
    sun: {
      name: 'Sunrise & Sunset', desc: 'The sun’s path across today', w: 300, cat: 'info',
      defaults: { city: 'New Delhi' }, fields: [{ k: 'city', label: 'City', type: 'text' }],
      html: () => `<svg class="sun" viewBox="0 0 260 96"><path class="sun-a" d="M10 90 Q130 -40 250 90"/><line x1="0" y1="90" x2="260" y2="90" class="sun-h"/><circle class="sun-b" r="8" cx="10" cy="90"/></svg><div class="sun-t"><div><span class="lbl">SUNRISE</span><b class="sr">–</b></div><div class="sun-c sub"></div><div><span class="lbl">SUNSET</span><b class="ss">–</b></div></div>`,
      update(el, w, ctx) {
        const data = ctx.weather[(w.opts.city || '').toLowerCase()];
        if (!data || data.error || !data.sunrise) { $(el, '.sun-c').textContent = data && data.error ? data.error : 'Loading…'; return; }
        $(el, '.sr').textContent = hhmm(data.sunrise); $(el, '.ss').textContent = hhmm(data.sunset);
        const now = Date.now() + (data.utcOffset || 0) * 1000; const a = naiveMs(data.sunrise); const b = naiveMs(data.sunset);
        const f = (now - a) / (b - a); const up = f >= 0 && f <= 1;
        const x = 10 + 240 * Math.min(1, Math.max(0, f)); const tt = (x - 10) / 240;
        const y = (1 - tt) * (1 - tt) * 90 + 2 * (1 - tt) * tt * -40 + tt * tt * 90;
        const ball = $(el, '.sun-b'); ball.setAttribute('cx', x.toFixed(1)); ball.setAttribute('cy', (up ? y : 90).toFixed(1));
        el.classList.toggle('night', !up);
        const len = Math.round((b - a) / 60000);
        $(el, '.sun-c').textContent = data.city + ' · ' + Math.floor(len / 60) + 'h ' + (len % 60) + 'm of light';
      }
    },
    processes: {
      name: 'Top Apps', desc: 'What is using your processor', w: 300, cat: 'system', defaults: { by: 'cpu' },
      fields: [{ k: 'by', label: 'Sort by', type: 'select', options: [['cpu', 'Processor'], ['mem', 'Memory']] }],
      html: (w) => `<div class="row"><span class="lbl">TOP APPS · ${w.opts.by === 'mem' ? 'MEMORY' : 'CPU'}</span></div><div class="pr"></div>`,
      update(el, w, ctx) {
        const list = ctx.stats && ctx.stats.procs;
        if (!list) { $(el, '.pr').innerHTML = '<div class="sub">Measuring…</div>'; return; }
        const k = w.opts.by === 'mem' ? 'mem' : 'cpu';
        const top = list.slice().sort((a, b) => b[k] - a[k]).slice(0, 5);
        const max = Math.max(1, ...top.map((p) => p[k]));
        $(el, '.pr').innerHTML = top.map((p) => `<div><span>${esc(p.name)}</span><b>${p[k].toFixed(1)}%</b><u style="width:${(p[k] / max * 100).toFixed(0)}%"></u></div>`).join('');
      }
    },
    sysinfo: {
      name: 'Mac Info', desc: 'Chip, macOS version, uptime', w: 300, cat: 'system', defaults: {}, fields: [],
      html: () => `<div class="si-h"><span class="si-i"></span><div><b class="si-n"></b><div class="sub si-o"></div></div></div><div class="si"></div>`,
      update(el, w, ctx) {
        const s = ctx.stats; if (!s || !s.info) return;
        const up = s.uptime || 0; const d = Math.floor(up / 86400); const h = Math.floor(up / 3600) % 24; const m = Math.floor(up / 60) % 60;
        $(el, '.si-n').textContent = s.host; $(el, '.si-o').textContent = s.info.os;
        const rows = [['Chip', s.info.chip], ['Memory', Math.round(s.memTotal / 1073741824) + ' GB'], ['Cores', String(s.cores.length)], ['Up', (d ? d + 'd ' : '') + h + 'h ' + m + 'm']];
        const html = rows.map(([a, b]) => `<div><span>${a}</span><b>${esc(b)}</b></div>`).join('');
        if (el._key !== html) { el._key = html; $(el, '.si').innerHTML = html; }
      }
    },
    memgraph: {
      name: 'Memory Graph', desc: 'Memory pressure over time', w: 320, cat: 'system', defaults: {}, fields: [],
      html: () => `<div class="row"><span class="lbl">MEMORY</span><b class="big mg-v">–</b></div><canvas class="spark" width="560" height="120"></canvas><div class="sub mg-s"></div>`,
      update(el, w, ctx) {
        const s = ctx.stats; if (!s || !s.memTotal) return;
        const pct = s.memUsed / s.memTotal * 100;
        el._hist = el._hist || new Array(59).fill(pct); el._hist.push(pct); if (el._hist.length > 60) el._hist.shift();
        $(el, '.mg-v').textContent = Math.round(pct) + '%';
        $(el, '.mg-s').textContent = (s.memUsed / 1073741824).toFixed(1) + ' GB of ' + Math.round(s.memTotal / 1073741824) + ' GB in use';
        drawSpark($(el, '.spark'), [el._hist], el);
      }
    }
  });

  // Shared sparkline drawer: series of 0..100 values (or auto-scaled when max is given).
  function drawSpark(cv, series, el, max) {
    const g = cv.getContext('2d'); const W = cv.width; const H = cv.height;
    const accent = getComputedStyle(el).getPropertyValue('--accent').trim() || '#5ee6c8';
    const fg2 = getComputedStyle(el).getPropertyValue('--fg2').trim() || 'rgba(255,255,255,.6)';
    g.clearRect(0, 0, W, H);
    series.forEach((hist, si) => {
      if (!hist.length) return;
      const top = max || 100;
      g.beginPath();
      hist.forEach((v, i) => {
        const x = W - (hist.length - 1 - i) * (W / 59); const y = H - 4 - Math.min(1, v / top) * (H - 8);
        if (i) g.lineTo(x, y); else g.moveTo(x, y);
      });
      g.strokeStyle = si ? fg2 : accent; g.lineWidth = si ? 3 : 4; g.lineJoin = 'round'; g.stroke();
      if (!si) {
        g.lineTo(W, H); g.lineTo(W - (hist.length - 1) * (W / 59), H); g.closePath();
        g.globalAlpha = 0.16; g.fillStyle = accent; g.fill(); g.globalAlpha = 1;
      }
    });
  }

  // Network: now with a live graph of both directions.
  const net = GW.CATALOG.network;
  net.desc = 'Download and upload speed, with a graph';
  net.w = 300; net.defaults = { graph: true }; net.fields = [{ k: 'graph', label: 'Show graph', type: 'bool' }];
  const netHtml = net.html; const netUpdate = net.update;
  net.html = (w) => netHtml(w) + (w.opts.graph ? '<canvas class="spark" width="560" height="110"></canvas>' : '');
  net.update = function (el, w, ctx) {
    netUpdate(el, w, ctx);
    const s = ctx.stats; const cv = $(el, '.spark'); if (!s || !cv) return;
    el._d = el._d || new Array(59).fill(0); el._u = el._u || new Array(59).fill(0);
    el._d.push(s.netDown); el._u.push(s.netUp);
    if (el._d.length > 60) { el._d.shift(); el._u.shift(); }
    drawSpark(cv, [el._d, el._u], el, Math.max(1024 * 50, ...el._d, ...el._u) * 1.1);
  };

  // Categories for the gallery.
  const CAT = { clock: 'time', analog: 'time', date: 'time', calendar: 'time', system: 'system', cpugraph: 'system', battery: 'system', network: 'system', weather: 'info', note: 'personal', nowplaying: 'info' };
  for (const [k, v] of Object.entries(CAT)) GW.CATALOG[k].cat = v;
  GW.CATEGORIES = [['all', 'All'], ['time', 'Time'], ['system', 'System'], ['info', 'Info'], ['personal', 'Personal']];
  GW.PREVIEW_H = {
    clock: 140, analog: 200, date: 180, calendar: 270, system: 155, cpugraph: 175, battery: 110, network: 160, weather: 185, note: 90, nowplaying: 90,
    flipclock: 160, wordclock: 330, binary: 200, worldclock: 230, countdown: 150, progress: 230, focus: 280, todo: 190, greeting: 110,
    quote: 170, headline: 100, photo: 230, moon: 140, sun: 170, processes: 210, sysinfo: 200, memgraph: 160
  };
  GW.QUOTES = QUOTES;
  GW.CITY_TZ = CITY_TZ;
})();
