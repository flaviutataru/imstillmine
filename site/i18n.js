/* Traductions : la langue est choisie automatiquement d'après les langues du navigateur
   (navigator.languages). Aucune géolocalisation ni requête à un service externe :
   cela enverrait l'adresse IP de la visiteuse à un tiers. Le choix manuel est mémorisé
   dans ce navigateur seulement (localStorage), si celui-ci le permet ; « Quitter vite » l'efface.

   Sécurité : les fichiers de traduction viennent de contributrices et contributeurs. Une valeur
   sans « < » est du texte pur (textContent). Une valeur avec du balisage est nettoyée au chargement
   avec une petite liste blanche (balises de mise en forme, liens https/#/mailto/tel/sms seulement,
   attributs class et lang). Les paramètres {x} passés à t() sont toujours échappés.
   t(k, v)      -> HTML sûr (pour innerHTML ou un attribut entre guillemets doubles)
   t.text(k, v) -> texte brut (pour textContent, value, title, aria-label…) */
(() => {
const LANGS = [
  ['fr','Français'],['en','English'],['es','Español'],['pt','Português'],['de','Deutsch'],
  ['it','Italiano'],['ro','Română'],['pl','Polski'],['uk','Українська'],['ru','Русский'],
  ['ar','العربية',1],['tr','Türkçe'],['zh','中文'],['ja','日本語'],['ko','한국어'],
  ['hi','हिन्दी'],['bn','বাংলা'],['id','Bahasa Indonesia'],['vi','Tiếng Việt'],['ur','اردو',1]
];
const has = c => LANGS.some(l => l[0] === c);
const cache = {};          /* cache[lang][key] = {h: safe HTML, x: plain text, m: has markup} */
let cur = 'fr';
const KEY = 'adc-lang';

const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const escT = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

/* ---- sanitizer: tiny allow-list, applied once per string at load time ---- */
const TAGS = new Set(['b','strong','em','i','br','a','p','span','small','ul','ol','li','h1','h2','h3','div']);
const DROP = new Set(['script','style','template','iframe','object','embed','svg','math','noscript','textarea','select','title']);
const okHref = h => /^(https:|#|mailto:|tel:|sms:)/i.test(h) && !/[\s"'<>`]/.test(h);
function ser(node){
  let o = '';
  for (const n of node.childNodes) {
    if (n.nodeType === 3) { o += escT(n.nodeValue); continue; }
    if (n.nodeType !== 1) continue;
    const tag = n.localName;
    if (DROP.has(tag)) continue;
    if (!TAGS.has(tag)) { o += ser(n); continue; }          /* unknown tag: keep its text, drop the tag */
    if (tag === 'br') { o += '<br>'; continue; }
    let a = '';
    const cls = n.getAttribute('class'), lang = n.getAttribute('lang');
    if (cls && /^[\w -]{1,80}$/.test(cls)) a += ` class="${cls}"`;
    if (lang && /^[A-Za-z-]{2,12}$/.test(lang)) a += ` lang="${lang}"`;
    if (tag === 'a') {
      const h = (n.getAttribute('href') || '').trim();
      if (okHref(h)) {
        a += ` href="${escT(h)}"`;
        if (h[0] !== '#') a += ' rel="noopener noreferrer"';
        if (n.getAttribute('target') === '_blank' && h[0] !== '#') a += ' target="_blank"';
      }
    }
    o += `<${tag}${a}>${ser(n)}</${tag}>`;
  }
  return o;
}
const parser = new DOMParser();                       /* inert document: no script runs, nothing loads */
function prep(v){
  v = String(v);
  if (!/[<&]/.test(v)) return { h: escT(v), x: v, m: false };
  const doc = parser.parseFromString('<!DOCTYPE html><body>' + v, 'text/html');
  const h = ser(doc.body);
  const x = (doc.body.textContent || '');
  return { h, x, m: v.includes('<') };
}

function detect(){
  try { const s = localStorage.getItem(KEY); if (s && has(s)) return s; } catch (_) {}
  const list = (navigator.languages && navigator.languages.length) ? navigator.languages : [navigator.language || 'fr'];
  for (const l of list) {
    const p = String(l).toLowerCase().split('-')[0];
    if (p === 'zh' || has(p)) return p;
  }
  return 'en';
}
async function load(c){
  if (cache[c]) return cache[c];
  const r = await fetch('i18n/' + c + '.json');
  if (!r.ok) throw new Error('i18n ' + c + ' ' + r.status);
  const raw = await r.json(), out = Object.create(null);
  for (const k of Object.keys(raw)) if (typeof raw[k] === 'string') out[k] = prep(raw[k]);
  return (cache[c] = out);
}
const entry = k => (cache[cur] && cache[cur][k]) || (cache.fr && cache.fr[k]) || null;
const sub = (s, v, e) => v ? s.replace(/\{(\w+)\}/g, (m, n) => Object.prototype.hasOwnProperty.call(v, n) ? e(v[n]) : m) : s;
window.t = (k, v) => { const e = entry(k); return e ? sub(e.h, v, esc) : esc(k); };
window.t.text = (k, v) => { const e = entry(k); return e ? sub(e.x, v, String) : String(k); };
window.t.has = k => !!entry(k);
/* string not translated yet: fallback {fr, en}; French for French, English for every other language */
window.t.or = (k, fb, v) => window.t.has(k) ? window.t(k, v) : sub(esc(cur === 'fr' ? fb.fr : fb.en), v, esc);
window.t.textOr = (k, fb, v) => window.t.has(k) ? window.t.text(k, v) : sub(cur === 'fr' ? fb.fr : fb.en, v, String);
window.t.esc = esc;

function apply(){
  const rtl = LANGS.find(l => l[0] === cur)[2];
  document.documentElement.lang = cur;
  document.documentElement.dir = rtl ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-i]').forEach(el => {
    if (el.closest('#v-medecin')) return;               /* l'espace pro reste en français */
    const e = entry(el.getAttribute('data-i'));
    if (!e) return;
    if (el.tagName === 'TITLE') document.title = e.x;
    else if (e.m) el.innerHTML = e.h;                     /* sanitized at load time */
    else el.textContent = e.x;
  });
  document.querySelectorAll('[data-ip]').forEach(el => { const e = entry(el.getAttribute('data-ip')); if (e) el.placeholder = e.x; });
  const sel = document.getElementById('langSel'); if (sel) sel.value = cur;
  document.dispatchEvent(new Event('langchange'));
}
window.setLang = async (c, remember) => {
  if (!has(c)) c = 'en';
  await load('fr');
  try { await load(c); cur = c; } catch (_) { cur = 'fr'; }
  if (remember) { try { localStorage.setItem(KEY, c); } catch (_) {} }
  apply();
};
window.i18nForget = () => { try { localStorage.removeItem(KEY); } catch (_) {} };
function initSelect(){
  const sel = document.getElementById('langSel'); if (!sel) return;
  sel.textContent = '';
  for (const [c, n] of LANGS) { const o = document.createElement('option'); o.value = c; o.lang = c; o.textContent = n; sel.appendChild(o); }
  sel.addEventListener('change', () => window.setLang(sel.value, true));
}
initSelect();
window.LANGS = LANGS;
window.i18nReady = window.setLang(detect()).catch(() => {});
})();
