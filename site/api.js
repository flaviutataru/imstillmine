/* I'm Still Mine — client for the detection API.
   The detector itself is NOT in this repository: it runs on our server.

   How an image is sent (the "city"):
   1. The browser asks for a new city (this counts as one check).
   2. It cuts the suspect image into pieces ("streets"). Each piece gets a random one-time
      street name, e.g. "lilas-9f2c41d07ab3e815", and the pieces are sent in shuffled order.
   3. The browser sends the map (the right order) last; the server rebuilds the image in memory,
      answers with a coarse verdict, and forgets everything.
   The shuffling is not encryption: the server receives the map. HTTPS is what protects the image
   on the way.

   Only the suspect image is sent — never your selfie, never your face template. It is
   never written to disk and is released from memory right after the verdict. The verdict is deliberately
   coarse ("likely", "possible", "no sign") so the service cannot be used to fine-tune fakes.

   Every POST/PUT carries the header X-IMSM-Client: 1 (the server refuses requests without it:
   a plain HTML form on another site cannot add it). API base: see config.js. */
(() => {
const BASE = String(window.IMSM_API_BASE || '').replace(/\/+$/, '');
const API = BASE + '/api/v1';
const STREETS = ['lilas','vauban','pasteur','voltaire','soleil','marronniers','jasmin','colombe','rivoli',
  'liberte','tilleuls','moulin','port','fontaine','etoile','peupliers','cerisiers','phare','dunes','quai'];
const PASS_KEY = 'imsm-pass';
const MAX_FILE = 15 * 1024 * 1024;
const MAX_STREET = 300 * 1024;                          /* = client_max_body_size in docs/nginx.conf */

function streetName(){
  const r = crypto.getRandomValues(new Uint8Array(9));
  const hex = [...r.slice(1)].map(b => b.toString(16).padStart(2, '0')).join('');
  return STREETS[r[0] % STREETS.length] + '-' + hex;
}
function shuffle(a){
  for (let i = a.length - 1; i > 0; i--) { const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
/* A pass link looks like #outils?pass=XXXX. The token is read once, kept in sessionStorage for this tab only,
   and removed from the address bar at once (the browser may still have recorded the first URL in its history). */
function pass(){
  try {
    const m = location.hash.match(/[?&]pass=([\w-]{20,200})/);
    if (m) { sessionStorage.setItem(PASS_KEY, m[1]); history.replaceState(null, '', location.pathname + location.search + '#outils'); }
    return sessionStorage.getItem(PASS_KEY);
  } catch (_) { return null; }
}
pass();                                               /* store a ?pass= link as soon as the page opens */
window.addEventListener('hashchange', pass);

/* one place for every request to the API */
function req(path, { method = 'GET', json, body, headers = {} } = {}){
  const h = Object.assign({}, headers);
  if (method !== 'GET') h['X-IMSM-Client'] = '1';
  if (json !== undefined) { h['Content-Type'] = 'application/json'; body = JSON.stringify(json); }
  return fetch(API + path, { method, headers: h, body, credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' });
}

class LimitError extends Error {
  constructor(info, retry){ super(info.error || 'limit'); this.info = info; this.retry = retry; }
}
/* 503 busy / busy_ip / busy_range: the server is full. spent=false when no check was used (POST /city). */
class BusyError extends Error {
  constructor(code, retry, spent){ super(code || 'busy'); this.code = code || 'busy'; this.retry = retry; this.spent = spent; }
}
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const retryAfter = r => { const n = parseInt(r.headers.get('Retry-After') || '0', 10); return int(n, 0, 86400) ? n : 0; };
const errCode = async r => { const j = await r.json().catch(() => null); const c = j && (j.error || j.detail); return typeof c === 'string' ? c.slice(0, 40) : ''; };
const sleep = ms => new Promise(ok => setTimeout(ok, ms));
/* PUT street and POST plan: on 503 busy, the city is kept: wait (Retry-After, at most 15 s) and retry, 3 times at most */
async function withRetry(send, onWait){
  for (let i = 0; ; i++) {
    const r = await send();
    if (r.status !== 503) return r;
    const code = await errCode(r), wait = Math.min(retryAfter(r) || 10, 15);
    if (!/^busy/.test(code) || i >= 3) throw new BusyError(code || 'busy', retryAfter(r) || 30, true);
    if (onWait) onWait(wait);
    await sleep(wait * 1000);
  }
}

/* blob: the bytes to send (the original file, or a copy without metadata made by outils.js) */
async function check(blob, { onWait } = {}){
  if (blob.size > MAX_FILE) throw new Error('too_big');      /* before POST /city: no check is used up */
  const p = pass();
  const r = await req('/city', { method: 'POST', json: {}, headers: p ? { 'X-IMSM-Pass': p } : {} });
  if (r.status === 429 || r.status === 403) {
    const info = await r.json().catch(() => ({}));
    throw new LimitError(info && typeof info === 'object' ? info : {}, retryAfter(r));
  }
  if (r.status === 503) {                                   /* checked before a check is counted: nothing spent */
    const code = await errCode(r);
    if (/^busy/.test(code)) throw new BusyError(code, retryAfter(r) || 30, false);
  }
  if (!r.ok) throw new Error('api ' + r.status);
  const city = await r.json();
  /* never trust the server's numbers blindly: a bad street size could freeze the tab */
  if (!city || typeof city.city !== 'string' || !/^[\w-]{1,64}$/.test(city.city)) throw new Error('api bad_city');
  if (!int(city.street_bytes, 1024, MAX_STREET)) throw new Error('api bad_city');
  const maxBytes = int(city.max_bytes, 1, MAX_FILE) ? city.max_bytes : MAX_FILE;
  const buf = new Uint8Array(await blob.arrayBuffer());
  if (buf.byteLength > maxBytes) throw new Error('too_big');
  const pieces = [];
  for (let i = 0; i < buf.byteLength; i += city.street_bytes) pieces.push({ name: streetName(), data: buf.slice(i, i + city.street_bytes) });
  const map = pieces.map(x => x.name);
  const cityPath = '/city/' + encodeURIComponent(city.city);
  for (const s of shuffle(pieces.slice())) {
    const u = await withRetry(() => req(cityPath + '/' + s.name, { method: 'PUT', body: s.data, headers: { 'Content-Type': 'application/octet-stream' } }), onWait);
    if (!u.ok) throw new Error('api ' + u.status);
  }
  const plan = { streets: map };
  if (window.IMSM_HEATMAPS === true) plan.maps = true;        /* opt-in only, see config.js */
  const v = await withRetry(() => req(cityPath + '/plan', { method: 'POST', json: plan }), onWait);
  if (v.status === 409) throw new Error('busy_city');       /* an analysis of this image is already running */
  if (!v.ok) throw new Error('api ' + v.status);
  const j = await v.json();
  window.ImStillMineAPI.lastMaps = (window.IMSM_HEATMAPS === true && j && j.maps) || null;   /* never stored */
  return j && typeof j.verdict === 'string' ? j.verdict : 'insufficient';
}

async function unlock(email, lang){
  const r = await req('/unlock', { method: 'POST', json: { email, lang } });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

window.ImStillMineAPI = { check, unlock, req, LimitError, BusyError, lastMaps: null, forgetPass(){ try { sessionStorage.removeItem(PASS_KEY); } catch (_) {} } };
})();
