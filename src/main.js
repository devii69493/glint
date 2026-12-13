// Glint — live desktop widgets. Main process.
const { app, BrowserWindow, ipcMain, Tray, Menu, screen, shell, nativeImage, dialog, session } = require('electron');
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

function defaultConfig() {
  const wa = screen.getPrimaryDisplay().workArea;
  const right = Math.max(40, wa.width - 380);
  return {
    version: 1,
    theme: { accent: '#5ee6c8', text: 'light', style: 'card', font: 'system' },
    launchAtLogin: false,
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

/* ---------------- system stats ---------------- */

const stats = {
  cpu: 0, cores: [], memUsed: 0, memTotal: os.totalmem(),
  diskUsed: 0, diskTotal: 0, diskSource: '', battery: null, netDown: 0, netUp: 0,
  uptime: 0, host: os.hostname().replace(/\.local$/, ''), nowPlaying: null
};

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
      '&current=temperature_2m,weather_code,apparent_temperature&daily=temperature_2m_max,temperature_2m_min,weather_code&timezone=auto&forecast_days=4';
    const f = await (await fetch(u)).json();
    const data = {
      city: loc.name,
      temp: Math.round(f.current.temperature_2m),
      feels: Math.round(f.current.apparent_temperature),
      code: f.current.weather_code,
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
    width: 980, height: 680, minWidth: 820, minHeight: 560,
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

function buildTray() {
  if (!tray) {
    const img = nativeImage.createFromPath(path.join(__dirname, '..', 'assets', 'trayTemplate.png'));
    if (isMac) img.setTemplateImage(true);
    try { tray = new Tray(img); } catch (e) { return; }
    tray.setToolTip('Glint');
  }
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open Glint', click: createPanel },
    { label: editing ? 'Finish Arranging' : 'Arrange Widgets', click: () => setEditing(!editing) },
    { type: 'separator' },
    { label: 'Open Skins Folder', click: () => shell.openPath(skinsDir()) },
    ...(license.isPro() ? [] : [{ label: 'Upgrade to Glint Pro…', click: () => { createPanel(); setTimeout(() => panel && panel.webContents.send('open-tab', 'pro'), 400); } }]),
    { type: 'separator' },
    { label: 'Quit Glint', click: () => { quitting = true; app.quit(); } }
  ]));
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
  for (const tab of ['active', 'themes', 'wallpaper', 'skins', 'pro']) {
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
    statsLoop();
    setInterval(statsLoop, 1000);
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
  app.on('window-all-closed', () => { if (!isMac) app.quit(); });
}
