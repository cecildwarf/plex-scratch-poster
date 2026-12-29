#!/usr/bin/env bash
# The Gilded Hundred one-and-done installer.
# Clones (or updates) the repo, then builds and starts the container.
# Safe to re-run: charts, keys and logins live in ./data and are kept.
set -euo pipefail

REPO="https://github.com/cecildwarf/plex-scratch-poster.git"
DIR="${SCRATCH_POSTER_DIR:-$HOME/plex-scratch-poster}"

if [ -d "$DIR/.git" ]; then
  echo "Updating existing install in $DIR ..."
  git -C "$DIR" pull --ff-only
else
  echo "Installing The Gilded Hundred into $DIR ..."
  git clone "$REPO" "$DIR"
fi

cd "$DIR"
mkdir -p data
docker compose up -d --build

echo
echo "The Gilded Hundred is running."
echo "Open http://$(hostname -I 2>/dev/null | awk '{print $1}'):3020 on your phone"
echo "and log in with Plex. First login claims the app and starts the setup wizard."
