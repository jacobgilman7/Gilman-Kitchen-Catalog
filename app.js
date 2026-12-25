// Gilman Kitchen Catalog: family recipes to cook, check off and keep. Every dish cooked earns a gold spoon.
// Same free setup as the Gilman Land Report (GitHub Pages + Supabase), with its own design.
'use strict';
const C = window.KR_CONFIG || {};
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ls = {
  get(k, d) { try { const v = localStorage.getItem('kr.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('kr.' + k, JSON.stringify(v)); } catch (e) {} }
};
const PREVIEW = !(C.supabaseUrl && C.supabaseAnonKey);
const CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const MILESTONES = [
  {n: 1, name: 'First spoon', note: 'The first dish cooked'},
  {n: 3, name: 'Warming up', note: '3 gold spoons'},
  {n: 5, name: 'Five spoons', note: '5 gold spoons'},
  {n: 10, name: 'Ten spoons', note: '10 gold spoons'},
  {half: true, name: 'Halfway home', note: 'Half of Handed Down cooked'},
  {all: true, name: 'Handed Down', note: 'Every Handed Down recipe cooked'}
];

let sb = null, me = null, myName = '', recipes = [], cooks = [], urls = {}, urlsAt = 0, started = false, filter = 'all', cameFrom = '';
let wakeLock = null, cookState = null, loadFailed = false;

function toast(msg, ms) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('on'), ms || 2600); }
function uid() { return (crypto.randomUUID && crypto.randomUUID()) || ('id' + Date.now() + Math.random().toString(16).slice(2)); }
function todayISO() { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); }
function niceDate(iso) { if (!iso) return ''; const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString(undefined, {month: 'long', day: 'numeric', year: 'numeric'}); }
function lines(t) { return String(t || '').split('\n').map(s => s.trim()).filter(Boolean); }
function hearts(n) { n = n || 0; return '♥'.repeat(n) + '<span style="color:var(--edge)">' + '♥'.repeat(5 - n) + '</span>'; }
const DENIED = 'The database is blocking the app. Jacob needs to run the setup step in Supabase.';
function denied(e) { return e && (e.code === '42501' || /permission denied|row-level security/i.test(e.message || '')); }
function errMsg(e) { return denied(e) ? DENIED : 'That did not save. Check the signal and try again.'; }

/* ---------- Data: Supabase, or preview mode saved on this phone ---------- */
// Jacob's childhood favorites (Dec 20). Ingredients, steps and stories are Mom's to add.
const SEED = [
  {title: "Chex mix", category: "Snack"},
  {title: "Chicken noodle soup", category: "Dinner"},
  {title: "Chocolate chip cookies", category: "Dessert"},
  {title: "Peanut brittle", category: "Dessert"},
  {title: "Scotcheroos", category: "Dessert"},
  {title: "Butterscotch Rice Krispies", category: "Dessert"},
  {title: "Stovetop popcorn", category: "Snack"},
  {title: "Cheesy potatoes", category: "Side"},
  {title: "Ham balls", category: "Dinner"},
  {title: "Ham salad", category: "Snack"},
  {title: "Oyster soup", category: "Dinner"},
  {title: "Chili", category: "Dinner"},
  {title: "Ham and cheese poppy seed sliders", category: "Snack"},
  {title: "Chocolate pudding", category: "Dessert"},
  {title: "Oh Henry bars", category: "Dessert"},
  {title: "Spicy scalloped potatoes", category: "Side"},
  {title: "Mexican wontons", category: "Snack"},
  {title: "Bacon-wrapped water chestnuts", category: "Snack"},
  {title: "Cheese ball", category: "Snack"},
  {title: "Homemade pizza", category: "Dinner"},
  {title: "Popovers", category: "Side"},
  {title: "Breakfast quiche", category: "Breakfast"},
  {title: "Breakfast hash brown muffins", category: "Breakfast"},
  {title: "Applesauce", category: "Side"},
  {title: "Stromboli", category: "Dinner"},
  {title: "Taco dip", category: "Snack"}
];
const SEED_VERSION = 3;
const SECTIONS = {handed: {key: 'handed_down', name: 'Handed Down', blurb: 'The recipes Mom made for us growing up.'},
  new: {key: 'new', name: 'New Favorites', blurb: 'Recipes we came up with, found or want to try.'}};
const SPOON = '<svg class="spoon" viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="15.6" cy="8.4" rx="4.3" ry="5.6" transform="rotate(45 15.6 8.4)"/><path d="M12.4 11.6 4.6 19.4a1.5 1.5 0 0 0 2.1 2.1l7.8-7.8z"/></svg>';

const store = {
  async load() {
    if (PREVIEW) {
      let r = ls.get('p.recipes', null);
      if (!r || ls.get('p.seed', 1) !== SEED_VERSION) {
        r = SEED.map((x, i) => Object.assign({id: uid(), sort: i, created_at: new Date().toISOString(), archived: false, card_photo_path: null, story: null, ingredients: null, steps: null, section: 'handed_down'}, x));
        ls.set('p.recipes', r); ls.set('p.cooks', []); ls.set('p.seed', SEED_VERSION);
      }
      recipes = r.filter(x => !x.archived); cooks = ls.get('p.cooks', []);
      return;
    }
    const [a, b] = await Promise.all([
      sb.from('recipes').select('*').eq('archived', false).order('sort').order('created_at'),
      sb.from('cooks').select('*').order('cooked_on', {ascending: false}).order('created_at', {ascending: false})
    ]);
    if (a.error) throw a.error; if (b.error) throw b.error;
    recipes = a.data || []; cooks = b.data || [];
  },
  async saveRecipe(row) {
    if (PREVIEW) {
      const all = ls.get('p.recipes', []); const i = all.findIndex(x => x.id === row.id);
      if (i >= 0) all[i] = Object.assign(all[i], row); else all.push(Object.assign({id: uid(), created_at: new Date().toISOString(), archived: false, sort: all.length}, row));
      ls.set('p.recipes', all); return;
    }
    const r = row.id ? await sb.from('recipes').update(row).eq('id', row.id) : await sb.from('recipes').insert(Object.assign({sort: recipes.length}, row));
    if (r.error) throw r.error;
  },
  async removeRecipe(id) {
    if (PREVIEW) { ls.set('p.recipes', ls.get('p.recipes', []).filter(x => x.id !== id)); ls.set('p.cooks', ls.get('p.cooks', []).filter(x => x.recipe_id !== id)); return; }
    const r = await sb.from('recipes').update({archived: true}).eq('id', id); if (r.error) throw r.error;
  },
  async addCook(row) {
    if (PREVIEW) { const all = ls.get('p.cooks', []); all.unshift(Object.assign({id: uid(), created_at: new Date().toISOString()}, row)); ls.set('p.cooks', all); return; }
    const r = await sb.from('cooks').insert(row); if (r.error) throw r.error;
  },
  async removeCook(c) {
    if (PREVIEW) { ls.set('p.cooks', ls.get('p.cooks', []).filter(x => x.id !== c.id)); return; }
    const r = await sb.from('cooks').delete().eq('id', c.id); if (r.error) throw r.error;
    if (c.photo_path) await sb.storage.from('photos').remove([c.photo_path]);
  },
  // Photos: shrunk on the phone first so uploads are quick and storage stays small.
  async putPhoto(blob, folder) {
    if (!blob) return null;
    if (PREVIEW) { const key = 'preview:' + uid(); urls[key] = await blobToDataUrl(blob); const p = ls.get('p.photos', {}); p[key] = urls[key]; try { ls.set('p.photos', p); } catch (e) {} return key; }
    const path = folder + '/' + uid() + '.jpg';
    const up = await sb.storage.from('photos').upload(path, blob, {contentType: 'image/jpeg'});
    if (up.error) throw up.error; return path;
  },
  async signUrls(paths) {
    if (!PREVIEW && Date.now() - urlsAt > 50 * 60 * 1000) { urls = {}; urlsAt = Date.now(); }
    const need = paths.filter(p => p && !urls[p]); if (!need.length) return;
    if (PREVIEW) { const p = ls.get('p.photos', {}); need.forEach(k => { if (p[k]) urls[k] = p[k]; }); return; }
    const r = await sb.storage.from('photos').createSignedUrls(need, 3600);
    (r.data || []).forEach(x => { if (x.signedUrl) urls[x.path] = x.signedUrl; });
  },
  async getName(email) {
    if (PREVIEW) return ls.get('p.name', '');
    const r = await sb.from('people').select('name').eq('email', email).maybeSingle();
    return (r.data && r.data.name) || '';
  },
  async setName(email, name) {
    if (PREVIEW) { ls.set('p.name', name); return; }
    const r = await sb.from('people').upsert({email, name}); if (r.error) throw r.error;
  }
};

function blobToDataUrl(b) { return new Promise(res => { const f = new FileReader(); f.onload = () => res(f.result); f.readAsDataURL(b); }); }
async function shrink(file, max) {
  max = max || (PREVIEW ? 900 : 1600);
  try {
    const bmp = await createImageBitmap(file, {imageOrientation: 'from-image'});
    const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const cv = document.createElement('canvas'); cv.width = Math.round(bmp.width * s); cv.height = Math.round(bmp.height * s);
    cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
    return await new Promise(res => cv.toBlob(res, 'image/jpeg', 0.82));
  } catch (e) { return file; }
}

/* ---------- Derived state ---------- */
function cooksFor(id) { return cooks.filter(c => c.recipe_id === id); }
function isCooked(id) { return cooks.some(c => c.recipe_id === id); }
function secOf(r) { return r.section === 'new' ? 'new' : 'handed'; }
function inSec(k) { return recipes.filter(r => secOf(r) === k); }
function cookedCount(list) { return (list || recipes).filter(r => isCooked(r.id)).length; }
function nextUp() { return inSec('handed').find(r => !isCooked(r.id)) || inSec('new').find(r => !isCooked(r.id)); }
function spoonState() { return {n: cookedCount(), h: cookedCount(inSec('handed')), total: inSec('handed').length}; }
function earnedNow(m, st) { return m.half || m.all ? earned(m, st.h, st.total) : earned(m, st.n, st.total); }
function earned(m, n, total) { if (m.all) return total > 0 && n >= total; if (m.half) return total > 1 && n >= Math.ceil(total / 2); return n >= m.n; }

/* ---------- Views ---------- */
const TITLES = {handed: 'Handed Down', new: 'New Favorites', spoons: 'Gold Spoons', journal: 'Journal', edit: '', r: '', cook: 'Cook mode', done: ''};
const LISTS = ['handed', 'new', 'spoons', 'journal'];
const BACKS = {'#home': 'Home', '#handed': 'Handed Down', '#new': 'New Favorites', '#spoons': 'Gold Spoons', '#journal': 'Journal'};
function route() {
  if (!started) return;
  const h = (location.hash || '#home').slice(1); let [v, id] = h.split('/');
  if (v === 'recipes') v = 'handed'; if (v === 'stamps') v = 'spoons';
  const view = ['home', 'handed', 'new', 'spoons', 'journal', 'edit', 'add', 'r', 'cook', 'done'].includes(v) ? v : 'home';
  if (view !== 'cook') releaseWake();
  document.querySelectorAll('#app .view').forEach(s => s.hidden = true);
  const sec = $('v-' + ({r: 'recipe', handed: 'recipes', new: 'recipes', add: 'edit'}[view] || view)); sec.hidden = false;
  $('backBtn').hidden = view === 'home';
  closeMenu(false); markMenu(view);
  if (view === 'r' && LISTS.includes(cameFrom)) route.back = '#' + cameFrom; else if (view === 'r' && cameFrom === 'home') route.back = '#home';
  if (view === 'add') route.back = LISTS.includes(cameFrom) ? '#' + cameFrom : '#home';
  const back = (view === 'cook' || view === 'done' || view === 'edit') && id ? '#r/' + id : view === 'r' ? (route.back || '#home') : view === 'add' ? route.back : '#home';
  cameFrom = view;
  $('backBtn').dataset.to = back; $('backLabel').textContent = BACKS[back] || 'Recipe';
  $('topTitle').textContent = TITLES[view] || '';
  scrollTo(0, 0);
  ({home: showHome, handed: () => showList('handed'), new: () => showList('new'), spoons: showSpoons, journal: showJournal, edit: () => showEdit(id), add: () => showEdit(null, id), r: () => showRecipe(id), cook: () => showCook(id), done: () => showDone(id)})[view]();
}

function greet() {
  const h = new Date().getHours(); const hi = h < 4 ? 'Hello' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  $('hello').textContent = myName ? hi + ', ' + myName : hi;
  $('today').textContent = new Date().toLocaleDateString(undefined, {weekday: 'long', month: 'long', day: 'numeric'});
}

function showHome() {
  greet();
  const hd = inSec('handed'), total = hd.length, n = cookedCount(hd), spoons = cookedCount();
  $('ringNum').textContent = n; $('ringOf').textContent = 'of ' + total + ' Handed Down recipes cooked';
  $('spoonCount').innerHTML = SPOON + `<span>${spoons} gold spoon${spoons === 1 ? '' : 's'}</span>`;
  const fg = $('ringFg'), full = 2 * Math.PI * 52;
  fg.style.strokeDashoffset = full; requestAnimationFrame(() => requestAnimationFrame(() => { fg.style.strokeDashoffset = total ? full * (1 - n / total) : full; }));
  const nx = nextUp();
  $('nextCard').innerHTML = loadFailed && !recipes.length ? `<div class="next"><small>No signal</small><b>The recipes will show when you have a signal</b><span>Open the app again in a bit.</span></div>`
    : nx
    ? `<a class="next" href="#r/${nx.id}"><small>Up next</small><b>${esc(nx.title)}</b><span>Tap to see the recipe</span></a>`
    : recipes.length ? `<div class="next"><small>All done</small><b>Every recipe is cooked</b><span>Add another, or cook a favorite again.</span></div>`
            : `<a class="next" href="#add/handed"><small>Start here</small><b>Add the first recipe</b><span>Tap to add it</span></a>`;
  $('footNote').textContent = PREVIEW ? 'Preview mode: saved on this phone only.' : '';
  if (!myName && !loadFailed) askName();
}

function askName() {
  if ($('nameAsk')) return;
  const d = document.createElement('form'); d.id = 'nameAsk'; d.className = 'next stack'; d.style.marginTop = '14px';
  d.innerHTML = '<small>One quick thing</small><label class="field"><span>What should the app call you?</span><input id="nameIn" maxlength="30" autocomplete="given-name" required></label><button class="btn" type="submit">Save</button>';
  $('nextCard').after(d);
  d.addEventListener('submit', async e => {
    e.preventDefault(); const v = $('nameIn').value.trim(); if (!v) return;
    try { await store.setName(me, v); myName = v; d.remove(); greet(); toast('Nice to meet you, ' + v); } catch (er) { toast(errMsg(er)); }
  });
}

let listSec = 'handed';
function showList(k) {
  if (k) { if (k !== listSec) filter = 'all'; listSec = k; }
  const S = SECTIONS[listSec], mine = inSec(listSec), total = mine.length, n = cookedCount(mine);
  $('listH').textContent = S.name; $('listBlurb').textContent = S.blurb; $('listAdd').href = '#add/' + listSec;
  $('listSum').textContent = total ? `${n} of ${total} cooked. ${total - n ? (total - n) + ' to go.' : 'All done!'}` : (listSec === 'new' ? 'Nothing here yet. Tap Add a recipe to start.' : 'No recipes yet.');
  document.querySelectorAll('.seg button').forEach(b => b.classList.toggle('on', b.dataset.f === filter));
  const rows = mine.filter(r => filter === 'all' || (filter === 'done') === isCooked(r.id));
  $('list').innerHTML = rows.length ? rows.map(r => {
    const cs = cooksFor(r.id), done = cs.length > 0;
    const sub = done ? `Cooked ${niceDate(cs[0].cooked_on)}${cs.length > 1 ? ' · ' + cs.length + ' times' : ''}` : esc(r.category || 'To cook');
    return `<li class="${done ? 'done' : ''}"><a href="#r/${r.id}"><span class="check">${done ? SPOON : ''}</span><span class="li-main"><b>${esc(r.title)}</b><span>${sub}</span></span><span class="chev">›</span></a></li>`;
  }).join('') : `<li class="empty">${filter === 'done' ? 'Nothing cooked yet. The first gold spoon is waiting.' : filter === 'todo' ? 'Everything here is cooked!' : listSec === 'new' ? 'Add a recipe you came up with, found online or want to try.' : 'No recipes yet.'}</li>`;
}

async function showRecipe(id) {
  const r = recipes.find(x => x.id === id); const body = $('rcBody');
  if (!r) { body.innerHTML = '<p class="muted">That recipe is not here anymore.</p>'; return; }
  $('topTitle').textContent = r.title;
  const cs = cooksFor(id); await store.signUrls([r.card_photo_path].concat(cs.map(c => c.photo_path)));
  const got = ls.get('got.' + id, []);
  const ing = lines(r.ingredients), st = lines(r.steps);
  body.innerHTML = `
    <p class="eyebrow rc-cat">${SECTIONS[secOf(r)].name}${r.category ? ' · ' + esc(r.category) : ''}</p>
    <h1 class="serif rc-h">${esc(r.title)}</h1>
    <div class="badge-row">${cs.length ? `<span class="pill gold">${SPOON} Gold spoon · cooked ${cs.length > 1 ? cs.length + ' times' : niceDate(cs[0].cooked_on)}</span>` : '<span class="pill todo">Still to cook for a gold spoon</span>'}</div>
    ${r.story ? `<div class="story">${esc(r.story)}</div>` : ''}
    <div class="actions">
      ${st.length ? `<a class="btn big" href="#cook/${id}">Start cooking</a>` : ''}
      <a class="btn big soft" href="#done/${id}">We cooked it!</a>
    </div>
    ${ing.length ? `<h2 class="sec-h">Ingredients</h2><p class="muted small" style="margin:-4px 0 8px">Tap each one as you set it out.</p>
      <ul class="ing" id="ingList">${ing.map((x, i) => `<li data-i="${i}" class="${got.includes(i) ? 'got' : ''}"><span class="box">${CHECK}</span><span>${esc(x)}</span></li>`).join('')}</ul>` : ''}
    ${!ing.length && !st.length ? `<div class="empty" style="margin-top:18px">${secOf(r) === 'handed' ? 'Mom\'s recipe isn\'t written down here yet. Add the ingredients and steps, or a photo of her recipe card.' : 'This recipe isn\'t written down yet. Add the ingredients and steps, or a photo of the recipe.'}<a class="btn ghost" href="#edit/${id}">${secOf(r) === 'handed' ? 'Add Mom\'s recipe' : 'Add the recipe'}</a></div>` : ''}
    ${st.length ? `<h2 class="sec-h">Steps</h2><ol class="steps">${st.map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}
    ${r.card_photo_path && urls[r.card_photo_path] ? `<h2 class="sec-h">The original card</h2><div class="card-photo"><img alt="Original recipe card" src="${esc(urls[r.card_photo_path])}"></div>` : ''}
    <h2 class="sec-h">Times we made it</h2>
    ${cs.length ? `<ul class="cooklog">${cs.map(c => cookCard(c, false)).join('')}</ul>` : '<p class="empty">Not yet. Tap "We cooked it!" after you make it.</p>'}
    <button class="linkish" type="button" onclick="location.hash='#edit/${id}'">${ing.length || st.length ? 'Change this recipe' : secOf(r) === 'handed' ? 'Add Mom\'s recipe' : 'Add the recipe'}</button>`;
  const il = $('ingList');
  if (il) il.addEventListener('click', e => {
    const li = e.target.closest('li'); if (!li) return; const i = +li.dataset.i; let g = ls.get('got.' + id, []);
    g = g.includes(i) ? g.filter(x => x !== i) : g.concat(i); ls.set('got.' + id, g); li.classList.toggle('got');
  });
  body.querySelectorAll('[data-rm]').forEach(b => b.addEventListener('click', async () => {
    if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'Tap again to remove'; setTimeout(() => { b.classList.remove('sure'); b.textContent = 'Remove'; }, 4000); return; }
    const c = cooks.find(x => x.id === b.dataset.rm); if (!c) return;
    try { await store.removeCook(c); await reload(); toast('Removed'); showRecipe(id); } catch (er) { toast(errMsg(er)); }
  }));
}

function cookCard(c, withTitle) {
  const r = recipes.find(x => x.id === c.recipe_id);
  const img = c.photo_path && urls[c.photo_path] ? `<img alt="Photo of the dish" src="${esc(urls[c.photo_path])}">` : '';
  return `<li>${withTitle && r ? `<a href="#r/${r.id}">` : ''}${img}${withTitle && r ? `<b>${esc(r.title)}</b>` : ''}${withTitle && r ? '</a>' : ''}
    <div class="meta">${niceDate(c.cooked_on)} · ${esc(c.with_whom || '')} ${c.rating ? '· <span class="hearts-show">' + hearts(c.rating) + '</span>' : ''}</div>
    ${c.tip ? `<p class="tip">“${esc(c.tip)}”</p>` : ''}${c.next_time ? `<p class="nexttime">Next time: ${esc(c.next_time)}</p>` : ''}
    ${withTitle ? '' : `<button class="linkish" type="button" data-rm="${c.id}">Remove</button>`}</li>`;
}

/* Cook mode: one step at a time, big text, screen kept awake where the phone allows it. */
async function showCook(id) {
  const r = recipes.find(x => x.id === id); if (!r) { location.hash = '#home'; return; }
  const st = lines(r.steps), ing = lines(r.ingredients);
  const pages = (ing.length ? [{ing: true}] : []).concat(st.map((t, i) => ({t, n: i + 1})));
  if (!pages.length) { location.replace('#r/' + id); return; }
  if (!cookState || cookState.id !== id || cookState.i >= pages.length) cookState = {id, i: 0};
  cookState.pages = pages; $('ckTitle').textContent = r.title; $('topTitle').textContent = 'Cook mode';
  drawCook(); requestWake();
}
function drawCook() {
  const {pages, i, id} = cookState, p = pages[i], r = recipes.find(x => x.id === id);
  $('ckWhere').textContent = p.ing ? 'Get ready' : `Step ${p.n} of ${pages.length - (pages[0].ing ? 1 : 0)}`;
  if (p.ing) {
    const got = ls.get('got.' + id, []);
    $('ckStage').innerHTML = `<div class="step-big" style="display:block;font-size:22px"><span class="step-num">Set these out</span><ul class="ing" id="ckIng">${lines(r.ingredients).map((x, k) => `<li data-i="${k}" class="${got.includes(k) ? 'got' : ''}"><span class="box">${CHECK}</span><span>${esc(x)}</span></li>`).join('')}</ul></div>`;
    $('ckIng').addEventListener('click', e => { const li = e.target.closest('li'); if (!li) return; const k = +li.dataset.i; let g = ls.get('got.' + id, []); g = g.includes(k) ? g.filter(x => x !== k) : g.concat(k); ls.set('got.' + id, g); li.classList.toggle('got'); });
  } else {
    $('ckStage').innerHTML = `<div class="step-big"><div><span class="step-num">Step ${p.n}</span>${esc(p.t)}</div></div>`;
  }
  $('ckStage').insertAdjacentHTML('beforeend', `<div class="dots">${pages.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div>`);
  $('ckPrev').disabled = i === 0;
  $('ckNext').textContent = i === pages.length - 1 ? 'We cooked it!' : 'Next ›';
}
async function requestWake() {
  try { if ('wakeLock' in navigator) { wakeLock = await navigator.wakeLock.request('screen'); $('ckAwake').textContent = 'The screen should stay on while you cook.'; return; } } catch (e) {}
  $('ckAwake').textContent = '';
}
function releaseWake() { if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; } }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !$('v-cook').hidden) requestWake(); });

let donePhoto = null, rating = 0;
function showDone(id) {
  const r = recipes.find(x => x.id === id); if (!r) { location.hash = '#home'; return; }
  $('dnFor').textContent = r.title; $('topTitle').textContent = r.title;
  $('dnForm').reset(); $('dnForm').dataset.id = id; $('dnDate').value = todayISO(); $('dnDate').max = todayISO();
  donePhoto = null; $('dnPrev').hidden = true; $('dnPrev').innerHTML = ''; $('dnPhotoText').textContent = 'Add a photo';
  rating = 0; drawHearts();
  $('dnGo').textContent = isCooked(id) ? 'Save it' : 'Earn the gold spoon';
}
function drawHearts() {
  $('dnHearts').innerHTML = [1, 2, 3, 4, 5].map(n => `<button type="button" role="radio" aria-checked="${n === rating}" aria-label="${n} of 5" class="${n <= rating ? 'on' : ''}" data-n="${n}">♥</button>`).join('');
}

function showSpoons() {
  const st = spoonState();
  $('stSum').textContent = recipes.length ? `${st.n} gold spoon${st.n === 1 ? '' : 's'} earned, one for every dish cooked.` : 'Add recipes to start earning gold spoons.';
  $('badges').innerHTML = MILESTONES.map(m => {
    const ok = earnedNow(m, st), label = m.all ? '★' : m.half ? '½' : m.n;
    return `<div class="badge ${ok ? '' : 'locked'}"><div class="medal">${label}</div><b>${m.name}</b><span>${m.note}</span></div>`;
  }).join('');
  const grid = k => inSec(k).map(r => `<a class="spoontile ${isCooked(r.id) ? 'got' : ''}" href="#r/${r.id}">${SPOON}<span>${esc(r.title)}</span></a>`).join('');
  $('stampGrid').innerHTML = ['handed', 'new'].filter(k => inSec(k).length).map(k => `<h3 class="grid-h">${SECTIONS[k].name}</h3><div class="spoongrid">${grid(k)}</div>`).join('') || '<p class="muted">No recipes yet.</p>';
}

async function showJournal() {
  const live = cooks.filter(c => recipes.some(r => r.id === c.recipe_id));
  await store.signUrls(live.map(c => c.photo_path));
  $('journal').innerHTML = live.length ? live.map(c => cookCard(c, true)).join('') : '<li class="empty">Nothing cooked yet. Each dish you cook shows up here with its photo and tip.</li>';
}

let editPhoto = null;
async function showEdit(id, secKey) {
  const r = id ? recipes.find(x => x.id === id) : null;
  $('edForm').reset(); editPhoto = null;
  $('edSec').value = r ? SECTIONS[secOf(r)].key : SECTIONS[secKey === 'new' ? 'new' : 'handed'].key; $('edPrev').hidden = true; $('edPrev').innerHTML = ''; $('edPhotoText').textContent = 'Add the card photo';
  $('edH').textContent = r ? 'Change recipe' : 'Add a recipe'; $('topTitle').textContent = '';
  $('edId').value = r ? r.id : ''; $('edDel').hidden = !r; $('edDel').classList.remove('sure'); $('edDel').textContent = 'Remove this recipe';
  if (r) {
    $('edTitle').value = r.title || ''; $('edCat').value = r.category || 'Dinner'; $('edStory').value = r.story || '';
    $('edIng').value = r.ingredients || ''; $('edSteps').value = r.steps || '';
    if (r.card_photo_path) { await store.signUrls([r.card_photo_path]); if (urls[r.card_photo_path]) { $('edPrev').innerHTML = `<img alt="" src="${esc(urls[r.card_photo_path])}">`; $('edPrev').hidden = false; $('edPhotoText').textContent = 'Choose a different photo'; } }
  }
}

async function reload() { await store.load(); loadFailed = false; }

function celebrate() {
  const box = $('confetti'), colors = ['#c2452d', '#c99a3b', '#7f9a7a', '#7a4e2d', '#e9c46f'];
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  box.innerHTML = Array.from({length: 60}, () => `<i style="left:${Math.random() * 100}%;background:${colors[Math.random() * colors.length | 0]};animation-delay:${(Math.random() * .6).toFixed(2)}s;animation-duration:${(1.8 + Math.random() * 1.2).toFixed(2)}s"></i>`).join('');
  setTimeout(() => box.innerHTML = '', 3400);
}

/* ---------- Menu (like the land app's) ---------- */
const menuOpen = () => !$('menu').hidden;
function markMenu(view) {
  const cur = {home: '#home', handed: '#handed', new: '#new', spoons: '#spoons', journal: '#journal', add: '#add'}[view];
  document.querySelectorAll('#menu .nav a').forEach(a => a.getAttribute('href') === cur ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
}
function openMenu() {
  $('menu').hidden = false; $('menuBtn').setAttribute('aria-expanded', 'true');
  const so = $('menuSignout'); so.classList.remove('sure'); so.querySelector('span').textContent = 'Sign out';
  const a = $('menu').querySelector('[aria-current=page]') || $('menu').querySelector('a'); if (a) a.focus();
}
function closeMenu(focusBtn) {
  if (!menuOpen()) return; $('menu').hidden = true; $('menuBtn').setAttribute('aria-expanded', 'false');
  if (focusBtn) $('menuBtn').focus();
}
function wireMenu() {
  $('menuBtn').addEventListener('click', () => menuOpen() ? closeMenu(true) : openMenu());
  $('menuClose').addEventListener('click', () => closeMenu(true));
  $('menu').addEventListener('click', e => {
    if (e.target === $('menu')) { closeMenu(true); return; }
    const a = e.target.closest('a'); if (!a) return;
    if (a.getAttribute('href') === '#add') { e.preventDefault(); closeMenu(false); location.hash = '#add/' + (listSec === 'new' && cameFrom === 'new' ? 'new' : 'handed'); return; }
    if (a.getAttribute('href') === (location.hash || '#home')) closeMenu(false);
  });
  addEventListener('keydown', e => { if (e.key === 'Escape' && menuOpen()) closeMenu(true); });
  const so = $('menuSignout');
  if (PREVIEW) { so.closest('.menu-foot').hidden = true; return; }
  so.addEventListener('click', async () => {
    if (!so.classList.contains('sure')) { so.classList.add('sure'); so.querySelector('span').textContent = 'Tap again to sign out'; return; }
    try { const r = await sb.auth.signOut(); if (r && r.error) localStorage.removeItem('kr.auth'); } catch (e) { localStorage.removeItem('kr.auth'); }
    location.replace(location.pathname); location.reload();
  });
}

/* ---------- Wiring ---------- */
function wire() {
  wireMenu();
  window.addEventListener('hashchange', route);
  $('backBtn').addEventListener('click', () => { location.hash = $('backBtn').dataset.to || '#home'; });
  document.querySelector('.seg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; filter = b.dataset.f; showList(); });
  $('ckPrev').addEventListener('click', () => { if (cookState.i > 0) { cookState.i--; drawCook(); scrollTo(0, 0); } });
  $('ckNext').addEventListener('click', () => { if (cookState.i < cookState.pages.length - 1) { cookState.i++; drawCook(); scrollTo(0, 0); } else { const id = cookState.id; cookState = null; location.hash = '#done/' + id; } });
  $('dnHearts').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const n = +b.dataset.n; rating = rating === n ? 0 : n; drawHearts(); });
  $('dnPhoto').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return; $('dnPhotoText').textContent = 'Getting the photo ready…';
    donePhoto = await shrink(f); const u = URL.createObjectURL(donePhoto);
    $('dnPrev').innerHTML = `<img alt="Selected photo" src="${u}">`; $('dnPrev').hidden = false; $('dnPhotoText').textContent = 'Choose a different photo';
  });
  $('dnForm').addEventListener('submit', async e => {
    e.preventDefault(); const id = $('dnForm').dataset.id, go = $('dnGo'); go.disabled = true; go.textContent = 'Saving…';
    const firstTime = !isCooked(id), before = spoonState(), label = go.dataset.label = firstTime ? 'Earn the gold spoon' : 'Save it';
    try {
      const photo_path = await store.putPhoto(donePhoto, 'cooks');
      await store.addCook({recipe_id: id, cooked_on: $('dnDate').value || todayISO(), rating: rating || null, with_whom: $('dnWith').value,
        tip: $('dnTip').value.trim() || null, next_time: $('dnNext').value.trim() || null, photo_path});
      ls.set('got.' + id, []); await reload();
      const after = spoonState(); const newBadge = MILESTONES.find(m => !earnedNow(m, before) && earnedNow(m, after));
      if (firstTime) celebrate();
      toast(firstTime ? (newBadge ? 'Gold spoon earned! New milestone: ' + newBadge.name : 'Gold spoon earned!') : 'Saved to the journal.', 3200);
      location.replace('#r/' + id);
    } catch (er) { console.error(er); toast(errMsg(er)); }
    go.disabled = false; go.textContent = isCooked(id) ? 'Save it' : 'Earn the gold spoon';
  });
  $('edPhoto').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return; $('edPhotoText').textContent = 'Getting the photo ready…';
    editPhoto = await shrink(f); $('edPrev').innerHTML = `<img alt="" src="${URL.createObjectURL(editPhoto)}">`; $('edPrev').hidden = false; $('edPhotoText').textContent = 'Choose a different photo';
  });
  $('edForm').addEventListener('submit', async e => {
    e.preventDefault(); const go = $('edGo'); go.disabled = true; go.textContent = 'Saving…';
    const id = $('edId').value || null;
    try {
      const row = {title: $('edTitle').value.trim(), section: $('edSec').value, category: $('edCat').value, story: $('edStory').value.trim() || null,
        ingredients: $('edIng').value.trim() || null, steps: $('edSteps').value.trim() || null};
      if (editPhoto) row.card_photo_path = await store.putPhoto(editPhoto, 'cards');
      if (id) row.id = id;
      await store.saveRecipe(row); await reload(); toast('Recipe saved');
      const saved = id ? id : (recipes.slice().reverse().find(x => x.title === row.title) || {}).id;
      location.replace(saved ? '#r/' + saved : '#' + (row.section === 'new' ? 'new' : 'handed'));
    } catch (er) { console.error(er); toast(errMsg(er)); }
    go.disabled = false; go.textContent = 'Save recipe';
  });
  $('edDel').addEventListener('click', async () => {
    const b = $('edDel');
    if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'Tap again to remove it'; setTimeout(() => { b.classList.remove('sure'); b.textContent = 'Remove this recipe'; }, 4000); return; }
    const gone = recipes.find(x => x.id === $('edId').value), back = '#' + (gone && secOf(gone) === 'new' ? 'new' : 'handed');
    try { await store.removeRecipe($('edId').value); await reload(); toast('Recipe removed'); location.replace(back); } catch (er) { toast(errMsg(er)); }
  });
}

/* ---------- Splash, sign-in, start ---------- */
window.__splashAt = performance.now();
function hideSplash() {
  const s = $('splash'); if (!s || s.classList.contains('out')) return;
  setTimeout(() => { s.classList.add('out'); setTimeout(() => s.remove(), 750); }, Math.max(0, window.__splashAt + 1700 - performance.now()));
}
async function start() {
  if (started) return; started = true;
  $('v-boot').hidden = true; $('v-login').hidden = true; $('v-setpw').hidden = true; $('app').hidden = false;
  try { await reload(); loadFailed = false; } catch (er) { loadFailed = !denied(er); console.error(er); toast(denied(er) ? DENIED : 'Could not load the recipes. Check the signal.', 5000); }
  try { myName = await store.getName(me); } catch (e) { myName = ''; }
  hideSplash(); route();
}
function showLogin(msg) {
  hideSplash(); $('v-boot').hidden = true; $('app').hidden = true; $('v-login').hidden = false;
  $('email').value = ls.get('email', ''); $('lgStatus').textContent = msg || '';
}
function loginErr(e) {
  const m = (e && e.message) || '';
  if (/invalid login/i.test(m)) return 'That email and password don\'t match. Try again, or ask Jacob to reset it.';
  if (/rate|too many/i.test(m)) return 'Too many tries. Wait a minute and try again.';
  return 'Could not sign in. Check the signal and try again.';
}
function wireLogin() {
  $('lgForm').addEventListener('submit', async e => {
    e.preventDefault(); const em = $('email').value.trim(), pw = $('password').value, go = $('lgGo');
    ls.set('email', em); go.disabled = true; go.textContent = 'Signing in…';
    const r = await sb.auth.signInWithPassword({email: em, password: pw}); go.disabled = false; go.textContent = 'Sign In';
    if (r.error) { $('lgStatus').textContent = loginErr(r.error); return; }
    me = r.data.user.email; start();
  });
  $('lgLink').addEventListener('click', async () => {
    const em = $('email').value.trim(); if (!em) { $('lgStatus').textContent = 'Type your email first.'; return; }
    ls.set('email', em); const lb = $('lgLink'); lb.disabled = true;
    const r = await sb.auth.signInWithOtp({email: em, options: {shouldCreateUser: false, emailRedirectTo: location.origin + location.pathname}});
    setTimeout(() => { lb.disabled = false; }, 30000);
    $('lgStatus').textContent = r.error ? 'Could not send the link. Check the email and try again.' : navigator.standalone ? 'Check your email. The link opens in Safari: pick a password there, then come back and sign in here.' : 'Check your email for the sign-in link.';
  });
  $('pwForm').addEventListener('submit', async e => {
    e.preventDefault(); const r = await sb.auth.updateUser({password: $('pw1').value});
    if (r.error) { $('pwStatus').textContent = 'That password did not save. Try one with 8 or more characters.'; return; }
    toast('Password saved'); history.replaceState(null, '', location.pathname); start();
  });
  $('pwSkip').addEventListener('click', () => { history.replaceState(null, '', location.pathname); start(); });
}

function boot() {
  $('splashName').textContent = C.appName || 'Gilman Kitchen Catalog';
  wire();
  if (PREVIEW) { me = 'preview'; setTimeout(start, 50); return; }
  if (!window.supabase) { showLogin('Could not load the app. Check the signal and open it again.'); return; }
  wireLogin();
  const cameFromEmail = /type=(invite|recovery|magiclink)/.test(location.hash) || /type=(invite|recovery)/.test(location.search);
  const linkErr = /error_code=|[#&]error=/.test(location.hash) ? 'That email link has expired or was already used. Sign in with your email and password.' : '';
  if (linkErr) history.replaceState(null, '', location.pathname);
  const hadSaved = !!localStorage.getItem('kr.auth');
  sb = window.supabase.createClient(C.supabaseUrl, C.supabaseAnonKey, {auth: {persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'kr.auth'}});
  sb.auth.getSession().then(({data, error}) => {
    if (data && data.session) {
      me = data.session.user.email;
      if (cameFromEmail) { hideSplash(); $('v-boot').hidden = true; $('pwUser').value = me; $('v-setpw').hidden = false; return; }
      start();
    } else if (hadSaved && (navigator.onLine === false || (error && error.name === 'AuthRetryableFetchError'))) showLogin('No signal right now. Open the app again when you have a signal.');
    else showLogin(linkErr);
  });
}

window.addEventListener('online', () => { if (started && loadFailed) reload().then(async () => { try { myName = await store.getName(me); } catch (e) {} route(); }).catch(() => {}); });
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
boot();
