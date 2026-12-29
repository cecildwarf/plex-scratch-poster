# The Gilded Hundred — Spec (2026-12-29)

Name: The Gilded Hundred (picked by Cecil 2026-12-29). Repo: GitHub (Cecil creates empty repo; GitHub App cannot create repos).
Runs: one Docker container on the Beelink beside Plex / What to Watch, SQLite in a /data volume.
Access: same route as What to Watch (DDNS + port forward, new port), PWA, touch-first iPhone.

## Core loop
1. User logs in with Plex (PIN/OAuth flow, same style as What to Watch login).
2. User picks categories, toggles, generates a Top 100 chart from Juggernaut library ONLY.
3. Chart is preserved per user in SQLite between sessions; multiple charts per user allowed.
4. When Plex play state shows the item watched after chart generation, its foil tile
   glows gold and becomes scratchable. Finger-scratch (canvas) past a threshold
   auto-reveals the sticker with confetti + star burst (+ optional sound/haptics).
5. Roulette: spin lights up remaining tiles in sequence, easing slower, lands on one,
   offers Watch Now / Spin again.
6. Watch Now: app.plex.tv details deep link (machineIdentifier + ratingKey),
   same Open-in-Plex behaviour as What to Watch; plex:// preplay link on mobile if it proves reliable.
7. Gallery: any logged-in user can view other users' charts read-only, with progress %.

## Chart generation
- Source: selected Plex libraries on Juggernaut only. Dedupe by Plex GUID (editions/4K+1080p = one entry).
- Categories (to confirm with Cecil): genre include/exclude, content rating ceiling,
  decade/era, library. Default taste guard: horror excluded unless explicitly included.
- Toggles: Include already-seen (default OFF = exclude viewCount>0 for that user);
  Include TV series (default OFF; S1 completion counts).
- Scoring (default, tunable in Settings):
  base = 0.55*IMDb + 0.45*Rotten Tomatoes critic, both normalised 0-10,
  renormalised when one is missing, small penalty when only one source exists.
  Ratings read from Plex Rating[] entries (imdb / rottentomatoes) first;
  free enrichment only (e.g. OMDb free tier) by IMDb id, cached, only for items
  Plex lacks scores for. Nothing in this app may require payment.
  Server-user boost: each distinct server user who rated >= 4 stars (userRating >= 8/10)
  adds +0.35, capped +1.05. Boost strength is a Settings slider.
- Snapshot at generation: per item store baseline viewCount, lastViewedAt, and for TV
  per-episode S1 viewCounts. Unlock = viewCount increased / lastViewedAt > chart createdAt.
  (Baseline guard stops a pre-chart watch or a partial from unlocking it.)
- TV unlock: every Season 1 episode watched after generation (viewCount above baseline).
  Progress ring on tile shows S1 episodes done / total.
- Included-seen items still require a rewatch after generation to scratch (to confirm).

## The ratings trap (decide before build)
Admin token alone returns only the admin's userRating / viewCount / lastViewedAt.
Other users' 4+ star ratings need one of:
  A. Each user logs in with Plex once; app syncs that user's ratings + watch state
     with their token (encrypted at rest) and aggregates. Clean, supported, but the
     boost only counts users who have logged in at least once.
  B. Read Plex's library DB read-only (metadata_item_settings per account).
     Instant all-user ratings, but fragile across Plex updates and mounts the
     crown-jewel DB into another container.
Default plan: A, with the gallery/login making A happen naturally.

## Sticker art — FREE ONLY (Cecil, 2026-12-29: will not pay for anything)
CHOSEN 2026-12-29: route 2, Fanart.tv + TMDB clearart/logo composites with
poster-art fallback. No AI generation in v1.
No paid APIs, no card, no trial that converts. Any quota exhaustion pauses the
queue and falls back to poster art; it never bills.
Free routes checked 2026-12-29:
1. Cloudflare Workers AI free allocation: 10,000 Neurons/day on Workers Free,
   roughly 170 FLUX.1 schnell images at 1024px or ~230 at 512px per day.
   Lazy-generate per unique film while hidden under foil, cache by GUID, share
   across charts/users. Cecil already has a Cloudflare account; he creates an
   API token and puts it in the Beelink .env. Stay on Workers Free: past quota,
   requests fail/pause, no charge. Poster fallback until generation lands.
   Prompt rules: iconic prop/scene, no actor likeness, no text, bold flat colours,
   die-cut sticker look applied in CSS.
2. Fanart.tv + TMDB artwork composite (free keys, personal/non-commercial):
   fanart.tv clearart (transparent character/object art), HD logos, disc art;
   TMDB logos and textless backdrops. Composite clearart/logo over a palette
   background from the poster = sticker look with zero generation.
   Coverage varies by film; poster fallback for gaps.
3. Local generation on the Beelink (FastSD CPU / SD Turbo LCM, ~2GB RAM):
   free forever, no account, background queue. N150 will be slow per image
   (tens of seconds, estimate) and competes with Plex/Tdarr CPU; quality below FLUX.
4. Poster-art stickers: Plex poster/backdrop, locally transformed (crop,
   posterise/duotone, palette border, die-cut shape). Free, instant, always works.
   This is the guaranteed fallback layer under every other route.
5. Procedural SVG icons: curated icon set + genre palette. Free, instant, consistent;
   least wow, generic on obscure titles.
Also free: Syl can generate an initial sample/pack with her own image tool at no
cost to Cecil, but that does not automate new films, so it cannot be the only route.

## Screens (playbook defaults apply)
- Login (Plex), Home (my charts + progress), Create chart (categories/toggles/preview count),
  Poster (the board: foil tiles, title+year under each, gold glow = ready, sticker = done,
  centre title block like the physical poster), Roulette overlay, Gallery (others, view-only),
  Settings (scoring weights, boost strength, sound/haptics/reduced-motion, chart visibility,
  libraries, sign out). Search/filter/sort on gallery + chart list.
- States: loading skeletons, empty, plain-language errors with retry, success celebrations.
- Destructive: delete/regenerate chart confirmed; regenerating never touches Plex data.
- Sync: on login, on chart open, and a background poll (e.g. every 15 min) for
  ready-to-scratch unlocks; no notifications during quiet hours if ever added.

## Data model (SQLite)
users(plex_id, username, avatar, token_enc, last_sync)
charts(id, owner_id, title, created_at, filters_json, include_seen, include_tv, visibility)
chart_items(chart_id, rating_key, guid, type, title, year, rank, score_json,
            baseline_json, state[locked|ready|scratched], unlocked_at, scratched_at)
user_ratings(user_id, guid, user_rating, view_count, last_viewed_at, synced_at)
stickers(guid, status, path_or_url, prompt, created_at)
library_cache(rating_key, guid, metadata_json, ratings_json, updated_at)

## First-run setup wizard (Cecil, 2026-12-29: UI, not file editing)
- No .env editing for keys. First Plex login claims the app: that user becomes
  owner/admin. Immediately after first login, a setup wizard asks for the
  Fanart.tv and TMDB free API keys, each with a "get a free key" link, a
  Test button that validates against the real API, and a Skip option
  (poster stickers only, add keys later in Settings).
- Keys are stored server-side in SQLite, encrypted at rest, masked in the UI
  (last 4 only), never sent back to any browser, never shown to non-admin users.
  Admin can replace/remove them in Settings; removal is confirmed.
- Owner's Plex server access token from PIN login is the library sync token;
  no separate PLEX_ADMIN_TOKEN file editing. Plex server URL is discovered
  from plex.tv resources, with a Settings override field if LAN URL is preferred.
- Later users never see the wizard or the keys; they just log in with Plex.
- Env vars remain only as optional overrides for power users, never required.

## Deployment
- docker-compose.yml on Beelink; data volume holds SQLite (charts, users, keys).
- Files delivered as attachments for FileZilla; one short hand-typed run command.
- Verify on Cecil's iPhone: login, setup wizard, generate, watch-state unlock,
  scratch, roulette, Watch Now.
