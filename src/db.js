'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

let DatabaseSync;
try {
  ({ DatabaseSync } = require('node:sqlite'));
} catch (e) {
  console.error('node:sqlite unavailable — need Node >= 22.5 (Docker image uses Node 24).', e.message);
  throw e;
}

function openDb(dataDir) {
  fs.mkdirSync(dataDir, { recursive: true });
  const db = new DatabaseSync(path.join(dataDir, 'scratch-poster.db'));
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT);
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      plex_id TEXT UNIQUE, username TEXT, avatar TEXT,
      account_token_enc TEXT, server_token_enc TEXT,
      is_demo INTEGER DEFAULT 0, is_admin INTEGER DEFAULT 0, settings_json TEXT DEFAULT '{}',
      created_at INTEGER, last_sync INTEGER
    );
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY, user_id INTEGER, created_at INTEGER, expires_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS library_items (
      guid TEXT PRIMARY KEY, rating_key TEXT, type TEXT, title TEXT, year INTEGER,
      content_rating TEXT, genres_json TEXT, thumb TEXT, art TEXT,
      tmdb_id TEXT, imdb_id TEXT, tvdb_id TEXT,
      imdb REAL, rt_critic REAL, rt_audience REAL, tmdb_score REAL,
      added_at INTEGER, updated_at INTEGER, is_demo INTEGER DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS user_state (
      user_id INTEGER, guid TEXT, rating_key TEXT,
      view_count INTEGER DEFAULT 0, last_viewed_at INTEGER DEFAULT 0,
      user_rating REAL, synced_at INTEGER,
      PRIMARY KEY (user_id, guid)
    );
    CREATE TABLE IF NOT EXISTS charts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_id INTEGER, title TEXT, created_at INTEGER,
      filters_json TEXT, visibility TEXT DEFAULT 'users',
      favourite INTEGER DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS chart_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      chart_id INTEGER, rank INTEGER, guid TEXT, rating_key TEXT,
      type TEXT, title TEXT, year INTEGER, score_json TEXT,
      baseline_json TEXT, state TEXT DEFAULT 'locked',
      progress REAL DEFAULT 0, progress_label TEXT,
      unlocked_at INTEGER, scratched_at INTEGER,
      UNIQUE (chart_id, guid)
    );
    CREATE TABLE IF NOT EXISTS artwork (
      guid TEXT PRIMARY KEY, clearart_url TEXT, logo_url TEXT,
      backdrop_url TEXT, disc_url TEXT, source TEXT,
      status TEXT, checked_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS trivia (
      guid TEXT PRIMARY KEY, fact TEXT, source TEXT, checked_at INTEGER);
    CREATE TABLE IF NOT EXISTS user_achievements (
      user_id INTEGER, ach_id TEXT, earned_at INTEGER, scratched_at INTEGER,
      notable_guid TEXT, notable_title TEXT,
      PRIMARY KEY (user_id, ach_id));
    CREATE TABLE IF NOT EXISTS spin_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      chart_id INTEGER, item_id INTEGER, at INTEGER
    );
    CREATE TABLE IF NOT EXISTS achievement_ledger (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER, kind TEXT, chart_id INTEGER, guid TEXT, rank INTEGER,
      title TEXT, year INTEGER, type TEXT, score REAL, boost REAL,
      genres_json TEXT, content_rating TEXT, at INTEGER,
      UNIQUE(user_id,kind,chart_id,guid,rank));
    CREATE INDEX IF NOT EXISTS idx_chart_items_chart ON chart_items(chart_id, rank);
    CREATE INDEX IF NOT EXISTS idx_user_state_guid ON user_state(guid);
  `);
  // Migrations for DBs created by earlier builds.
  for (const [table, col, def] of [['users','is_admin','INTEGER DEFAULT 0'],
                                   ['library_items','is_demo','INTEGER DEFAULT 0'],
                                   ['library_items','directors_json','TEXT'],
                                   ['library_items','cast_json','TEXT'],['library_items','duration_min','INTEGER'],['user_achievements','level','INTEGER DEFAULT 0'],['user_achievements','scratched_level','INTEGER DEFAULT 0']]) {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all().map(r => r.name);
    if (!cols.includes(col)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
  }
  return db;
}

// AES-256-GCM token encryption at rest. Key derived from SESSION_SECRET.
function makeCipher(secret) {
  const key = crypto.createHash('sha256').update(String(secret)).digest();
  return {
    encrypt(plain) {
      if (!plain) return null;
      const iv = crypto.randomBytes(12);
      const c = crypto.createCipheriv('aes-256-gcm', key, iv);
      const enc = Buffer.concat([c.update(String(plain), 'utf8'), c.final()]);
      return ['v1', iv.toString('base64'), c.getAuthTag().toString('base64'),
        enc.toString('base64')].join('.');
    },
    decrypt(stored) {
      if (!stored) return null;
      try {
        const [, iv, tag, enc] = stored.split('.');
        const d = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64'));
        d.setAuthTag(Buffer.from(tag, 'base64'));
        return Buffer.concat([d.update(Buffer.from(enc, 'base64')), d.final()]).toString('utf8');
      } catch { return null; }
    },
  };
}

module.exports = { openDb, makeCipher };
