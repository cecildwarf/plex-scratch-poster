'use strict';
// Free artwork: fanart.tv clearart/logos + TMDB logos/textless backdrops.
// URLs are stored in SQLite; image files are never copied into storage.
// No keys configured -> returns poster-only status, frontend falls back.

async function fetchJson(url, timeoutMs = 15000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { 'Accept': 'application/json' } });
    if (!res.ok) return null;
    return await res.json();
  } catch { return null; } finally { clearTimeout(t); }
}

// Pick best fanart entry: English first, then most likes.
function pickFanart(list) {
  if (!Array.isArray(list) || !list.length) return null;
  const sorted = [...list].sort((a, b) => {
    const langScore = (x) => (x.lang === 'en' ? 0 : x.lang === '00' || !x.lang ? 1 : 2);
    if (langScore(a) !== langScore(b)) return langScore(a) - langScore(b);
    return (Number(b.likes) || 0) - (Number(a.likes) || 0);
  });
  return sorted[0].url || null;
}

async function fanartArtwork(item, apiKey) {
  if (!apiKey) return {};
  let data = null;
  if (item.type === 'movie' && item.tmdbId) {
    data = await fetchJson(`https://webservice.fanart.tv/v3/movies/${encodeURIComponent(item.tmdbId)}?api_key=${encodeURIComponent(apiKey)}`);
  } else if (item.type === 'show' && item.tvdbId) {
    data = await fetchJson(`https://webservice.fanart.tv/v3/tv/${encodeURIComponent(item.tvdbId)}?api_key=${encodeURIComponent(apiKey)}`);
  }
  if (!data) return {};
  return {
    clearart: pickFanart(data.hdmovieclearart) || pickFanart(data.movieart) ||
              pickFanart(data.hdclearart) || pickFanart(data.clearart) ||
              pickFanart(data.characterart),
    logo: pickFanart(data.hdmovielogo) || pickFanart(data.movielogo) ||
          pickFanart(data.hdtvlogo) || pickFanart(data.clearlogo),
    disc: pickFanart(data.moviedisc),
    backdrop: pickFanart(data.moviebackground) || pickFanart(data.showbackground),
  };
}

async function tmdbArtwork(item, apiKey) {
  if (!apiKey || !item.tmdbId) return {};
  const kind = item.type === 'show' ? 'tv' : 'movie';
  const data = await fetchJson(
    `https://api.themoviedb.org/3/${kind}/${encodeURIComponent(item.tmdbId)}/images` +
    `?api_key=${encodeURIComponent(apiKey)}&include_image_language=en,null`);
  if (!data) return {};
  const img = (p, size) => p ? `https://image.tmdb.org/t/p/${size}${p}` : null;
  const logos = (data.logos || []).filter(l => l.iso_639_1 === 'en' || !l.iso_639_1);
  logos.sort((a, b) => (b.vote_average || 0) - (a.vote_average || 0));
  // Textless backdrops have iso_639_1 null — best sticker background.
  const backdrops = [...(data.backdrops || [])].sort((a, b) => {
    const textless = (x) => (x.iso_639_1 ? 1 : 0);
    if (textless(a) !== textless(b)) return textless(a) - textless(b);
    return (b.vote_average || 0) - (a.vote_average || 0);
  });
  return {
    logo: logos.length ? img(logos[0].file_path, 'w500') : null,
    backdrop: backdrops.length ? img(backdrops[0].file_path, 'w780') : null,
  };
}

// Resolve one item. Returns {clearart, logo, backdrop, disc, source, status}
async function resolveArtwork(item, { fanartKey, tmdbKey }) {
  if (!fanartKey && !tmdbKey) {
    return { clearart: null, logo: null, backdrop: null, disc: null, source: 'poster', status: 'no-keys' };
  }
  const [fan, tmdb] = await Promise.all([
    fanartArtwork(item, fanartKey),
    tmdbArtwork(item, tmdbKey),
  ]);
  const out = {
    clearart: fan.clearart || null,
    logo: fan.logo || tmdb.logo || null,
    backdrop: tmdb.backdrop || fan.backdrop || null,
    disc: fan.disc || null,
  };
  out.source = out.clearart ? 'fanart-clearart' : out.logo ? 'logo' : out.backdrop ? 'backdrop' : 'poster';
  out.status = (out.clearart || out.logo || out.backdrop) ? 'ok' : 'none-found';
  return out;
}

module.exports = { resolveArtwork, pickFanart };
