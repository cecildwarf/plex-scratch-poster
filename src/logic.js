'use strict';
// Pure chart logic — no I/O, unit-tested in tests/logic.test.js.

const CONTENT_RANK = {
  'G': 1, 'TV-G': 1, 'TV-Y': 1, 'TV-Y7': 2, 'PG': 2, 'TV-PG': 2,
  'PG-13': 3, 'TV-14': 3, 'R': 4, 'TV-MA': 4, 'NC-17': 5, 'X': 5,
};
function contentRank(rating) {
  if (!rating) return null; // unrated / unknown
  const key = String(rating).trim().toUpperCase().replace(/^US\//, '');
  return CONTENT_RANK[key] ?? null;
}

// IMDb + RT critic, both 0-10. Renormalise when one missing; small penalty
// when only one source exists so a single-source 9.0 doesn't beat a
// two-source 8.9. Returns null when neither exists.
function baseScore(imdb, rtCritic) {
  const hasI = typeof imdb === 'number' && imdb > 0;
  const hasR = typeof rtCritic === 'number' && rtCritic > 0;
  if (hasI && hasR) return 0.55 * imdb + 0.45 * rtCritic;
  if (hasI) return imdb - 0.15;
  if (hasR) return rtCritic - 0.15;
  return null;
}

const BOOST_PER_USER = 0.35;
const BOOST_CAP = 1.05;
function boostFor(fourStarUserCount, perUser = BOOST_PER_USER, cap = BOOST_CAP) {
  if (!fourStarUserCount || fourStarUserCount < 0) return 0;
  return Math.round(Math.min(cap, fourStarUserCount * perUser) * 100) / 100;
}

function finalScore(item, fourStarUserCount) {
  const base = baseScore(item.imdb, item.rtCritic);
  if (base === null) return null;
  const r2 = n => Math.round(n * 100) / 100;
  return { base: r2(base), boost: boostFor(fourStarUserCount), total: r2(base + boostFor(fourStarUserCount)) };
}

// Dedupe by guid, keeping the copy with the most rating data / newest addedAt.
function dedupeByGuid(items) {
  const byGuid = new Map();
  for (const item of items) {
    const key = item.guid || `rk:${item.ratingKey}`;
    const prev = byGuid.get(key);
    if (!prev) { byGuid.set(key, item); continue; }
    const richness = (i) => (i.imdb ? 1 : 0) + (i.rtCritic ? 1 : 0) + (i.thumb ? 1 : 0);
    if (richness(item) > richness(prev) ||
        (richness(item) === richness(prev) && (item.addedAt || 0) > (prev.addedAt || 0))) {
      byGuid.set(key, item);
    }
  }
  return [...byGuid.values()];
}

const DEFAULT_FILTERS = {
  genresInclude: [],
  genresExclude: ['Horror'], // Cecil taste guard: horror out unless explicitly included
  maxContentRating: null,    // e.g. 'PG-13'; null = no ceiling. Unrated always passes.
  decades: [],               // include, e.g. [1980, 1990]; empty = all
  decadesExclude: [],        // e.g. [1930]; never chart these
  includeSeen: false,
  includeTv: false,
  limit: 100,
};

function normaliseFilters(input = {}) {
  const f = { ...DEFAULT_FILTERS, ...input };
  f.genresInclude = Array.isArray(f.genresInclude) ? f.genresInclude : [];
  f.genresExclude = Array.isArray(f.genresExclude) ? f.genresExclude : ['Horror'];
  // Explicitly including a genre beats the default exclusion of it.
  const inc = new Set(f.genresInclude.map(g => g.toLowerCase()));
  f.genresExclude = f.genresExclude.filter(g => !inc.has(g.toLowerCase()));
  f.decades = Array.isArray(f.decades) ? f.decades.map(Number).filter(Boolean) : [];
  f.decadesExclude = Array.isArray(f.decadesExclude) ? f.decadesExclude.map(Number).filter(Boolean) : [];
  f.decadesExclude = f.decadesExclude.filter(d => !f.decades.includes(d));
  f.includeSeen = !!f.includeSeen;
  f.includeTv = !!f.includeTv;
  f.limit = Math.min(200, Math.max(1, Number(f.limit) || 100));
  return f;
}

// item: {type, genres[], contentRating, year, imdb, rtCritic, seen}
function passesFilters(item, filters) {
  const f = filters;
  if (item.type === 'show' && !f.includeTv) return false;
  if (item.type !== 'movie' && item.type !== 'show') return false;
  if (!f.includeSeen && item.seen) return false;
  const genres = (item.genres || []).map(g => g.toLowerCase());
  if (f.genresInclude.length &&
      !f.genresInclude.some(g => genres.includes(g.toLowerCase()))) return false;
  if (f.genresExclude.some(g => genres.includes(g.toLowerCase()))) return false;
  // Hard cap: R / TV-MA and above never chart, even with no ceiling set —
  // Cecil's server holds none on purpose; any present is a mistake.
  // Unrated passes (his standing PG-13-and-lower-or-unrated rule).
  const rank = contentRank(item.contentRating);
  if (rank !== null && rank > CONTENT_RANK['PG-13']) return false;
  if (f.maxContentRating) {
    const ceiling = contentRank(f.maxContentRating);
    if (ceiling !== null && rank !== null && rank > ceiling) return false;
  }
  if (f.decades.length) {
    if (!item.year) return false;
    const decade = Math.floor(item.year / 10) * 10;
    if (!f.decades.includes(decade)) return false;
  }
  if (f.decadesExclude.length && item.year) {
    const decade = Math.floor(item.year / 10) * 10;
    if (f.decadesExclude.includes(decade)) return false;
  }
  return true;
}

// candidates: items with seen + fourStarUsers attached. Returns ranked top-N
// with score breakdown; items with no scores at all rank last (score null)
// only if needed to fill the chart.
function selectTop(candidates, filters) {
  const f = normaliseFilters(filters);
  const eligible = dedupeByGuid(candidates).filter(i => passesFilters(i, f));
  const scored = eligible.map(item => ({ ...item, score: finalScore(item, item.fourStarUsers || 0) }));
  scored.sort((a, b) => {
    const sa = a.score ? a.score.total : -Infinity;
    const sb = b.score ? b.score.total : -Infinity;
    if (sb !== sa) return sb - sa;
    return String(a.title).localeCompare(String(b.title));
  });
  return scored.slice(0, f.limit).map((item, i) => ({ ...item, rank: i + 1 }));
}

// Unlock evaluation.
// Movie: ready when viewCount above baseline OR lastViewedAt after chart creation.
// Included-seen items still need a rewatch: baseline captures the pre-chart state.
function evaluateMovie(baseline, current, chartCreatedAt) {
  const baseViews = baseline?.viewCount || 0;
  const curViews = current?.viewCount || 0;
  const lastViewed = current?.lastViewedAt || 0;
  const ready = curViews > baseViews || (lastViewed > 0 && lastViewed > chartCreatedAt);
  return { ready, progress: ready ? 1 : 0 };
}

// TV: ready when every S1 episode is above its baseline viewCount.
// baselineEpisodes / currentEpisodes: [{ratingKey, viewCount}]
function evaluateShow(baselineEpisodes, currentEpisodes) {
  const base = new Map((baselineEpisodes || []).map(e => [String(e.ratingKey), e.viewCount || 0]));
  const eps = currentEpisodes || [];
  if (!eps.length) return { ready: false, progress: 0, done: 0, total: 0 };
  let done = 0;
  for (const ep of eps) {
    if ((ep.viewCount || 0) > (base.get(String(ep.ratingKey)) || 0)) done++;
  }
  return { ready: done === eps.length, progress: done / eps.length, done, total: eps.length };
}

// Parse Plex Rating[] + rating/audienceRating fallbacks into 0-10 scores.
// Plex shapes seen in the wild:
//  Rating: [{image:'imdb://image.rating', value:8.7, type:'audience'},
//           {image:'rottentomatoes://image.rating.ripe', value:9.4, type:'critic'},
//           {image:'rottentomatoes://image.rating.upright', value:8.8, type:'audience'},
//           {image:'themoviedb://image.rating', value:8.1, type:'audience'}]
//  rating + ratingImage, audienceRating + audienceRatingImage similarly.
function parseRatings(meta) {
  const out = { imdb: null, rtCritic: null, rtAudience: null, tmdb: null };
  const assign = (image, type, value) => {
    if (typeof value !== 'number' || !(value > 0)) return;
    const img = String(image || '').toLowerCase();
    const v = value > 10 ? value / 10 : value; // RT sometimes 0-100
    if (img.startsWith('imdb://')) out.imdb = v;
    else if (img.startsWith('rottentomatoes://')) {
      if (type === 'audience' || img.includes('upright') || img.includes('spilled')) out.rtAudience = v;
      else out.rtCritic = v;
    } else if (img.startsWith('themoviedb://')) out.tmdb = v;
  };
  for (const r of meta.Rating || []) assign(r.image, r.type, r.value);
  if (out.rtCritic === null && out.imdb === null) assign(meta.ratingImage, 'critic', meta.rating);
  else if (out.rtCritic === null) assign(meta.ratingImage, 'critic', meta.rating);
  if (out.rtAudience === null) assign(meta.audienceRatingImage, 'audience', meta.audienceRating);
  // audienceRating with no image is usually RT audience in Plex's agent.
  if (out.rtAudience === null && typeof meta.audienceRating === 'number' && meta.audienceRating > 0) {
    out.rtAudience = meta.audienceRating > 10 ? meta.audienceRating / 10 : meta.audienceRating;
  }
  return out;
}

// External ids from Plex Guid[] : [{id:'tmdb://603'},{id:'imdb://tt0133093'},{id:'tvdb://81189'}]
function parseExternalIds(meta) {
  const ids = { tmdb: null, imdb: null, tvdb: null };
  for (const g of meta.Guid || []) {
    const m = String(g.id || '').match(/^(tmdb|imdb|tvdb):\/\/(.+)$/);
    if (m) ids[m[1]] = m[2];
  }
  // Legacy agent guid, e.g. com.plexapp.agents.imdb://tt0133093?lang=en
  const legacy = String(meta.guid || '').match(/agents\.imdb:\/\/(tt\d+)/);
  if (!ids.imdb && legacy) ids.imdb = legacy[1];
  return ids;
}

module.exports = {
  CONTENT_RANK, contentRank, baseScore, boostFor, finalScore,
  dedupeByGuid, DEFAULT_FILTERS, normaliseFilters, passesFilters,
  selectTop, evaluateMovie, evaluateShow, parseRatings, parseExternalIds,
  BOOST_PER_USER, BOOST_CAP,
};
