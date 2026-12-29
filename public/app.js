'use strict';
/* Scratch Poster frontend — vanilla JS, touch-first. */
const $ = (sel, el = document) => el.querySelector(sel);
const app = $('#app');
const state = {
  me: null, view: 'home', chart: null, genres: [],
  settings: { sound: true, haptics: true, reducedMotion: false, defaultVisibility: 'users' },
};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const reducedMotion = () => state.settings.reducedMotion ||
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

async function api(path, opts = {}) {
  const res = await fetch(path, {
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
document.querySelectorAll('#topnav button').forEach(b => {
  b.onclick = () => navigate(b.dataset.nav);
});
$('#brand').onclick = () => navigate(state.me?.user ? 'home' : 'login');

function navigate(view, arg) {
  if (!state.me?.user && view !== 'login') view = 'login';
  setNav(view);
  window.scrollTo(0, 0);
  ({ login: viewLogin, home: viewHome, create: viewCreate, gallery: viewGallery,
     settings: viewSettings, board: () => viewBoard(arg), wizard: viewWizard }[view] || viewHome)();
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
  layers.push(`<div class="title-tile">${esc(item.title)}</div>`);
  if (a.poster) layers.push(`<img class="poster" src="${esc(a.poster)}" alt="" loading="eager" onerror="this.remove()">`);
  if (a.backdrop) layers.push(`<img class="poster" src="${esc(a.backdrop)}" alt="" loading="eager" onerror="this.remove()">`);
  if (a.clearart) layers.push(`<img class="clearart" src="${esc(a.clearart)}" alt="" loading="eager" onerror="this.remove()">`);
  if (a.logo) layers.push(`<img class="logo" src="${esc(a.logo)}" alt="" loading="eager" onerror="this.remove()">`);
  return `<div class="sticker" style="${bg}">${layers.join('')}</div>`;
}

/* ---------------- login ---------------- */
function viewLogin() {
  $('#topnav').hidden = true;
  const demoBtn = state.me?.demoAvailable
    ? `<button class="btn teal" id="demo-btn">▶ Try the demo board</button>
       <p class="sub">Demo data, no keys needed. Your real library appears after Plex login.</p>` : '';
  app.innerHTML = `<div class="login-wrap">
    <div class="login-poster">
      <div class="best">BEST</div><div class="hundred">100</div>
      <div class="films">FILMS ON YOUR SERVER</div>
    </div>
    <p class="sub">Watch them. Scratch them off. Reveal the sticker.</p>
    ${state.me?.demoMode ? '' : '<button class="btn" id="plex-btn">Log in with Plex</button>'}
    ${demoBtn}
    <div id="login-msg"></div>
  </div>`;
  const plexBtn = $('#plex-btn');
  if (plexBtn) plexBtn.onclick = plexLogin;
  const demo = $('#demo-btn');
  if (demo) demo.onclick = async () => {
    try {
      await api('/api/auth/demo', { method: 'POST' });
      await boot(true);
    } catch (e) { $('#login-msg').innerHTML = `<div class="error-box">${esc(e.message)}</div>`; }
  };
}
async function plexLogin() {
  const msg = $('#login-msg');
  try {
    msg.innerHTML = '<p class="sub">Opening Plex sign-in…</p>';
    const { pinId, authUrl } = await api('/api/auth/pin', { method: 'POST' });
    window.open(authUrl, '_blank');
    msg.innerHTML = `<p class="sub">Finish signing in on the Plex tab, then come back here.
      Waiting…</p><div class="spinner"></div>`;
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
function keyFieldHtml(provider, label, getUrl, hint) {
  return `<div class="card" style="text-align:left;margin:12px 0">
    <h3 style="margin:0 0 4px">${label}</h3>
    <p class="sub" style="margin-bottom:10px">${hint}</p>
    <p><a href="${getUrl}" target="_blank" rel="noopener" style="color:var(--gold);font-weight:700">
      Get a free key ↗</a> <span class="sub">(free, no card — an upgrade/payment screen means the wrong menu, back out)</span></p>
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
    <h1>🎬 One-time setup</h1>
    <p class="sub">You're the owner of this Scratch Poster${status.serverName ? `, connected to <b>${esc(status.serverName)}</b>` : ''}.
    Two free keys unlock the iconic clearart/logo stickers. Keys are stored encrypted on your
    server, never shown again, and nobody else ever sees this screen.</p>
    ${keyFieldHtml('fanart', 'Fanart.tv', 'https://fanart.tv/get-an-api-key/',
      'Transparent clearart + logos — the sticker art itself.')}
    ${keyFieldHtml('tmdb', 'TMDB', 'https://www.themoviedb.org/settings/api',
      'Logos + textless backdrops. Choose “personal use” when asked.')}
    <button class="btn" id="wizard-save" style="width:100%">Save keys &amp; start scratching</button>
    <button class="btn secondary" id="wizard-skip" style="width:100%;margin-top:10px">
      Skip — poster stickers only</button>
    <p class="sub" style="text-align:center;margin-top:10px">You can add or change keys any time in Settings.</p>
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
        toast('One key was rejected — check Settings to retry it.');
      } else toast('Keys saved. Sticker art unlocked! ✦');
      navigate('home');
    } catch (e) { errorView(e, viewWizard); }
  };
  $('#wizard-skip').onclick = async () => {
    try { await api('/api/setup/skip', { method: 'POST' }); } catch { /* non-fatal */ }
    toast('Poster stickers it is. Add keys later in Settings.');
    navigate('home');
  };
}

/* ---------------- chart cards / home / gallery ---------------- */
function chartCardHtml(c, { showOwner = false } = {}) {
  return `<div class="card chart-card">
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
  root.querySelectorAll('[data-fav]').forEach(b => b.onclick = async (e) => {
    e.stopPropagation();
    await api(`/api/charts/${b.dataset.fav}/favourite`, { method: 'POST' }).catch(() => {});
    navigate(state.view);
  });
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
    ${readyTotal ? `· <b style="color:var(--gold)">${readyTotal} tile${readyTotal === 1 ? '' : 's'} glowing gold, ready to scratch!</b>` : ''}</p>
    ${data.charts.length ? listToolbarHtml('home') + '<div class="chart-grid" id="home-grid"></div>'
      : `<div class="empty"><span class="big">🎞️</span>
         <p>No chart yet. Pick your categories and we'll build your Top 100
         from what's actually on the server.</p>
         <button class="btn" onclick="navigate('create')">Create my Top 100</button></div>`}`;
  if (data.charts.length) {
    wireListToolbar('home', data.charts, list => {
      const grid = $('#home-grid');
      grid.innerHTML = list.length ? list.map(c => chartCardHtml(c)).join('')
        : '<div class="empty">No charts match that search.</div>';
      wireChartCards(grid);
    });
  }
}

async function viewGallery() {
  loading('Loading everyone\'s boards…');
  let data;
  try { data = await api('/api/gallery'); } catch (e) { return errorView(e, viewGallery); }
  app.innerHTML = `<h1>Gallery</h1>
    <p class="sub">Admire everyone's progress — view only, no scratching other people's foil.</p>
    ${data.charts.length ? listToolbarHtml('gal') + '<div class="chart-grid" id="gal-grid"></div>'
      : `<div class="empty"><span class="big">🏆</span>
         <p>Nobody else has a public chart yet. When family members log in and
         make one, it'll show up here.</p></div>`}`;
  if (data.charts.length) {
    wireListToolbar('gal', data.charts, list => {
      const grid = $('#gal-grid');
      grid.innerHTML = list.length ? list.map(c => chartCardHtml(c, { showOwner: true })).join('')
        : '<div class="empty">No charts match that search.</div>';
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
  const decadeState = new Set();
  const toggles = { includeSeen: false, includeTv: false };

  app.innerHTML = `<h1>New Top 100</h1>
    <p class="sub">Ranked by IMDb + Rotten Tomatoes, boosted when server users
    gave a film 4+ stars. Only what's on the server counts.</p>
    <div class="field"><label for="chart-title">Chart name</label>
      <input type="text" id="chart-title" placeholder="My Top 100" maxlength="60"></div>
    <fieldset class="field"><legend>Genres — tap to include, tap again to exclude</legend>
      <div class="chips" id="genre-chips">
        ${state.genres.map(g => `<button class="chip ${genreState.get(g.name) === 'exc' ? 'exc' : ''}"
          data-genre="${esc(g.name)}">${esc(g.name)} · ${g.count}</button>`).join('')}
      </div></fieldset>
    <fieldset class="field"><legend>Decades (none selected = all)</legend>
      <div class="chips" id="decade-chips">
        ${decades.map(d => `<button class="chip" data-decade="${d}">${d}s</button>`).join('')}
      </div></fieldset>
    <div class="field"><label for="max-rating">Highest content rating</label>
      <select class="select" id="max-rating">
        <option value="">No limit</option><option value="G">G</option>
        <option value="PG">PG</option><option value="PG-13">PG-13</option>
        <option value="R">R</option>
      </select></div>
    <div class="toggle-row"><div><div class="t-title">Include films I've already seen</div>
      <div class="t-sub">Off = only new-to-you films. Included seen films still need a rewatch to scratch.</div></div>
      <button class="switch" id="tg-seen" role="switch" aria-checked="false" aria-label="Include seen"></button></div>
    <div class="toggle-row"><div><div class="t-title">Include TV series</div>
      <div class="t-sub">Watching all of Season 1 counts as completing the tile.</div></div>
      <button class="switch" id="tg-tv" role="switch" aria-checked="false" aria-label="Include TV"></button></div>
    <p class="preview-count" id="preview">Counting…</p>
    <button class="btn" id="create-btn" style="width:100%">Generate my chart ✦</button>
    <div id="create-msg"></div>`;

  const filters = () => ({
    genresInclude: [...genreState.entries()].filter(([, v]) => v === 'inc').map(([k]) => k),
    genresExclude: [...genreState.entries()].filter(([, v]) => v === 'exc').map(([k]) => k),
    decades: [...decadeState],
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
          ? `${r.eligible} eligible — your chart will have ${r.chartSize} tiles.`
          : 'Nothing matches those filters. Loosen a category or two.';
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
      chip.textContent = `${name}${next === 'inc' ? ' ✓' : next === 'exc' ? ' ✗' : ''}`;
      updatePreview();
    };
    if (genreState.get(chip.dataset.genre) === 'exc') chip.textContent += ' ✗';
  });
  document.querySelectorAll('#decade-chips .chip').forEach(chip => {
    chip.onclick = () => {
      const d = Number(chip.dataset.decade);
      decadeState.has(d) ? decadeState.delete(d) : decadeState.add(d);
      chip.className = 'chip' + (decadeState.has(d) ? ' inc' : '');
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
      toast('Your poster is ready. Go watch something! 🍿');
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

async function viewBoard(chartId) {
  loading('Unrolling your poster…');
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
  chart.items.forEach((item, i) => {
    if (i === 40) {
      tiles.push(`<div class="centre-block" aria-hidden="true">
        <div class="cam">🎥</div><div class="best">BEST</div>
        <div class="hundred">${chart.total}</div>
        <div class="films">${chart.filters?.includeTv ? 'FILMS &amp; SHOWS' : 'MOVIES'}</div>
        <div class="pct">${chart.scratched} scratched · ${chart.progressPct}%</div>
      </div>`);
    }
    tiles.push(tileHtml(item, chart));
  });
  app.innerHTML = `
    <div class="board-head">
      <h1>${esc(chart.title)}</h1>
      ${chart.mine ? `<button class="btn teal small" id="roulette-btn">🎡 Roulette</button>
        <button class="btn secondary small" id="refresh-btn">↻ Check watches</button>` : ''}
    </div>
    <p class="sub">${chart.mine ? 'Gold-glowing tiles are ready — tap and scratch!'
      : `${esc(chart.owner?.username || 'Someone')}'s board · view only`}
      · ${chart.scratched}/${chart.total} scratched (${chart.progressPct}%)
      ${chart.ready ? `· <b style="color:var(--gold)">${chart.ready} ready!</b>` : ''}</p>
    <div class="progress-track"><div class="progress-fill" style="width:${chart.progressPct}%"></div></div>
    <div class="board"><div class="tiles">${tiles.join('')}</div></div>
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
  const rouletteBtn = $('#roulette-btn');
  if (rouletteBtn) rouletteBtn.onclick = spinRoulette;
  const refreshBtn = $('#refresh-btn');
  if (refreshBtn) refreshBtn.onclick = async () => {
    refreshBtn.disabled = true; refreshBtn.textContent = 'Checking Plex…';
    try {
      const before = state.chart.ready;
      state.chart = (await api(`/api/charts/${chart.id}/refresh`, { method: 'POST' })).chart;
      renderBoard(true);
      const gained = state.chart.ready - before;
      toast(gained > 0 ? `✦ ${gained} new tile${gained === 1 ? '' : 's'} glowing gold!`
        : 'All caught up. Watch something, then check again.');
    } catch (e) { toast(e.message); renderBoard(true); }
  };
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
    'The chart and its scratch progress go away. Nothing on Plex is touched.',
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
  return root.querySelector('.modal');
}
function closeModal() { $('#modal-root').innerHTML = ''; }
function confirmModal(title, body, actionLabel, onConfirm) {
  const modal = openModal(`<h2>${esc(title)}</h2><p class="sub">${esc(body)}</p>
    <div class="row"><button class="btn secondary" id="cf-cancel">Keep it</button>
    <button class="btn danger" id="cf-ok">${esc(actionLabel)}</button></div>`);
  modal.querySelector('#cf-cancel').onclick = closeModal;
  modal.querySelector('#cf-ok').onclick = async () => { closeModal(); await onConfirm(); };
}

function scoreLine(item) {
  if (!item.score) return '<p class="score-line">No IMDb / Rotten Tomatoes score on Plex for this one.</p>';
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
      ? `<div class="scratch-stage" style="width:min(64vw,260px)">${stickerHtml(item)}</div>
         <p class="sub">Scratched! ✦</p>`
      : poster ? `<img class="detail-poster" src="${esc(poster)}" alt="" onerror="this.remove()">` : ''}
    ${scoreLine(item)}
    ${item.type === 'show' && item.progressLabel
      ? `<p class="score-line">Season 1 progress: <b>${esc(item.progressLabel)}</b></p>` : ''}
    ${item.state === 'locked' && chart.mine
      ? `<p class="sub">${item.type === 'show'
          ? 'Watch all of Season 1 on Plex and this tile turns gold.'
          : 'Watch it on Plex and this tile turns gold, ready to scratch.'}</p>` : ''}
    ${item.watchUrl ? `<a class="btn teal" href="${esc(item.watchUrl)}" target="_blank" rel="noopener"
        style="text-decoration:none">▶ Watch Now on Plex</a>` : ''}
    ${state.me.user.isDemo && chart.mine && item.state !== 'scratched'
      ? `<button class="btn" id="demo-watch">${item.type === 'show'
          ? 'Demo: watch next S1 episode' : 'Demo: simulate watching'}</button>` : ''}
    <button class="btn secondary" id="detail-close">Close</button>`);
  modal.querySelector('#detail-close').onclick = closeModal;
  const dw = modal.querySelector('#demo-watch');
  if (dw) dw.onclick = async () => {
    try {
      state.chart = (await api(`/api/charts/${chart.id}/items/${item.id}/demo-watch`,
        { method: 'POST' })).chart;
      closeModal(); renderBoard(true);
      const updated = state.chart.items.find(i => i.id === item.id);
      if (updated.state === 'ready') toast('✦ Gold! Tap the tile and scratch it off.');
    } catch (e) { toast(e.message); }
  };
}

/* ---------------- scratch-off ---------------- */
function openScratch(item) {
  const chart = state.chart;
  const modal = openModal(`
    <h2>✦ #${item.rank} ${esc(item.title)}</h2>
    <p class="sub">You watched it — now scratch the foil off with your finger!</p>
    <div class="scratch-stage">${stickerHtml(item)}<canvas id="scratch-canvas"></canvas></div>
    <p class="sub" id="scratch-pct">0% scratched</p>
    <button class="btn secondary" id="scratch-reveal">Reveal it for me</button>
    <button class="btn secondary" id="scratch-close">Later</button>`);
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
    modal.querySelector('#scratch-pct').textContent = 'Revealed! ✦';
    const revealBtn = modal.querySelector('#scratch-reveal');
    revealBtn.textContent = 'Back to the poster';
    revealBtn.onclick = () => { closeModal(); renderBoard(true); };
  };
  const scratchAt = (x, y) => {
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
      if (pct >= 42) finish();
    }
  };
  const pos = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * size / r.width, y: (e.clientY - r.top) * size / r.height };
  };
  canvas.addEventListener('pointerdown', e => { scratching = true; last = null; canvas.setPointerCapture(e.pointerId); const p = pos(e); scratchAt(p.x, p.y); });
  canvas.addEventListener('pointermove', e => { if (scratching) { const p = pos(e); scratchAt(p.x, p.y); } });
  canvas.addEventListener('pointerup', () => { scratching = false; last = null; });
  modal.querySelector('#scratch-reveal').onclick = finish;
}

/* ---------------- roulette ---------------- */
function spinRoulette() {
  const chart = state.chart;
  const pool = chart.items.filter(i => i.state === 'locked');
  if (!pool.length) { toast('Nothing left to spin for — everything is ready or scratched!'); return; }
  const winner = pool[Math.floor(Math.random() * pool.length)];
  const tileEls = new Map([...document.querySelectorAll('[data-tile]')]
    .map(el => [Number(el.dataset.tile), el]));
  const steps = reducedMotion() ? 6 : 34 + Math.floor(Math.random() * 10);
  let step = 0, delay = 55;
  const tick = () => {
    document.querySelectorAll('.roulette-hit').forEach(el => el.classList.remove('roulette-hit'));
    const isLast = step >= steps;
    const item = isLast ? winner : pool[Math.floor(Math.random() * pool.length)];
    const el = tileEls.get(item.id);
    if (el) {
      el.classList.add(isLast ? 'roulette-winner' : 'roulette-hit');
      el.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' });
    }
    if (state.settings.haptics && navigator.vibrate) navigator.vibrate(12);
    if (isLast) {
      celebrate();
      setTimeout(() => {
        document.querySelectorAll('.roulette-winner').forEach(e => e.classList.remove('roulette-winner'));
        const modal = openModal(`
          <h2>🎡 The wheel has spoken</h2>
          ${winner.artwork?.poster ? `<img class="detail-poster" src="${esc(winner.artwork.poster)}" alt="" onerror="this.remove()">` : ''}
          <h2>#${winner.rank} ${esc(winner.title)}</h2>
          <p class="sub">${winner.year || ''}${winner.genres?.length ? ' · ' + esc(winner.genres.join(', ')) : ''}</p>
          ${scoreLine(winner)}
          ${winner.watchUrl ? `<a class="btn teal" href="${esc(winner.watchUrl)}" target="_blank" rel="noopener" style="text-decoration:none">▶ Watch Now on Plex</a>` : ''}
          <div class="row"><button class="btn secondary" id="spin-again">Spin again</button>
          <button class="btn secondary" id="spin-close">Close</button></div>`);
        modal.querySelector('#spin-close').onclick = closeModal;
        modal.querySelector('#spin-again').onclick = () => { closeModal(); spinRoulette(); };
      }, reducedMotion() ? 150 : 650);
      return;
    }
    step++;
    delay *= 1.13; // ease out: fast, then slower and slower
    setTimeout(tick, delay);
  };
  tick();
}

/* ---------------- settings ---------------- */
function toggleRow(id, title, sub, checked) {
  return `<div class="toggle-row"><div><div class="t-title">${title}</div>
    <div class="t-sub">${sub}</div></div>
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
          <p class="sub">${info.set
            ? `Key saved: <b>${esc(info.masked)}</b>${info.source === 'env' ? ' (from environment override)' : ''}`
            : 'No key yet — poster stickers only for this source.'}
            <a href="${getUrl}" target="_blank" rel="noopener" style="color:var(--gold)">Get a free key ↗</a></p>
          <input type="text" id="set-${provider}-key" placeholder="Paste new ${label} key to replace"
            autocomplete="off" autocapitalize="none" spellcheck="false" aria-label="${label} key">
          <div style="display:flex;gap:10px;margin-top:10px">
            <button class="btn small" id="set-${provider}-save" style="flex:1">Test &amp; save</button>
            ${info.set && info.source !== 'env'
              ? `<button class="btn danger small" id="set-${provider}-remove">Remove</button>` : ''}
          </div>
          <p class="sub" id="set-${provider}-msg" style="margin:8px 0 0"></p>
        </div>`;
      adminHtml = `<h2>Owner setup</h2>
        <p class="sub">Server: <b>${esc(st.serverName || 'Plex')}</b> ·
          ${esc(st.effectiveUrl || 'not discovered yet')}</p>
        ${keyRow('fanart', 'Fanart.tv', st.fanart, 'https://fanart.tv/get-an-api-key/')}
        ${keyRow('tmdb', 'TMDB', st.tmdb, 'https://www.themoviedb.org/settings/api')}
        <div class="field"><label for="server-url">Plex server URL override (optional, LAN)</label>
          <input type="text" id="server-url" placeholder="${esc(st.discoveredUrl || 'http://192.168.1.10:32400')}"
            value="${esc(st.urlOverride || '')}" autocapitalize="none" spellcheck="false">
          <button class="btn secondary small" id="server-url-save" style="margin-top:10px">Save URL</button>
          <p class="sub">Leave blank to use the address discovered from Plex.</p></div>`;
    } catch { adminHtml = ''; }
  }
  app.innerHTML = `<div style="max-width:640px;margin:0 auto">
    <h1>Settings</h1>
    <p class="sub">Signed in as <b>${esc(user.username)}</b>${user.isAdmin ? ' · owner' : ''}${user.isDemo ? ' · demo' : ''}</p>
    ${toggleRow('set-sound', 'Celebration sound', 'Little fanfare when a sticker is revealed.', s.sound)}
    ${toggleRow('set-haptics', 'Haptics', 'Vibrate on scratch, roulette and reveals.', s.haptics)}
    ${toggleRow('set-motion', 'Reduced motion', 'Calmer roulette, no confetti.', s.reducedMotion)}
    <div class="field"><label for="set-vis">New charts are</label>
      <select class="select" id="set-vis">
        <option value="users" ${s.defaultVisibility === 'users' ? 'selected' : ''}>Visible in gallery</option>
        <option value="private" ${s.defaultVisibility === 'private' ? 'selected' : ''}>Private</option>
      </select></div>
    ${user.isDemo ? '' : '<button class="btn secondary" id="sync-btn" style="width:100%">↻ Sync library &amp; my watches now</button><div id="sync-msg"></div>'}
    ${adminHtml}
    <h2>About</h2>
    <p class="sub">Scratch Poster v1 · Top 100 from your own Plex server.
    This product uses the TMDB API but is not endorsed or certified by TMDB.
    Artwork also from fanart.tv. All free-tier — nothing bills, ever.</p>
    <button class="btn danger" id="logout-btn" style="width:100%">Sign out</button>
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
  $('#set-vis').onchange = (e) => { state.settings.defaultVisibility = e.target.value; saveSettings(); };
  const syncBtn = $('#sync-btn');
  if (syncBtn) syncBtn.onclick = async () => {
    syncBtn.disabled = true; syncBtn.textContent = 'Syncing…';
    try {
      const r = await api('/api/sync', { method: 'POST' });
      $('#sync-msg').innerHTML = `<div class="success-box">Synced — ${r.libraryCount} items in the library.</div>`;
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
        if (result?.ok) { toast('Key saved ✦'); viewSettings(); }
        else msg.textContent = '✗ ' + (result?.message || 'Key rejected.');
      } catch (e) { msg.textContent = '✗ ' + e.message; }
    };
    const remove = $(`#set-${provider}-remove`);
    if (remove) remove.onclick = () => confirmModal(
      `Remove the ${provider === 'fanart' ? 'Fanart.tv' : 'TMDB'} key?`,
      'Stickers already resolved stay. New tiles fall back to poster art until a key is added again.',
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
      toast(`Server URL: ${r.effectiveUrl || 'discovered from Plex'}`);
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
    app.innerHTML = '<div class="error-box">Could not reach the Scratch Poster server. ' +
      'Check it is running, then reload.</div>';
    return;
  }
  $('#demo-badge').hidden = !(state.me.demoMode || state.me.user?.isDemo);
  const saved = JSON.parse(localStorage.getItem('sp-settings') || '{}');
  state.settings = { ...state.settings, ...saved, ...(state.me.user?.settings || {}) };
  if (!state.me.user) { navigate('login'); return; }
  $('#topnav').hidden = false;
  if (state.me.needsSetup && afterLogin) { navigate('wizard'); return; }
  navigate('home');
}
window.navigate = navigate;
boot();
