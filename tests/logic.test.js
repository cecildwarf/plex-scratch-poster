'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const L = require('../src/logic');

test('baseScore blends 0.55 IMDb + 0.45 RT critic', () => {
  assert.ok(Math.abs(L.baseScore(9, 8) - (0.55 * 9 + 0.45 * 8)) < 1e-9);
});

test('baseScore renormalises with small penalty when one source missing', () => {
  assert.equal(L.baseScore(9, null), 8.85);
  assert.equal(L.baseScore(null, 9), 8.85);
  assert.equal(L.baseScore(null, null), null);
  assert.equal(L.baseScore(0, 0), null);
});

test('boost is +0.35 per 4+star user, capped at +1.05', () => {
  assert.equal(L.boostFor(0), 0);
  assert.equal(L.boostFor(1), 0.35);
  assert.equal(L.boostFor(3), 1.05);
  assert.equal(L.boostFor(10), 1.05);
});

test('finalScore adds capped boost', () => {
  const s = L.finalScore({ imdb: 8, rtCritic: 8 }, 5);
  assert.equal(s.base, 8);
  assert.equal(s.boost, 1.05);
  assert.equal(s.total, 9.05);
  assert.equal(L.finalScore({ imdb: null, rtCritic: null }, 5), null);
});

test('dedupe by guid keeps richest copy (4K + 1080p = one entry)', () => {
  const items = [
    { guid: 'plex://movie/1', ratingKey: '10', title: 'A', imdb: null, rtCritic: null, thumb: null, addedAt: 5 },
    { guid: 'plex://movie/1', ratingKey: '11', title: 'A', imdb: 8.5, rtCritic: 9, thumb: '/t', addedAt: 1 },
    { guid: 'plex://movie/2', ratingKey: '12', title: 'B', imdb: 7, rtCritic: 7, thumb: '/t', addedAt: 1 },
  ];
  const out = L.dedupeByGuid(items);
  assert.equal(out.length, 2);
  assert.equal(out.find(i => i.guid === 'plex://movie/1').ratingKey, '11');
});

test('filter defaults: horror excluded, seen excluded, TV excluded', () => {
  const f = L.normaliseFilters({});
  assert.deepEqual(f.genresExclude, ['Horror']);
  assert.equal(f.includeSeen, false);
  assert.equal(f.includeTv, false);
  const horror = { type: 'movie', genres: ['Horror'], seen: false };
  const seen = { type: 'movie', genres: ['Drama'], seen: true };
  const show = { type: 'show', genres: ['Drama'], seen: false };
  const ok = { type: 'movie', genres: ['Drama'], seen: false };
  assert.equal(L.passesFilters(horror, f), false);
  assert.equal(L.passesFilters(seen, f), false);
  assert.equal(L.passesFilters(show, f), false);
  assert.equal(L.passesFilters(ok, f), true);
});

test('explicitly including Horror beats the default exclusion', () => {
  const f = L.normaliseFilters({ genresInclude: ['Horror'] });
  assert.deepEqual(f.genresExclude, []);
  assert.equal(L.passesFilters({ type: 'movie', genres: ['Horror'], seen: false }, f), true);
});

test('content-rating ceiling and decade filter; unrated passes ceiling', () => {
  const f = L.normaliseFilters({ maxContentRating: 'PG-13', decades: [1990] });
  assert.equal(L.passesFilters({ type: 'movie', genres: [], contentRating: 'R', year: 1995 }, f), false);
  assert.equal(L.passesFilters({ type: 'movie', genres: [], contentRating: 'PG', year: 1995 }, f), true);
  assert.equal(L.passesFilters({ type: 'movie', genres: [], contentRating: null, year: 1995 }, f), true);
  assert.equal(L.passesFilters({ type: 'movie', genres: [], contentRating: 'PG', year: 1985 }, f), false);
  assert.equal(L.passesFilters({ type: 'show', genres: [], contentRating: 'TV-MA', year: 1995 },
    L.normaliseFilters({ maxContentRating: 'PG-13', includeTv: true })), false);
  // Hard cap: R+ never charts even with no ceiling; unrated still passes.
  const open = L.normaliseFilters({ includeTv: true });
  assert.equal(L.passesFilters({ type: 'movie', genres: [], contentRating: 'R', year: 1995 }, open), false);
  assert.equal(L.passesFilters({ type: 'movie', genres: [], contentRating: 'NC-17', year: 1995 }, open), false);
  assert.equal(L.passesFilters({ type: 'show', genres: [], contentRating: 'TV-MA', year: 1995 }, open), false);
  assert.equal(L.passesFilters({ type: 'movie', genres: [], contentRating: 'PG-13', year: 1995 }, open), true);
  assert.equal(L.passesFilters({ type: 'movie', genres: [], contentRating: null, year: 1995 }, open), true);
});

test('selectTop ranks by boosted score and limits to 100', () => {
  const items = [];
  for (let i = 0; i < 150; i++) {
    items.push({ guid: `g${i}`, ratingKey: String(i), title: `Film ${i}`, type: 'movie',
      genres: ['Drama'], year: 2000, imdb: 5 + (i % 50) / 10, rtCritic: 5 + (i % 50) / 10,
      seen: false, fourStarUsers: 0 });
  }
  items.push({ guid: 'boosted', ratingKey: '999', title: 'Boosted', type: 'movie', genres: ['Drama'],
    year: 2000, imdb: 9.0, rtCritic: 9.0, seen: false, fourStarUsers: 3 });
  const top = L.selectTop(items, {});
  assert.equal(top.length, 100);
  assert.equal(top[0].guid, 'boosted'); // 9.0 + 1.05 beats the 9.9s
  assert.equal(top[0].rank, 1);
  assert.ok(top.every((t, i) => t.rank === i + 1));
});

test('movie unlock: viewCount above baseline or lastViewed after creation', () => {
  const created = 1_700_000_000;
  // never watched
  assert.equal(L.evaluateMovie({ viewCount: 0 }, { viewCount: 0, lastViewedAt: 0 }, created).ready, false);
  // watched after creation
  assert.equal(L.evaluateMovie({ viewCount: 0 }, { viewCount: 1, lastViewedAt: created + 10 }, created).ready, true);
  // included-seen: watched before creation only -> still locked (needs rewatch)
  assert.equal(L.evaluateMovie({ viewCount: 2, lastViewedAt: created - 100 },
    { viewCount: 2, lastViewedAt: created - 100 }, created).ready, false);
  // included-seen rewatched -> ready
  assert.equal(L.evaluateMovie({ viewCount: 2 }, { viewCount: 3, lastViewedAt: created + 5 }, created).ready, true);
  // lastViewed after creation even if viewCount somehow unchanged
  assert.equal(L.evaluateMovie({ viewCount: 1 }, { viewCount: 1, lastViewedAt: created + 5 }, created).ready, true);
});

test('TV unlock: every S1 episode above baseline, with progress', () => {
  const base = [{ ratingKey: '1', viewCount: 0 }, { ratingKey: '2', viewCount: 1 }, { ratingKey: '3', viewCount: 0 }];
  let r = L.evaluateShow(base, [{ ratingKey: '1', viewCount: 1 }, { ratingKey: '2', viewCount: 1 }, { ratingKey: '3', viewCount: 0 }]);
  assert.equal(r.ready, false);
  assert.equal(r.done, 1); // ep2 was already seen pre-chart, does not count
  assert.equal(r.total, 3);
  r = L.evaluateShow(base, [{ ratingKey: '1', viewCount: 1 }, { ratingKey: '2', viewCount: 2 }, { ratingKey: '3', viewCount: 1 }]);
  assert.equal(r.ready, true);
  assert.equal(r.progress, 1);
  assert.equal(L.evaluateShow([], []).ready, false);
});

test('parseRatings reads Plex Rating[] shapes', () => {
  const meta = { Rating: [
    { image: 'imdb://image.rating', value: 8.7, type: 'audience' },
    { image: 'rottentomatoes://image.rating.ripe', value: 94, type: 'critic' },
    { image: 'rottentomatoes://image.rating.upright', value: 8.8, type: 'audience' },
    { image: 'themoviedb://image.rating', value: 8.1, type: 'audience' },
  ] };
  const r = L.parseRatings(meta);
  assert.equal(r.imdb, 8.7);
  assert.equal(r.rtCritic, 9.4);
  assert.equal(r.rtAudience, 8.8);
  assert.equal(r.tmdb, 8.1);
});

test('parseRatings falls back to rating/audienceRating fields', () => {
  const r = L.parseRatings({ rating: 7.9, ratingImage: 'rottentomatoes://image.rating.rotten',
    audienceRating: 8.2, audienceRatingImage: 'rottentomatoes://image.rating.upright' });
  assert.equal(r.rtCritic, 7.9);
  assert.equal(r.rtAudience, 8.2);
  assert.equal(r.imdb, null);
});

test('parseExternalIds from Guid[] and legacy guid', () => {
  const ids = L.parseExternalIds({ guid: 'plex://movie/abc',
    Guid: [{ id: 'tmdb://603' }, { id: 'imdb://tt0133093' }, { id: 'tvdb://81189' }] });
  assert.deepEqual(ids, { tmdb: '603', imdb: 'tt0133093', tvdb: '81189' });
  const legacy = L.parseExternalIds({ guid: 'com.plexapp.agents.imdb://tt0133093?lang=en', Guid: [] });
  assert.equal(legacy.imdb, 'tt0133093');
});
