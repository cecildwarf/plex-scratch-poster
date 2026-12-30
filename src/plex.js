'use strict';
const { parseRatings, parseExternalIds } = require('./logic');

const PRODUCT = 'The Gilded Hundred';

function plexHeaders(clientId, token) {
  const h = {
    'Accept': 'application/json',
    'X-Plex-Product': PRODUCT,
    'X-Plex-Version': '1.0.0',
    'X-Plex-Client-Identifier': clientId,
    'X-Plex-Platform': 'Web',
    'X-Plex-Device': 'The Gilded Hundred',
  };
  if (token) h['X-Plex-Token'] = token;
  return h;
}

async function fetchJson(url, opts = {}, timeoutMs = 20000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...opts, signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url.split('?')[0]}`);
    return await res.json();
  } finally { clearTimeout(t); }
}

// --- PIN login (plex.tv) ---
async function createPin(clientId) {
  const body = new URLSearchParams({ strong: 'true' });
  const data = await fetchJson('https://plex.tv/api/v2/pins', {
    method: 'POST',
    headers: { ...plexHeaders(clientId), 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  return { id: data.id, code: data.code };
}

function authUrl(clientId, code, forwardUrl) {
  const params = new URLSearchParams({
    clientID: clientId,
    code,
    'context[device][product]': PRODUCT,
  });
  if (forwardUrl) params.set('forwardUrl', forwardUrl);
  return `https://app.plex.tv/auth#?${params.toString()}`;
}

async function pollPin(clientId, pinId) {
  const data = await fetchJson(`https://plex.tv/api/v2/pins/${pinId}`, {
    headers: plexHeaders(clientId),
  });
  return data.authToken || null;
}

async function plexUser(clientId, accountToken) {
  const data = await fetchJson('https://plex.tv/api/v2/user', {
    headers: plexHeaders(clientId, accountToken),
  });
  return { id: String(data.id), username: data.username || data.title || 'Plex user', avatar: data.thumb || null };
}

// Find the target server among the user's resources; returns its accessToken
// (server-scoped) + machineIdentifier. Prefers PLEX_MACHINE_ID, then
// PLEX_SERVER_NAME, then first owned server, then first server.
async function findServer(clientId, accountToken, { machineId, serverName } = {}) {
  const resources = await fetchJson(
    'https://plex.tv/api/v2/resources?includeHttps=1&includeRelay=1&includeIPv6=1',
    { headers: plexHeaders(clientId, accountToken) });
  const servers = (Array.isArray(resources) ? resources : [])
    .filter(r => (r.provides || '').split(',').includes('server'));
  if (!servers.length) return null;
  const pick =
    (machineId && servers.find(s => s.clientIdentifier === machineId)) ||
    (serverName && servers.find(s => s.name === serverName)) ||
    servers.find(s => s.owned) || servers[0];
  const conns = pick.connections || [];
  const conn = conns.find(c => c.local && !c.relay) || conns.find(c => !c.relay) || conns[0];
  return {
    name: pick.name, machineId: pick.clientIdentifier,
    accessToken: pick.accessToken, owned: !!pick.owned,
    url: conn ? conn.uri : null,
  };
}

// --- PMS library reads ---
async function pmsGet(baseUrl, token, clientId, pathAndQuery) {
  const sep = pathAndQuery.includes('?') ? '&' : '?';
  const url = `${baseUrl.replace(/\/$/, '')}${pathAndQuery}${sep}X-Plex-Token=${encodeURIComponent(token)}`;
  const data = await fetchJson(url, { headers: plexHeaders(clientId, token) });
  return data.MediaContainer || {};
}

async function listSections(baseUrl, token, clientId) {
  const mc = await pmsGet(baseUrl, token, clientId, '/library/sections');
  return (mc.Directory || [])
    .filter(d => d.type === 'movie' || d.type === 'show')
    .map(d => ({ key: d.key, title: d.title, type: d.type }));
}

async function listSectionItems(baseUrl, token, clientId, section) {
  const typeNum = section.type === 'movie' ? 1 : 2;
  const items = [];
  const pageSize = 200;
  let start = 0;
  for (;;) {
    const mc = await pmsGet(baseUrl, token, clientId,
      `/library/sections/${section.key}/all?type=${typeNum}&includeGuids=1` +
      `&X-Plex-Container-Start=${start}&X-Plex-Container-Size=${pageSize}`);
    const batch = mc.Metadata || [];
    items.push(...batch);
    const total = mc.totalSize ?? items.length;
    start += batch.length;
    if (!batch.length || start >= total) break;
  }
  return items;
}

function normaliseItem(meta) {
  const ratings = parseRatings(meta);
  const ids = parseExternalIds(meta);
  return {
    guid: meta.guid, ratingKey: String(meta.ratingKey), type: meta.type,
    title: meta.title, year: meta.year || null,
    contentRating: meta.contentRating || null,
    genres: (meta.Genre || []).map(g => g.tag),
    directors: (meta.Director || []).map(d => d.tag),
    cast: (meta.Role || []).map(r => r.tag),
    thumb: meta.thumb || null, art: meta.art || null,
    tmdbId: ids.tmdb, imdbId: ids.imdb, tvdbId: ids.tvdb,
    imdb: ratings.imdb, rtCritic: ratings.rtCritic,
    rtAudience: ratings.rtAudience, tmdbScore: ratings.tmdb,
    addedAt: meta.addedAt || 0,
    durationMin: meta.duration ? Math.round(meta.duration/60000) : null,
    // per-user fields (present when fetched with that user's token)
    viewCount: meta.viewCount || 0,
    lastViewedAt: meta.lastViewedAt || 0,
    userRating: typeof meta.userRating === 'number' ? meta.userRating : null,
  };
}

// Season 1 episodes with the given token's viewCounts.
async function seasonOneEpisodes(baseUrl, token, clientId, showRatingKey) {
  const seasonsMc = await pmsGet(baseUrl, token, clientId,
    `/library/metadata/${showRatingKey}/children`);
  const s1 = (seasonsMc.Metadata || []).find(s => Number(s.index) === 1);
  if (!s1) return [];
  const epsMc = await pmsGet(baseUrl, token, clientId,
    `/library/metadata/${s1.ratingKey}/children`);
  return (epsMc.Metadata || []).map(ep => ({
    ratingKey: String(ep.ratingKey), index: ep.index,
    title: ep.title, viewCount: ep.viewCount || 0,
    lastViewedAt: ep.lastViewedAt || 0,
  }));
}

// Plex Home profiles under the owner's account (managed users + admin).
async function homeUsers(clientId, accountToken) {
  // plex.tv's home-users endpoint answers XML even when JSON is requested,
  // so fetch text and parse whichever shape comes back.
  const res = await fetch('https://plex.tv/api/home/users', {
    headers: plexHeaders(clientId, accountToken) });
  if (!res.ok) throw new Error(`HTTP ${res.status} for plex.tv home users`);
  const text = await res.text();
  let users = [];
  try {
    const data = JSON.parse(text);
    users = data.users || data.MediaContainer?.User || [];
  } catch {
    const attr = (tag, name) => {
      const m = tag.match(new RegExp(name + '="([^"]*)"'));
      return m ? m[1].replace(/&amp;/g, '&') : null;
    };
    users = [...text.matchAll(/<User\b[^>]*>/g)].map(m => ({
      id: attr(m[0], 'id'), title: attr(m[0], 'title'),
      username: attr(m[0], 'username'), thumb: attr(m[0], 'thumb'),
      admin: attr(m[0], 'admin') === '1',
      protected: attr(m[0], 'protected') === '1',
      restricted: attr(m[0], 'restricted') === '1',
    })).filter(u => u.id);
  }
  if (!users.length) throw new Error('plex.tv returned no home profiles');
  return users.map(u => ({
    id: String(u.id), title: u.title || u.username || 'Profile',
    username: u.username || null, thumb: u.thumb || null,
    admin: !!u.admin && u.admin !== '0', protected: !!u.protected && u.protected !== '0',
    restricted: !!u.restricted && u.restricted !== '0',
  }));
}
// Switch to a managed profile; returns that profile's token.
// Throws with status 401/403 when a PIN is required/wrong.
async function switchHomeUser(clientId, accountToken, userId, pin) {
  const qs = pin ? `?pin=${encodeURIComponent(pin)}` : '';
  const res = await fetch(
    `https://plex.tv/api/home/users/${encodeURIComponent(userId)}/switch${qs}`,
    { method: 'POST', headers: plexHeaders(clientId, accountToken) });
  if (!res.ok) { const e = new Error(`HTTP ${res.status} switching profile`); e.status = res.status; throw e; }
  const text = await res.text();
  try {
    const data = JSON.parse(text);
    return { id: String(data.id), title: data.title || data.username,
      thumb: data.thumb || null, authToken: data.authToken };
  } catch {
    const attr = name => { const m = text.match(new RegExp(name + '="([^"]*)"'));
      return m ? m[1].replace(/&amp;/g, '&') : null; };
    return { id: attr('id'), title: attr('title'), thumb: attr('thumb'),
      authToken: attr('authToken') };
  }
}

async function serverIdentity(baseUrl, token, clientId) {
  const mc = await pmsGet(baseUrl, token, clientId, '/identity');
  return mc.machineIdentifier || null;
}

module.exports = {
  PRODUCT, plexHeaders, createPin, authUrl, pollPin, plexUser, findServer,
  listSections, listSectionItems, normaliseItem, seasonOneEpisodes, serverIdentity,
  homeUsers, switchHomeUser,
};
