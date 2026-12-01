/* I'm Still Mine — page logic (walkthrough, doctor demo, donations, homepage figures, routing, quick exit).
   Moved out of index.html so that the Content-Security-Policy can forbid inline scripts.
   Everything that comes from the server or from a translation file is either set with textContent,
   built as DOM nodes, or passed through t() (which escapes its parameters and sanitizes markup). */
(() => {
'use strict';
/* ---- refuse to be framed (fallback for static hosts that cannot send frame-ancestors) ---- */
if (window.top !== window.self) {
  document.documentElement.style.display = 'none';
  try { window.top.location.replace(location.href); } catch (_) {}
  return;
}
const API = () => window.ImStillMineAPI;
const t = (k, v) => window.t ? window.t(k, v) : k;
const tx = (k, v) => window.t ? window.t.text(k, v) : k;
const tor = (k, fb, v) => window.t ? window.t.or(k, fb, v) : fb.en;
const txor = (k, fb, v) => window.t ? window.t.textOr(k, fb, v) : fb.en;
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* ======================= quick exit ======================= */
const EXIT = /^https:\/\//.test(String(window.IMSM_EXIT_URL || '')) ? window.IMSM_EXIT_URL : 'https://www.google.com/';
function quickExit(){
  try { if (window.__imsmWipe) window.__imsmWipe(true); } catch (_) {}
  try { sessionStorage.clear(); } catch (_) {}
  try { for (const k of Object.keys(localStorage)) if (/^(adc-|imsm-)/.test(k)) localStorage.removeItem(k); } catch (_) {}
  try { history.replaceState(null, '', location.pathname); } catch (_) {}
  location.replace(EXIT);
}
window.imsmQuickExit = quickExit;

/* ======================= navigation without new history entries =======================
   Internal links replace the current history entry instead of adding one, so the Back button
   and the history list show this site once at most, and the quick exit replaces that entry. */
function go(hash){
  if (location.hash === hash) { route(true); return; }
  history.replaceState(null, '', location.pathname + location.search + hash);
  window.dispatchEvent(new Event('hashchange'));       /* api.js and outils.js listen to it */
}
window.imsmGo = go;
document.addEventListener('click', e => {
  const a = e.target.closest && e.target.closest('a[href^="#"]');
  if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  if (a.id === 'skipLink') return;
  e.preventDefault();
  go(a.getAttribute('href'));
});

/* ======================= branding for copies of the site (config.js: IMSM_BRAND) ======================= */
const DEF_NAME = 'I’m Still Mine', DEF_MAIL = 'contact@imstillmine.com';
const BR = (() => {
  const b = window.IMSM_BRAND && typeof window.IMSM_BRAND === 'object' ? window.IMSM_BRAND : {};
  const name = typeof b.siteName === 'string' && b.siteName.trim() ? b.siteName.trim().slice(0, 60) : DEF_NAME;
  const mail = typeof b.contactEmail === 'string' && /^[^\s@<>"']{1,64}@[^\s@<>"']{1,190}$/.test(b.contactEmail) ? b.contactEmail : DEF_MAIL;
  const logo = typeof b.logoUrl === 'string' && /^(https:\/\/|[\w.\/-]+$)/.test(b.logoUrl) && !/^\/\//.test(b.logoUrl) && !b.logoUrl.includes('..') ? b.logoUrl : '';
  return { name, mail, logo, notice: b.showMirrorNotice !== false };
})();
const NAME_RE = /I[’']m Still Mine/g;
const rebrand = s => s.replace(NAME_RE, BR.name).split(DEF_MAIL).join(BR.mail);
const brandNeeded = BR.name !== DEF_NAME || BR.mail !== DEF_MAIL;
function brandTree(root){
  if (!brandNeeded || !root) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => n.parentNode && n.parentNode.closest && n.parentNode.closest('[data-nobrand],#snip,script,style') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
  for (let n; (n = w.nextNode());) { const v = n.nodeValue; if (v && (NAME_RE.test(v) || v.includes(DEF_MAIL))) { NAME_RE.lastIndex = 0; n.nodeValue = rebrand(v); } NAME_RE.lastIndex = 0; }
  root.querySelectorAll && root.querySelectorAll('a[href^="mailto:"]').forEach(a => { if (a.getAttribute('href').includes(DEF_MAIL)) a.setAttribute('href', 'mailto:' + BR.mail); });
}
function brandStatic(){
  const a = document.querySelector('a.brand');
  if (a) a.setAttribute('aria-label', BR.name);
  if (BR.logo && a && !a.querySelector('img')) {
    const img = document.createElement('img'); img.src = BR.logo; img.alt = BR.name; img.className = 'logo';
    a.textContent = ''; a.appendChild(img);
  }
  const m = $('mirrorNote');
  if (m) {
    m.classList.toggle('hide', !BR.notice);
    if (BR.notice) {
      m.textContent = '';
      const link = document.createElement('a'); link.href = 'https://imstillmine.com/'; link.rel = 'noopener noreferrer'; link.target = '_blank';
      link.textContent = DEF_NAME;
      const fb = txor('s.mirror', {fr:'Basé sur le projet libre et gratuit {name}.', en:'Based on the free {name} project.'}).split('{name}');
      m.append(document.createTextNode(fb[0] || ''), link, document.createTextNode(fb.slice(1).join('{name}')));
    }
  }
  brandTree(document.body);
}
if (brandNeeded && 'MutationObserver' in window) {
  let busy = false;
  new MutationObserver(ms => { if (busy) return; busy = true; try { for (const m of ms) for (const n of m.addedNodes) { if (n.nodeType === 1) brandTree(n); else if (n.nodeType === 3 && n.parentNode) brandTree(n.parentNode); } } finally { busy = false; } })
    .observe(document.body, { childList: true, subtree: true });
}
document.addEventListener('langchange', brandStatic);
window.imsmBrand = BR;

/* ======================= walkthrough ======================= */
const S = {step:0, answers:{}, coerc:{}, self:{}, sent:null};
const eur = n => Math.round(n).toLocaleString(document.documentElement.lang || 'fr') + ' €';
const radios = (name, codes, store, extra='') => codes.map(c => `<label><input type="radio" name="${name}" value="${c}" ${extra} ${store[name]===c?'checked':''}>${t('p.a.'+c)}</label>`).join('');
const STEP_NAMES = ['Bienvenue','Ce qui reste en ligne',"L'argent réel",'Ta vie après','Ton choix ?','Faire le point',"Parler à quelqu'un"];
const STEPS = [
{h:()=>`${t('p.0.body')}
<div class="q"><p>${t('p.0.q')}</p><div class="opts">${radios('age',['yes','no'],S.answers)}</div></div>
<div id="minor" class="alert ${S.answers.age==='no'?'':'hide'}">${t('p.0.minor')}</div>`},
{h:()=>`${t('p.1.body')}
<div class="q"><p>${t('p.1.q')}</p><div class="opts">${radios('q1',['fine','hard','dunno'],S.answers)}</div></div>`},
{h:()=>`${t('p.2.intro')}
<div class="calc"><div>
<label class="f" for="rv">${t('p.2.label')}</label>
<input type="range" id="rv" min="100" max="5000" step="50" value="${+S.answers.rv||800}">
<div class="rows" id="rows" style="margin-top:12px"></div></div>
<div class="page" style="background:var(--bg);animation:none"><div class="kicker">${t('p.2.left')}</div><div class="big" id="net"></div><p style="color:var(--soft);margin-top:10px;font-size:15px">${t('p.2.perMonth')}</p></div>
</div>
<div class="note">${t('p.2.note')}</div>`},
{h:()=>`${t('p.3.body')}
<div class="q"><p>${t('p.3.q')}</p><div class="opts">${radios('q3',['yes','maybe','no'],S.answers)}</div></div>`},
{h:()=>`${t('p.4.intro')}
${['c1','c2','c3','c4','c5'].map(id=>`<div class="q"><p>${t('p.4.'+id)}</p><div class="opts">${radios(id,['yes','no'],S.coerc,'data-c="1"')}</div></div>`).join('')}
<div id="coAlert" class="alert hide" role="alert">${t('p.4.alert')}</div>`},
{h:()=>`${t('p.5.intro')}
${['s1','s2','s3','s4'].map(id=>`<label class="f" for="${id}">${t('p.5.'+id)}</label><input type="range" id="${id}" data-s="1" min="0" max="10" value="${+(S.self[id]??5)}"><div style="display:flex;justify-content:space-between;color:var(--soft);font-size:14px"><span>${t('p.5.'+id+'a')}</span><span>${t('p.5.'+id+'b')}</span></div>`).join('')}
<div class="res" id="selfRes" aria-live="polite"></div>`},
{h:()=>S.sent?`<div role="status">${t('p.6.sent',{code:S.sent})}</div>`:`${t('p.6.intro')}
${S.answers.age==='yes'?'':`<div class="q"><p>${t('p.0.q')}</p><div class="opts">${radios('age',['yes','no'],S.answers)}</div></div>
<div id="minor" class="alert ${S.answers.age==='no'?'':'hide'}">${t('p.0.minor')}</div>`}
<form id="reqF" class="${S.answers.age==='yes'?'':'hide'}">
<label class="f" for="rp">${t('p.6.pseudo')}</label><input id="rp" required placeholder="${t('p.6.pseudoPh')}" maxlength="30">
<label class="f" for="rc">${t('p.6.how')}</label>
<select id="rc"><option value="email">E-mail</option><option value="sms">SMS</option></select>
<input id="rcv" required style="margin-top:8px" placeholder="${t('p.6.contactPh')}" maxlength="120" aria-label="${t('p.6.how')}">
<label class="f" for="rv2">${t('p.6.city')}</label><input id="rv2" maxlength="60" placeholder="${t('p.6.cityPh')}">
<label class="f" for="rw">${t('p.6.when')}</label>
<select id="rw"><option value="day">${t('p.6.whenDay')}</option><option value="eve">${t('p.6.whenEve')}</option><option value="any">${t('p.6.whenAny')}</option></select>
<label class="f" for="rm">${t('p.6.msg')}</label><textarea id="rm" rows="3" maxlength="600"></textarea>
<div class="nav"><span style="color:var(--soft);font-size:14px">${t('p.6.only')}</span><button class="main" type="submit">${t('p.6.submit')}</button></div>
</form>
<div class="note">${t('p.6.other')}</div>`}
];

const pg = $('pg'), dots = $('dots');
function focusFirst(box){
  const h = box.querySelector('h1,h2,h3') || box;
  if (!h.hasAttribute('tabindex')) h.setAttribute('tabindex', '-1');
  try { h.focus({preventScroll:true}); } catch (_) { h.focus(); }
}
function renderF(moveFocus){
  const st = STEPS[S.step];
  dots.innerHTML = STEPS.map((x,i)=>`<button type="button" aria-label="${t('p.name.'+i)}"${i===S.step?' aria-current="step"':''} class="${i===S.step?'on':i<S.step?'done':''}" data-step="${i}"></button>`).join('');
  pg.innerHTML = `<div class="kicker">${S.step?t('p.stepOf',{a:S.step,b:STEPS.length-1}):t('p.space')}</div>${st.h()}
  <div class="nav"><div>${S.step?'<button type="button" id="prev">'+t('p.back')+'</button>':''}</div>
  <div style="display:flex;gap:10px;flex-wrap:wrap"><button type="button" class="exit" id="exit">${t('p.exit')}</button>${S.step<STEPS.length-1?'<button type="button" class="main" id="next">'+t('p.next')+'</button>':''}</div></div>`;
  if (S.step === 2) calc();
  if (S.step === 4) coerc();
  if (S.step === 5) selfRes();
  if (moveFocus) focusFirst(pg);
}
document.addEventListener('langchange', () => { if (window.__booted) { renderF(); if (curView === 'dons') renderAssos(); titleFor(curView); } });
function calc(){
  const b = +$('rv').value; S.answers.rv = b;
  const plat = b*.2, cot = (b-plat)*.25, net = b-plat-cot;
  $('rows').innerHTML = [[t('p.2.r1'),eur(b)],[t('p.2.r2'),'− '+eur(plat)],[t('p.2.r3'),'− '+eur(cot)]].map(r=>`<div><span>${r[0]}</span><span>${r[1]}</span></div>`).join('');
  $('net').textContent = eur(net);
}
function coerc(){ $('coAlert').classList.toggle('hide', !Object.values(S.coerc).includes('yes')); }
function selfRes(){
  const g = k => +(S.self[k]??5), out = [];
  ['s1','s2','s3','s4'].forEach(k => { if (g(k) < 5) out.push(k); });
  if (!out.length) out.push('ok');
  $('selfRes').innerHTML = out.map(k=>`<div><b>${t('p.5.r.'+k)}</b><span>${t('p.5.r.'+k+'S')}</span></div>`).join('')+`<p style="color:var(--soft);font-size:14px;margin:4px 0 0">${t('p.5.private')}</p>`;
}
pg.addEventListener('click', e => {
  if (e.target.id === 'next') { S.step++; renderF(true); scrollTo(0,0); }
  if (e.target.id === 'prev') { S.step--; renderF(true); scrollTo(0,0); }
  if (e.target.id === 'exit') quickExit();
});
dots.addEventListener('click', e => { const i = e.target.dataset.step; if (i !== undefined) { S.step = +i; renderF(true); } });
pg.addEventListener('change', e => {
  const el = e.target;
  if (el.name === 'age') { S.answers.age = el.value; $('minor').classList.toggle('hide', el.value !== 'no');
    /* the appointment form (reachable directly via "#parcours?rdv") only shows once the person says they are 18+ */
    const f = $('reqF'); if (f) f.classList.toggle('hide', el.value !== 'yes'); }
  else if (el.dataset.c) { S.coerc[el.name] = el.value; coerc(); }
  else if (el.type === 'radio') S.answers[el.name] = el.value;
});
pg.addEventListener('input', e => {
  if (e.target.id === 'rv') calc();
  if (e.target.dataset.s) { S.self[e.target.id] = +e.target.value; selfRes(); }
});
pg.addEventListener('submit', async e => {
  e.preventDefault();
  const btn = e.target.querySelector('button[type=submit]'); btn.disabled = true;
  const v = id => $(id).value.trim();
  try {
    const r = await API().req('/appointments', {method:'POST', json:{pseudo:v('rp')||'—',contact_type:v('rc'),contact:v('rcv'),when:v('rw'),city:v('rv2'),message:v('rm'),lang:document.documentElement.lang}});
    if (!r.ok) throw new Error(r.status);
    const j = await r.json();
    const code = j && typeof j.code === 'string' ? j.code.slice(0, 40) : '';
    S.sent = code || '—'; renderF(true);
  } catch (err) {
    btn.disabled = false;
    let m = $('aptErr');
    if (!m) { m = document.createElement('p'); m.id = 'aptErr'; m.className = 'alert'; m.setAttribute('role', 'alert'); e.target.appendChild(m); }
    const st = String(err.message);
    m.textContent = tx(st==='429'?'p.6.limit':(st==='400'||st==='422')?'p.6.bad':'p.6.err');
  }
});

/* ======================= doctor side (demo, French only) ======================= */
const REQ = [
{id:'AVC-7K2P',pseudo:'Léa',canal:"Message dans l'application",quand:'En semaine, en fin de journée',msg:"J'ai déjà commencé il y a deux mois et je n'arrive plus à dormir à cause des messages. Je voudrais en parler.",recu:'Hier, 21 h 40',neu:true,etat:'Nouvelle'},
{id:'AVC-3MXD',pseudo:'M.',canal:'SMS',quand:'Peu importe',msg:"Mon copain insiste pour que j'ouvre un compte. Je ne sais pas quoi faire.",recu:'Mardi, 14 h 05',neu:false,etat:'Rendez-vous fixé'},
{id:'AVC-9QTA',pseudo:'Sarah',canal:'E-mail',quand:'En semaine, en journée',msg:'(pas de message)',recu:'Lundi, 10 h 12',neu:false,etat:'Répondue'}];
let sel = REQ[0].id;
const ANS = ["Bonjour, merci pour votre message. Je vous propose un rendez-vous jeudi à 17 h 30, au cabinet ou en téléconsultation. Répondez simplement avec le format qui vous convient.","Bonjour, j'ai bien reçu votre demande. Pouvez-vous me dire quels jours vous arrangent la semaine prochaine ?"];
function renderInbox(){
  $('list').innerHTML = REQ.map(r=>`<button type="button" class="req ${r.id===sel?'on':''}" data-r="${esc(r.id)}"><span class="tag ${r.neu?'new':''}">${esc(r.etat)}</span><span class="tag">${esc(r.id)}</span><div style="margin-top:8px"><b>${esc(r.pseudo)}</b> · <span style="color:var(--soft);font-size:14px">${esc(r.recu)}</span></div></button>`).join('');
  const r = REQ.find(x => x.id === sel);
  $('detail').innerHTML = `<div class="kicker">Demande ${esc(r.id)}</div><h3>${esc(r.pseudo)}</h3>
  <div class="rows"><div><span>Réponse souhaitée par</span><span>${esc(r.canal)}</span></div><div><span>Disponibilités</span><span>${esc(r.quand)}</span></div><div><span>Reçue</span><span>${esc(r.recu)}</span></div></div>
  <p style="margin-top:14px"><b>Son message</b><br>${esc(r.msg)}</p>
  <label class="f" for="rep">Votre réponse</label><textarea id="rep" rows="4"></textarea>
  <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">${ANS.map((a,i)=>`<button type="button" data-a="${i}" style="font-size:14px">Modèle ${i+1}</button>`).join('')}</div>
  <div class="nav"><span id="repMsg" class="ok" role="status"></span><button type="button" class="main" id="send">Envoyer (démo)</button></div>`;
}
$('list').addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (b) { sel = b.dataset.r; renderInbox(); } });
$('detail').addEventListener('click', e => {
  if (e.target.dataset.a !== undefined) $('rep').value = ANS[+e.target.dataset.a] || '';
  if (e.target.id === 'send') { const r = REQ.find(x => x.id === sel); if (!$('rep').value.trim()) return; r.etat = 'Répondue'; r.neu = false; renderInbox(); $('repMsg').textContent = 'Réponse enregistrée (démo, rien n\'est envoyé).'; }
});
const days = ['Lun','Mar','Mer','Jeu','Ven'], hours = ['9 h','11 h','14 h','16 h','17 h 30'];
const open = new Set(['Jeu-17 h 30','Mar-14 h','Ven-11 h']);
function renderSlots(){
  $('slotGrid').innerHTML = days.map(d=>`<div class="h">${d}</div>`).join('')+hours.map(h=>days.map(d=>`<button type="button" aria-pressed="${open.has(d+'-'+h)}" class="${open.has(d+'-'+h)?'on':''}" data-s="${d}-${h}">${h}</button>`).join('')).join('');
  $('slotCount').textContent = open.size+' créneau'+(open.size>1?'x':'')+' ouvert'+(open.size>1?'s':'')+' cette semaine.';
}
$('slotGrid').addEventListener('click', e => { const k = e.target.dataset.s; if (!k) return; open.has(k) ? open.delete(k) : open.add(k); renderSlots(); });
const REV = {};
$('revList').innerHTML = STEP_NAMES.map((s,i)=>`<label class="f" for="rv${i}">${i?('Étape '+i+' · '):''}${esc(s)}</label><textarea id="rv${i}" data-v="${i}" rows="2" placeholder="Votre remarque"></textarea>`).join('')+`<label class="f" for="rvG">Remarques générales (côté médecin, fonctionnement, sécurité)</label><textarea id="rvG" data-v="g" rows="3"></textarea>`;
$('revList').addEventListener('input', e => { REV[e.target.dataset.v] = e.target.value; });
$('copyRev').addEventListener('click', async () => {
  const txt = ['Remarques sur la démo « I’m Still Mine »',...STEP_NAMES.map((s,i)=>REV[i]?`- ${s} : ${REV[i]}`:''),REV.g?`- Général : ${REV.g}`:''].filter(Boolean).join('\n');
  const m = $('copyMsg');
  try { await navigator.clipboard.writeText(txt); m.textContent = 'Copié. Collez-le dans un e-mail ou un SMS.'; } catch (_) { m.textContent = 'Copie impossible ici : sélectionnez le texte à la main.'; }
});
/* tabs (doctor demo and tools) with roles, aria-selected and arrow keys */
function tabs(list, attr, onPick){
  const btns = [...list.querySelectorAll('button[' + attr + ']')];
  list.setAttribute('role', 'tablist');
  const pick = (b, focus) => {
    btns.forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-selected', on); x.tabIndex = on ? 0 : -1; });
    if (focus) b.focus();
    onPick(b.getAttribute(attr));
  };
  btns.forEach(b => { b.setAttribute('role', 'tab'); b.type = 'button'; b.setAttribute('aria-selected', b.classList.contains('on')); b.tabIndex = b.classList.contains('on') ? 0 : -1; });
  list.addEventListener('click', e => { const b = e.target.closest('button[' + attr + ']'); if (b) pick(b); });
  list.addEventListener('keydown', e => {
    const i = btns.indexOf(document.activeElement); if (i < 0) return;
    const rtl = document.documentElement.dir === 'rtl';
    let j = null;
    if (e.key === 'ArrowRight') j = rtl ? i - 1 : i + 1; else if (e.key === 'ArrowLeft') j = rtl ? i + 1 : i - 1;
    else if (e.key === 'Home') j = 0; else if (e.key === 'End') j = btns.length - 1;
    if (j === null) return;
    e.preventDefault(); pick(btns[(j + btns.length) % btns.length], true);
  });
  return { pick: v => { const b = btns.find(x => x.getAttribute(attr) === v); if (b) pick(b); } };
}
window.imsmTabs = tabs;
tabs(document.querySelector('#v-medecin .tabs'), 'data-t', v => ['inbox','slots','review'].forEach(x => $('t-'+x).classList.toggle('hide', x !== v)));

/* ======================= soignants: sign-up ======================= */
$('joinF').addEventListener('submit', async e => {
  e.preventDefault();
  const v = id => $(id).value.trim(), o = $('joinOk'), b = e.target.querySelector('button[type=submit]');
  const rpps = v('jr').replace(/[\s.-]/g, '');
  if (!/^\d{11}$/.test(rpps)) {                            /* required by the server for every profession */
    o.textContent = txor('s.join.rpps', {fr:'Le numéro RPPS doit compter 11 chiffres.', en:'The RPPS number must have 11 digits.'});
    o.classList.remove('hide'); $('jr').setAttribute('aria-invalid', 'true'); $('jr').focus(); return;
  }
  $('jr').removeAttribute('aria-invalid');
  b.disabled = true;
  try {
    const r = await API().req('/doctors', {method:'POST', json:{name:v('jn'),profession:v('jp'),rpps,email:v('je'),city:v('jv'),hours:+v('jh')||1,note:v('jm')}});
    if (!r.ok) throw new Error(r.status);
    const j = await r.json().catch(() => ({}));
    o.innerHTML = (j && j.confirm === 'email')
      ? tor('s.join.confirm', {fr:'Merci. Vérifiez votre boîte e-mail et cliquez sur le lien de confirmation : votre candidature ne sera examinée qu\u2019après. La coordination vérifiera ensuite votre numéro RPPS.', en:'Thank you. Check your email and click the confirmation link: your application is only reviewed after that. The coordination team will then check your RPPS number.'})
      : t('s.join.sent', {n: v('jn')});                       /* t() escapes the name */
    b.disabled = false;
    e.target.reset();
  } catch (err) {
    b.disabled = false; const st = String(err.message);
    o.innerHTML = t((st==='400'||st==='422')?'s.join.bad':st==='429'?'s.join.limit':'s.join.err');
  }
  o.classList.remove('hide');
});

/* ======================= donate: verified associations, own donation pages, random order ======================= */
const ASSOS = [
 {n:'Fondation des Femmes',c:'FR',u:'https://www.helloasso.com/associations/fondation-des-femmes',k:'d.a.fdf'},
 {n:'Association e-Enfance / 3018',c:'FR',u:'https://e-enfance.org/en/work-with-us/make-a-donation/',k:'d.a.ee'},
 {n:'Mouvement du Nid',c:'FR',u:'https://www.helloasso.com/associations/mouvement-du-nid-france',k:'d.a.nid'},
 {n:'Revenge Porn Helpline (SWGfL)',c:'UK',u:'https://revengepornhelpline.org.uk/donate/',k:'d.a.rph'},
 {n:'HateAid',c:'DE',u:'https://hateaid.org/en/donate/',k:'d.a.ha'},
 {n:'Cyber Civil Rights Initiative',c:'US',u:'https://cybercivilrights.org/donate',k:'d.a.ccri'}];
function renderAssos(){
  const a = ASSOS.slice();
  for (let i = a.length-1; i > 0; i--) { const j = crypto.getRandomValues(new Uint32Array(1))[0]%(i+1); [a[i],a[j]] = [a[j],a[i]]; }
  $('assoList').innerHTML = a.map(x=>`<div class="asso"><div><b>${esc(x.n)}</b> <span class="tag">${esc(x.c)}</span><p>${t(x.k)}</p></div><a class="btn main" href="${esc(x.u)}" target="_blank" rel="noopener noreferrer">${t('d.btn')}</a></div>`).join('');
}

/* ======================= homepage: real numbers from the server ======================= */
const SVG = 'http://www.w3.org/2000/svg';
function svgEl(name, attrs){ const e = document.createElementNS(SVG, name); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; }
const num = v => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0; };
async function loadStats(){
  const none = $('statsNone'), box = document.querySelector('.hstats'), chart = $('statsChart');
  try {
    const r = await API().req('/stats'); if (!r.ok) throw 0;
    const s = await r.json(); if (!s || typeof s !== 'object') throw 0;
    const f = n => num(n).toLocaleString(document.documentElement.lang);
    $('kChecks').textContent = f(s.total_checks); $('kLikely').textContent = f(s.total_likely); $('kApts').textContent = f(s.appointments);
    const D = (Array.isArray(s.days) ? s.days : []).slice(-62).map(d => ({day: String(d && d.day || '').slice(0, 20), checks: num(d && d.checks), likely: num(d && d.likely)}));
    chart.textContent = '';
    if (D.length) {
      const max = Math.max(1, ...D.map(d => d.checks)), w = 300 / D.length;
      D.forEach((d, i) => {
        const h = Math.round(80*d.checks/max), hl = Math.round(80*Math.min(d.likely, d.checks)/max);
        const g = svgEl('g', {}), ti = svgEl('title', {}); ti.textContent = d.day + ' : ' + d.checks; g.appendChild(ti);
        g.appendChild(svgEl('rect', {x:(i*w+1).toFixed(1), y:88-h, width:Math.max(w-2, .5).toFixed(1), height:Math.max(h,1), rx:1.5, fill:h?'#f1c4c7':'#f3e3e4'}));
        if (hl) g.appendChild(svgEl('rect', {x:(i*w+1).toFixed(1), y:88-hl, width:Math.max(w-2, .5).toFixed(1), height:hl, rx:1.5, fill:'#d7262e'}));
        chart.appendChild(g);
      });
    }
    const zero = num(s.total_checks) === 0;
    if (zero) none.textContent = tx('h.stats.none');
    none.classList.toggle('hide', !zero); box.classList.toggle('empty', zero);
  } catch (_) {
    none.textContent = txor('h.stats.down', {fr:'Chiffres momentanément indisponibles.', en:'Figures temporarily unavailable.'});
    none.classList.remove('hide'); box.classList.add('empty');
  }
}

/* ======================= webmasters: reach, register a mirror, beacon =======================
   This page is for people who host a copy, not for the people the site is meant to help. The
   beacon is sent only from here and only when the browser does not ask not to be tracked
   (Do Not Track / Global Privacy Control). The passwordless dashboard (/wm/login, /wm/mirrors,
   /wm/stats) is not built yet — see the change log. */
function beaconAllowed(){
  const dnt = navigator.doNotTrack === '1' || window.doNotTrack === '1' || navigator.msDoNotTrack === '1';
  const gpc = navigator.globalPrivacyControl === true;
  return !dnt && !gpc;
}
let wmDone = false;
function initWebmaster(){
  loadReach();
  if (!wmDone) { wmDone = true; wireWmForm(); if (beaconAllowed()) sendBeacon(); }
}
async function loadReach(){
  const el = $('wReach'); if (!el) return;
  /* .big is white-space:nowrap for a short count ("1 234" / "<10"); a fallback sentence must wrap,
     so it is shown at a normal size to avoid horizontal overflow on a phone. */
  const num = s => { el.textContent = s; el.style.whiteSpace = ''; el.style.fontSize = ''; };
  const msg = m => { el.textContent = m; el.style.whiteSpace = 'normal'; el.style.fontSize = '1rem'; };
  const down = () => msg(txor('w.reachUnknown', {fr:'Chiffre momentanément indisponible.', en:'Figure temporarily unavailable.'}));
  try {
    const r = await API().req('/reach'); if (!r.ok) throw 0;
    const j = await r.json(); const v = j && (j.reach ?? j.count);
    if (typeof v === 'number' && Number.isFinite(v)) num(Math.max(0, Math.floor(v)).toLocaleString(document.documentElement.lang));
    else if (typeof v === 'string' && /^<?\s?\d{1,9}\+?$/.test(v.trim())) num(v.trim());   /* e.g. "<10" rendered literally */
    else down();
  } catch (_) { down(); }
}
function sendBeacon(){
  try { API().req('/beacon', {method:'POST', json:{origin: location.origin}}).catch(() => {}); } catch (_) {}
}
function wireWmForm(){
  const form = $('wmF'); if (!form) return;
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const o = $('wmOk'), b = form.querySelector('button[type=submit]');
    const origin = $('wmOrigin').value.trim(), email = $('wmEmail').value.trim(), note = $('wmNote').value.trim();
    if (!/^https:\/\/[^\s<>"']{3,}$/.test(origin)) { o.textContent = txor('w.regOriginBad', {fr:'L’origine doit commencer par https://', en:'The origin must start with https://'}); o.classList.remove('hide'); $('wmOrigin').focus(); return; }
    b.disabled = true;
    try {
      const r = await API().req('/mirrors/register', {method:'POST', json:{origin, email, note, lang:document.documentElement.lang}});
      if (!r.ok) throw new Error(String(r.status));
      o.textContent = txor('w.regOk', {fr:'Merci. Nous vérifions votre domaine et vous répondons par e-mail.', en:'Thank you. We will check your domain and reply by email.'});
      form.reset();
    } catch (err) {
      const st = String(err.message);
      o.textContent = txor(st === '422' ? 'w.regBad' : st === '429' ? 'w.regLimit' : 'w.regErr',
        {fr: st === '422' ? 'Vérifiez l’origine et l’e-mail.' : st === '429' ? 'Trop de demandes. Réessayez plus tard.' : 'L’envoi n’a pas fonctionné. Réessayez plus tard, ou écrivez-nous.',
         en: st === '422' ? 'Please check the origin and the email.' : st === '429' ? 'Too many requests. Please try again later.' : 'Sending did not work. Please try again later, or write to us.'});
    } finally { b.disabled = false; o.classList.remove('hide'); }
  });
}

/* ======================= header: quick exit, menu ======================= */
$('qexit').addEventListener('click', quickExit);
(() => {
  const b = $('menubtn'), n = $('sitenav');
  const close = focus => { n.classList.remove('open'); b.setAttribute('aria-expanded', 'false'); if (focus) b.focus(); };
  b.addEventListener('click', () => { const o = n.classList.toggle('open'); b.setAttribute('aria-expanded', o); });
  n.addEventListener('click', e => { if (e.target.closest('a')) close(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && n.classList.contains('open')) close(true); });
})();
$('homeFile').addEventListener('change', e => { const f = e.target.files[0]; if (!f) return; window.__homeFile = f; e.target.value = ''; go('#outils'); });
$('skipLink').addEventListener('click', e => {
  e.preventDefault();
  const v = $('v-' + curView); if (v) focusFirst(v);
});
$('copySnip').addEventListener('click', async () => {
  const m = $('snipMsg');
  try { await navigator.clipboard.writeText(document.querySelector('#snip code').textContent); m.textContent = tx('s.copied'); } catch (_) { m.textContent = tx('s.copyFail'); }
});

/* ======================= routing ======================= */
const VIEWS = ['accueil','parcours','photos','outils','apropos','plateformes','soignants','medecin','confidentialite','dons','webmaster'];
let curView = 'accueil';
const viewOf = () => { const v = location.hash.slice(1).split('?')[0]; return VIEWS.includes(v) ? v : 'accueil'; };
function showView(v){ VIEWS.forEach(x => $('v-'+x).classList.toggle('on', x === v)); }
function titleFor(v){
  const base = brandNeeded ? rebrand(tx('s.title')) : tx('s.title');
  if (v === 'accueil') { document.title = base; return; }
  const h = $('v-'+v).querySelector('h1');
  const name = (h && h.textContent.trim()) || ((document.querySelector(`nav.site a[data-n="${v}"]`) || {}).textContent || '').trim();
  document.title = name ? name + ' · ' + base : base;
}
function loadOutils(){
  if (window.initOutils) { window.initOutils(); return; }
  if (document.getElementById('outilsJs')) return;
  const sc = document.createElement('script'); sc.id = 'outilsJs'; sc.src = 'outils.js';
  sc.addEventListener('load', () => window.initOutils()); document.body.appendChild(sc);
}
/* "#parcours?rdv" opens the walkthrough directly at its last step, the anonymous appointment request
   ("Parler à un psy" in the menu, "J'ai besoin de parler" on the homepage). */
const RDV = STEPS.length - 1;
const wantsRdv = () => /[?&]rdv\b/.test(location.hash);
let navKey = 'accueil', viaRdv = false;
function route(focus){
  const v = viewOf(), changed = v !== curView; curView = v;
  navKey = v === 'parcours' && wantsRdv() ? 'psy' : v;
  if (v === 'parcours' && window.__booted) {
    /* a plain "#parcours" after a jump to the appointment step starts the walkthrough from the beginning */
    if (navKey === 'psy') { viaRdv = true; if (S.step !== RDV) { S.step = RDV; renderF(); } }
    else if (viaRdv) { viaRdv = false; if (!S.sent && S.step !== 0) { S.step = 0; renderF(); } }
  }
  showView(v);
  document.querySelectorAll('nav.site a').forEach(a => {
    const on = a.dataset.n === navKey; a.classList.toggle('on', on);
    if (on) { a.setAttribute('aria-current', 'page'); const n = a.parentNode; n.scrollLeft = a.offsetLeft-n.clientWidth/2+a.offsetWidth/2; } else a.removeAttribute('aria-current');
  });
  if (v === 'medecin') renderInbox();
  if (v === 'accueil') loadStats();
  if (v === 'dons') renderAssos();
  if (v === 'webmaster') initWebmaster();
  if (v === 'outils') loadOutils();
  titleFor(v);
  scrollTo(0, 0);
  if (v === 'apropos' && location.hash.includes('?chiffres')) { const el = $('chiffres'); if (el) { el.scrollIntoView(); if (focus) { el.tabIndex = -1; el.focus({preventScroll:true}); } return; } }
  if (focus && (changed || focus === true)) focusFirst($('v-'+v));
}

/* ======================= figures panel =======================
   Each number has its source and limits in #apropos ("chiffres"). Nothing here is estimated by us
   except the monthly average, which is a division of two published numbers. */
const FIGS = [
 {k:'regret',t:1,unk:1,of:100,n:0,u:'#apropos?chiffres'},
 {k:'work',of:100,n:82,u:'https://www.beyond-the-gaze.com/wp-content/uploads/2018/01/BtGbriefingsummaryoverview.pdf'},
 {k:'harass',of:100,n:81,u:'https://www.beyond-the-gaze.com/wp-content/uploads/2018/01/BtGbriefingsummaryoverview.pdf'},
 {k:'active',about:1,of:100,n:50,u:'https://find-and-update.company-information.service.gov.uk/company/10354575/filing-history'},
 {k:'million',about:1,of:1000,n:1,at:487,u:'https://find-and-update.company-information.service.gov.uk/company/10354575/filing-history'},
 {k:'share',of:100,n:23,u:'https://doi.org/10.1071/SH15240'},
 {k:'removal',of:100,n:90,u:'https://swgfl.org.uk/assets/documents/revenge-porn-helpline-2025.pdf'}];
const FIG = {i:0};
function figDots(f){
  const big = f.of === 1000, cols = big ? 50 : 20, rows = f.of/cols, px = 320/cols, r = big ? 2.2 : 5.4; let o = '';
  for (let i = 0; i < f.of; i++) { const on = f.at !== undefined ? i === f.at : i < f.n;
    o += `<circle cx="${((i%cols)*px+px/2).toFixed(1)}" cy="${(((i/cols)|0)*px+px/2).toFixed(1)}" r="${r}"${on?' class="on"':''}/>`; }
  return `<svg class="figdots${f.unk?' unk':''}" viewBox="0 0 320 ${(rows*px).toFixed(0)}" aria-hidden="true">${o}</svg>`;
}
function figsRender(){
  const st = $('figStack'); if (!st || !window.t) return;
  st.innerHTML = FIGS.map(f=>`<article class="fig"><p class="figq">${t('f.'+f.k+'.q')}</p><p class="figbig${f.t?' t':''}">${f.about?'<small>'+t('f.about')+'</small>':''}${t('f.'+f.k+'.big')}</p>${figDots(f)}<p class="figtxt">${t('f.'+f.k+'.txt')}</p><p class="figsrc">${t('f.src')} <a href="${esc(f.u)}"${f.u[0]==='#'?'':' target="_blank" rel="noopener noreferrer"'}>${t('f.'+f.k+'.src')}</a></p></article>`).join('');
  $('figTicks').innerHTML = FIGS.map(() => '<i></i>').join('');
  $('figRange').max = FIGS.length;
  $('figPrev').setAttribute('aria-label', tx('f.prev')); $('figNext').setAttribute('aria-label', tx('f.next'));
  figsShow(FIG.i, true);
}
function figsShow(i, quiet){
  i = Math.max(0, Math.min(FIGS.length-1, i)); FIG.i = i; const f = FIGS[i], txt = k => tx('f.'+f.k+'.'+k);
  document.querySelectorAll('#figStack .fig').forEach((el,j) => { el.classList.toggle('on', j===i); el.setAttribute('aria-hidden', j===i?'false':'true'); });
  const r = $('figRange'); r.value = i+1; r.setAttribute('aria-valuetext', tx('f.pos', {a:i+1,b:FIGS.length})+'. '+txt('q'));
  $('figPos').textContent = (i+1)+' / '+FIGS.length;
  $('figPrev').disabled = i === 0; $('figNext').disabled = i === FIGS.length-1;
  if (!quiet) $('figLive').textContent = txt('q')+' '+(f.about?tx('f.about')+' ':'')+txt('big')+' '+txt('txt');
}
(() => {
  const r = $('figRange'), st = $('figStack'); if (!r) return;
  r.addEventListener('input', () => figsShow(r.value-1));
  $('figPrev').addEventListener('click', () => figsShow(FIG.i-1));
  $('figNext').addEventListener('click', () => figsShow(FIG.i+1));
  let x0 = null, y0 = 0;
  st.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, {passive:true});
  st.addEventListener('touchend', e => { if (x0 === null) return; const dx = e.changedTouches[0].clientX-x0, dy = e.changedTouches[0].clientY-y0; x0 = null;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy)*1.5) { const rtl = document.documentElement.dir === 'rtl'; figsShow(FIG.i+((dx<0)!==rtl?1:-1)); } }, {passive:true});
  document.addEventListener('langchange', figsRender); figsRender();
})();
(() => {
  const d = document.querySelector('.rdemo'); if (!d) return;
  if (!('IntersectionObserver' in window)) { d.classList.add('on'); return; }
  const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { d.classList.add('on'); io.disconnect(); } }, {threshold:.4}); io.observe(d);
})();

addEventListener('hashchange', () => route(true));
renderSlots();
curView = viewOf(); showView(curView);              /* show the right view at once: no layout jump while translations load */
brandStatic();
(window.i18nReady || Promise.resolve()).then(() => { window.__booted = true; if (viewOf() === 'parcours' && wantsRdv()) { S.step = RDV; viaRdv = true; } renderF(); route(false); brandStatic(); });
})();
