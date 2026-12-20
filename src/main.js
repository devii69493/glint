// Glint — live desktop widgets. Main process.
const { app, BrowserWindow, ipcMain, Tray, Menu, screen, shell, nativeImage, dialog, session, globalShortcut, powerMonitor, Notification } = require('electron');
const os = require('os');
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { pathToFileURL } = require('url');
const license = require('./license');

const isMac = process.platform === 'darwin';
const TEST = !!process.env.GLINT_TEST;

let overlay = null;
let panel = null;
let tray = null;
let editing = false;
let cfg = null;
let quitting = false;

const cfgPath = () => path.join(app.getPath('userData'), 'config.json');
const skinsDir = () => path.join(app.getPath('userData'), 'skins');

/* ---------------- config ---------------- */

function defaultPrefs() {
  return { menubar: 'none', shortcuts: true, saverBattery: true, shuffle: 0, focusWork: 25, focusBreak: 5, autoBreak: true, welcomed: false };
}

function defaultConfig() {
  const wa = screen.getPrimaryDisplay().workArea;
  const right = Math.max(40, wa.width - 380);
  return {
    version: 1,
    theme: { accent: '#5ee6c8', text: 'light', style: 'card', font: 'system' },
    launchAtLogin: false,
    prefs: defaultPrefs(),
    scenes: [],
    hidden: false,
    wallpaper: { type: 'none', video: '', videoName: '', dim: 0.15, speed: 1 },
    widgets: [
      { id: 'w1', type: 'clock', x: 48, y: 48, scale: 1, opacity: 1, opts: { h24: false, seconds: false } },
      { id: 'w2', type: 'date', x: 48, y: 200, scale: 1, opacity: 1, opts: {} },
      { id: 'w3', type: 'system', x: right, y: 48, scale: 1, opacity: 1, opts: {} },
      { id: 'w4', type: 'calendar', x: right, y: 250, scale: 1, opacity: 1, opts: {} }
    ]
  };
}

function loadConfig() {
  try {
    const c = JSON.parse(fs.readFileSync(cfgPath(), 'utf8'));
    const clean = sanitizeConfig(c);
    if (clean) return clean;
  } catch (e) { /* first run or unreadable file */ }
  return defaultConfig();
}

let saveTimer = null;
function saveConfig() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      fs.mkdirSync(path.dirname(cfgPath()), { recursive: true });
      fs.writeFileSync(cfgPath(), JSON.stringify(cfg, null, 2));
    } catch (e) { console.error('save failed', e); }
  }, 150);
}

function broadcast(channel, payload, except) {
  for (const w of [overlay, panel]) {
    if (w && !w.isDestroyed() && w.webContents !== except) w.webContents.send(channel, payload);
  }
}

// One-time settings shipped beside the app (preset.json), applied once per preset id.
function applyPreset() {
  try {
    const p = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'preset.json'), 'utf8'));
    if (!p || !p.id || cfg.appliedPreset === p.id) return;
    if (p.wallpaper) cfg.wallpaper = Object.assign({}, cfg.wallpaper, p.wallpaper);
    cfg.appliedPreset = String(p.id).slice(0, 60);
    cfg = sanitizeConfig(cfg) || cfg;
    saveConfig();
  } catch (e) { /* no preset */ }
}

/* ---------------- skins ---------------- */

function installSampleSkins() {
  if (fs.existsSync(skinsDir())) return;
  const src = path.join(__dirname, 'sample-skins');
  try {
    for (const name of fs.readdirSync(src)) {
      const from = path.join(src, name);
      const to = path.join(skinsDir(), name);
      fs.mkdirSync(to, { recursive: true });
      for (const f of fs.readdirSync(from)) fs.writeFileSync(path.join(to, f), fs.readFileSync(path.join(from, f)));
    }
  } catch (e) { console.error('sample skins', e); }
}

function listSkins() {
  const out = [];
  let names = [];
  try { names = fs.readdirSync(skinsDir()); } catch (e) { return out; }
  for (const name of names) {
    const dir = path.join(skinsDir(), name);
    const html = path.join(dir, 'index.html');
    try {
      if (!fs.statSync(dir).isDirectory() || !fs.existsSync(html)) continue;
      let meta = {};
      try { meta = JSON.parse(fs.readFileSync(path.join(dir, 'skin.json'), 'utf8')); } catch (e) { /* optional */ }
      out.push({
        id: name,
        name: String(meta.name || name),
        desc: String(meta.description || 'Custom skin'),
        w: Math.min(1200, Math.max(60, Number(meta.width) || 300)),
        h: Math.min(1200, Math.max(40, Number(meta.height) || 160)),
        url: pathToFileURL(html).href
      });
    } catch (e) { /* skip broken skin */ }
  }
  return out;
}

// Built-in cinematic video wallpapers shipped with the app (assets/wallpapers/library.json).
function listLibrary() {
  const dir = path.join(__dirname, '..', 'assets', 'wallpapers');
  try {
    return JSON.parse(fs.readFileSync(path.join(dir, 'library.json'), 'utf8'))
      .filter((x) => x && /^[a-z0-9-]{1,40}$/.test(x.id) && fs.existsSync(path.join(dir, String(x.file))))
      .map((x) => ({
        id: x.id, name: String(x.name || x.id), desc: String(x.desc || ''),
        url: pathToFileURL(path.join(dir, String(x.file))).href,
        poster: x.poster ? pathToFileURL(path.join(dir, String(x.poster))).href : ''
      }));
  } catch (e) { return []; }
}

// Live shader wallpapers drawn in the overlay (src/shaders.js); the main process only needs their names.
const SHADER_LIST = [['aurora', 'Aurora'], ['nebula', 'Nebula'], ['silk', 'Silk'], ['synthwave', 'Synthwave'], ['horizon', 'Event Horizon'], ['sea', 'Moonlit Sea'], ['lava', 'Lava Lamp'], ['matrix', 'Code Rain']];
function allWallpapers() {
  return listLibrary().map((x) => ({ type: 'lib:' + x.id, name: x.name }))
    .concat(SHADER_LIST.map(([id, name]) => ({ type: 'gl:' + id, name })))
    .filter((x) => license.wallpaperAllowed(x.type));
}

/* ---------------- system stats ---------------- */

const stats = {
  cpu: 0, cores: [], memUsed: 0, memTotal: os.totalmem(),
  diskUsed: 0, diskTotal: 0, diskSource: '', battery: null, netDown: 0, netUp: 0,
  uptime: 0, host: os.hostname().replace(/\.local$/, ''), nowPlaying: null,
  procs: null, info: null, userName: '', focus: null, paused: false
};

async function sampleInfo() {
  const chip = ((os.cpus()[0] || {}).model || 'Unknown').replace(/\(R\)|\(TM\)|CPU|@.*$/g, '').replace(/\s+/g, ' ').trim();
  let osName = os.type() + ' ' + os.release();
  if (isMac) {
    const v = (await run('sw_vers', ['-productVersion'])).trim();
    if (v) osName = 'macOS ' + v;
    const full = (await run('id', ['-F'])).trim();
    if (full) stats.userName = full.split(/\s+/)[0];
  }
  if (!stats.userName) { try { const u = os.userInfo().username; stats.userName = u.charAt(0).toUpperCase() + u.slice(1); } catch (e) { /* none */ } }
  stats.info = { chip, os: osName };
}

// Busiest apps, grouped by name (helpers of one app stay separate so names stay recognisable).
async function sampleProcs() {
  if (!cfg.widgets.some((w) => w.type === 'processes')) { stats.procs = null; return; }
  const out = await run('ps', isMac ? ['-Aceo', 'pcpu=,pmem=,comm='] : ['-Aeo', 'pcpu=,pmem=,comm=']);
  const by = new Map();
  for (const line of out.split('\n')) {
    const m = /^\s*([\d.]+)\s+([\d.]+)\s+(.+?)\s*$/.exec(line);
    if (!m) continue;
    const name = m[3].replace(/^.*\//, '').slice(0, 40);
    const e = by.get(name) || { name, cpu: 0, mem: 0 };
    e.cpu += Number(m[1]) / Math.max(1, os.cpus().length); e.mem += Number(m[2]);
    by.set(name, e);
  }
  const all = [...by.values()];
  const top = new Map();
  for (const k of ['cpu', 'mem']) for (const p of all.slice().sort((a, b) => b[k] - a[k]).slice(0, 6)) top.set(p.name, p);
  stats.procs = [...top.values()].map((p) => ({ name: p.name, cpu: Math.round(p.cpu * 10) / 10, mem: Math.round(p.mem * 10) / 10 }));
}

let prevCpu = os.cpus();
function sampleCpu() {
  const cur = os.cpus();
  let idleAll = 0, totalAll = 0;
  const cores = [];
  cur.forEach((c, i) => {
    const p = prevCpu[i] || c;
    let total = 0;
    for (const k of Object.keys(c.times)) total += c.times[k] - p.times[k];
    const idle = c.times.idle - p.times.idle;
    idleAll += idle; totalAll += total;
    cores.push(total > 0 ? Math.round((1 - idle / total) * 100) : 0);
  });
  prevCpu = cur;
  stats.cpu = totalAll > 0 ? Math.round((1 - idleAll / totalAll) * 100) : 0;
  stats.cores = cores;
}

function run(cmd, args) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout: 4000 }, (err, stdout) => resolve(err ? '' : String(stdout)));
  });
}

async function sampleMem() {
  stats.memTotal = os.totalmem();
  if (isMac) {
    const out = await run('vm_stat', []);
    const page = Number((out.match(/page size of (\d+) bytes/) || [])[1]) || 4096;
    const get = (label) => Number((out.match(new RegExp(label + ':\\s+(\\d+)')) || [])[1]) || 0;
    const used = (get('Pages active') + get('Pages wired down') + get('Pages occupied by compressor')) * page;
    if (used > 0) { stats.memUsed = used; return; }
  }
  stats.memUsed = os.totalmem() - os.freemem();
}

// "Available" the way macOS reports it (includes space the system can free on demand).
const DISK_JXA = "ObjC.import('Foundation'); var k='NSURLVolumeAvailableCapacityForImportantUsageKey'; " +
  "var d=$.NSURL.fileURLWithPath('/').resourceValuesForKeysError($.NSArray.arrayWithObject(k), null); " +
  "String(ObjC.unwrap(d.objectForKey(k)))";

async function sampleDisk() {
  const target = isMac && fs.existsSync('/System/Volumes/Data') ? '/System/Volumes/Data' : '/';
  let s;
  try { s = await fs.promises.statfs(target); } catch (e) { return; }
  const total = s.blocks * s.bsize;
  let avail = s.bavail * s.bsize; let source = 'statfs';
  if (isMac) {
    const n = Number((await run('osascript', ['-l', 'JavaScript', '-e', DISK_JXA])).trim());
    if (Number.isFinite(n) && n > 0 && n <= total) { avail = n; source = 'macos'; }
  }
  stats.diskTotal = total; stats.diskUsed = total - avail; stats.diskSource = source;
}

async function sampleBattery() {
  if (!isMac) { stats.battery = null; return; }
  const out = await run('pmset', ['-g', 'batt']);
  const m = out.match(/(\d+)%;\s*([a-zA-Z ]+);/);
  if (!m) { stats.battery = null; return; }
  const time = (out.match(/(\d+:\d+) remaining/) || [])[1] || null;
  stats.battery = { percent: Number(m[1]), state: m[2].trim(), ac: /AC Power/.test(out), time };
}

let prevNet = null;
async function readNetBytes() {
  if (isMac) {
    const out = await run('netstat', ['-ibn']);
    let rx = 0, tx = 0;
    for (const line of out.split('\n')) {
      const c = line.trim().split(/\s+/);
      if (c.length < 10 || !/^en\d/.test(c[0]) || !/^<Link#/.test(c[2])) continue;
      rx += Number(c[c.length - 5]) || 0;
      tx += Number(c[c.length - 2]) || 0;
    }
    return { rx, tx };
  }
  try {
    let rx = 0, tx = 0;
    for (const line of fs.readFileSync('/proc/net/dev', 'utf8').split('\n').slice(2)) {
      const [name, rest] = line.split(':');
      if (!rest || name.trim() === 'lo') continue;
      const c = rest.trim().split(/\s+/);
      rx += Number(c[0]) || 0; tx += Number(c[8]) || 0;
    }
    return { rx, tx };
  } catch (e) { return null; }
}

async function sampleNet() {
  const cur = await readNetBytes();
  const now = Date.now();
  if (cur && prevNet) {
    const dt = (now - prevNet.t) / 1000;
    if (dt > 0) {
      stats.netDown = Math.max(0, (cur.rx - prevNet.rx) / dt);
      stats.netUp = Math.max(0, (cur.tx - prevNet.tx) / dt);
    }
  }
  if (cur) prevNet = { ...cur, t: now };
}

async function sampleNowPlaying() {
  if (!isMac || !cfg.widgets.some((w) => w.type === 'nowplaying')) { stats.nowPlaying = null; return; }
  for (const appName of ['Spotify', 'Music']) {
    const script =
      `if application "${appName}" is running then\n` +
      `tell application "${appName}"\n` +
      `if player state is playing then return (name of current track) & "||" & (artist of current track)\n` +
      `end tell\nend if\nreturn ""`;
    const out = (await run('osascript', ['-e', script])).trim();
    if (out.includes('||')) {
      const [title, artist] = out.split('||');
      stats.nowPlaying = { title, artist, app: appName };
      return;
    }
  }
  stats.nowPlaying = null;
}

let tick = 0;
async function statsLoop() {
  sampleCpu();
  stats.uptime = os.uptime();
  if (tick % 2 === 0) { sampleMem(); sampleNet(); }
  if (tick % 5 === 0) sampleNowPlaying();
  if (tick % 3 === 0) sampleProcs();
  focusTick();
  stats.focus = focusPublic();
  stats.paused = wallpaperPaused();
  updateTrayTitle();
  if (tick % 30 === 0) { sampleBattery(); sampleDisk(); }
  tick++;
  broadcast('stats', stats);
}

/* ---------------- weather (Open-Meteo, no key) ---------------- */

const weatherCache = new Map();
async function getWeather(city) {
  city = String(city || '').trim().slice(0, 80);
  if (!city) return { error: 'Set a city in the widget settings' };
  const key = city.toLowerCase();
  const hit = weatherCache.get(key);
  if (hit && Date.now() - hit.t < 20 * 60 * 1000) return hit.data;
  try {
    const g = await (await fetch('https://geocoding-api.open-meteo.com/v1/search?count=1&name=' + encodeURIComponent(city))).json();
    const loc = g.results && g.results[0];
    if (!loc) return { error: 'City not found' };
    const u = 'https://api.open-meteo.com/v1/forecast?latitude=' + loc.latitude + '&longitude=' + loc.longitude +
      '&current=temperature_2m,weather_code,apparent_temperature,relative_humidity_2m,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,weather_code,sunrise,sunset&timezone=auto&forecast_days=4';
    const f = await (await fetch(u)).json();
    const data = {
      city: loc.name,
      temp: Math.round(f.current.temperature_2m),
      feels: Math.round(f.current.apparent_temperature),
      code: f.current.weather_code,
      humidity: Math.round(f.current.relative_humidity_2m),
      wind: Math.round(f.current.wind_speed_10m),
      sunrise: f.daily.sunrise ? f.daily.sunrise[0] : '',
      sunset: f.daily.sunset ? f.daily.sunset[0] : '',
      utcOffset: Number(f.utc_offset_seconds) || 0,
      days: f.daily.time.slice(1, 4).map((d, i) => ({
        date: d,
        max: Math.round(f.daily.temperature_2m_max[i + 1]),
        min: Math.round(f.daily.temperature_2m_min[i + 1]),
        code: f.daily.weather_code[i + 1]
      }))
    };
    weatherCache.set(key, { t: Date.now(), data });
    return data;
  } catch (e) {
    return { error: 'Weather unavailable (offline?)' };
  }
}

/* ---------------- windows ---------------- */

const webPrefs = () => ({
  preload: path.join(__dirname, 'preload.js'),
  contextIsolation: true,
  nodeIntegration: false,
  sandbox: true
});

// Where the overlay window and its contents go, from the current screen layout.
function overlayPlan() {
  const disp = screen.getPrimaryDisplay();
  const wa = disp.workArea;
  const full = disp.bounds;
  // With an animated wallpaper the locked overlay covers the whole screen (under the menu bar and Dock);
  // otherwise, and while arranging, it covers just the usable desktop.
  const wallpaperOn = !!(cfg.wallpaper && cfg.wallpaper.type !== 'none');
  const isFull = wallpaperOn && !editing;
  const win = isFull ? full : wa;
  return {
    win, isFull,
    geo: {
      rx: wa.x - win.x, ry: wa.y - win.y, rw: wa.width, rh: wa.height,
      wx: full.x - win.x, wy: full.y - win.y, ww: full.width, wh: full.height
    },
    // Changes only when the window itself must be rebuilt (mode, screen size or scale), not when the Dock moves.
    key: [editing, isFull, full.x, full.y, full.width, full.height, disp.scaleFactor].join(',')
  };
}

let overlayKey = '';
let staleOverlays = [];

function createOverlay() {
  // Keep the old window on screen until the new one has drawn, so the desktop never flashes through.
  if (overlay && !overlay.isDestroyed()) { overlay.removeAllListeners('closed'); staleOverlays.push(overlay); }
  const plan = overlayPlan();
  overlayKey = plan.key;
  const win = plan.win;
  const opts = {
    x: win.x, y: win.y, width: win.width, height: win.height,
    frame: false, transparent: true, hasShadow: false, resizable: false, movable: false,
    minimizable: false, maximizable: false, fullscreenable: false, skipTaskbar: true,
    show: false, focusable: editing, roundedCorners: false, enableLargerThanScreen: true,
    backgroundColor: '#00000000',
    webPreferences: Object.assign(webPrefs(), { backgroundThrottling: false }, process.env.GLINT_ADSHOT ? { offscreen: true } : {})
  };
  // Locked mode sits at the desktop level, under every app window.
  if (!editing && isMac) opts.type = 'desktop';
  const w = new BrowserWindow(opts);
  overlay = w;
  w.glintLocked = !editing;
  if (!editing) w.setIgnoreMouseEvents(true);
  if (isMac) w.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false });
  if (isMac && plan.isFull) w.setBounds(win);
  const query = { edit: editing ? '1' : '0', test: TEST ? '1' : '0' };
  for (const k of Object.keys(plan.geo)) query[k] = String(plan.geo[k]);
  w.loadFile(path.join(__dirname, 'overlay.html'), { query });
  w.once('ready-to-show', () => {
    if (overlay !== w) { if (!w.isDestroyed()) w.destroy(); return; } // superseded before it was ready
    if (editing) w.show(); else w.showInactive();
    const old = staleOverlays; staleOverlays = [];
    const sameKind = old.some((o) => !o.isDestroyed() && o.glintLocked === w.glintLocked);
    setTimeout(() => { for (const o of old) if (!o.isDestroyed()) o.destroy(); }, sameKind ? 900 : 200);
  });
  w.on('closed', () => { if (overlay === w) overlay = null; });
}

// The Dock growing, hiding or moving changes the usable desktop; adjust in place instead of rebuilding the window.
let metricsTimer = null;
function onMetricsChanged() {
  clearTimeout(metricsTimer);
  metricsTimer = setTimeout(() => {
    if (!overlay || overlay.isDestroyed()) { createOverlay(); return; }
    const plan = overlayPlan();
    if (plan.key !== overlayKey) { createOverlay(); return; }
    const b = overlay.getBounds(); const win = plan.win;
    if (b.x !== win.x || b.y !== win.y || b.width !== win.width || b.height !== win.height) overlay.setBounds(win);
    overlay.webContents.send('geometry', plan.geo);
  }, 200);
}

function createPanel() {
  if (panel && !panel.isDestroyed()) { panel.show(); panel.focus(); return; }
  panel = new BrowserWindow({
    width: 1120, height: 740, minWidth: 900, minHeight: 600,
    title: 'Glint', backgroundColor: '#101216', show: false,
    titleBarStyle: isMac ? 'hiddenInset' : 'default',
    webPreferences: webPrefs()
  });
  panel.setMenuBarVisibility(false);
  panel.loadFile(path.join(__dirname, 'panel.html'));
  panel.once('ready-to-show', () => panel.show());
  panel.on('close', (e) => { if (!quitting && isMac) { e.preventDefault(); panel.hide(); } });
  panel.on('closed', () => { panel = null; });
  if (editing) panel.setAlwaysOnTop(true, 'floating');
}

function setEditing(on) {
  editing = !!on;
  createOverlay();
  if (panel && !panel.isDestroyed()) panel.setAlwaysOnTop(editing, 'floating');
  broadcast('edit', editing);
  buildTray();
}

function openTab(tab) { createPanel(); setTimeout(() => panel && !panel.isDestroyed() && panel.webContents.send('open-tab', tab), 400); }

function buildTray() {
  if (!tray) {
    const img = nativeImage.createFromPath(path.join(__dirname, '..', 'assets', 'trayTemplate.png'));
    if (isMac) img.setTemplateImage(true);
    try { tray = new Tray(img); } catch (e) { return; }
    tray.setToolTip('Glint');
  }
  const all = allWallpapers();
  const lib = all.filter((x) => x.type.startsWith('lib:')); const gls = all.filter((x) => x.type.startsWith('gl:'));
  const f = focus;
  const focusMenu = f.state === 'idle'
    ? [{ label: 'Start Focus (' + cfg.prefs.focusWork + ' min)', accelerator: 'Control+Alt+F', click: () => focusToggle() }]
    : [{ label: f.state === 'paused' ? 'Resume' : 'Pause', accelerator: 'Control+Alt+F', click: () => focusToggle() },
       { label: f.state === 'break' ? 'Skip Break' : 'Finish Early', click: () => focusSkip() },
       { label: 'Stop Timer', click: () => focusStop() }];
  tray.setContextMenu(Menu.buildFromTemplate([
    ...(update ? [{ label: 'Update available: Glint ' + update.version + '…', click: openDownloadPage }, { type: 'separator' }] : []),
    { label: 'Open Glint', accelerator: 'Control+Alt+G', click: createPanel },
    { label: editing ? 'Finish Arranging' : 'Arrange Widgets', accelerator: 'Control+Alt+A', click: () => setEditing(!editing) },
    { label: cfg.hidden ? 'Show Widgets' : 'Hide Widgets', accelerator: 'Control+Alt+H', click: toggleHidden },
    { type: 'separator' },
    { label: 'Focus Timer', submenu: focusMenu },
    { label: 'Wallpaper', submenu: [
      { label: 'Next Wallpaper', accelerator: 'Control+Alt+N', enabled: all.length > 1, click: () => nextWallpaper() },
      { type: 'separator' },
      { label: 'None', type: 'radio', checked: cfg.wallpaper.type === 'none', click: () => setWallpaperType('none') },
      ...lib.map((x) => ({ label: x.name, type: 'radio', checked: cfg.wallpaper.type === x.type, click: () => setWallpaperType(x.type) })),
      ...(gls.length ? [{ type: 'separator' }, { label: 'Live shaders', enabled: false }] : []),
      ...gls.map((x) => ({ label: x.name, type: 'radio', checked: cfg.wallpaper.type === x.type, click: () => setWallpaperType(x.type) })),
      { type: 'separator' },
      { label: 'More Wallpapers…', click: () => openTab('wallpaper') }
    ] },
    { label: 'Scenes', submenu: [
      ...(cfg.scenes.length ? cfg.scenes.map((sc) => ({ label: sc.name, click: () => applyScene(sc) })) : [{ label: 'No saved scenes yet', enabled: false }]),
      { type: 'separator' },
      { label: 'Manage Scenes…', click: () => openTab('scenes') }
    ] },
    { type: 'separator' },
    { label: 'Settings…', click: () => openTab('settings') },
    { label: 'Open Skins Folder', click: () => shell.openPath(skinsDir()) },
    ...(license.isPro() ? [] : [{ label: license.settings.comingSoon ? 'Glint Pro (coming soon)…' : 'Upgrade to Glint Pro…', click: () => openTab('pro') }]),
    { type: 'separator' },
    { label: 'Quit Glint', accelerator: 'Command+Q', click: () => { quitting = true; app.quit(); } }
  ]));
}

/* ---------------- update check ---------------- */
// Once a day Glint asks GitHub for the newest public release. If it is newer than this copy,
// the panel shows a banner, the menu bar gets an "Update available" item, and a notification
// appears once per new version. Only the release's version number is read; nothing is sent.
const UPDATE_URL = process.env.GLINT_UPDATE_URL || 'https://api.github.com/repos/devii69493/Glint-Releases/releases/latest';
const DOWNLOAD_PAGE = 'https://glint-mac.netlify.app/#download';
let update = null;
function isNewer(a, b) {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0), pb = b.split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) { if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0); }
  return false;
}
function updateStatePath() { return path.join(app.getPath('userData'), 'update.json'); }
async function checkForUpdate() {
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(UPDATE_URL, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Glint/' + app.getVersion() }, signal: ctrl.signal });
    if (!res.ok) return;
    const r = await res.json();
    if (!r || r.draft || r.prerelease) return;
    const v = String(r.tag_name || '').replace(/^v/i, '').trim();
    if (!/^\d+\.\d+(\.\d+)?$/.test(v)) return;
    if (!isNewer(v, app.getVersion())) { if (update) { update = null; buildTray(); broadcast('update', null); } return; }
    if (update && update.version === v) return;
    update = { version: v, name: String(r.name || ('Glint ' + v)).slice(0, 80) };
    buildTray(); broadcast('update', update);
    let seen = ''; try { seen = JSON.parse(fs.readFileSync(updateStatePath(), 'utf8')).notified || ''; } catch (e) { /* first time */ }
    if (seen !== v) {
      notify('Glint ' + v + ' is available', 'Open Glint from the menu bar to download the new version.');
      try { fs.writeFileSync(updateStatePath(), JSON.stringify({ notified: v })); } catch (e) { /* ignore */ }
    }
  } catch (e) { /* offline: try again later */ } finally { clearTimeout(t); }
}
function openDownloadPage() { shell.openExternal(DOWNLOAD_PAGE); }

/* ---------------- focus timer ---------------- */

const focus = { state: 'idle', mode: 'focus', endAt: 0, left: 0, done: 0, day: '' };
function focusPublic() {
  return { state: focus.state, mode: focus.mode, endAt: focus.endAt, left: focus.left, done: focus.done, work: cfg.prefs.focusWork, brk: cfg.prefs.focusBreak };
}
function notify(title, body) {
  try { if (Notification.isSupported()) new Notification({ title, body, silent: false }).show(); } catch (e) { /* notifications off */ }
}
function focusStart(mode) {
  focus.mode = mode; focus.state = mode;
  focus.endAt = Date.now() + (mode === 'break' ? cfg.prefs.focusBreak : cfg.prefs.focusWork) * 60000;
  buildTray();
}
function focusToggle() {
  if (focus.state === 'idle') focusStart('focus');
  else if (focus.state === 'paused') { focus.state = focus.mode; focus.endAt = Date.now() + focus.left; buildTray(); }
  else { focus.left = Math.max(0, focus.endAt - Date.now()); focus.state = 'paused'; buildTray(); }
  broadcast('stats', Object.assign(stats, { focus: focusPublic() }));
}
function focusStop() { focus.state = 'idle'; focus.mode = 'focus'; buildTray(); }
function focusSkip() { focus.endAt = Date.now(); focusTick(); }
function focusTick() {
  const today = new Date().toDateString();
  if (focus.day !== today) { focus.day = today; focus.done = 0; }
  if ((focus.state === 'focus' || focus.state === 'break') && Date.now() >= focus.endAt) {
    if (focus.state === 'focus') {
      focus.done++;
      notify('Focus session done', cfg.prefs.autoBreak ? 'Nice work. Take a ' + cfg.prefs.focusBreak + '-minute break.' : 'Nice work. Start another when you are ready.');
      if (cfg.prefs.autoBreak) focusStart('break'); else focusStop();
    } else {
      notify('Break is over', 'Ready for another focus session? Press Control-Option-F.');
      focusStop();
    }
  }
}

/* ---------------- quick actions ---------------- */

function commitConfig(next) {
  cfg = enforceTier(sanitizeConfig(next), cfg) || cfg;
  saveConfig();
  createOverlayIfNeeded();
  broadcast('config', cfg);
  buildTray();
}
let lastWpOn = null;
function createOverlayIfNeeded() {
  const on = cfg.wallpaper.type !== 'none';
  if (lastWpOn !== null && on !== lastWpOn && !editing) createOverlay();
  lastWpOn = on;
}
function setWallpaperType(type) { commitConfig(Object.assign({}, cfg, { wallpaper: Object.assign({}, cfg.wallpaper, { type }) })); }
function toggleHidden() { commitConfig(Object.assign({}, cfg, { hidden: !cfg.hidden })); }
function applyScene(sc) {
  commitConfig(Object.assign({}, cfg, {
    widgets: JSON.parse(JSON.stringify(sc.widgets || [])),
    theme: Object.assign({}, sc.theme || cfg.theme),
    wallpaper: Object.assign({}, cfg.wallpaper, sc.wallpaper || {}, { shuffle: undefined })
  }));
}
let lastShuffle = Date.now();
function nextWallpaper() {
  const all = allWallpapers();
  if (all.length < 2) return;
  const i = all.findIndex((x) => x.type === cfg.wallpaper.type);
  lastShuffle = Date.now();
  setWallpaperType(all[(i + 1) % all.length].type);
}
function shuffleTick() {
  const m = cfg.prefs.shuffle;
  if (!m || !license.isPro() || !/^(lib|gl):/.test(String(cfg.wallpaper.type))) return;
  if (Date.now() - lastShuffle >= m * 60000) nextWallpaper();
}

// Battery saver: stop the wallpaper while on battery (if chosen), while the screen is locked, or while asleep.
let onBattery = false; let screenLocked = false;
function wallpaperPaused() { return screenLocked || (onBattery && !!cfg.prefs.saverBattery); }
let lastPaused = null;
function pushPaused() {
  const p = wallpaperPaused();
  if (p === lastPaused) return;
  lastPaused = p;
  if (overlay && !overlay.isDestroyed()) overlay.webContents.send('runtime', { paused: p });
}

function updateTrayTitle() {
  if (!tray || !isMac) return;
  let t = '';
  if (focus.state !== 'idle') {
    const left = focus.state === 'paused' ? focus.left : Math.max(0, focus.endAt - Date.now());
    const sec = Math.round(left / 1000);
    t = (focus.mode === 'break' ? '☕ ' : '◉ ') + String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0');
  } else if (cfg.prefs.menubar === 'cpu') t = 'CPU ' + stats.cpu + '%';
  else if (cfg.prefs.menubar === 'mem') t = 'MEM ' + Math.round(stats.memUsed / Math.max(1, stats.memTotal) * 100) + '%';
  else if (cfg.prefs.menubar === 'net') t = '↓ ' + fmtRate(stats.netDown);
  if (t !== tray._t) { tray._t = t; tray.setTitle(t ? ' ' + t : '', { fontType: 'monospacedDigit' }); }
}
function fmtRate(n) {
  if (n >= 1048576) return (n / 1048576).toFixed(1) + ' MB/s';
  if (n >= 1024) return Math.round(n / 1024) + ' KB/s';
  return Math.round(n) + ' B/s';
}

const SHORTCUTS = {
  'Control+Alt+G': () => createPanel(),
  'Control+Alt+A': () => setEditing(!editing),
  'Control+Alt+H': () => toggleHidden(),
  'Control+Alt+F': () => focusToggle(),
  'Control+Alt+N': () => nextWallpaper()
};
let shortcutsOn = null;
function registerShortcuts() {
  const want = !!cfg.prefs.shortcuts;
  if (want === shortcutsOn) return;
  shortcutsOn = want;
  globalShortcut.unregisterAll();
  if (!want) return;
  for (const [acc, fn] of Object.entries(SHORTCUTS)) { try { globalShortcut.register(acc, fn); } catch (e) { /* taken by another app */ } }
}

/* ---------------- ipc ---------------- */

function sanitizeConfig(c) {
  if (!c || typeof c !== 'object' || !Array.isArray(c.widgets) || !c.theme) return null;
  c.widgets = c.widgets.slice(0, 60).filter((w) => w && typeof w.id === 'string' && typeof w.type === 'string');
  for (const w of c.widgets) {
    w.x = Math.round(Number(w.x) || 0); w.y = Math.round(Number(w.y) || 0);
    w.scale = Math.min(3, Math.max(0.4, Number(w.scale) || 1));
    w.opacity = Math.min(1, Math.max(0.15, Number(w.opacity) || 1));
    if (!w.opts || typeof w.opts !== 'object') w.opts = {};
  }
  const wp = c.wallpaper && typeof c.wallpaper === 'object' ? c.wallpaper : {};
  c.wallpaper = {
    type: typeof wp.type === 'string' ? wp.type.slice(0, 48) : 'none',
    video: typeof wp.video === 'string' && wp.video.startsWith('file://') ? wp.video.slice(0, 2000) : '',
    videoName: typeof wp.videoName === 'string' ? wp.videoName.slice(0, 200) : '',
    dim: Math.min(0.8, Math.max(0, Number(wp.dim) || 0)),
    speed: Math.min(3, Math.max(0.2, Number(wp.speed) || 1))
  };
  c.wallpaper.youtube = typeof wp.youtube === 'string' && /^[A-Za-z0-9_-]{11}$/.test(wp.youtube) ? wp.youtube : '';
  if (c.wallpaper.type === 'video' && !c.wallpaper.video) c.wallpaper.type = 'none';
  if (c.wallpaper.type === 'youtube' && !c.wallpaper.youtube) c.wallpaper.type = 'none';
  const pf = c.prefs && typeof c.prefs === 'object' ? c.prefs : {};
  const d = defaultPrefs();
  const int = (v, lo, hi, def) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : def; };
  c.prefs = {
    menubar: ['none', 'cpu', 'mem', 'net'].includes(pf.menubar) ? pf.menubar : d.menubar,
    shortcuts: pf.shortcuts == null ? d.shortcuts : !!pf.shortcuts,
    saverBattery: pf.saverBattery == null ? d.saverBattery : !!pf.saverBattery,
    shuffle: [0, 15, 30, 60, 180, 1440].includes(Number(pf.shuffle)) ? Number(pf.shuffle) : 0,
    focusWork: int(pf.focusWork, 5, 120, 25),
    focusBreak: int(pf.focusBreak, 1, 60, 5),
    autoBreak: pf.autoBreak == null ? d.autoBreak : !!pf.autoBreak,
    welcomed: !!pf.welcomed
  };
  c.hidden = !!c.hidden;
  if (c.theme && typeof c.theme === 'object') c.theme.glass = !!c.theme.glass;
  c.scenes = (Array.isArray(c.scenes) ? c.scenes : []).slice(0, 24).filter((sc) => sc && typeof sc.name === 'string' && Array.isArray(sc.widgets))
    .map((sc) => ({
      id: String(sc.id || Date.now()).slice(0, 40), name: sc.name.slice(0, 40),
      widgets: sc.widgets.slice(0, 60).filter((w) => w && typeof w.id === 'string' && typeof w.type === 'string'),
      theme: sc.theme && typeof sc.theme === 'object' ? sc.theme : null,
      wallpaper: sc.wallpaper && typeof sc.wallpaper === 'object' ? { type: String(sc.wallpaper.type || 'none').slice(0, 48), dim: Number(sc.wallpaper.dim) || 0 } : null
    }));
  return c;
}

// Keep free-tier configs inside what the free tier includes (main process is the gatekeeper).
function enforceTier(c, prev) {
  if (!c) return c;
  if (!license.wallpaperAllowed(c.wallpaper.type)) {
    c.wallpaper.type = prev && license.wallpaperAllowed(prev.wallpaper.type) ? prev.wallpaper.type : 'none';
  }
  if (c.theme && c.theme.id && !license.themeAllowed(c.theme.id)) {
    c.theme = prev && prev.theme && license.themeAllowed(prev.theme.id) ? prev.theme : { id: 'mint', accent: '#5ee6c8', text: 'light', style: 'card', font: 'system' };
  }
  return c;
}

function onLicenseChanged() {
  if (!cfg) return;
  const before = JSON.stringify([cfg.wallpaper.type, cfg.theme]);
  enforceTier(cfg, null);
  if (JSON.stringify([cfg.wallpaper.type, cfg.theme]) !== before) { saveConfig(); createOverlay(); broadcast('config', cfg); }
  broadcast('license', license.publicState());
  buildTray();
}

function registerIpc() {
  ipcMain.handle('config:get', () => cfg);
  ipcMain.handle('config:set', (e, next) => {
    const requested = next && next.wallpaper ? next.wallpaper.type : '';
    const requestedTheme = next && next.theme ? next.theme.id : '';
    const clean = enforceTier(sanitizeConfig(next), cfg);
    if (!clean) return false;
    const blocked = clean.wallpaper.type !== requested || (requestedTheme && clean.theme.id !== requestedTheme);
    const loginChanged = clean.launchAtLogin !== cfg.launchAtLogin;
    const wpToggled = (clean.wallpaper.type !== 'none') !== (cfg.wallpaper.type !== 'none');
    cfg = clean;
    saveConfig();
    if (wpToggled && !editing) createOverlay(); // window size depends on whether a wallpaper is on
    broadcast('config', cfg, blocked ? null : e.sender); // a blocked change is sent back so the panel resyncs
    if (loginChanged && app.isPackaged) app.setLoginItemSettings({ openAtLogin: !!cfg.launchAtLogin });
    lastWpOn = cfg.wallpaper.type !== 'none';
    registerShortcuts(); pushPaused(); buildTray(); updateTrayTitle();
    return true;
  });
  ipcMain.handle('edit:get', () => editing);
  ipcMain.handle('edit:set', (e, on) => { setEditing(on); return editing; });
  ipcMain.handle('skins:list', () => listSkins());
  ipcMain.handle('skins:open', () => { fs.mkdirSync(skinsDir(), { recursive: true }); return shell.openPath(skinsDir()); });
  ipcMain.handle('weather:get', (e, city) => getWeather(city));
  ipcMain.handle('screen:size', () => {
    const d = screen.getPrimaryDisplay();
    return Object.assign({}, d.workArea, { fullWidth: d.bounds.width, fullHeight: d.bounds.height, scale: d.scaleFactor });
  });
  ipcMain.handle('panel:open', () => createPanel());
  ipcMain.handle('library:list', () => listLibrary());
  ipcMain.handle('license:get', () => license.publicState());
  ipcMain.handle('license:activate', async (e, key) => { const r = await license.activate(key); return Object.assign(r, { state: license.publicState() }); });
  ipcMain.handle('license:refresh', () => license.validate(true));
  ipcMain.handle('license:deactivate', () => license.deactivate());
  ipcMain.handle('license:buy', () => {
    const url = license.settings.checkoutUrl || '';
    if (!/^https:\/\//.test(url)) return false;
    shell.openExternal(url);
    return true;
  });
  ipcMain.handle('focus:cmd', (e, cmd) => {
    if (cmd === 'toggle') focusToggle(); else if (cmd === 'stop') focusStop(); else if (cmd === 'skip') focusSkip();
    stats.focus = focusPublic(); broadcast('stats', stats);
    return stats.focus;
  });
  ipcMain.handle('wallpaper:next', () => { nextWallpaper(); return cfg.wallpaper.type; });
  ipcMain.handle('app:info', () => ({ version: app.getVersion(), platform: process.platform }));
  ipcMain.handle('update:get', () => update);
  ipcMain.handle('update:open', () => { openDownloadPage(); return true; });
  ipcMain.handle('image:pick', async () => {
    const r = await dialog.showOpenDialog(panel, {
      title: 'Choose a picture', properties: ['openFile'],
      filters: [{ name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'heic', 'avif'] }]
    });
    if (r.canceled || !r.filePaths[0]) return null;
    return { url: pathToFileURL(r.filePaths[0]).href, name: path.basename(r.filePaths[0]) };
  });
  ipcMain.handle('setup:export', async () => {
    const r = await dialog.showSaveDialog(panel, { title: 'Export Glint setup', defaultPath: 'My Glint setup.glint', filters: [{ name: 'Glint setup', extensions: ['glint'] }] });
    if (r.canceled || !r.filePath) return false;
    const out = { glint: 1, exported: new Date().toISOString(), widgets: cfg.widgets, theme: cfg.theme, wallpaper: cfg.wallpaper, scenes: cfg.scenes, prefs: cfg.prefs };
    fs.writeFileSync(r.filePath, JSON.stringify(out, null, 2));
    return path.basename(r.filePath);
  });
  ipcMain.handle('setup:import', async () => {
    const r = await dialog.showOpenDialog(panel, { title: 'Import Glint setup', properties: ['openFile'], filters: [{ name: 'Glint setup', extensions: ['glint', 'json'] }] });
    if (r.canceled || !r.filePaths[0]) return { ok: false };
    try {
      const data = JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8'));
      if (!data || !Array.isArray(data.widgets)) return { ok: false, error: 'That file is not a Glint setup.' };
      commitConfig(Object.assign({}, cfg, { widgets: data.widgets, theme: data.theme || cfg.theme, wallpaper: Object.assign({}, cfg.wallpaper, data.wallpaper || {}),
        scenes: Array.isArray(data.scenes) ? data.scenes : cfg.scenes, prefs: Object.assign({}, cfg.prefs, data.prefs || {}) }));
      registerShortcuts();
      return { ok: true };
    } catch (e) { return { ok: false, error: 'Could not read that file.' }; }
  });
  ipcMain.handle('setup:reset', () => {
    const d = defaultConfig();
    commitConfig(Object.assign({}, cfg, { widgets: d.widgets, theme: d.theme, wallpaper: d.wallpaper, hidden: false }));
    return true;
  });
  ipcMain.handle('wallpaper:pick', async () => {
    const r = await dialog.showOpenDialog(panel, {
      title: 'Choose a video wallpaper', properties: ['openFile'],
      filters: [{ name: 'Video', extensions: ['mp4', 'm4v', 'mov', 'webm'] }]
    });
    if (r.canceled || !r.filePaths[0]) return null;
    return { url: pathToFileURL(r.filePaths[0]).href, name: path.basename(r.filePaths[0]) };
  });
}

/* ---------------- test hook (headless screenshots) ---------------- */

async function runTest() {
  try { await runTestInner(); } catch (e) {
    try { fs.writeFileSync(path.join(process.env.GLINT_TEST, 'error.txt'), String(e && e.stack || e)); } catch (e2) { /* ignore */ }
    quitting = true; app.exit(1);
  }
}

async function runTestInner() {
  const out = process.env.GLINT_TEST;
  fs.mkdirSync(out, { recursive: true });
  await new Promise((r) => setTimeout(r, 6000));
  fs.writeFileSync(path.join(out, 'stats.json'), JSON.stringify({ platform: process.platform, arch: process.arch, electron: process.versions.electron, packaged: app.isPackaged, overlayVisible: overlay.isVisible(), overlayBounds: overlay.getBounds(), skins: listSkins().map((s) => s.id), stats }, null, 2));
  fs.writeFileSync(path.join(out, 'overlay.png'), (await overlay.webContents.capturePage()).toPNG());
  fs.writeFileSync(path.join(out, 'panel-gallery.png'), (await panel.webContents.capturePage()).toPNG());
  for (const tab of ['active', 'scenes', 'themes', 'wallpaper', 'focus', 'skins', 'settings', 'pro']) {
    await panel.webContents.executeJavaScript(`document.querySelector('[data-tab="${tab}"]').click()`);
    await new Promise((r) => setTimeout(r, 500));
    fs.writeFileSync(path.join(out, 'panel-' + tab + '.png'), (await panel.webContents.capturePage()).toPNG());
    if (tab === 'wallpaper') {
      for (const [n, y] of [['2', 520], ['3', 1040]]) {
        await panel.webContents.executeJavaScript(`document.querySelector('main').scrollTop = ${y}`);
        await new Promise((r) => setTimeout(r, 1500));
        fs.writeFileSync(path.join(out, 'panel-wallpaper' + n + '.png'), (await panel.webContents.capturePage()).toPNG());
      }
    }
  }
  if (process.env.GLINT_TEST_LICENSE_KEY) {
    await panel.webContents.executeJavaScript(`document.querySelector('#keyInput').value = 'WRONG-KEY'; document.querySelector('#activateBtn').click();`);
    await new Promise((r) => setTimeout(r, 1500));
    fs.writeFileSync(path.join(out, 'pro-badkey.png'), (await panel.webContents.capturePage()).toPNG());
    await panel.webContents.executeJavaScript(`document.querySelector('#keyInput').value = '${process.env.GLINT_TEST_LICENSE_KEY}'; document.querySelector('#activateBtn').click();`);
    await new Promise((r) => setTimeout(r, 1500));
    fs.writeFileSync(path.join(out, 'pro-active.png'), (await panel.webContents.capturePage()).toPNG());
    await panel.webContents.executeJavaScript(`document.querySelector('[data-tab="wallpaper"]').click()`);
    await new Promise((r) => setTimeout(r, 800));
    fs.writeFileSync(path.join(out, 'pro-wallpapers.png'), (await panel.webContents.capturePage()).toPNG());
    fs.writeFileSync(path.join(out, 'license-state.json'), JSON.stringify(license.publicState(), null, 2));
  }
  // Every shader wallpaper, full screen.
  cfg.widgets = [];
  for (const [id] of SHADER_LIST) {
    cfg.wallpaper = Object.assign({}, cfg.wallpaper, { type: 'gl:' + id, dim: 0 });
    createOverlay(); broadcast('config', cfg);
    await new Promise((r) => setTimeout(r, 3500));
    fs.writeFileSync(path.join(out, 'shader-' + id + '.png'), (await overlay.webContents.capturePage()).toPNG());
  }
  cfg.wallpaper = Object.assign({}, cfg.wallpaper, { type: 'none' });
  // Showcase: every new widget on the desktop at once.
  const wa = screen.getPrimaryDisplay().workArea;
  const show = ['flipclock', 'wordclock', 'binary', 'worldclock', 'countdown', 'progress', 'focus', 'todo', 'greeting', 'quote', 'headline', 'moon', 'sun', 'processes', 'sysinfo', 'memgraph', 'network', 'photo'];
  let x = 24, y = 24, colW = 0;
  cfg.widgets = show.map((type, i) => {
    const w = { id: 'sc' + i, type, x, y, scale: 0.72, opacity: 1, opts: type === 'headline' ? { text: 'GLINT 0.9', size: 'm', accent: true } : {} };
    y += 250; colW = 330;
    if (y > wa.height - 200) { y = 24; x += colW; }
    return w;
  });
  cfg.theme = { id: 'aurora', accent: '#7cf5c8', text: 'light', style: 'card', font: 'rounded', bg: 'rgba(20,40,60,.3)', radius: 28, glass: true };
  focusToggle();
  createOverlay(); broadcast('config', cfg);
  await new Promise((r) => setTimeout(r, 5000));
  fs.writeFileSync(path.join(out, 'overlay-showcase.png'), (await overlay.webContents.capturePage()).toPNG());
  await panel.webContents.executeJavaScript(`document.querySelector('[data-tab="focus"]').click()`);
  await new Promise((r) => setTimeout(r, 800));
  fs.writeFileSync(path.join(out, 'panel-focus-running.png'), (await panel.webContents.capturePage()).toPNG());
  const pstate = await panel.webContents.executeJavaScript(`JSON.stringify({ focusHidden: document.querySelector('#tab-focus').hidden, toggle: document.querySelector('#fToggle').textContent, mini: document.querySelector('#miniFocus').textContent, count: document.querySelector('#count').textContent })`);
  fs.writeFileSync(path.join(out, 'panel-state.json'), pstate);
  await panel.webContents.executeJavaScript(`document.querySelector('[data-tab="active"]').click()`);
  await new Promise((r) => setTimeout(r, 800));
  fs.writeFileSync(path.join(out, 'panel-active-new.png'), (await panel.webContents.capturePage()).toPNG());
  focusStop();
  // wallpaper on (locked mode), then arrange mode with a simulated drag to show the guides
  cfg.wallpaper = { type: 'lib:stone-sentinel', video: '', videoName: '', youtube: '', dim: 0, speed: 1 };
  createOverlay(); broadcast('config', cfg);
  await new Promise((r) => setTimeout(r, 2500));
  fs.writeFileSync(path.join(out, 'overlay-wallpaper.png'), (await overlay.webContents.capturePage()).toPNG());
  fs.writeFileSync(path.join(out, 'overlay-bounds.json'), JSON.stringify({ overlay: overlay.getBounds(), display: screen.getPrimaryDisplay().bounds, workArea: screen.getPrimaryDisplay().workArea }));
  setEditing(true);
  await new Promise((r) => setTimeout(r, 2000));
  await overlay.webContents.executeJavaScript(`(function(){
    const el = document.querySelectorAll('.w')[1]; if (!el) return;
    const r = el.getBoundingClientRect(); const cx = r.left + 20, cy = r.top + 20;
    const tx = window.innerWidth / 2 - r.width / 2 + 3, ty = r.top + 60;
    el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: cx, clientY: cy }));
    document.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: cx + (tx - r.left), clientY: cy + (ty - r.top) }));
  })()`);
  await new Promise((r) => setTimeout(r, 400));
  fs.writeFileSync(path.join(out, 'overlay-edit.png'), (await overlay.webContents.capturePage()).toPNG());
  quitting = true;
  app.quit();
}

/* ---------------- lifecycle ---------------- */

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
// Keep the wallpaper running while other windows cover the desktop.
app.commandLine.appendSwitch('disable-features', 'MacWebContentsOcclusion,CalculateNativeWinOcclusion');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', createPanel);
  app.whenReady().then(() => {
    license.load(app.getPath('userData'), onLicenseChanged);
    cfg = loadConfig();
    applyPreset();
    enforceTier(cfg, null);
    license.validate(false).catch(() => {});
    setInterval(() => license.validate(false).catch(() => {}), 6 * 60 * 60 * 1000);
    setTimeout(checkForUpdate, 20000);
    setInterval(checkForUpdate, 24 * 60 * 60 * 1000);
    // YouTube's embedded player refuses requests with no Referer (a file:// page sends none), so identify the app.
    session.defaultSession.webRequest.onBeforeSendHeaders(
      { urls: ['https://www.youtube-nocookie.com/*', 'https://www.youtube.com/*'] },
      (d, cb) => {
        const h = d.requestHeaders;
        if (!h.Referer && !h.referer) h.Referer = 'https://com.devrajrana.glint/';
        cb({ requestHeaders: h });
      }
    );
    installSampleSkins();
    registerIpc();
    createOverlay();
    createPanel();
    buildTray();
    lastWpOn = cfg.wallpaper.type !== 'none';
    sampleInfo();
    statsLoop();
    setInterval(statsLoop, 1000);
    setInterval(shuffleTick, 30000);
    registerShortcuts();
    onBattery = powerMonitor.isOnBatteryPower ? powerMonitor.isOnBatteryPower() : false;
    powerMonitor.on('on-battery', () => { onBattery = true; pushPaused(); });
    powerMonitor.on('on-ac', () => { onBattery = false; pushPaused(); });
    powerMonitor.on('lock-screen', () => { screenLocked = true; pushPaused(); });
    powerMonitor.on('unlock-screen', () => { screenLocked = false; pushPaused(); });
    powerMonitor.on('resume', () => { screenLocked = false; pushPaused(); });
    screen.on('display-metrics-changed', onMetricsChanged);
    app.on('activate', createPanel);
    for (const w of [overlay, panel]) {
      w.webContents.on('console-message', (e, level, msg) => { if (TEST || level >= 2) console.log('[renderer]', msg); });
    }
    if (TEST) runTest();
    if (process.env.GLINT_ADSHOT) {
      // Marketing helper: render the widget layer alone, with transparency, for compositing into adverts.
      setTimeout(async () => {
        try {
          const img = await overlay.webContents.capturePage();
          fs.writeFileSync(process.env.GLINT_ADSHOT, img.toPNG());
        } catch (e) { console.error(e); }
        quitting = true; app.quit();
      }, 7000);
    }
  });
  app.on('before-quit', () => { quitting = true; });
  app.on('will-quit', () => globalShortcut.unregisterAll());
  app.on('window-all-closed', () => { if (!isMac) app.quit(); });
}
