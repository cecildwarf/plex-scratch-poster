'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { openDb, makeCipher } = require('./src/db');
const logic = require('./src/logic');
const plex = require('./src/plex');
const { resolveArtwork } = require('./src/artwork');
const { fetchTrivia } = require('./src/trivia');
const { ACHIEVEMENTS, buildStats, possibleCheck } = require('./src/achievements');
const BADGES = require('./src/badge-data');
const { demoItems } = require('./src/demo');
const LOGO_ASSETS = require('./src/logo-data');

const PORT = Number(process.env.PORT) || 3020;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
// Env vars are optional overrides only — nothing here is required.
// Normal setup: first Plex login claims the app, wizard collects free keys.
// DEMO_MODE=1 forces demo-only (no Plex login) for playtesting.
const ENV_PLEX_URL = (process.env.PLEX_URL || '').replace(/\/$/, '');
const ENV_ADMIN_TOKEN = process.env.PLEX_ADMIN_TOKEN || '';
const DEMO_MODE = process.env.DEMO_MODE === '1';

const db = openDb(DATA_DIR);

// SESSION_SECRET: env preferred; otherwise a persistent random file in DATA_DIR
// (never in the repo), so tokens stay decryptable across restarts.
function loadSecret() {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  const file = path.join(DATA_DIR, '.session-secret');
  try { return fs.readFileSync(file, 'utf8').trim(); } catch { /* create below */ }
  const secret = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(file, secret, { mode: 0o600 });
  console.warn('[scratch-poster] SESSION_SECRET not set; generated one in DATA_DIR.');
  return secret;
}
const cipher = makeCipher(loadSecret());

function kvGet(key) {
  const row = db.prepare('SELECT value FROM kv WHERE key=?').get(key);
  return row ? row.value : null;
}
function kvSet(key, value) {
  db.prepare('INSERT INTO kv(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value')
    .run(key, String(value));
}
let CLIENT_ID = process.env.PLEX_CLIENT_ID || kvGet('client_id');
if (!CLIENT_ID) { CLIENT_ID = crypto.randomUUID(); kvSet('client_id', CLIENT_ID); }

const nowSec = () => Math.floor(Date.now() / 1000);
function ledger(userId,kind,chartId,guid,rank,extra={}) {
  try { db.prepare(`INSERT OR IGNORE INTO achievement_ledger
    (user_id,kind,chart_id,guid,rank,title,year,type,score,boost,genres_json,content_rating,at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(userId,kind,chartId||0,guid||'',rank||0,
    extra.title||null,extra.year||null,extra.type||null,extra.score||null,extra.boost||0,
    JSON.stringify(extra.genres||[]),extra.contentRating||null,extra.at||nowSec()); } catch {}
}
function ledgerScratch(userId,chartId,item) {
  const lib=db.prepare('SELECT genres_json,content_rating FROM library_items WHERE guid=?').get(item.guid);
  const sc=JSON.parse(item.score_json||'null');
  ledger(userId,'scratch',chartId,item.guid,item.rank,{title:item.title,year:item.year,type:item.type,
    score:sc?.total||null,boost:sc?.boost||0,genres:JSON.parse(lib?.genres_json||'[]'),
    contentRating:lib?.content_rating||null,at:item.scratched_at||nowSec()});
  ledger(userId,'unlock',chartId,item.guid,item.rank,{at:item.unlocked_at||nowSec()});
}

// ---------- app config (keys encrypted in SQLite, env = optional override) ----------
function storedKey(name) {
  const enc = kvGet(`key_${name}_enc`);
  return enc ? cipher.decrypt(enc) : null;
}
function effectiveKey(name) {
  const env = name === 'fanart' ? process.env.FANART_API_KEY : process.env.TMDB_API_KEY;
  return env || storedKey(name) || '';
}
function setStoredKey(name, value) {
  if (value) kvSet(`key_${name}_enc`, cipher.encrypt(value));
  else db.prepare('DELETE FROM kv WHERE key=?').run(`key_${name}_enc`);
}
function maskedKey(name) {
  const env = name === 'fanart' ? process.env.FANART_API_KEY : process.env.TMDB_API_KEY;
  const v = env || storedKey(name);
  // Never send any part of a key to the browser — only whether one exists.
  if (!v) return { set: false, source: null };
  return { set: true, source: env ? 'env' : 'wizard' };
}
function ownerUser() {
  return db.prepare('SELECT * FROM users WHERE is_admin=1 AND is_demo=0 ORDER BY id LIMIT 1').get() || null;
}
function effectivePlexUrl() {
  return ENV_PLEX_URL || kvGet('plex_url_override') || kvGet('plex_url_discovered') || '';
}
function syncToken() {
  if (ENV_ADMIN_TOKEN) return ENV_ADMIN_TOKEN;
  const owner = ownerUser();
  return owner ? cipher.decrypt(owner.server_token_enc) : null;
}
function needsSetup(user) {
  return !!(user && user.is_admin && !user.is_demo && kvGet('setup_complete') !== '1');
}
async function validateKey(provider, key) {
  if (!key || key.length < 8) return { ok: false, message: 'That key looks too short.' };
  try {
    const url = provider === 'fanart'
      ? `https://webservice.fanart.tv/v3/movies/603?api_key=${encodeURIComponent(key)}`
      : `https://api.themoviedb.org/3/movie/603?api_key=${encodeURIComponent(key)}`;
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (res.ok) return { ok: true, message: 'Key works.' };
    return { ok: false, message: `The service rejected that key (HTTP ${res.status}). Check for extra spaces.` };
  } catch (e) {
    return { ok: false, message: 'Could not reach the service to test. Check the Beelink internet connection.' };
  }
}

// ---------- library / user-state storage ----------
function upsertLibraryItem(item) {
  db.prepare(`INSERT INTO library_items
    (guid,rating_key,type,title,year,content_rating,genres_json,thumb,art,
     tmdb_id,imdb_id,tvdb_id,imdb,rt_critic,rt_audience,tmdb_score,added_at,updated_at,is_demo,directors_json,cast_json,duration_min)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(guid) DO UPDATE SET rating_key=excluded.rating_key,type=excluded.type,
     title=excluded.title,year=excluded.year,content_rating=excluded.content_rating,
     genres_json=excluded.genres_json,thumb=excluded.thumb,art=excluded.art,
     tmdb_id=excluded.tmdb_id,imdb_id=excluded.imdb_id,tvdb_id=excluded.tvdb_id,
     imdb=excluded.imdb,rt_critic=excluded.rt_critic,rt_audience=excluded.rt_audience,
     tmdb_score=excluded.tmdb_score,added_at=excluded.added_at,updated_at=excluded.updated_at,
     directors_json=excluded.directors_json,cast_json=excluded.cast_json,duration_min=excluded.duration_min`)
    .run(item.guid, item.ratingKey, item.type, item.title, item.year, item.contentRating,
      JSON.stringify(item.genres || []), item.thumb, item.art,
      item.tmdbId, item.imdbId, item.tvdbId, item.imdb, item.rtCritic,
      item.rtAudience, item.tmdbScore, item.addedAt || 0, nowSec(),
      String(item.guid).startsWith('demo://') ? 1 : 0,
      JSON.stringify(item.directors || []), JSON.stringify(item.cast || []), item.durationMin || null);
}

function upsertUserState(userId, item) {
  db.prepare(`INSERT INTO user_state (user_id,guid,rating_key,view_count,last_viewed_at,user_rating,synced_at)
    VALUES (?,?,?,?,?,?,?)
    ON CONFLICT(user_id,guid) DO UPDATE SET rating_key=excluded.rating_key,
     view_count=excluded.view_count,last_viewed_at=excluded.last_viewed_at,
     user_rating=excluded.user_rating,synced_at=excluded.synced_at`)
    .run(userId, item.guid, item.ratingKey, item.viewCount || 0,
      item.lastViewedAt || 0, item.userRating ?? null, nowSec());
}

async function syncLibraryWithToken(token, { storeItems, userId }) {
  const sections = await plex.listSections(effectivePlexUrl(), token, CLIENT_ID);
  let count = 0;
  for (const section of sections) {
    const metas = await plex.listSectionItems(effectivePlexUrl(), token, CLIENT_ID, section);
    for (const meta of metas) {
      const item = plex.normaliseItem(meta);
      if (!item.guid) continue;
      if (storeItems) upsertLibraryItem(item);
      if (userId) upsertUserState(userId, item);
      count++;
    }
  }
  return count;
}

async function syncAdmin() {
  const token = syncToken();
  if (DEMO_MODE || !token || !effectivePlexUrl()) return { skipped: 'not claimed / no server yet' };
  const count = await syncLibraryWithToken(token, { storeItems: true });
  try {
    const machineId = process.env.PLEX_MACHINE_ID ||
      await plex.serverIdentity(effectivePlexUrl(), token, CLIENT_ID);
    if (machineId) kvSet('machine_id', machineId);
  } catch (e) { console.warn('[scratch-poster] identity fetch failed:', e.message); }
  kvSet('last_admin_sync', nowSec());
  return { count };
}

async function syncUser(user) {
  if (user.is_demo) return { demo: true };
  const token = cipher.decrypt(user.server_token_enc);
  if (!token || !effectivePlexUrl()) return { skipped: 'no server token/url' };
  const count = await syncLibraryWithToken(token, { storeItems: false, userId: user.id });
  db.prepare('UPDATE users SET last_sync=? WHERE id=?').run(nowSec(), user.id);
  return { count };
}

// ---------- chart building ----------
function libraryCandidates(forUserId) {
  const viewer = db.prepare('SELECT is_demo FROM users WHERE id=?').get(forUserId);
  const items = db.prepare('SELECT * FROM library_items WHERE is_demo=?').all(viewer?.is_demo ? 1 : 0);
  const state = new Map(db.prepare('SELECT * FROM user_state WHERE user_id=?').all(forUserId)
    .map(r => [r.guid, r]));
  const boosts = new Map(db.prepare(
    'SELECT guid, COUNT(*) AS n FROM user_state WHERE user_rating >= 8 GROUP BY guid').all()
    .map(r => [r.guid, r.n]));
  return items.map(r => {
    const s = state.get(r.guid);
    return {
      guid: r.guid, ratingKey: r.rating_key, type: r.type, title: r.title,
      year: r.year, contentRating: r.content_rating,
      genres: JSON.parse(r.genres_json || '[]'),
      thumb: r.thumb, art: r.art, tmdbId: r.tmdb_id, imdbId: r.imdb_id, tvdbId: r.tvdb_id,
      imdb: r.imdb, rtCritic: r.rt_critic, addedAt: r.added_at,
      seen: !!(s && s.view_count > 0),
      viewCount: s ? s.view_count : 0,
      lastViewedAt: s ? s.last_viewed_at : 0,
      fourStarUsers: boosts.get(r.guid) || 0,
    };
  });
}

async function seasonOneFor(user, item) {
  if (user.is_demo) {
    const demo = demoItems().find(d => d.guid === item.guid);
    const total = demo?.s1Episodes || 0;
    const eps = [];
    for (let i = 1; i <= total; i++) {
      const epGuid = `demo://episode/${item.ratingKey}/${i}`;
      const row = db.prepare('SELECT view_count,last_viewed_at FROM user_state WHERE user_id=? AND guid=?')
        .get(user.id, epGuid);
      eps.push({ ratingKey: `${item.ratingKey}-e${i}`, index: i, guid: epGuid,
        viewCount: row ? row.view_count : 0, lastViewedAt: row ? row.last_viewed_at : 0 });
    }
    return eps;
  }
  const token = cipher.decrypt(user.server_token_enc);
  if (!token) return [];
  return plex.seasonOneEpisodes(effectivePlexUrl(), token, CLIENT_ID, item.ratingKey);
}

async function createChart(user, { title, filters, visibility }) {
  const f = logic.normaliseFilters(filters || {});
  const selected = logic.selectTop(libraryCandidates(user.id), f);
  const createdAt = nowSec();
  const info = db.prepare(
    'INSERT INTO charts (owner_id,title,created_at,filters_json,visibility) VALUES (?,?,?,?,?)')
    .run(user.id, title || 'My Top 100', createdAt, JSON.stringify(f),
      visibility === 'private' ? 'private' : 'users');
  const chartId = Number(info.lastInsertRowid);
  ledger(user.id,'chart',chartId,'',0);
  if(visibility!=='private') ledger(user.id,'shared',chartId,'',0);
  const insert = db.prepare(`INSERT INTO chart_items
    (chart_id,rank,guid,rating_key,type,title,year,score_json,baseline_json,state)
    VALUES (?,?,?,?,?,?,?,?,?,'locked')`);
  for (const item of selected) {
    let baseline = { viewCount: item.viewCount || 0, lastViewedAt: item.lastViewedAt || 0 };
    if (item.type === 'show') {
      const eps = await seasonOneFor(user, item).catch(() => []);
      baseline.episodes = eps.map(e => ({ ratingKey: e.ratingKey, viewCount: e.viewCount }));
    }
    insert.run(chartId, item.rank, item.guid, item.ratingKey, item.type, item.title,
      item.year, JSON.stringify(item.score), JSON.stringify(baseline));
  }
  return chartId;
}

// Re-evaluate locked/ready states for a chart from the owner's current state.
async function refreshChart(chart) {
  const owner = db.prepare('SELECT * FROM users WHERE id=?').get(chart.owner_id);
  if (!owner) return;
  const items = db.prepare(
    "SELECT * FROM chart_items WHERE chart_id=? AND state != 'scratched'").all(chart.id);
  const state = new Map(db.prepare('SELECT * FROM user_state WHERE user_id=?').all(owner.id)
    .map(r => [r.guid, r]));
  for (const item of items) {
    const baseline = JSON.parse(item.baseline_json || '{}');
    let result;
    if (item.type === 'show') {
      const eps = await seasonOneFor(owner, { guid: item.guid, ratingKey: item.rating_key })
        .catch(() => []);
      result = logic.evaluateShow(baseline.episodes || [], eps);
      result.label = result.total ? `S1 ${result.done}/${result.total}` : null;
    } else {
      const cur = state.get(item.guid);
      result = logic.evaluateMovie(baseline, cur ? {
        viewCount: cur.view_count, lastViewedAt: cur.last_viewed_at,
      } : null, chart.created_at);
      result.label = null;
    }
    const newState = result.ready ? 'ready' : 'locked';
    db.prepare(`UPDATE chart_items SET state=?, progress=?, progress_label=?,
      unlocked_at=CASE WHEN ?='ready' AND unlocked_at IS NULL THEN ? ELSE unlocked_at END
      WHERE id=?`)
      .run(newState, result.progress || 0, result.label, newState, nowSec(), item.id);
  }
}

function chartPayload(chart, viewerId) {
  const owner = db.prepare('SELECT id,username,avatar,is_demo FROM users WHERE id=?').get(chart.owner_id);
  const items = db.prepare('SELECT * FROM chart_items WHERE chart_id=? ORDER BY rank').all(chart.id);
  const art = new Map(db.prepare('SELECT * FROM artwork').all().map(r => [r.guid, r]));
  const lib = new Map(db.prepare('SELECT guid,thumb,genres_json,content_rating FROM library_items').all()
    .map(r => [r.guid, r]));
  const machineId = kvGet('machine_id');
  const mapped = items.map(it => {
    const a = art.get(it.guid);
    const l = lib.get(it.guid);
    return {
      id: it.id, rank: it.rank, guid: it.guid, ratingKey: it.rating_key,
      type: it.type, title: it.title, year: it.year,
      score: JSON.parse(it.score_json || 'null'),
      state: it.state, progress: it.progress, progressLabel: it.progress_label,
      genres: l ? JSON.parse(l.genres_json || '[]') : [],
      contentRating: l ? l.content_rating : null,
      artwork: {
        clearart: a?.clearart_url || null, logo: a?.logo_url || null,
        backdrop: a?.backdrop_url || null, disc: a?.disc_url || null,
        source: a?.source || 'poster',
        poster: it.guid.startsWith('demo://')
          ? `/api/demo-poster/${encodeURIComponent(it.guid)}.svg`
          : (l?.thumb ? `/api/poster/${encodeURIComponent(it.rating_key)}` : null),
      },
      watchUrl: (!it.guid.startsWith('demo://') && machineId)
        ? `https://app.plex.tv/desktop/#!/server/${machineId}/details?key=${encodeURIComponent('/library/metadata/' + it.rating_key)}`
        : null,
    };
  });
  const scratched = mapped.filter(i => i.state === 'scratched').length;
  const ready = mapped.filter(i => i.state === 'ready').length;
  return {
    id: chart.id, title: chart.title, createdAt: chart.created_at,
    filters: JSON.parse(chart.filters_json || '{}'), visibility: chart.visibility,
    favourite: !!chart.favourite,
    owner: owner ? { id: owner.id, username: owner.username, avatar: owner.avatar } : null,
    mine: viewerId === chart.owner_id,
    total: mapped.length, scratched, ready,
    progressPct: mapped.length ? Math.round(100 * scratched / mapped.length) : 0,
    items: mapped,
  };
}

// Resolve missing artwork for a chart, a batch at a time (free APIs, polite).
async function resolveChartArtwork(chartId, limit = 25) {
  const rows = db.prepare(`SELECT ci.guid, li.* FROM chart_items ci
    JOIN library_items li ON li.guid = ci.guid
    LEFT JOIN artwork a ON a.guid = ci.guid
    WHERE ci.chart_id=? AND (a.guid IS NULL OR (a.status='none-found' AND a.checked_at < ?))
    LIMIT ?`).all(chartId, nowSec() - 7 * 86400, limit);
  let resolved = 0;
  for (const r of rows) {
    const art = await resolveArtwork(
      { type: r.type, tmdbId: r.tmdb_id, tvdbId: r.tvdb_id },
      { fanartKey: effectiveKey('fanart'), tmdbKey: effectiveKey('tmdb') });
    db.prepare(`INSERT INTO artwork (guid,clearart_url,logo_url,backdrop_url,disc_url,source,status,checked_at)
      VALUES (?,?,?,?,?,?,?,?)
      ON CONFLICT(guid) DO UPDATE SET clearart_url=excluded.clearart_url,logo_url=excluded.logo_url,
       backdrop_url=excluded.backdrop_url,disc_url=excluded.disc_url,source=excluded.source,
       status=excluded.status,checked_at=excluded.checked_at`)
      .run(r.guid, art.clearart, art.logo, art.backdrop, art.disc, art.source, art.status, nowSec());
    resolved++;
  }
  const remaining = db.prepare(`SELECT COUNT(*) AS n FROM chart_items ci
    LEFT JOIN artwork a ON a.guid = ci.guid
    WHERE ci.chart_id=? AND a.guid IS NULL`).get(chartId).n;
  return { resolved, remaining };
}

// ---------- demo seeding ----------
async function seedDemo() {
  if (!DEMO_MODE && ownerUser()) return; // claimed app: no demo seeding
  const existing = db.prepare('SELECT COUNT(*) AS n FROM library_items').get().n;
  const items = demoItems();
  if (!existing) for (const item of items) upsertLibraryItem(item);

  const mkUser = (plexId, username) => {
    let u = db.prepare('SELECT * FROM users WHERE plex_id=?').get(plexId);
    if (!u) {
      const info = db.prepare(
        'INSERT INTO users (plex_id,username,is_demo,created_at) VALUES (?,?,1,?)')
        .run(plexId, username, nowSec());
      u = db.prepare('SELECT * FROM users WHERE id=?').get(Number(info.lastInsertRowid));
    }
    return u;
  };
  const demoUser = mkUser('demo-cecil', 'Cecil (demo)');
  const otherUser = mkUser('demo-chelsey', 'Chelsey (demo)');

  const stateCount = db.prepare('SELECT COUNT(*) AS n FROM user_state').get().n;
  if (!stateCount) {
    // Demo user has seen ~25 films; both demo users 4+star-rated a handful,
    // so exclude-seen and the boost are visible immediately.
    items.forEach((item, i) => {
      if (item.type === 'movie' && i % 5 === 0) {
        upsertUserState(demoUser.id, { ...item, viewCount: 1, lastViewedAt: nowSec() - 86400 * 30, userRating: i % 10 === 0 ? 9 : null });
      }
      if (i % 7 === 0) {
        upsertUserState(otherUser.id, { ...item, viewCount: 1, lastViewedAt: nowSec() - 86400 * 10, userRating: 8.5 });
      }
      if (i % 11 === 0) {
        const cur = db.prepare('SELECT * FROM user_state WHERE user_id=? AND guid=?').get(demoUser.id, item.guid);
        upsertUserState(demoUser.id, { ...item, viewCount: cur?.view_count || 0,
          lastViewedAt: cur?.last_viewed_at || 0, userRating: 8 });
      }
    });
  }

  const chartCount = db.prepare('SELECT COUNT(*) AS n FROM charts').get().n;
  if (!chartCount) {
    const mineId = await createChart(demoUser, {
      title: 'Demo Top 100', filters: { includeTv: true }, visibility: 'users',
    });
    // Make the demo board alive: a few ready to scratch, a few already scratched.
    const simulateWatched = async (owner, row) => {
      // Bump watch state above baseline so refresh keeps the tile ready.
      if (row.type === 'show') {
        const eps = await seasonOneFor(owner, { guid: row.guid, ratingKey: row.rating_key });
        for (const ep of eps) upsertUserState(owner.id, { guid: ep.guid, ratingKey: ep.ratingKey,
          viewCount: ep.viewCount + 1, lastViewedAt: nowSec(), userRating: null });
      } else {
        const cur = db.prepare('SELECT * FROM user_state WHERE user_id=? AND guid=?').get(owner.id, row.guid);
        upsertUserState(owner.id, { guid: row.guid, ratingKey: row.rating_key,
          viewCount: (cur?.view_count || 0) + 1, lastViewedAt: nowSec(),
          userRating: cur?.user_rating ?? null });
      }
    };
    const rows = db.prepare('SELECT * FROM chart_items WHERE chart_id=? ORDER BY rank LIMIT 12').all(mineId);
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (i < 4) db.prepare("UPDATE chart_items SET state='scratched',scratched_at=?,progress=1 WHERE id=?").run(nowSec(), row.id);
      else if (i < 9) {
        await simulateWatched(demoUser, row);
        db.prepare("UPDATE chart_items SET state='ready',unlocked_at=?,progress=1 WHERE id=?").run(nowSec(), row.id);
      }
    }
    const otherId = await createChart(otherUser, {
      title: "Chelsey's Demo Board", filters: { includeTv: true }, visibility: 'users',
    });
    const orows = db.prepare('SELECT * FROM chart_items WHERE chart_id=? ORDER BY rank LIMIT 18').all(otherId);
    for (let i = 0; i < orows.length; i++) {
      const row = orows[i];
      if (i < 14) db.prepare("UPDATE chart_items SET state='scratched',scratched_at=?,progress=1 WHERE id=?").run(nowSec(), row.id);
      else {
        await simulateWatched(otherUser, row);
        db.prepare("UPDATE chart_items SET state='ready',unlocked_at=?,progress=1 WHERE id=?").run(nowSec(), row.id);
      }
    }
  }
  return { demoUser, otherUser };
}

// ---------- HTTP plumbing ----------
function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) });
  res.end(body);
}
function readBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', c => { data += c; if (data.length > 1e6) req.destroy(); });
    req.on('end', () => { try { resolve(data ? JSON.parse(data) : {}); } catch { resolve({}); } });
  });
}
function parseCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
function currentUser(req) {
  const sid = parseCookies(req).sp_session;
  if (!sid) return null;
  const row = db.prepare(`SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id
    WHERE s.id=? AND s.expires_at > ?`).get(sid, nowSec());
  return row || null;
}
function startSession(res, userId) {
  const sid = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessions (id,user_id,created_at,expires_at) VALUES (?,?,?,?)')
    .run(sid, userId, nowSec(), nowSec() + 90 * 86400);
  res.setHeader('Set-Cookie',
    `sp_session=${sid}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${90 * 86400}`);
}
function publicUser(u) {
  return u ? { id: u.id, username: u.username, avatar: u.avatar, isDemo: !!u.is_demo, isAdmin: !!u.is_admin,
    settings: JSON.parse(u.settings_json || '{}') } : null;
}

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json' };
function serveStatic(req, res, pathname) {
  const asset = LOGO_ASSETS[pathname];
  if (asset) {
    res.writeHead(200, { 'Content-Type': asset.type,
      'Content-Length': asset.data.length,
      'Cache-Control': 'public, max-age=31536000, immutable' });
    return res.end(asset.data);
  }
  const pub = path.join(__dirname, 'public');
  let file = pathname === '/' ? 'index.html' : pathname.replace(/^\//, '');
  const full = path.normalize(path.join(pub, file));
  if (!full.startsWith(pub) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
    file = 'index.html';
  }
  const target = path.join(pub, file);
  const ext = path.extname(target);
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': 'no-cache' });
  fs.createReadStream(target).pipe(res);
}

// Colourful demo poster (SVG) so demo tiles always have loading imagery.
function demoPosterSvg(guid) {
  const item = db.prepare('SELECT title,year,genres_json FROM library_items WHERE guid=?').get(guid);
  const title = item?.title || 'Demo Film';
  const year = item?.year || '';
  let hash = 0;
  for (const ch of guid) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const hue = hash % 360, hue2 = (hue + 60) % 360;
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const words = title.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    if ((line + ' ' + w).trim().length > 16 && line) { lines.push(line); line = w; }
    else line = (line + ' ' + w).trim();
  }
  if (line) lines.push(line);
  const tspans = lines.slice(0, 4).map((l, i) =>
    `<tspan x="150" dy="${i === 0 ? 0 : 34}">${esc(l)}</tspan>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="450" viewBox="0 0 300 450">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
<stop offset="0" stop-color="hsl(${hue},65%,32%)"/><stop offset="1" stop-color="hsl(${hue2},70%,16%)"/>
</linearGradient></defs>
<rect width="300" height="450" fill="url(#g)"/>
<circle cx="150" cy="130" r="58" fill="none" stroke="rgba(255,215,130,.85)" stroke-width="4"/>
<path d="M132 98 L182 130 L132 162 Z" fill="rgba(255,215,130,.9)"/>
<text x="150" y="250" text-anchor="middle" font-family="Georgia,serif" font-size="27" fill="#fff7e0">${tspans}</text>
<text x="150" y="410" text-anchor="middle" font-family="Georgia,serif" font-size="20" fill="rgba(255,247,224,.75)">${esc(year)}</text>
</svg>`;
}

async function handleApi(req, res, url) {
  const p = url.pathname;
  const method = req.method;
  const user = currentUser(req);
  const requireUser = () => {
    if (!user) { sendJson(res, 401, { error: 'Please log in with Plex first.' }); return false; }
    return true;
  };

  if (p === '/api/me' && method === 'GET') {
    return sendJson(res, 200, {
      user: publicUser(user), demoMode: DEMO_MODE,
      demoAvailable: DEMO_MODE || !ownerUser(),
      claimed: !!ownerUser(), needsSetup: needsSetup(user),
      artworkKeys: { fanart: !!effectiveKey('fanart'), tmdb: !!effectiveKey('tmdb') },
      libraryCount: db.prepare('SELECT COUNT(*) AS n FROM library_items WHERE is_demo=?')
        .get(user?.is_demo ? 1 : 0).n,
      lastAdminSync: Number(kvGet('last_admin_sync')) || null,
    });
  }

  // --- auth ---
  if (p === '/api/auth/demo' && method === 'POST') {
    if (!DEMO_MODE && ownerUser()) return sendJson(res, 403, { error: 'Demo is off once the app is claimed.' });
    const demoUser = db.prepare("SELECT * FROM users WHERE plex_id='demo-cecil'").get();
    startSession(res, demoUser.id);
    return sendJson(res, 200, { user: publicUser(demoUser) });
  }
  // Profile picker: once claimed, anyone on the network picks their Plex
  // Home profile — no Plex sign-in. PIN-protected profiles ask for the PIN.
  if (p === '/api/auth/profiles' && method === 'GET') {
    const owner = ownerUser();
    if (!owner || DEMO_MODE) return sendJson(res, 200, { profiles: [] });
    try {
      const profiles = await plex.homeUsers(CLIENT_ID, cipher.decrypt(owner.account_token_enc));
      return sendJson(res, 200, { profiles });
    } catch (e) {
      console.warn('[scratch-poster] home profiles failed:', e.message);
      // Fallback: at least the owner profile, from our own records.
      return sendJson(res, 200, { profiles: [{ id:'owner', title:owner.username,
        thumb:owner.avatar||null, admin:true, protected:false }],
        warning:'Plex profile list unavailable: '+e.message });
    }
  }
  if (p === '/api/auth/profile' && method === 'POST') {
    const owner = ownerUser();
    if (!owner || DEMO_MODE) return sendJson(res, 403, { error: 'App not set up yet.' });
    const body = await readBody(req);
    const ownerToken = cipher.decrypt(owner.account_token_enc);
    let profiles;
    try { profiles = await plex.homeUsers(CLIENT_ID, ownerToken); }
    catch { profiles = []; }
    const chosen = String(body.id)==='owner'
      ? { id:'owner', admin:true } : profiles.find(pr => pr.id === String(body.id));
    if (!chosen) return sendJson(res, 404, { error: 'Profile not found.' });
    if (chosen.admin) { // the owner profile itself
      startSession(res, owner.id);
      syncUser(owner).catch(e => console.warn('[scratch-poster] user sync:', e.message));
      return sendJson(res, 200, { user: publicUser(owner) });
    }
    let switched;
    try {
      switched = await plex.switchHomeUser(CLIENT_ID, ownerToken, chosen.id,
        body.pin ? String(body.pin) : null);
    } catch (e) {
      return sendJson(res, 401, { error: chosen.protected
        ? 'That PIN did not work.' : 'Plex would not switch to that profile.',
        needsPin: chosen.protected });
    }
    // Managed profile token doubles as its server token (same account).
    const server = await plex.findServer(CLIENT_ID, switched.authToken, {
      machineId: kvGet('machine_id'), serverName: kvGet('server_name') || 'Juggernaut',
    }).catch(() => null);
    let row = db.prepare('SELECT * FROM users WHERE plex_id=?').get(chosen.id);
    if (!row) {
      const info = db.prepare(`INSERT INTO users
        (plex_id,username,avatar,account_token_enc,server_token_enc,is_admin,created_at)
        VALUES (?,?,?,?,?,0,?)`).run(chosen.id, chosen.title, chosen.thumb,
        cipher.encrypt(switched.authToken),
        cipher.encrypt(server?.accessToken || switched.authToken), nowSec());
      row = db.prepare('SELECT * FROM users WHERE id=?').get(Number(info.lastInsertRowid));
    } else {
      db.prepare(`UPDATE users SET username=?,avatar=?,account_token_enc=?,server_token_enc=? WHERE id=?`)
        .run(chosen.title, chosen.thumb, cipher.encrypt(switched.authToken),
          cipher.encrypt(server?.accessToken || switched.authToken), row.id);
      row = db.prepare('SELECT * FROM users WHERE id=?').get(row.id);
    }
    startSession(res, row.id);
    syncUser(row).catch(e => console.warn('[scratch-poster] user sync:', e.message));
    return sendJson(res, 200, { user: publicUser(row) });
  }
  if (p === '/api/auth/pin' && method === 'POST') {
    if (DEMO_MODE) return sendJson(res, 403, { error: 'Demo-only mode (DEMO_MODE=1). Unset it to enable Plex login.' });
    const pin = await plex.createPin(CLIENT_ID);
    const origin = req.headers.origin || `http://${req.headers.host}`;
    return sendJson(res, 200, { pinId: pin.id, authUrl: plex.authUrl(CLIENT_ID, pin.code, origin) });
  }
  const pinPoll = p.match(/^\/api\/auth\/pin\/(\d+)$/);
  if (pinPoll && method === 'GET') {
    const accountToken = await plex.pollPin(CLIENT_ID, pinPoll[1]);
    if (!accountToken) return sendJson(res, 200, { pending: true });
    const profile = await plex.plexUser(CLIENT_ID, accountToken);
    const server = await plex.findServer(CLIENT_ID, accountToken, {
      machineId: process.env.PLEX_MACHINE_ID || kvGet('machine_id'),
      serverName: process.env.PLEX_SERVER_NAME || 'Juggernaut',
    });
    const firstClaim = !ownerUser();
    let row = db.prepare('SELECT * FROM users WHERE plex_id=?').get(profile.id);
    if (!row) {
      const info = db.prepare(`INSERT INTO users
        (plex_id,username,avatar,account_token_enc,server_token_enc,is_admin,created_at)
        VALUES (?,?,?,?,?,?,?)`).run(profile.id, profile.username, profile.avatar,
        cipher.encrypt(accountToken), cipher.encrypt(server?.accessToken),
        firstClaim ? 1 : 0, nowSec());
      row = db.prepare('SELECT * FROM users WHERE id=?').get(Number(info.lastInsertRowid));
    } else {
      db.prepare(`UPDATE users SET username=?,avatar=?,account_token_enc=?,server_token_enc=? WHERE id=?`)
        .run(profile.username, profile.avatar, cipher.encrypt(accountToken),
          cipher.encrypt(server?.accessToken), row.id);
      row = db.prepare('SELECT * FROM users WHERE id=?').get(row.id);
    }
    if (server?.machineId) kvSet('machine_id', server.machineId);
    if (server?.name) kvSet('server_name', server.name);
    if (server?.url) kvSet('plex_url_discovered', server.url);
    if (firstClaim) { // owner token doubles as library sync token
      syncAdmin().catch(e => console.warn('[scratch-poster] first library sync:', e.message));
    }
    startSession(res, row.id);
    // First sync in background; chart creation also works off admin library.
    syncUser(row).catch(e => console.warn('[scratch-poster] user sync:', e.message));
    return sendJson(res, 200, { user: publicUser(row), server: server?.name || null, needsSetup: needsSetup(row) });
  }
  if (p === '/api/auth/logout' && method === 'POST') {
    const sid = parseCookies(req).sp_session;
    if (sid) db.prepare('DELETE FROM sessions WHERE id=?').run(sid);
    res.setHeader('Set-Cookie', 'sp_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
    return sendJson(res, 200, { ok: true });
  }

  if (!requireUser()) return;

  // --- settings ---
  if (p === '/api/settings' && method === 'PUT') {
    const body = await readBody(req);
    const settings = { ...JSON.parse(user.settings_json || '{}'), ...body };
    db.prepare('UPDATE users SET settings_json=? WHERE id=?').run(JSON.stringify(settings), user.id);
    return sendJson(res, 200, { settings });
  }

  // --- first-run setup wizard + admin key management (admin only) ---
  if (p.startsWith('/api/setup/')) {
    if (!user.is_admin || user.is_demo) {
      return sendJson(res, 403, { error: 'Only the app owner can change setup.' });
    }
    if (p === '/api/setup/status' && method === 'GET') {
      return sendJson(res, 200, {
        needsSetup: needsSetup(user), setupComplete: kvGet('setup_complete') === '1',
        fanart: maskedKey('fanart'), tmdb: maskedKey('tmdb'),
        serverName: kvGet('server_name'), urlOverride: kvGet('plex_url_override') || '',
      });
    }
    if (p === '/api/setup/test' && method === 'POST') {
      const body = await readBody(req);
      const provider = body.provider === 'tmdb' ? 'tmdb' : 'fanart';
      return sendJson(res, 200, await validateKey(provider, String(body.key || '').trim()));
    }
    if (p === '/api/setup/keys' && method === 'POST') {
      const body = await readBody(req);
      const results = {};
      for (const provider of ['fanart', 'tmdb']) {
        const key = String(body[provider + 'Key'] || '').trim();
        if (!key) continue;
        const check = await validateKey(provider, key);
        results[provider] = check;
        if (check.ok) setStoredKey(provider, key);
      }
      if (Object.values(results).some(r => r.ok)) kvSet('setup_complete', '1');
      return sendJson(res, 200, { results, fanart: maskedKey('fanart'), tmdb: maskedKey('tmdb') });
    }
    if (p === '/api/setup/skip' && method === 'POST') {
      kvSet('setup_complete', '1');
      return sendJson(res, 200, { ok: true });
    }
    const keyDel = p.match(/^\/api\/setup\/keys\/(fanart|tmdb)$/);
    if (keyDel && method === 'DELETE') {
      setStoredKey(keyDel[1], null);
      return sendJson(res, 200, { ok: true, fanart: maskedKey('fanart'), tmdb: maskedKey('tmdb') });
    }
    if (p === '/api/setup/server-url' && method === 'POST') {
      const body = await readBody(req);
      const urlOverride = String(body.url || '').trim().replace(/\/$/, '');
      if (urlOverride && !/^https?:\/\//.test(urlOverride)) {
        return sendJson(res, 400, { error: 'Server URL must start with http:// or https://' });
      }
      if (urlOverride) kvSet('plex_url_override', urlOverride);
      else db.prepare("DELETE FROM kv WHERE key='plex_url_override'").run();
      return sendJson(res, 200, { ok: true });
    }
    return sendJson(res, 404, { error: 'Not found.' });
  }

  // --- sync + library info ---
  if (p === '/api/sync' && method === 'POST') {
    const admin = await syncAdmin().catch(e => ({ error: e.message }));
    const mine = await syncUser(user).catch(e => ({ error: e.message }));
    return sendJson(res, 200, { admin, mine,
      libraryCount: db.prepare('SELECT COUNT(*) AS n FROM library_items').get().n });
  }
  if (p === '/api/genres' && method === 'GET') {
    const counts = new Map();
    for (const r of db.prepare('SELECT genres_json FROM library_items').all()) {
      for (const g of JSON.parse(r.genres_json || '[]')) counts.set(g, (counts.get(g) || 0) + 1);
    }
    return sendJson(res, 200, { genres: [...counts.entries()]
      .map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count) });
  }
  if (p === '/api/charts/preview' && method === 'POST') {
    const body = await readBody(req);
    const f = logic.normaliseFilters(body.filters || {});
    const eligible = logic.dedupeByGuid(libraryCandidates(user.id))
      .filter(i => logic.passesFilters(i, f));
    return sendJson(res, 200, { eligible: eligible.length,
      chartSize: Math.min(f.limit, eligible.length) });
  }

  // --- charts ---
  if (p === '/api/charts' && method === 'GET') {
    const rows = db.prepare('SELECT * FROM charts WHERE owner_id=? ORDER BY favourite DESC, created_at DESC')
      .all(user.id);
    return sendJson(res, 200, { charts: rows.map(c => {
      const full = chartPayload(c, user.id);
      delete full.items;
      return full;
    }) });
  }
  if (p === '/api/charts' && method === 'POST') {
    const body = await readBody(req);
    const settings = JSON.parse(user.settings_json || '{}');
    const chartId = await createChart(user, {
      title: body.title, filters: body.filters,
      visibility: body.visibility || settings.defaultVisibility || 'users',
    });
    const chart = db.prepare('SELECT * FROM charts WHERE id=?').get(chartId);
    // Resolve a first artwork batch now; frontend asks for the rest.
    resolveChartArtwork(chartId, 25).catch(e => console.warn('[scratch-poster] artwork:', e.message));
    return sendJson(res, 201, { chart: chartPayload(chart, user.id) });
  }
  if (p === '/api/gallery' && method === 'GET') {
    const rows = db.prepare(`SELECT c.* FROM charts c JOIN users u ON u.id=c.owner_id
      WHERE c.owner_id != ? AND c.visibility='users' AND u.is_demo=? ORDER BY c.created_at DESC`)
      .all(user.id, user.is_demo ? 1 : 0);
    return sendJson(res, 200, { charts: rows.map(c => {
      const full = chartPayload(c, user.id);
      delete full.items;
      return full;
    }) });
  }

  if (p === '/api/achievements/verify' && method === 'GET') {
    const library = db.prepare(`SELECT l.guid,l.title,l.type,l.year,l.added_at,l.genres_json,l.directors_json,l.cast_json,l.content_rating,l.duration_min,COALESCE(us.view_count,0) vc,COALESCE(us.last_viewed_at,0) lv
      FROM library_items l LEFT JOIN user_state us ON us.guid=l.guid AND us.user_id=?
      WHERE l.is_demo=?`).all(user.id, user.is_demo?1:0)
      .map(r=>({guid:r.guid,title:r.title,type:r.type,year:r.year,watched:r.vc>0,viewCount:r.vc,addedAt:r.added_at,lastViewedAt:r.lv,
        genres:JSON.parse(r.genres_json||'[]'),contentRating:r.content_rating,directors:JSON.parse(r.directors_json||'[]'),
        cast:JSON.parse(r.cast_json||'[]'),durationMin:r.duration_min}));
    const stats = buildStats({ charts:[], items:[], spins:0, library,
      birthday: JSON.parse(user.settings_json||'{}').birthday || null });
    const impossible = ACHIEVEMENTS.map((a,idx)=>({rank:idx+1,name:a.name,...possibleCheck(a.id,stats)}))
      .filter(a=>!a.possible);
    return sendJson(res,200,{ total:ACHIEVEMENTS.length, impossible });
  }
  if (p === '/api/achievements' && method === 'GET') {
    const charts = db.prepare('SELECT * FROM charts WHERE owner_id=?').all(user.id);
    const items = db.prepare(`SELECT ci.*, l.genres_json, l.content_rating
      FROM chart_items ci JOIN charts c ON c.id=ci.chart_id
      LEFT JOIN library_items l ON l.guid=ci.guid LEFT JOIN user_state us ON us.guid=ci.guid AND us.user_id=c.owner_id WHERE c.owner_id=?`).all(user.id)
      .map(r => ({ chartId:r.chart_id, rank:r.rank, guid:r.guid, type:r.type,
        title:r.title, year:r.year, state:r.state, scratchedAt:r.scratched_at, unlockedAt:r.unlocked_at, lastViewedAt:r.last_viewed_at,
        genres: JSON.parse(r.genres_json||'[]'), contentRating:r.content_rating,
        score: JSON.parse(r.score_json||'null')?.total || null,
        boost: JSON.parse(r.score_json||'null')?.boost || 0 }));
    const spins = db.prepare(`SELECT COUNT(*) n FROM spin_history sh
      JOIN charts c ON c.id=sh.chart_id WHERE c.owner_id=?`).get(user.id).n;
    const library = db.prepare(`SELECT l.guid,l.title,l.type,l.year,l.added_at,l.genres_json,l.directors_json,l.cast_json,l.content_rating,l.duration_min,COALESCE(us.view_count,0) vc,COALESCE(us.last_viewed_at,0) lv
      FROM library_items l LEFT JOIN user_state us ON us.guid=l.guid AND us.user_id=?
      WHERE l.is_demo=?`).all(user.id, user.is_demo?1:0)
      .map(r=>({guid:r.guid,title:r.title,type:r.type,year:r.year,
        watched:r.vc>0 && r.lv>=(user.created_at||0),viewCount:r.lv>=(user.created_at||0)?r.vc:0,addedAt:r.added_at,lastViewedAt:r.lv>=(user.created_at||0)?r.lv:0,
        genres:JSON.parse(r.genres_json||'[]'),contentRating:r.content_rating,directors:JSON.parse(r.directors_json||'[]'),
        cast:JSON.parse(r.cast_json||'[]'),durationMin:r.duration_min}));
    // Backfill the permanent ledger from current charts, then merge it in so
    // deleting a chart never takes achievements or progress with it.
    for (const c of charts) { ledger(user.id,'chart',c.id,'',0,{at:c.created_at});
      if(c.favourite) ledger(user.id,'favourite',c.id,'',0);
      if(c.visibility==='users') ledger(user.id,'shared',c.id,'',0); }
    for (const r of db.prepare(`SELECT ci.* FROM chart_items ci JOIN charts c ON c.id=ci.chart_id
        WHERE c.owner_id=? AND ci.state='scratched'`).all(user.id))
      ledgerScratch(user.id,r.chart_id,r);
    const led = db.prepare('SELECT * FROM achievement_ledger WHERE user_id=?').all(user.id);
    const ledCount = k => led.filter(r=>r.kind===k).length;
    const seenScratch = new Set(items.filter(i=>i.state==='scratched')
      .map(i=>i.chartId+'|'+i.guid+'|'+i.rank));
    for (const r of led.filter(r=>r.kind==='scratch')) {
      if (seenScratch.has(r.chart_id+'|'+r.guid+'|'+r.rank)) continue;
      items.push({ chartId:r.chart_id, rank:r.rank, guid:r.guid, type:r.type, title:r.title,
        year:r.year, state:'scratched', scratchedAt:r.at, unlockedAt:r.at, lastViewedAt:r.at,
        genres:JSON.parse(r.genres_json||'[]'), contentRating:r.content_rating,
        score:r.score, boost:r.boost||0 });
    }
    const stats = buildStats({ charts, items, spins, library,
      birthday: JSON.parse(user.settings_json||'{}').birthday || null,
      ledger:{ charts:ledCount('chart'), finished:ledCount('finished'),
        finishedTv:ledCount('finished-tv'), spins:ledCount('spin'),
        favourite:ledCount('favourite')>0, shared:ledCount('shared')>0,
        unlocked:ledCount('unlock') } });
    const mine = new Map(db.prepare('SELECT * FROM user_achievements WHERE user_id=?')
      .all(user.id).map(r=>[r.ach_id,r]));
    const art = new Map(db.prepare('SELECT * FROM artwork').all().map(r=>[r.guid,r]));
    const out = ACHIEVEMENTS.map((a,idx) => {
      const r = a.check(stats);
      let row = mine.get(a.id);
      const level = r.level!=null ? r.level : (r.progress>=r.target?1:0);
      if (row && level<1 && !row.scratched_at && !(row.scratched_level>0)) {
        db.prepare('DELETE FROM user_achievements WHERE user_id=? AND ach_id=?').run(user.id,a.id);
        row = null;
      }
      if (!row && level>=1) {
        db.prepare(`INSERT OR IGNORE INTO user_achievements
          (user_id,ach_id,earned_at,notable_guid,notable_title) VALUES (?,?,?,?,?)`)
          .run(user.id,a.id,nowSec(),r.notable?.guid||null,r.notable?.title||null);
        row = db.prepare('SELECT * FROM user_achievements WHERE user_id=? AND ach_id=?')
          .get(user.id,a.id);
      }
      if (row && (row.level||0)!==level)
        db.prepare('UPDATE user_achievements SET level=? WHERE user_id=? AND ach_id=?').run(level,user.id,a.id);
      const scratchedLevel = row ? Math.max(row.scratched_level||0, row.scratched_at?1:0) : 0;
      const na = row?.notable_guid ? art.get(row.notable_guid) : null;
      return { id:a.id, rank:idx+1, name:a.name, desc:a.desc, icon:a.icon,
        progress:r.progress, target:r.target, list:r.list||null,
        level, tierLabel:r.tierLabel||null, nextLabel:r.nextLabel||null, maxed:!!r.maxed,
        state: !row ? 'locked' : (level>scratchedLevel ? 'ready' : 'scratched'),
        earnedAt: row?.earned_at || null,
        notable: row?.notable_title ? { title:row.notable_title,
          backdrop:na?.backdrop_url||null, logo:na?.logo_url||null } : null };
    });
    return sendJson(res,200,{ achievements:out,
      earned:out.filter(a=>a.state!=='locked').length,
      scratched:out.filter(a=>a.state==='scratched').length });
  }
  const achScratch = p.match(/^\/api\/achievements\/([a-z0-9-]+)\/scratch$/);
  if (achScratch && method === 'POST') {
    const row = db.prepare('SELECT * FROM user_achievements WHERE user_id=? AND ach_id=?')
      .get(user.id, achScratch[1]);
    if (!row) return sendJson(res,403,{error:'Not earned yet.'});
    db.prepare('UPDATE user_achievements SET scratched_at=COALESCE(scratched_at,?), scratched_level=MAX(scratched_level,level,1) WHERE user_id=? AND ach_id=?')
      .run(nowSec(),user.id,achScratch[1]);
    return sendJson(res,200,{ok:true});
  }
  const chartMatch = p.match(/^\/api\/charts\/(\d+)(\/.*)?$/);
  if (chartMatch) {
    const chart = db.prepare('SELECT * FROM charts WHERE id=?').get(Number(chartMatch[1]));
    if (!chart) return sendJson(res, 404, { error: 'Chart not found.' });
    const mine = chart.owner_id === user.id;
    const sub = chartMatch[2] || '';

    if (sub === '' && method === 'GET') {
      if (!mine && chart.visibility !== 'users') {
        return sendJson(res, 403, { error: 'This chart is private.' });
      }
      if (mine) {
        // Auto check-watches on board open: pull fresh Plex state (throttled
        // to once a minute per user), then re-evaluate unlocks.
        if (nowSec() - (user.last_sync || 0) > 60) {
          await syncUser(user).catch(e => console.warn('[scratch-poster] auto sync:', e.message));
        }
        await refreshChart(chart).catch(e => console.warn('[scratch-poster] refresh:', e.message));
      }
      return sendJson(res, 200, { chart: chartPayload(chart, user.id) });
    }
    // Artwork resolution is harmless cache-filling; gallery viewers may trigger it.
    if (sub === '/artwork' && method === 'POST' && (mine || chart.visibility === 'users')) {
      const result = await resolveChartArtwork(chart.id, 25);
      return sendJson(res, 200, { ...result, chart: chartPayload(chart, user.id) });
    }
    const triviaMatch = sub.match(/^\/items\/(\d+)\/trivia$/);
    if (triviaMatch && method === 'GET' && (mine || chart.visibility === 'users')) {
      const item = db.prepare('SELECT * FROM chart_items WHERE id=? AND chart_id=?')
        .get(Number(triviaMatch[1]), chart.id);
      if (!item) return sendJson(res, 404, { error: 'Tile not found.' });
      if (item.state === 'locked') return sendJson(res, 403, { error: 'Unlock it first.' });
      let row = db.prepare('SELECT * FROM trivia WHERE guid=?').get(item.guid);
      if (!row) {
        let found = null;
        try { found = await fetchTrivia(item.title, item.year); } catch {}
        db.prepare('INSERT OR REPLACE INTO trivia (guid,fact,source,checked_at) VALUES (?,?,?,?)')
          .run(item.guid, found?.fact || null, found?.source || null, nowSec());
        row = { fact: found?.fact || null, source: found?.source || null };
      }
      return sendJson(res, 200, { fact: row.fact, source: row.source });
    }
    // Everything below is owner-only, enforced server-side (gallery is view-only).
    if (!mine) return sendJson(res, 403, { error: 'View only — this is someone else\'s chart.' });

    if (sub === '' && method === 'DELETE') {
      db.prepare('DELETE FROM chart_items WHERE chart_id=?').run(chart.id);
      db.prepare('DELETE FROM charts WHERE id=?').run(chart.id);
      return sendJson(res, 200, { ok: true });
    }
    if (sub === '/favourite' && method === 'POST') {
      db.prepare('UPDATE charts SET favourite=? WHERE id=?').run(chart.favourite ? 0 : 1, chart.id);
      if(!chart.favourite) ledger(user.id,'favourite',chart.id,'',0);
      return sendJson(res, 200, { favourite: !chart.favourite });
    }
    if (sub === '/visibility' && method === 'POST') {
      const body = await readBody(req);
      const vis = body.visibility === 'private' ? 'private' : 'users';
      db.prepare('UPDATE charts SET visibility=? WHERE id=?').run(vis, chart.id);
      if(vis==='users') ledger(user.id,'shared',chart.id,'',0);
      return sendJson(res, 200, { visibility: vis });
    }
    if (sub === '/spin' && method === 'POST') {
      // Uniform random pick among locked tiles, excluding the last 10
      // winners on this chart (they rejoin with equal odds after that).
      const locked = db.prepare(
        "SELECT id FROM chart_items WHERE chart_id=? AND state='locked'").all(chart.id);
      if (!locked.length) return sendJson(res, 409, { error: 'Nothing left to spin.' });
      const recent = db.prepare(
        'SELECT item_id FROM spin_history WHERE chart_id=? ORDER BY id DESC LIMIT 10')
        .all(chart.id).map(r => r.item_id);
      let pool = locked.filter(i => !recent.includes(i.id));
      if (!pool.length) pool = locked; // fewer locked than the exclusion window
      const winner = pool[crypto.randomInt(pool.length)];
      db.prepare('INSERT INTO spin_history (chart_id, item_id, at) VALUES (?,?,?)')
        .run(chart.id, winner.id, nowSec());
      ledger(user.id,'spin',chart.id,'spin-'+Date.now()+'-'+winner.id,winner.id);
      return sendJson(res, 200, { itemId: winner.id });
    }
    if (sub === '/refresh' && method === 'POST') {
      await syncUser(user).catch(e => console.warn('[scratch-poster] user sync:', e.message));
      await refreshChart(chart);
      return sendJson(res, 200, { chart: chartPayload(chart, user.id) });
    }
    const scratchMatch = sub.match(/^\/items\/(\d+)\/scratch$/);
    if (scratchMatch && method === 'POST') {
      await refreshChart(chart).catch(() => {});
      const item = db.prepare('SELECT * FROM chart_items WHERE id=? AND chart_id=?')
        .get(Number(scratchMatch[1]), chart.id);
      if (!item) return sendJson(res, 404, { error: 'Tile not found.' });
      if (item.state === 'scratched') return sendJson(res, 200, { ok: true, already: true });
      if (item.state !== 'ready') {
        return sendJson(res, 409, { error: 'Not unlocked yet — watch it on Plex first, then come back and scratch.' });
      }
      db.prepare("UPDATE chart_items SET state='scratched',scratched_at=?,progress=1 WHERE id=?")
        .run(nowSec(), item.id);
      ledgerScratch(user.id,chart.id,{...item,scratched_at:nowSec()});
      const left=db.prepare("SELECT COUNT(*) n FROM chart_items WHERE chart_id=? AND state!='scratched'").get(chart.id).n;
      if(!left){ ledger(user.id,'finished',chart.id,'',0);
        if(db.prepare("SELECT COUNT(*) n FROM chart_items WHERE chart_id=? AND type='show'").get(chart.id).n)
          ledger(user.id,'finished-tv',chart.id,'',0); }
      return sendJson(res, 200, { ok: true });
    }
    // Demo-only: simulate watching so the unlock loop can be playtested.
    const watchMatch = sub.match(/^\/items\/(\d+)\/demo-watch$/);
    if (watchMatch && method === 'POST') {
      if (!user.is_demo) return sendJson(res, 403, { error: 'Demo only.' });
      const item = db.prepare('SELECT * FROM chart_items WHERE id=? AND chart_id=?')
        .get(Number(watchMatch[1]), chart.id);
      if (!item) return sendJson(res, 404, { error: 'Tile not found.' });
      if (item.type === 'show') {
        const eps = await seasonOneFor(user, { guid: item.guid, ratingKey: item.rating_key });
        const baseline = JSON.parse(item.baseline_json || '{}');
        const base = new Map((baseline.episodes || []).map(e => [e.ratingKey, e.viewCount]));
        const next = eps.find(e => e.viewCount <= (base.get(e.ratingKey) || 0));
        if (next) {
          upsertUserState(user.id, { guid: next.guid, ratingKey: next.ratingKey,
            viewCount: next.viewCount + 1, lastViewedAt: nowSec(), userRating: null });
        }
      } else {
        const cur = db.prepare('SELECT * FROM user_state WHERE user_id=? AND guid=?').get(user.id, item.guid);
        upsertUserState(user.id, { guid: item.guid, ratingKey: item.rating_key,
          viewCount: (cur?.view_count || 0) + 1, lastViewedAt: nowSec(),
          userRating: cur?.user_rating ?? null });
      }
      await refreshChart(chart);
      return sendJson(res, 200, { chart: chartPayload(chart, user.id) });
    }
  }

  return sendJson(res, 404, { error: 'Not found.' });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  try {
    if (url.pathname.startsWith('/api/demo-poster/')) {
      const guid = decodeURIComponent(url.pathname.replace('/api/demo-poster/', '').replace(/\.svg$/, ''));
      res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=86400' });
      return res.end(demoPosterSvg(guid));
    }
    if (url.pathname.startsWith('/api/poster/')) {
      // Proxy Plex posters server-side so the admin token never reaches browsers.
      const user = currentUser(req);
      if (!user || user.is_demo || !syncToken() || !effectivePlexUrl()) { res.writeHead(404); return res.end(); }
      const ratingKey = decodeURIComponent(url.pathname.replace('/api/poster/', ''));
      const item = db.prepare('SELECT thumb FROM library_items WHERE rating_key=?').get(ratingKey);
      if (!item?.thumb) { res.writeHead(404); return res.end(); }
      const upstream = await fetch(
        `${effectivePlexUrl()}${item.thumb}?X-Plex-Token=${encodeURIComponent(syncToken())}`);
      if (!upstream.ok) { res.writeHead(502); return res.end(); }
      res.writeHead(200, { 'Content-Type': upstream.headers.get('content-type') || 'image/jpeg',
        'Cache-Control': 'private, max-age=86400' });
      return res.end(Buffer.from(await upstream.arrayBuffer()));
    }
    const badgeMatch = url.pathname.match(/^\/badge\/(\d+)\.webp$/);
    if (badgeMatch && req.method === 'GET') {
      const b = BADGES[Number(badgeMatch[1]) - 1];
      if (!b) return sendJson(res,404,{error:'No badge.'});
      res.writeHead(200,{'Content-Type':'image/webp','Cache-Control':'public, max-age=86400'});
      return res.end(Buffer.from(b,'base64'));
    }
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);
    return serveStatic(req, res, url.pathname);
  } catch (e) {
    console.error('[scratch-poster]', e);
    if (!res.headersSent) sendJson(res, 500, { error: 'Something went wrong on the server. Try again.' });
  }
});

async function boot() {
  await seedDemo();
  server.listen(PORT, () => {
    console.log(`[scratch-poster] listening on :${PORT} (${DEMO_MODE ? 'DEMO-ONLY mode' : ownerUser() ? 'claimed by ' + ownerUser().username : 'unclaimed — first Plex login becomes owner'})`);
    console.log(`[scratch-poster] artwork keys set: fanart=${!!effectiveKey('fanart')} tmdb=${!!effectiveKey('tmdb')}`);
  });
  if (!DEMO_MODE && ownerUser()) {
    syncAdmin().then(r => console.log('[scratch-poster] admin sync:', r))
      .catch(e => console.warn('[scratch-poster] admin sync failed:', e.message));
    setInterval(async () => {
      try {
        await syncAdmin();
        const users = db.prepare('SELECT * FROM users WHERE is_demo=0').all();
        for (const u of users) await syncUser(u).catch(() => {});
      } catch (e) { console.warn('[scratch-poster] background sync:', e.message); }
    }, 15 * 60 * 1000).unref();
  }
}

if (require.main === module) boot();
module.exports = { server, db, DEMO_MODE };
