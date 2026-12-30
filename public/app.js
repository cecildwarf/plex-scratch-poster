'use strict';
/* The Gilded Hundred frontend — vanilla JS, touch-first. */
const $ = (sel, el = document) => el.querySelector(sel);
const app = $('#app');
const state = {
  me: null, view: 'home', chart: null, genres: [],
  settings: { sound: true, haptics: true, reducedMotion: false, defaultVisibility: 'users' },
};
const esc = s => String(s ?? '').replace(/&amp;/g,'&').replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const reducedMotion = () => state.settings.reducedMotion ||
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

async function api(path, opts = {}) {
  const res = await fetch(path, { cache:'no-store',
    headers: { 'Content-Type': 'application/json' }, ...opts,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}
function toast(msg) {
  document.querySelectorAll('.toast').forEach(t => t.remove());
  const el = document.createElement('div');
  el.className = 'toast'; el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}
function loading(msg = 'Loading…') {
  app.innerHTML = `<div class="loading"><div class="spinner"></div><p>${esc(msg)}</p></div>`;
}
function errorView(err, retryFn) {
  app.innerHTML = `<div class="error-box"><strong>That didn't work.</strong>
    <p>${esc(err.message || err)}</p>
    <button class="btn small" id="retry-btn">Try again</button></div>`;
  $('#retry-btn').onclick = retryFn;
}
function setNav(view) {
  state.view = view;
  document.querySelectorAll('#topnav button').forEach(b =>
    b.classList.toggle('active', b.dataset.nav === view));
}
function closeMenu() {
  $('#topnav').classList.remove('open');
  $('#menu-btn').setAttribute('aria-expanded', 'false');
}
document.querySelectorAll('#topnav button').forEach(b => {
  b.onclick = () => { closeMenu(); navigate(b.dataset.nav); };
});
$('#menu-btn').onclick = () => {
  const open = $('#topnav').classList.toggle('open');
  $('#menu-btn').setAttribute('aria-expanded', String(open));
};
document.addEventListener('click', e => {
  if (!e.target.closest('#topbar')) closeMenu();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });
$('#brand').onclick = () => navigate(state.me?.user ? 'home' : 'login');

function navigate(view, arg) {
  if (!state.me?.user && view !== 'login') view = 'login';
  setNav(view);
  window.scrollTo(0, 0);
  ({ login: viewLogin, home: viewHome, create: viewCreate, gallery: viewGallery,
     settings: viewSettings, achievements: viewAchievements, board: () => viewBoard(arg), wizard: viewWizard }[view] || viewHome)();
}

/* ---------------- celebration: confetti + stars + sound + haptics ---------------- */
function celebrate() {
  if (state.settings.haptics && navigator.vibrate) navigator.vibrate([40, 60, 40, 60, 120]);
  if (state.settings.sound) fanfare();
  if (reducedMotion()) return;
  const canvas = $('#confetti');
  const ctx = canvas.getContext('2d');
  canvas.width = innerWidth; canvas.height = innerHeight;
  const colors = ['#e6c87a', '#f6dd9a', '#0e9f8a', '#e5534b', '#7ab8e6', '#ffffff'];
  const parts = [];
  for (let i = 0; i < 160; i++) {
    parts.push({ x: innerWidth / 2 + (Math.random() - .5) * innerWidth * .5,
      y: innerHeight * .35, vx: (Math.random() - .5) * 11, vy: -Math.random() * 11 - 4,
      w: 5 + Math.random() * 7, h: 8 + Math.random() * 8, rot: Math.random() * Math.PI,
      vr: (Math.random() - .5) * .3, color: colors[i % colors.length],
      star: i % 4 === 0, life: 1 });
  }
  const t0 = performance.now();
  (function frame(now) {
    const t = (now - t0) / 1000;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const p of parts) {
      p.x += p.vx; p.y += p.vy; p.vy += .32; p.rot += p.vr; p.life = Math.max(0, 1 - t / 2.4);
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.globalAlpha = p.life; ctx.fillStyle = p.color;
      if (p.star) {
        ctx.beginPath();
        for (let k = 0; k < 10; k++) {
          const r = k % 2 ? p.w * .45 : p.w, a = k * Math.PI / 5 - Math.PI / 2;
          ctx[k ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath(); ctx.fill();
      } else ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    }
    if (t < 2.4) requestAnimationFrame(frame);
    else ctx.clearRect(0, 0, canvas.width, canvas.height);
  })(t0);
}
let audioCtx = null;
function fanfare() {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = 'triangle'; o.frequency.value = freq;
      const t = audioCtx.currentTime + i * .11;
      g.gain.setValueAtTime(.0001, t);
      g.gain.exponentialRampToValueAtTime(.22, t + .03);
      g.gain.exponentialRampToValueAtTime(.0001, t + .5);
      o.connect(g).connect(audioCtx.destination);
      o.start(t); o.stop(t + .55);
    });
  } catch { /* sound is optional */ }
}

/* ---------------- sticker composite ---------------- */
function hueFor(str) {
  let h = 0; for (const ch of String(str)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % 360;
}
function stickerHtml(item) {
  const a = item.artwork || {};
  const hue = hueFor(item.guid);
  const bg = `background:radial-gradient(circle at 50% 30%,hsl(${hue},55%,38%),hsl(${(hue + 50) % 360},60%,16%) 75%)`;
  // Fallback chain: clearart -> logo/backdrop -> poster -> styled title tile.
  // Each img removes itself on error, revealing the layer beneath.
  const layers = [];
  // Title text only when there is no artwork at all — otherwise it
  // shows through beside transparent clearart.
  if (!a.clearart && !a.poster && !a.backdrop && !a.logo)
    layers.push(`<div class="title-tile">${esc(item.title)}</div>`);
  // Background picture + clearart logo centred on top. The character
  // clearart cutout doubles the scene over a backdrop, so the logo
  // alone is the sticker; clearart only when there is no logo.
  if (a.backdrop) layers.push(`<img class="bg-art" src="${esc(a.backdrop)}" alt="" loading="eager" onerror="this.remove()">`);
  else if (a.poster) layers.push(`<img class="bg-art" src="${esc(a.poster)}" alt="" loading="eager" onerror="this.remove()">`);
  if (a.logo) layers.push(`<img class="logo-art" src="${esc(a.logo)}" alt="" loading="eager" onerror="this.remove()">`);
  else if (a.clearart) layers.push(`<img class="clearart" src="${esc(a.clearart)}" alt="" loading="eager" onerror="this.remove()">`);
  return `<div class="sticker" style="${bg}">${layers.join('')}</div>`;
}

/* ---------------- login ---------------- */
function viewLogin() {
  $('#topnav').hidden = true; $('#menu-btn').hidden = true; closeMenu();
  const demoBtn = state.me?.demoAvailable
    ? '<button class="btn teal" id="demo-btn">▶ Try the demo board</button>' : '';
  app.innerHTML = `<div class="login-wrap">
    <div class="login-poster">
      <img class="login-logo" src="/logo.webp?v=182" alt="The Gilded Hundred" width="900" height="506">
      <div class="best">BEST</div><div class="hundred">100</div>
      <div class="films">FILMS ON THE SERVER</div>
    </div>
    <div id="profile-picker"></div>
    ${state.me?.demoMode ? '' : `<button class="btn ${state.me?.claimed ? 'ghost' : ''}" id="plex-btn">Log in with Plex</button>`}
    ${demoBtn}
    <div id="login-msg"></div>
  </div>`;
  const plexBtn = $('#plex-btn');
  if (plexBtn) plexBtn.onclick = plexLogin;
  if (state.me?.claimed && !state.me?.demoMode) loadProfiles();
  const demo = $('#demo-btn');
  if (demo) demo.onclick = async () => {
    try {
      await api('/api/auth/demo', { method: 'POST' });
      await boot(true);
    } catch (e) { $('#login-msg').innerHTML = `<div class="error-box">${esc(e.message)}</div>`; }
  };
}
async function loadProfiles() {
  const wrap = $('#profile-picker');
  if (!wrap) return;
  try {
    const { profiles } = await api('/api/auth/profiles');
    if (!profiles?.length) return;
    const lb=document.querySelector('#login-btn'); if(lb) lb.hidden=true;
    wrap.innerHTML = `<div class="profile-grid">${profiles.map(pr => `
      <button class="profile-card" data-profile="${pr.id}" data-protected="${pr.protected ? 1 : ''}">
        ${pr.thumb ? `<img src="${esc(pr.thumb)}" alt="">`
          : `<span class="profile-initial">${esc((pr.title || '?')[0].toUpperCase())}</span>`}
        <span>${esc(pr.title)}${pr.protected ? ' 🔒' : ''}</span>
      </button>`).join('')}</div>`;
    wrap.querySelectorAll('[data-profile]').forEach(b => b.onclick = () =>
      pickProfile(b.dataset.profile, !!b.dataset.protected));
  } catch { /* Plex unreachable: Plex sign-in button still there */ }
}
async function pickProfile(id, needsPin, pin) {
  if (needsPin && !pin) {
    openModal(`<h2>Profile PIN</h2>
      <input id="profile-pin" type="password" inputmode="numeric" autocomplete="off"
        placeholder="PIN" style="width:100%">
      <button class="btn" id="pin-go">Continue</button>`);
    $('#pin-go').onclick = () => { const v = $('#profile-pin').value; closeModal(); pickProfile(id, true, v); };
    return;
  }
  try {
    const data = await api('/api/auth/profile', { method: 'POST', body: { id, pin } });
    toast(`Welcome, ${data.user.username}!`);
    await boot(true);
  } catch (e) {
    $('#login-msg').innerHTML = `<div class="error-box">${esc(e.message)}</div>`;
  }
}
async function plexLogin() {
  const msg = $('#login-msg');
  try {
    msg.innerHTML = '<p class="sub">Opening Plex sign-in…</p>';
    const { pinId, authUrl } = await api('/api/auth/pin', { method: 'POST' });
    window.open(authUrl, '_blank');
    msg.innerHTML = '<p class="sub">Waiting for Plex sign-in…</p><div class="spinner"></div>';
    for (let i = 0; i < 120; i++) {
      await new Promise(r => setTimeout(r, 2000));
      const data = await api(`/api/auth/pin/${pinId}`);
      if (data.user) {
        toast(`Welcome, ${data.user.username}!`);
        await boot(true);
        if (data.needsSetup) navigate('wizard');
        return;
      }
    }
    msg.innerHTML = '<div class="error-box">Sign-in timed out. Tap Log in with Plex to try again.</div>';
  } catch (e) {
    msg.innerHTML = `<div class="error-box">${esc(e.message)}</div>`;
  }
}

/* ---------------- setup wizard (owner only, first login) ---------------- */
function keyFieldHtml(provider, label, getUrl) {
  return `<div class="card" style="text-align:left;margin:12px 0">
    <h3 style="margin:0 0 4px">${label}</h3>
    <p><a href="${getUrl}" target="_blank" rel="noopener" style="color:var(--gold);font-weight:700">
      Get a free key ↗</a></p>
    <input type="text" id="${provider}-key" placeholder="Paste ${label} key" autocomplete="off"
      autocapitalize="none" spellcheck="false" aria-label="${label} key">
    <div class="row" style="display:flex;gap:10px;margin-top:10px">
      <button class="btn secondary small" id="${provider}-test" style="flex:1">Test key</button>
    </div>
    <p id="${provider}-msg" class="sub" style="margin:8px 0 0"></p>
  </div>`;
}
async function viewWizard() {
  loading('Setting up…');
  let status;
  try { status = await api('/api/setup/status'); }
  catch (e) { return errorView(e, viewWizard); }
  app.innerHTML = `<div style="max-width:620px;margin:0 auto">
    <h1>One-time setup</h1>
    ${status.serverName ? `<p class="sub">Server: <b>${esc(status.serverName)}</b></p>` : ''}
    ${keyFieldHtml('fanart', 'Fanart.tv', 'https://fanart.tv/get-an-api-key/')}
    ${keyFieldHtml('tmdb', 'TMDB', 'https://www.themoviedb.org/settings/api')}
    <button class="btn" id="wizard-save" style="width:100%">Save keys</button>
    <button class="btn secondary" id="wizard-skip" style="width:100%;margin-top:10px">Skip</button>
    <div id="wizard-msg"></div>
  </div>`;
  for (const provider of ['fanart', 'tmdb']) {
    $(`#${provider}-test`).onclick = async () => {
      const key = $(`#${provider}-key`).value.trim();
      const msg = $(`#${provider}-msg`);
      if (!key) { msg.textContent = 'Paste a key first.'; return; }
      msg.textContent = 'Testing…';
      try {
        const r = await api('/api/setup/test', { method: 'POST', body: { provider, key } });
        msg.textContent = r.ok ? '✓ ' + r.message : '✗ ' + r.message;
        msg.style.color = r.ok ? '#8ff0dd' : '#ffb3ad';
      } catch (e) { msg.textContent = '✗ ' + e.message; }
    };
  }
  $('#wizard-save').onclick = async () => {
    const fanartKey = $('#fanart-key').value.trim();
    const tmdbKey = $('#tmdb-key').value.trim();
    if (!fanartKey && !tmdbKey) {
      $('#wizard-msg').innerHTML = '<div class="error-box">Paste at least one key, or tap Skip.</div>';
      return;
    }
    loading('Saving keys…');
    try {
      const r = await api('/api/setup/keys', { method: 'POST', body: { fanartKey, tmdbKey } });
      const failed = Object.entries(r.results).filter(([, v]) => !v.ok);
      if (failed.length) {
        toast('One key was rejected.');
      } else toast('Keys saved');
      navigate('home');
    } catch (e) { errorView(e, viewWizard); }
  };
  $('#wizard-skip').onclick = async () => {
    try { await api('/api/setup/skip', { method: 'POST' }); } catch { /* non-fatal */ }
    toast('Skipped.');
    navigate('home');
  };
}

/* ---------------- chart cards / home / gallery ---------------- */
function chartCardHtml(c, { showOwner = false } = {}) {
  (state.chartCards ||= {})[c.id] = c;
  return `<div class="card chart-card">
    <button class="info-btn ${c.mine ? 'with-star' : ''}" data-info="${c.id}" aria-label="Chart settings">ⓘ</button>
    ${c.mine ? `<button class="star-btn ${c.favourite ? 'on' : ''}" data-fav="${c.id}"
      aria-label="Favourite chart">${c.favourite ? '★' : '☆'}</button>` : ''}
    <button data-open-chart="${c.id}" style="text-align:left;width:100%;padding:0">
      <h3>${esc(c.title)}</h3>
      <div class="meta">${showOwner && c.owner ? esc(c.owner.username) + ' · ' : ''}
        ${c.scratched}/${c.total} scratched
        ${c.ready ? `· <span class="ready-pill">${c.ready} ready to scratch!</span>` : ''}</div>
      <div class="progress-track"><div class="progress-fill" style="width:${c.progressPct}%"></div></div>
      <div class="meta">${c.progressPct}% complete</div>
    </button>
  </div>`;
}
function wireChartCards(root) {
  root.querySelectorAll('[data-open-chart]').forEach(b =>
    b.onclick = () => navigate('board', Number(b.dataset.openChart)));
  root.querySelectorAll('[data-info]').forEach(b => b.onclick = (e) => {
    e.stopPropagation();
    showChartInfo(state.chartCards?.[b.dataset.info]);
  });
  root.querySelectorAll('[data-fav]').forEach(b => b.onclick = async (e) => {
    e.stopPropagation();
    await api(`/api/charts/${b.dataset.fav}/favourite`, { method: 'POST' }).catch(() => {});
    navigate(state.view);
  });
}
function showChartInfo(c) {
  if (!c) return;
  const f = c.filters || {};
  const rows = [
    ['Created', new Date(c.createdAt * 1000).toLocaleDateString()],
    ['Tiles', c.total],
    ['Genres', f.genresInclude?.length ? f.genresInclude.join(', ') : 'All'],
    ['Excluded', f.genresExclude?.length ? f.genresExclude.join(', ') : 'None'],
    ['Max rating', f.maxContentRating || 'No limit'],
    ['Decades', f.decades?.length ? f.decades.map(d => d + 's').join(', ') : 'All'],
    ['Decades excluded', f.decadesExclude?.length ? f.decadesExclude.map(d => d + 's').join(', ') : 'None'],
    ['Already seen', f.includeSeen ? 'Included' : 'Excluded'],
    ['TV shows', f.includeTv ? 'Included' : 'Movies only'],
    ['Visibility', c.visibility === 'private' ? 'Private' : 'All users'],
  ];
  openModal(`<h2>${esc(c.title)}</h2>
    <div class="info-rows">${rows.map(([k, v]) =>
      `<div class="info-row"><span>${k}</span><strong>${esc(String(v))}</strong></div>`).join('')}</div>
    <button class="btn" id="info-close">Close</button>`);
  document.querySelector('#info-close').onclick = closeModal;
}
function listToolbarHtml(idPrefix) {
  return `<div class="toolbar">
    <input type="search" id="${idPrefix}-search" placeholder="Search charts…" aria-label="Search charts">
    <select id="${idPrefix}-sort" aria-label="Sort charts">
      <option value="recent">Newest first</option>
      <option value="progress">Most complete</option>
      <option value="ready">Most ready to scratch</option>
      <option value="title">Title A–Z</option>
    </select>
  </div>`;
}
function wireListToolbar(prefix, charts, render) {
  const apply = () => {
    const q = $(`#${prefix}-search`).value.toLowerCase();
    const sort = $(`#${prefix}-sort`).value;
    let list = charts.filter(c => c.title.toLowerCase().includes(q) ||
      (c.owner?.username || '').toLowerCase().includes(q));
    if (sort === 'progress') list.sort((a, b) => b.progressPct - a.progressPct);
    if (sort === 'ready') list.sort((a, b) => b.ready - a.ready);
    if (sort === 'title') list.sort((a, b) => a.title.localeCompare(b.title));
    render(list);
  };
  $(`#${prefix}-search`).oninput = apply;
  $(`#${prefix}-sort`).onchange = apply;
  apply();
}

async function viewHome() {
  loading('Loading your charts…');
  let data;
  try { data = await api('/api/charts'); } catch (e) { return errorView(e, viewHome); }
  const readyTotal = data.charts.reduce((n, c) => n + c.ready, 0);
  app.innerHTML = `<h1>My Charts</h1>
    <p class="sub">${state.me.libraryCount} films &amp; shows on the server
    ${readyTotal ? `· <b style="color:var(--gold)">${readyTotal} ready to scratch</b>` : ''}</p>
    ${data.charts.length ? listToolbarHtml('home') + '<div class="chart-grid" id="home-grid"></div>'
      : `<div class="empty"><span class="big">🎞️</span>
         <p>No charts yet.</p>
         <button class="btn" onclick="navigate('create')">Create my Top 100</button></div>`}`;
  if (data.charts.length) {
    wireListToolbar('home', data.charts, list => {
      const grid = $('#home-grid');
      grid.innerHTML = list.length ? list.map(c => chartCardHtml(c)).join('')
        : '<div class="empty">No matches.</div>';
      wireChartCards(grid);
    });
  }
}

async function viewGallery() {
  loading('Loading everyone\'s boards…');
  let data;
  try { data = await api('/api/gallery'); } catch (e) { return errorView(e, viewGallery); }
  app.innerHTML = `<h1>Gallery</h1>
    ${data.charts.length ? listToolbarHtml('gal') + '<div class="chart-grid" id="gal-grid"></div>'
      : `<div class="empty"><span class="big">🏆</span>
         <p>No other charts yet.</p></div>`}`;
  if (data.charts.length) {
    wireListToolbar('gal', data.charts, list => {
      const grid = $('#gal-grid');
      grid.innerHTML = list.length ? list.map(c => chartCardHtml(c, { showOwner: true })).join('')
        : '<div class="empty">No matches.</div>';
      wireChartCards(grid);
    });
  }
}

/* ---------------- create chart ---------------- */
async function viewCreate() {
  loading('Loading categories…');
  try {
    if (!state.genres.length) state.genres = (await api('/api/genres')).genres;
  } catch (e) { return errorView(e, viewCreate); }
  const genreState = new Map(); // name -> 'inc' | 'exc'
  genreState.set('Horror', 'exc');
  const decades = [1930, 1940, 1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020];
  const decadeState = new Map(); // decade -> 'inc' | 'exc'
  const toggles = { includeSeen: false, includeTv: false };

  app.innerHTML = `<div style="max-width:760px;margin:0 auto"><h1>New Top 100</h1>
    <div class="field"><label for="chart-title">Chart name</label>
      <input type="text" id="chart-title" placeholder="My Top 100" maxlength="60"></div>
    <fieldset class="field"><legend>Genres</legend>
      <div class="chips" id="genre-chips">
        ${state.genres.map(g => `<button class="chip ${genreState.get(g.name) === 'exc' ? 'exc' : ''}"
          data-genre="${esc(g.name)}" data-label="${esc(g.name)} · ${g.count}">${esc(g.name)} · ${g.count}</button>`).join('')}
      </div></fieldset>
    <fieldset class="field"><legend>Decades</legend>
      <div class="chips" id="decade-chips">
        ${decades.map(d => `<button class="chip" data-decade="${d}">${d}s</button>`).join('')}
      </div></fieldset>
    <div class="field"><label for="max-rating">Highest content rating</label>
      <select class="select" id="max-rating">
        <option value="">No limit</option><option value="G">G</option>
        <option value="PG">PG</option><option value="PG-13">PG-13</option>
      </select></div>
    <div class="toggle-row"><div><div class="t-title">Include films I've already seen</div></div>
      <button class="switch" id="tg-seen" role="switch" aria-checked="false" aria-label="Include seen"></button></div>
    <div class="toggle-row"><div><div class="t-title">Include TV series</div></div>
      <button class="switch" id="tg-tv" role="switch" aria-checked="false" aria-label="Include TV"></button></div>
    <p class="preview-count" id="preview">Counting…</p>
    <button class="btn" id="create-btn" style="width:100%">Generate my chart</button>
    <div id="create-msg"></div></div>`;

  const filters = () => ({
    genresInclude: [...genreState.entries()].filter(([, v]) => v === 'inc').map(([k]) => k),
    genresExclude: [...genreState.entries()].filter(([, v]) => v === 'exc').map(([k]) => k),
    decades: [...decadeState.entries()].filter(([,v])=>v==='inc').map(([k])=>k),
    decadesExclude: [...decadeState.entries()].filter(([,v])=>v==='exc').map(([k])=>k),
    maxContentRating: $('#max-rating').value || null,
    includeSeen: toggles.includeSeen, includeTv: toggles.includeTv, limit: 100,
  });
  let previewTimer = null;
  const updatePreview = () => {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(async () => {
      try {
        const r = await api('/api/charts/preview', { method: 'POST', body: { filters: filters() } });
        $('#preview').textContent = r.eligible
          ? `${r.eligible} eligible · ${r.chartSize} tiles`
          : 'Nothing matches.';
        $('#create-btn').disabled = !r.eligible;
      } catch { $('#preview').textContent = ''; }
    }, 250);
  };
  document.querySelectorAll('#genre-chips .chip').forEach(chip => {
    chip.onclick = () => {
      const name = chip.dataset.genre;
      const cur = genreState.get(name);
      const next = cur === undefined ? 'inc' : cur === 'inc' ? 'exc' : undefined;
      if (next) genreState.set(name, next); else genreState.delete(name);
      chip.className = 'chip' + (next ? ' ' + next : '');
      chip.textContent = `${chip.dataset.label}${next === 'inc' ? ' ✓' : next === 'exc' ? ' ✗' : ''}`;
      updatePreview();
    };
    if (genreState.get(chip.dataset.genre) === 'exc') chip.textContent += ' ✗';
  });
  document.querySelectorAll('#decade-chips .chip').forEach(chip => {
    chip.onclick = () => {
      const d = Number(chip.dataset.decade);
      const cur = decadeState.get(d);
      const next = cur === undefined ? 'inc' : cur === 'inc' ? 'exc' : undefined;
      if (next) decadeState.set(d, next); else decadeState.delete(d);
      chip.className = 'chip' + (next ? ' ' + next : '');
      chip.textContent = `${d}s${next === 'inc' ? ' ✓' : next === 'exc' ? ' ✗' : ''}`;
      updatePreview();
    };
  });
  $('#max-rating').onchange = updatePreview;
  for (const [id, key] of [['tg-seen', 'includeSeen'], ['tg-tv', 'includeTv']]) {
    $('#' + id).onclick = (e) => {
      toggles[key] = !toggles[key];
      e.currentTarget.setAttribute('aria-checked', String(toggles[key]));
      updatePreview();
    };
  }
  updatePreview();
  $('#create-btn').onclick = async () => {
    const title = $('#chart-title').value.trim() || 'My Top 100';
    const chosen = filters();
    loading('Building your Top 100…');
    try {
      const r = await api('/api/charts', { method: 'POST', body: {
        title, filters: chosen,
      } });
      toast('Chart ready');
      navigate('board', r.chart.id);
    } catch (e) { errorView(e, viewCreate); }
  };
}

/* ---------------- poster board ---------------- */
function tileHtml(item, chart) {
  const face = item.state === 'scratched'
    ? stickerHtml(item)
    : `<div class="foil"></div>`;
  return `<button class="tile ${item.state}" data-tile="${item.id}"
      aria-label="#${item.rank} ${esc(item.title)} ${item.state}">
    <div class="face">${face}<span class="rank">${item.rank}</span>
      ${item.progressLabel && item.state !== 'scratched'
        ? `<span class="s1">${esc(item.progressLabel)}</span>` : ''}</div>
    <div class="tile-title">${esc(item.title)}</div>
    <div class="tile-year">${item.year || ''}${item.type === 'show' ? ' · TV' : ''}</div>
  </button>`;
}

// Coming back to the tab (e.g. after watching on Plex) re-checks watches.
let lastBoardCheck = 0;
document.addEventListener('visibilitychange', async () => {
  if (document.hidden || !state.chart?.mine) return;
  if (Date.now() - lastBoardCheck < 60000) return;
  lastBoardCheck = Date.now();
  const id = state.chart.id;
  try {
    const chart = (await api(`/api/charts/${id}`)).chart;
    if (state.chart?.id === id) { state.chart = chart; renderBoard(true); }
  } catch { /* keep showing the board */ }
});

async function viewBoard(chartId) {
  loading('Unrolling the board…');
  let chart;
  try { chart = (await api(`/api/charts/${chartId}`)).chart; }
  catch (e) { return errorView(e, () => viewBoard(chartId)); }
  state.chart = chart;
  renderBoard();
  // Resolve remaining artwork in batches, re-render as it lands.
  if (chart.mine || true) {
    (async () => {
      for (let i = 0; i < 6; i++) {
        try {
          const r = await api(`/api/charts/${chartId}/artwork`, { method: 'POST' });
          if (state.chart?.id !== chartId) return;
          if (r.resolved) { state.chart = r.chart; renderBoard(true); }
          if (!r.remaining) break;
        } catch { break; }
      }
    })();
  }
}

function renderBoard(keepScroll = false) {
  const chart = state.chart;
  const scrollY = window.scrollY;
  const tiles = [];
  const ceilings = [10, 25, 50, 75, 100];
  let section = null;
  [...chart.items].sort((a, b) => a.rank - b.rank).forEach(item => {
    const ceiling = ceilings.find(c => item.rank <= c) || item.rank;
    if (ceiling !== section) {
      section = ceiling;
      tiles.push(`<div class="section-divider" aria-hidden="true"><span>✦ TOP ${ceiling} ✦</span></div>`);
    }
    tiles.push(tileHtml(item, chart));
  });
  const plaque = `<div class="plaque">
      <div class="plaque-eyebrow">✦ BEST ${chart.total} ${chart.filters?.includeTv ? 'FILMS &amp; SHOWS' : 'MOVIES'} ON THE SERVER ✦</div>
      <h1 class="plaque-title">${esc(chart.title)}</h1>
      ${chart.mine ? '' : `<div class="plaque-owner">${esc(chart.owner?.username || 'Someone')}</div>`}
      <div class="plaque-rule"></div>
      <div class="goal-line">Scratched <span class="goal-line-pct">${chart.progressPct}%</span></div>
      ${chart.ready && chart.mine
        ? `<button class="ready-btn" id="ready-btn">${chart.ready} ready to scratch ↓</button>` : ''}
      <div class="progress-track goal-track"><div class="progress-fill" style="width:${chart.progressPct}%"></div></div>
      ${chart.mine ? `<button class="btn spin-btn plaque-spin" id="roulette-btn">Spin a random pick</button>` : ''}
    </div>`;
  app.innerHTML = `
    <div class="board">${plaque}<div class="tiles">${tiles.join('')}</div></div>
    ${chart.mine ? `<div style="display:flex;gap:10px;margin-top:18px;flex-wrap:wrap">
      <button class="btn secondary small" id="vis-btn">${chart.visibility === 'users'
        ? '👁 Visible in gallery' : '🔒 Private'}</button>
      <button class="btn danger small" id="delete-btn">Delete chart</button>
    </div>` : ''}`;
  if (keepScroll) window.scrollTo(0, scrollY);

  document.querySelectorAll('[data-tile]').forEach(el => {
    el.onclick = () => {
      const item = chart.items.find(i => i.id === Number(el.dataset.tile));
      if (item.state === 'ready' && chart.mine) openScratch(item);
      else openDetail(item);
    };
  });
  const readyBtn = $('#ready-btn');
  if (readyBtn) readyBtn.onclick = () => {
    const ready = chart.items.filter(i => i.state === 'ready')
      .sort((a, b) => a.rank - b.rank);
    if (!ready.length) return;
    state.readyCycle = ((state.readyCycle ?? -1) + 1) % ready.length;
    const el = document.querySelector(`[data-tile="${ready[state.readyCycle].id}"]`);
    if (el) {
      el.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' });
      el.classList.remove('ready-flash'); void el.offsetWidth; el.classList.add('ready-flash');
    }
  };
  const rouletteBtn = $('#roulette-btn');
  if (rouletteBtn) rouletteBtn.onclick = spinRoulette;
  const visBtn = $('#vis-btn');
  if (visBtn) visBtn.onclick = async () => {
    const next = chart.visibility === 'users' ? 'private' : 'users';
    await api(`/api/charts/${chart.id}/visibility`, { method: 'POST', body: { visibility: next } });
    state.chart.visibility = next; renderBoard(true);
    toast(next === 'users' ? 'Visible in the gallery.' : 'Private now.');
  };
  const delBtn = $('#delete-btn');
  if (delBtn) delBtn.onclick = () => confirmModal(
    `Delete “${chart.title}”?`,
    'Scratch progress will be deleted.',
    'Delete chart', async () => {
      await api(`/api/charts/${chart.id}`, { method: 'DELETE' });
      toast('Chart deleted.');
      navigate('home');
    });
}

/* ---------------- modals ---------------- */
function openModal(html) {
  const root = $('#modal-root');
  root.innerHTML = `<div class="modal-backdrop"><div class="modal" role="dialog" aria-modal="true">${html}</div></div>`;
  root.querySelector('.modal-backdrop').onclick = (e) => {
    if (e.target.classList.contains('modal-backdrop')) closeModal();
  };
  document.onkeydown = (e) => { if (e.key === 'Escape') closeModal(); };
  const modal = root.querySelector('.modal');
  modal.querySelector('button,a')?.focus({ preventScroll: true });
  return modal;
}
function closeModal() { $('#modal-root').innerHTML = ''; document.onkeydown = null; }
function confirmModal(title, body, actionLabel, onConfirm) {
  const modal = openModal(`<h2>${esc(title)}</h2><p class="sub">${esc(body)}</p>
    <div class="row"><button class="btn secondary" id="cf-cancel">Keep it</button>
    <button class="btn danger" id="cf-ok">${esc(actionLabel)}</button></div>`);
  modal.querySelector('#cf-cancel').onclick = closeModal;
  modal.querySelector('#cf-ok').onclick = async () => { closeModal(); await onConfirm(); };
}

function scoreLine(item) {
  if (!item.score) return '<p class="score-line">No score on Plex.</p>';
  const boost = item.score.boost > 0
    ? ` · <b>+${item.score.boost.toFixed(2)}</b> server-user boost` : '';
  return `<p class="score-line">Chart score <b>${item.score.total.toFixed(2)}</b>${boost}</p>`;
}
function openDetail(item) {
  const chart = state.chart;
  const poster = item.artwork?.poster;
  const modal = openModal(`
    <h2>#${item.rank} ${esc(item.title)}</h2>
    <p class="sub">${item.year || ''}${item.contentRating ? ' · ' + esc(item.contentRating) : ''}
      ${item.genres?.length ? ' · ' + esc(item.genres.join(', ')) : ''}</p>
    ${item.state === 'scratched'
      ? `<div class="scratch-stage" style="width:min(64vw,260px)">${stickerHtml(item)}</div>`
      : poster ? `<img class="detail-poster" src="${esc(poster)}" alt="" onerror="this.remove()">` : ''}
    ${scoreLine(item)}
    ${item.state !== 'locked' ? '<div class="trivia" id="detail-trivia" hidden></div>' : ''}
    ${item.type === 'show' && item.progressLabel
      ? `<p class="score-line">Season 1 progress: <b>${esc(item.progressLabel)}</b></p>` : ''}
    ${item.watchUrl ? `<a class="btn teal" href="${esc(item.watchUrl)}" target="_blank" rel="noopener"
        style="text-decoration:none">▶ Watch Now on Plex</a>` : ''}
    ${state.me.user.isDemo && chart.mine && item.state !== 'scratched'
      ? `<button class="btn" id="demo-watch">${item.type === 'show'
          ? 'Demo: watch next S1 episode' : 'Demo: simulate watching'}</button>` : ''}
    <button class="btn secondary" id="detail-close">Close</button>`);
  modal.querySelector('#detail-close').onclick = closeModal;
  loadTrivia(chart, item, modal.querySelector('#detail-trivia'));
  const dw = modal.querySelector('#demo-watch');
  if (dw) dw.onclick = async () => {
    try {
      state.chart = (await api(`/api/charts/${chart.id}/items/${item.id}/demo-watch`,
        { method: 'POST' })).chart;
      closeModal(); renderBoard(true);
      const updated = state.chart.items.find(i => i.id === item.id);
      if (updated.state === 'ready') toast('Ready to scratch');
    } catch (e) { toast(e.message); }
  };
}

/* ---------------- scratch-off ---------------- */
function openScratch(item) {
  const chart = state.chart;
  const modal = openModal(`
    <h2>#${item.rank} ${esc(item.title)}</h2>
    <div class="scratch-stage">${stickerHtml(item)}<canvas id="scratch-canvas"></canvas></div>
    <p class="sub" id="scratch-pct">0% scratched</p>
    <div class="trivia" id="scratch-trivia" hidden></div>
    <button class="btn secondary" id="scratch-reveal">Reveal it for me</button>
    <button class="btn secondary" id="scratch-close">Close</button>`);
  modal.querySelector('#scratch-close').onclick = closeModal;

  const canvas = modal.querySelector('#scratch-canvas');
  const stage = modal.querySelector('.scratch-stage');
  const size = stage.clientWidth;
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#e8c476'); grad.addColorStop(.45, '#d9a94f');
  grad.addColorStop(.8, '#b57f2a'); grad.addColorStop(1, '#e8c476');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = 'rgba(90,60,8,.5)';
  ctx.font = `900 ${Math.round(size * .09)}px Georgia,serif`;
  ctx.textAlign = 'center';
  ctx.fillText('SCRATCH!', size / 2, size / 2);
  ctx.globalCompositeOperation = 'destination-out';

  let revealed = false, scratching = false, last = null, moves = 0;
  const finish = async () => {
    if (revealed) return;
    revealed = true;
    modal.querySelector('#scratch-pct').textContent = 'Revealed!';
    loadTrivia(chart, item, modal.querySelector('#scratch-trivia'));
    modal.querySelector('#scratch-close').hidden = true;
    canvas.style.transition = 'opacity .5s';
    canvas.style.opacity = '0';
    celebrate();
    try {
      await api(`/api/charts/${chart.id}/items/${item.id}/scratch`, { method: 'POST' });
      const local = state.chart.items.find(i => i.id === item.id);
      if (local) local.state = 'scratched';
      state.chart.scratched++; state.chart.ready = Math.max(0, state.chart.ready - 1);
      state.chart.progressPct = Math.round(100 * state.chart.scratched / state.chart.total);
    } catch (e) { toast(e.message); }
    const revealBtn = modal.querySelector('#scratch-reveal');
    revealBtn.textContent = 'Back to the poster';
    revealBtn.onclick = () => { closeModal(); renderBoard(true); };
  };
  const scratchAt = (x, y) => {
    if (revealed) return;
    ctx.lineWidth = size * .14; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(last ? last.x : x, last ? last.y : y);
    ctx.lineTo(x, y); ctx.stroke();
    last = { x, y };
    if (++moves % 6 === 0) {
      const data = ctx.getImageData(0, 0, size, size).data;
      let clear = 0, total = 0;
      for (let i = 3; i < data.length; i += 64) { total++; if (data[i] < 40) clear++; }
      const pct = Math.round(100 * clear / total);
      modal.querySelector('#scratch-pct').textContent = `${pct}% scratched`;
      if (pct >= 60) finish();
    }
  };
  const pos = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * size / r.width, y: (e.clientY - r.top) * size / r.height };
  };
  canvas.addEventListener('pointerdown', e => { scratching = true; last = null; canvas.setPointerCapture(e.pointerId); const p = pos(e); scratchAt(p.x, p.y); });
  canvas.addEventListener('pointermove', e => { if (scratching) { const p = pos(e); scratchAt(p.x, p.y); } });
  canvas.addEventListener('pointerup', () => { scratching = false; last = null; });
  canvas.addEventListener('pointercancel', () => { scratching = false; last = null; });
  modal.querySelector('#scratch-reveal').onclick = finish;
}

/* ---------------- roulette ---------------- */
async function spinRoulette() {
  const chart = state.chart;
  const pool = chart.items.filter(i => i.state === 'locked');
  if (!pool.length) { toast('Nothing left to spin.'); return; }
  // Server picks uniformly at random among locked tiles, excluding the
  // last 10 winners on this chart; after 10 spins they rejoin equally.
  let winner;
  try {
    const r = await api(`/api/charts/${chart.id}/spin`, { method: 'POST' });
    winner = chart.items.find(i => i.id === r.itemId);
  } catch { winner = null; }
  if (!winner) { toast('Spin failed — try again.'); return; }
  const ordered = [...chart.items].sort((a, b) => a.rank - b.rank);
  const tileEls = new Map([...document.querySelectorAll('[data-tile]')]
    .map(el => [Number(el.dataset.tile), el]));
  const finish = () => {
    document.querySelectorAll('.roulette-hit,.roulette-trail1,.roulette-trail2').forEach(el => el.classList.remove('roulette-hit','roulette-trail1','roulette-trail2'));
    const el = tileEls.get(winner.id);
    if (el) {
      el.classList.add('roulette-winner');
      el.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' });
    }
    if (state.settings.haptics && navigator.vibrate) navigator.vibrate([40, 60, 120]);
    celebrate();
    setTimeout(() => {
      document.querySelectorAll('.roulette-winner').forEach(e => e.classList.remove('roulette-winner'));
      document.querySelector('.board')?.classList.remove('spinning');
      const modal = openModal(`
        ${winner.artwork?.poster ? `<img class="detail-poster" src="${esc(winner.artwork.poster)}" alt="" onerror="this.remove()">` : ''}
        <h2>#${winner.rank} ${esc(winner.title)}</h2>
        <p class="sub">${winner.year || ''}${winner.genres?.length ? ' \u00b7 ' + esc(winner.genres.join(', ')) : ''}</p>
        ${scoreLine(winner)}
        ${winner.watchUrl ? `<a class="btn teal" href="${esc(winner.watchUrl)}" target="_blank" rel="noopener" style="text-decoration:none">\u25b6 Watch Now on Plex</a>` : ''}
        <div class="row"><button class="btn secondary" id="spin-again">Spin again</button>
        <button class="btn secondary" id="spin-close">Close</button></div>`);
      modal.querySelector('#spin-close').onclick = closeModal;
      modal.querySelector('#spin-again').onclick = () => { closeModal(); spinRoulette(); };
    }, reducedMotion() ? 150 : 650);
  };
  if (reducedMotion()) { finish(); return; }
  // Sequential sweep from rank 1 to the winner. Early winner (<25):
  // one full lap through every tile, then wrap and land on it.
  const winnerIdx = ordered.findIndex(i => i.id === winner.id);
  let sequence = ordered.slice(0, winnerIdx + 1);
  if (sequence.length < 25 && ordered.length > sequence.length)
    sequence = [...ordered, ...sequence];
  // Pacing: weights grow cubically, normalised so intervals sum to
  // 4300ms however many tiles the sweep crosses (worst case 124 tiles
  // when winner is rank 24 of 100: first interval ~20ms, last ~79ms).
  const TOTAL_MS = 4300;
  const weights = sequence.map((_, i) => 1 + 3 * Math.pow(i / Math.max(1, sequence.length - 1), 3));
  const unit = TOTAL_MS / weights.reduce((a, b) => a + b, 0);
  let step = 0, lastScroll = 0;
  const trail = [];
  document.querySelector('.board')?.classList.add('spinning');
  const tick = () => {
    if (step >= sequence.length) { finish(); return; }
    const item = sequence[step];
    const el = tileEls.get(item.id);
    if (el) {
      trail.unshift(el);
      trail.forEach((t, i) => {
        t.classList.remove('roulette-hit', 'roulette-trail1', 'roulette-trail2');
        if (i === 0) t.classList.add('roulette-hit');
        else if (i === 1) t.classList.add('roulette-trail1');
        else if (i === 2) t.classList.add('roulette-trail2');
      });
      trail.length = Math.min(trail.length, 3);
      const r = el.getBoundingClientRect();
      const now = performance.now();
      if ((r.top < 110 || r.bottom > window.innerHeight - 70) && now - lastScroll > 280) {
        lastScroll = now;
        el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    }
    if (state.settings.haptics && navigator.vibrate && step % 6 === 0) navigator.vibrate(8);
    const delay = weights[step] * unit;
    step++;
    setTimeout(tick, delay);
  };
  tick();
}

/* ---------------- settings ---------------- */
function toggleRow(id, title, checked) {
  return `<div class="toggle-row"><div><div class="t-title">${title}</div></div>
    <button class="switch" id="${id}" role="switch" aria-checked="${checked}" aria-label="${title}"></button></div>`;
}
async function viewSettings() {
  const user = state.me.user;
  const s = state.settings;
  let adminHtml = '';
  if (user.isAdmin && !user.isDemo) {
    try {
      const st = await api('/api/setup/status');
      const keyRow = (provider, label, info, getUrl) => `
        <div class="card" style="margin:10px 0;text-align:left">
          <h3 style="margin:0 0 4px">${label}</h3>
          <p class="sub">${info.set ? 'Key saved ✓' : 'No key saved.'}
            <a href="${getUrl}" target="_blank" rel="noopener" style="color:var(--gold)">Get a free key ↗</a></p>
          <input type="password" id="set-${provider}-key" placeholder="Paste new ${label} key to replace"
            autocomplete="off" autocapitalize="none" spellcheck="false" aria-label="${label} key">
          <div style="display:flex;gap:10px;margin-top:10px">
            <button class="btn small" id="set-${provider}-save" style="flex:1">Test &amp; save</button>
            ${info.set && info.source !== 'env'
              ? `<button class="btn danger small" id="set-${provider}-remove">Remove</button>` : ''}
          </div>
          <p class="sub" id="set-${provider}-msg" style="margin:8px 0 0"></p>
        </div>`;
      adminHtml = `<h2>Owner setup</h2>
        <p class="sub">Server: <b>${esc(st.serverName || 'Plex')}</b></p>
        ${keyRow('fanart', 'Fanart.tv', st.fanart, 'https://fanart.tv/get-an-api-key/')}
        ${keyRow('tmdb', 'TMDB', st.tmdb, 'https://www.themoviedb.org/settings/api')}
        <div class="field"><label for="server-url">Plex server URL override</label>
          <input type="text" id="server-url" placeholder="http://192.168.1.10:32400"
            value="${esc(st.urlOverride || '')}" autocapitalize="none" spellcheck="false">
          <button class="btn secondary small" id="server-url-save" style="margin-top:10px">Save URL</button>
          </div>`;
    } catch { adminHtml = ''; }
  }
  app.innerHTML = `<div style="max-width:640px;margin:0 auto">
    <h1>Settings</h1>
    <p class="sub">Signed in as <b>${esc(String(user.username).replace(/&amp;/g,'&'))}</b>${user.isAdmin ? ' · owner' : ''}${user.isDemo ? ' · demo' : ''}</p>
    ${toggleRow('set-sound', 'Celebration sound', s.sound)}
    ${toggleRow('set-haptics', 'Haptics', s.haptics)}
    ${toggleRow('set-motion', 'Reduced motion', s.reducedMotion)}
    <div class="field"><label for="set-birthday">Your birthday</label>
      <input type="date" id="set-birthday" value="${esc(s.birthday || '')}"></div>
    <div class="field"><label for="set-vis">New charts are</label>
      <select class="select" id="set-vis">
        <option value="users" ${s.defaultVisibility === 'users' ? 'selected' : ''}>Visible in gallery</option>
        <option value="private" ${s.defaultVisibility === 'private' ? 'selected' : ''}>Private</option>
      </select></div>
    ${user.isDemo ? '' : '<button class="btn secondary" id="sync-btn" style="width:100%">↻ Sync library &amp; my watches now</button><div id="sync-msg"></div>'}
    <button class="btn secondary" id="verify-btn" style="width:100%">Verify achievements</button><div id="verify-msg"></div>
    ${adminHtml}
    <button class="btn danger" id="logout-btn" style="width:100%">Sign out</button>
    <p class="sub" style="font-size:11px;text-align:center;margin-top:18px">This product uses the TMDB API but is not endorsed or certified by TMDB. Artwork from fanart.tv.</p>
  </div>`;

  const saveSettings = async () => {
    try { await api('/api/settings', { method: 'PUT', body: state.settings }); } catch { /* local still applies */ }
    localStorage.setItem('sp-settings', JSON.stringify(state.settings));
  };
  for (const [id, key] of [['set-sound', 'sound'], ['set-haptics', 'haptics'], ['set-motion', 'reducedMotion']]) {
    $('#' + id).onclick = (e) => {
      state.settings[key] = !state.settings[key];
      e.currentTarget.setAttribute('aria-checked', String(state.settings[key]));
      saveSettings();
    };
  }
  $('#set-birthday').onchange = (e) => { state.settings.birthday = e.target.value; saveSettings(); };
  $('#set-vis').onchange = (e) => { state.settings.defaultVisibility = e.target.value; saveSettings(); };
  $('#verify-btn').onclick = async (e) => {
    const btn = e.currentTarget; btn.disabled = true; btn.textContent = 'Verifying…';
    try {
      const r = await api('/api/achievements/verify');
      $('#verify-msg').innerHTML = r.impossible.length
        ? `<div class="error-box">${r.impossible.length} of ${r.total} not currently possible:<br>${r.impossible.map(x=>`#${x.rank} ${esc(x.name)} — ${esc(x.why)}`).join('<br>')}</div>`
        : `<div class="success-box">All ${r.total} achievements are possible with the current library.</div>`;
    } catch (err) { $('#verify-msg').innerHTML = `<div class="error-box">${esc(err.message)}</div>`; }
    btn.disabled = false; btn.textContent = 'Verify achievements';
  };
  const syncBtn = $('#sync-btn');
  if (syncBtn) syncBtn.onclick = async () => {
    syncBtn.disabled = true; syncBtn.textContent = 'Syncing…';
    try {
      const r = await api('/api/sync', { method: 'POST' });
      $('#sync-msg').innerHTML = `<div class="success-box">Synced · ${r.libraryCount} items</div>`;
      state.me.libraryCount = r.libraryCount;
    } catch (e) {
      $('#sync-msg').innerHTML = `<div class="error-box">${esc(e.message)}</div>`;
    }
    syncBtn.disabled = false; syncBtn.textContent = '↻ Sync library & my watches now';
  };
  for (const provider of ['fanart', 'tmdb']) {
    const save = $(`#set-${provider}-save`);
    if (save) save.onclick = async () => {
      const key = $(`#set-${provider}-key`).value.trim();
      const msg = $(`#set-${provider}-msg`);
      if (!key) { msg.textContent = 'Paste a key first.'; return; }
      msg.textContent = 'Testing & saving…';
      try {
        const r = await api('/api/setup/keys', { method: 'POST', body: { [provider + 'Key']: key } });
        const result = r.results[provider];
        if (result?.ok) { toast('Key saved'); viewSettings(); }
        else msg.textContent = '✗ ' + (result?.message || 'Key rejected.');
      } catch (e) { msg.textContent = '✗ ' + e.message; }
    };
    const remove = $(`#set-${provider}-remove`);
    if (remove) remove.onclick = () => confirmModal(
      `Remove the ${provider === 'fanart' ? 'Fanart.tv' : 'TMDB'} key?`,
      'New tiles will use poster art.',
      'Remove key', async () => {
        await api(`/api/setup/keys/${provider}`, { method: 'DELETE' });
        toast('Key removed.');
        viewSettings();
      });
  }
  const urlSave = $('#server-url-save');
  if (urlSave) urlSave.onclick = async () => {
    try {
      const r = await api('/api/setup/server-url', { method: 'POST',
        body: { url: $('#server-url').value.trim() } });
      toast('Server URL saved.');
    } catch (e) { toast(e.message); }
  };
  $('#logout-btn').onclick = async () => {
    await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
    state.me = null; state.chart = null;
    await boot();
  };
}

/* ---------------- boot ---------------- */
async function boot(afterLogin = false) {
  try {
    state.me = await api('/api/me');
  } catch {
    app.innerHTML = '<div class="error-box">Server unreachable. Reload to try again.</div>';
    return;
  }
  $('#demo-badge').hidden = !(state.me.demoMode || state.me.user?.isDemo);
  const saved = JSON.parse(localStorage.getItem('sp-settings') || '{}');
  state.settings = { ...state.settings, ...saved, ...(state.me.user?.settings || {}) };
  if (!state.me.user) { navigate('login'); return; }
  $('#topnav').hidden = false; $('#menu-btn').hidden = false;
  if (state.me.needsSetup) { navigate('wizard'); return; }
  navigate('home');
}
window.navigate = navigate;
boot();

async function loadTrivia(chart, item, el) {
  if (!el) return;
  try {
    const r = await api(`/api/charts/${chart.id}/items/${item.id}/trivia`);
    if (!r.fact) return;
    el.innerHTML = `<b>Did you know?</b> ${esc(r.fact)}` +
      (r.source ? ` <a href="${esc(r.source)}" target="_blank" rel="noopener">Wikipedia</a>` : '');
    el.hidden = false;
  } catch {}
}

/* ---------------- achievements poster ---------------- */
function fmtDate(sec){ return sec ? new Date(sec*1000).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}) : 'Earned'; }
async function viewAchievements() {
  loading('Loading achievements…');
  let data;
  try { data = await api('/api/achievements'); }
  catch (e) { $('#app').innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
  const pct = data.scratched;
  $('#app').innerHTML = `
    <div class="board"><div class="plaque">
      <div class="plaque-eyebrow">✦ ACHIEVEMENTS ✦</div>
      <div class="plaque-title">The Hundred Badges</div>
      <div class="plaque-rule"></div>
      <div class="goal-line">SCRATCHED <span class="goal-pct">${pct}%</span></div>
      <div class="goal-bar"><div style="width:${pct}%"></div></div>
      <p class="sub">${data.earned} of 100 earned</p>
    </div>
    <div class="tiles ach-tiles">
      ${data.achievements.map(a => `
        <button class="tile ach-tile ${a.state}" data-ach="${a.id}">
          <div class="tile-face">
            ${a.state==='scratched'
              ? badgeArt(a,false)
              : a.state==='ready'
                ? `<div class="ach-foil"><span>SCRATCH</span></div>`
                : `<div class="ach-locked">?</div>`}
            <span class="rank">${a.rank}</span>
          </div>
          <div class="tile-title">${esc(a.name)}</div>
          <div class="tile-year">${a.state==='locked'
            ? `${a.progress}/${a.target}` : a.state==='ready' ? 'Ready!'
            : a.tierLabel ? `${a.tierLabel}${a.maxed?'':' · '+a.progress+'/'+a.target}` : fmtDate(a.earnedAt)}</div>
        </button>`).join('')}
    </div></div>`;
  document.querySelectorAll('[data-ach]').forEach(el => {
    el.onclick = () => {
      const a = data.achievements.find(x => x.id === el.dataset.ach);
      if (a.state === 'ready') openAchievementScratch(a);
      else openAchievementDetail(a);
    };
  });
}

function badgeArt(a, big) {
  const tier = a.tierLabel ? ' tier-'+a.tierLabel.toLowerCase() : '';
  return `<img class="badge-img${tier}" src="/badge/${a.rank}.webp?v=20" alt="${esc(a.name)} badge" loading="lazy">`;
}

function achievementArt(a) {
  const thumb = a.notable?.backdrop || a.notable?.logo;
  return `<div class="sticker ach-plain"><div class="ach-big-badge">${badgeArt(a,true)}</div>
    ${thumb?`<img class="ach-notable-thumb" src="${esc(thumb)}" alt="" onerror="this.remove()">`:''}</div>`;
}
function openAchievementDetail(a) {
  const modal = openModal(`
    <h2>${esc(a.name)}</h2>
    <p class="sub">${esc(a.desc)}</p>
    <div class="scratch-stage" style="width:min(64vw,260px)">${a.state==='locked'?'<div class="sticker ach-plain"><div class="ach-big-badge ach-locked">?</div></div>':achievementArt(a)}</div>
    ${a.notable?`<p class="score-line">Earned with <b>${esc(a.notable.title)}</b></p>`:''}
    <p class="score-line">${a.tierLabel?`${a.tierLabel}${a.maxed?' — maxed':` · ${a.progress} / ${a.target} to ${a.nextLabel}`}`:a.state==='scratched'?`Earned ${fmtDate(a.earnedAt)}`:`${a.progress} / ${a.target}`}</p>
    ${a.list?`<div class="ach-list">${a.list.map(l=>`<div class="ach-list-row${l.watched?' done':''}"><span>${l.watched?'✓':'○'}</span> ${esc(l.title)}${l.year?` (${l.year})`:''}</div>`).join('')}</div>`:''}
    <button class="btn secondary" id="ach-close">Close</button>`);
  modal.querySelector('#ach-close').onclick = closeModal;
}
function openAchievementScratch(a) {
  const modal = openModal(`
    <h2>${esc(a.name)}</h2>
    <p class="sub">${esc(a.desc)}</p>
    <div class="scratch-stage">${achievementArt(a)}<canvas id="scratch-canvas"></canvas></div>
    <p class="sub" id="scratch-pct">0% scratched</p>
    ${a.notable?`<p class="score-line" id="ach-notable" hidden>Earned with <b>${esc(a.notable.title)}</b></p>`:''}
    ${a.list?`<div class="ach-list" id="ach-reveal-list" hidden>${a.list.map(l=>`<div class="ach-list-row${l.watched?' done':''}"><span>${l.watched?'✓':'○'}</span> ${esc(l.title)}${l.year?` (${l.year})`:''}</div>`).join('')}</div>`:''}
    <button class="btn secondary" id="scratch-reveal">Reveal it for me</button>
    <button class="btn secondary" id="scratch-close">Close</button>`);
  modal.querySelector('#scratch-close').onclick = closeModal;
  const canvas = modal.querySelector('#scratch-canvas');
  const stage = modal.querySelector('.scratch-stage');
  const size = stage.clientWidth;
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0,0,size,size);
  grad.addColorStop(0,'#e8c476'); grad.addColorStop(.45,'#d9a94f');
  grad.addColorStop(.8,'#b57f2a'); grad.addColorStop(1,'#e8c476');
  ctx.fillStyle = grad; ctx.fillRect(0,0,size,size);
  ctx.fillStyle = 'rgba(90,60,8,.5)';
  ctx.font = `900 ${Math.round(size*.09)}px Georgia,serif`;
  ctx.textAlign = 'center';
  ctx.fillText('SCRATCH!', size/2, size/2);
  ctx.globalCompositeOperation = 'destination-out';
  let revealed=false, scratching=false, last=null, moves=0;
  const finish = async () => {
    if (revealed) return; revealed = true;
    modal.querySelector('#scratch-pct').textContent = 'Revealed!';
    modal.querySelector('#scratch-close').hidden = true;
    const nb = modal.querySelector('#ach-notable'); if (nb) nb.hidden = false;
    const rl = modal.querySelector('#ach-reveal-list'); if (rl) rl.hidden = false;
    canvas.style.transition='opacity .5s'; canvas.style.opacity='0';
    celebrate();
    try { await api(`/api/achievements/${a.id}/scratch`,{method:'POST'}); }
    catch(e){ toast(e.message); }
    const b = modal.querySelector('#scratch-reveal');
    b.textContent = 'Back to the poster';
    b.onclick = () => { closeModal(); viewAchievements(); };
  };
  const scratchAt = (x,y) => {
    if (revealed) return;
    ctx.lineWidth=size*.14; ctx.lineCap='round'; ctx.lineJoin='round';
    ctx.beginPath(); ctx.moveTo(last?last.x:x,last?last.y:y); ctx.lineTo(x,y); ctx.stroke();
    last={x,y};
    if (++moves % 6 === 0) {
      const data=ctx.getImageData(0,0,size,size).data;
      let clear=0,total=0;
      for(let i=3;i<data.length;i+=64){total++;if(data[i]<40)clear++;}
      const pct=Math.round(100*clear/total);
      modal.querySelector('#scratch-pct').textContent=`${pct}% scratched`;
      if (pct>=60) finish();
    }
  };
  const pos=e=>{const r=canvas.getBoundingClientRect();
    return{x:(e.clientX-r.left)*size/r.width,y:(e.clientY-r.top)*size/r.height};};
  canvas.addEventListener('pointerdown',e=>{scratching=true;last=null;
    canvas.setPointerCapture(e.pointerId);const p=pos(e);scratchAt(p.x,p.y);});
  canvas.addEventListener('pointermove',e=>{if(scratching){const p=pos(e);scratchAt(p.x,p.y);}});
  canvas.addEventListener('pointerup',()=>{scratching=false;last=null;});
  canvas.addEventListener('pointercancel',()=>{scratching=false;last=null;});
  modal.querySelector('#scratch-reveal').onclick = finish;
}
