// Glint Pro licensing through Dodo Payments' public licence endpoints (no API key needed on the client).
// Keys are emailed by Dodo after purchase; the app activates one per Mac and re-validates now and then.
const fs = require('fs');
const os = require('os');
const path = require('path');

const settings = JSON.parse(fs.readFileSync(path.join(__dirname, 'license-config.json'), 'utf8'));
const LIVE_API = 'https://live.dodopayments.com', TEST_API = 'https://test.dodopayments.com';
const API = process.env.GLINT_LICENSE_API || (settings.mode === 'live' ? LIVE_API : TEST_API);
// A key is always checked against the server it was activated on. Keys activated before
// the switch to live payments (no "api" saved) were test-mode keys, so they keep working.
const keyApi = () => process.env.GLINT_LICENSE_API || state.api || TEST_API;

const VALIDATE_EVERY_MS = 24 * 60 * 60 * 1000;      // re-check once a day when online
const OFFLINE_GRACE_MS = 30 * 24 * 60 * 60 * 1000;  // keep Pro for 30 days without a successful check

let file = null;
let state = { key: '', instanceId: '', device: '', activatedAt: 0, lastValidated: 0, status: 'free', api: '' };
let onChange = () => {};

function load(userData, changed) {
  file = path.join(userData, 'license.json');
  onChange = changed || onChange;
  try { state = Object.assign(state, JSON.parse(fs.readFileSync(file, 'utf8'))); } catch (e) { /* no licence yet */ }
}

function save() {
  try { fs.writeFileSync(file, JSON.stringify(state, null, 2), { mode: 0o600 }); } catch (e) { console.error('licence save', e); }
}

function isPro() {
  if (state.status !== 'active' || !state.key || !state.instanceId) return false;
  return Date.now() - (state.lastValidated || state.activatedAt) < OFFLINE_GRACE_MS;
}

function publicState() {
  const masked = state.key ? state.key.slice(0, 4) + '…' + state.key.slice(-4) : '';
  return {
    pro: isPro(), status: state.status, key: masked, device: state.device,
    activatedAt: state.activatedAt, lastValidated: state.lastValidated,
    price: settings.price, product: settings.productName, canBuy: /^https:\/\//.test(settings.checkoutUrl || ''), comingSoon: !!settings.comingSoon,
    testMode: settings.mode !== 'live' && !process.env.GLINT_LICENSE_API
  };
}

async function post(route, body, base = API) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 12000);
  try {
    const res = await fetch(base + route, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctrl.signal
    });
    let data = null;
    try { data = await res.json(); } catch (e) { /* empty body */ }
    return { ok: res.ok, status: res.status, data };
  } catch (e) {
    return { ok: false, status: 0, data: null, offline: true };
  } finally { clearTimeout(t); }
}

async function activate(rawKey) {
  const key = String(rawKey || '').trim().slice(0, 200);
  if (!key) return { ok: false, error: 'Paste the licence key from your purchase email.' };
  const device = (os.hostname() || 'Mac').replace(/\.local$/, '').slice(0, 60);
  const r = await post('/licenses/activate', { license_key: key, name: device });
  if (r.ok && r.data && r.data.id) {
    state = { key, instanceId: String(r.data.id), device, activatedAt: Date.now(), lastValidated: Date.now(), status: 'active', api: API };
    save(); onChange();
    return { ok: true };
  }
  const msg = r.offline ? 'Could not reach the licence server. Check your internet connection and try again.'
    : r.status === 404 ? 'That licence key was not found. Check it matches your purchase email.'
    : r.status === 403 ? 'This licence key is not active. If you were refunded, it has been switched off.'
    : r.status === 422 ? 'This key is already in use on the maximum number of Macs. Deactivate it on another Mac first.'
    : 'Activation failed (' + r.status + '). Please try again.';
  return { ok: false, error: msg };
}

async function validate(force) {
  if (!state.key || !state.instanceId) return publicState();
  if (!force && Date.now() - state.lastValidated < VALIDATE_EVERY_MS) return publicState();
  const r = await post('/licenses/validate', { license_key: state.key, license_key_instance_id: state.instanceId }, keyApi());
  if (r.ok && r.data && typeof r.data.valid === 'boolean') {
    state.status = r.data.valid ? 'active' : 'revoked';
    state.lastValidated = Date.now();
    save(); onChange();
  } else if (!r.offline && (r.status === 403 || r.status === 404)) {
    state.status = 'revoked'; save(); onChange();
  }
  // Offline or server trouble: keep the current state; isPro() applies the grace period.
  return publicState();
}

async function deactivate() {
  if (state.key && state.instanceId) {
    await post('/licenses/deactivate', { license_key: state.key, license_key_instance_id: state.instanceId }, keyApi());
  }
  state = { key: '', instanceId: '', device: '', activatedAt: 0, lastValidated: 0, status: 'free', api: '' };
  save(); onChange();
  return publicState();
}

// What the free tier includes; everything else needs Pro.
function wallpaperAllowed(type) {
  if (isPro() || !type || type === 'none') return true;
  if (type.startsWith('lib:')) return settings.freeWallpapers.includes(type.slice(4));
  if (type.startsWith('gl:')) return (settings.freeShaders || []).includes(type.slice(3));
  return false; // own video, YouTube and anything else
}
function themeAllowed(id) {
  return isPro() || !id || settings.freeThemes.includes(id);
}

module.exports = { load, isPro, publicState, activate, validate, deactivate, wallpaperAllowed, themeAllowed, settings };
