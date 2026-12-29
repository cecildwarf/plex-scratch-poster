# Scratch Poster — Top 100 from your own Plex server

A digital scratch-off poster, like the physical "Best 100 Movies" board, but
built from **your** library. Pick categories, get a Top 100 ranked by IMDb +
Rotten Tomatoes (boosted when your server's users gave a film 4+ stars),
watch films on Plex, come back to gold-glowing tiles, and finger-scratch the
foil off to reveal an iconic clearart/logo sticker — confetti included.
Roulette spin for "what next?", Watch Now deep-links into Plex, and everyone
can admire each other's boards in the gallery (view only).

**Free only.** No paid APIs, no card, nothing that bills. Sticker art comes
from free Fanart.tv + TMDB keys; without keys it falls back to poster stickers.

## Install — one and done

On the Beelink (or any Docker host), run this one command:

```sh
curl -fsSL https://raw.githubusercontent.com/cecildwarf/plex-scratch-poster/main/install.sh | bash
```

That clones the repo into `~/plex-scratch-poster`, creates the data folder,
builds the container and starts it. Then open
`http://<beelink-ip>:3020` on your phone and log in with Plex — first login
claims the app and the setup wizard takes it from there.

Prefer not to pipe a script? The same install by hand:

```sh
git clone https://github.com/cecildwarf/plex-scratch-poster.git && cd plex-scratch-poster && mkdir -p data && docker compose up -d --build
```

Update later, also one command (your charts and keys in `./data` are kept):

```sh
cd ~/plex-scratch-poster && git pull && docker compose up -d --build
```

**No config files to edit.** The first person to log in with Plex claims the
app and becomes the owner. A setup wizard immediately walks them through the
two free keys (below), with a Test button for each and a Skip option.
Everyone after that just logs in with Plex — they never see the wizard or keys.

Want to playtest first with demo data? On the login screen (before anyone
claims the app) tap **Try the demo board**, or run `DEMO_MODE=1` /
`npm run demo` locally.

## The two free keys (wizard asks for these)

Both are free, no card. If you ever see an upgrade/payment screen, you're in
the wrong menu — back out.

1. **Fanart.tv** — transparent clearart + logos (the sticker art).
   Get a key: https://fanart.tv/get-an-api-key/
2. **TMDB** — logos + textless backdrops. Choose **personal use**.
   Get a key: https://www.themoviedb.org/settings/api

Paste each into the wizard and tap **Test key**, then **Save**. Keys are
stored encrypted in the app's SQLite database on your server, shown only as
`••••last4`, and can be replaced/removed later in **Settings** (owner only).

Skip is fine too: tiles reveal poster stickers until keys are added.

## How it works

- **Login:** Plex PIN flow (same style as What to Watch). Your Plex password
  never touches this app. Per-user tokens are encrypted at rest.
- **Library sync:** the owner's Plex server token (from their login) syncs the
  movie/show libraries; the server URL is discovered from Plex, with an
  optional LAN override in Settings. Each user's own token syncs their
  watched state and star ratings — that's where the 4+ star boost comes from,
  so it counts everyone who has logged in at least once.
- **Charts:** genre include/exclude (Horror excluded by default), content
  rating ceiling, decades, include-seen toggle (default off), include-TV
  toggle (default off; finishing Season 1 completes the tile).
  Score = 0.55·IMDb + 0.45·Rotten Tomatoes critic, +0.35 per server user who
  rated it 4+ stars, capped at +1.05. Editions dedupe to one tile.
- **Unlock:** a tile turns gold when Plex shows it watched after the chart was
  created (baseline snapshot, so included-seen films need a rewatch).
- **Persistence:** everything lives in `./data` (SQLite). Back up that folder
  and you've backed up every chart, key and login.
- **Remote access:** same trick as What to Watch — a DDNS name plus a port
  forward to 3020, or your existing tunnel.

## Optional environment overrides (never required)

`PORT` (3020), `DATA_DIR` (`./data` / `/data` in Docker), `DEMO_MODE=1`,
`PLEX_URL`, `PLEX_SERVER_NAME` (default `Juggernaut`), `PLEX_MACHINE_ID`,
`FANART_API_KEY`, `TMDB_API_KEY`, `SESSION_SECRET`. See `.env.example`.
The wizard/Settings route is the normal way; env vars just win if present.

## Develop / test

```sh
npm test          # node:test — scoring, boost cap, unlocks, dedupe, filters
npm run demo      # demo board on :3020, no keys needed
```

Node ≥ 22.5 (uses built-in `node:sqlite`, `fetch`, `http` — zero npm
dependencies). Docker image uses Node 24.

## Attribution

This product uses the TMDB API but is not endorsed or certified by TMDB.
Artwork also from fanart.tv.
