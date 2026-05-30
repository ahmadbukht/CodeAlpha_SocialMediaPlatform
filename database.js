const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, 'social.db');
let _db = null;

function save() {
  if (!_db) return;
  fs.writeFileSync(DB_PATH, Buffer.from(_db.export()));
}

const db = {
  prepare(sql) {
    return {
      get(...params) {
        const stmt = _db.prepare(sql);
        try {
          if (params.length) stmt.bind(params.flat());
          return stmt.step() ? stmt.getAsObject() : undefined;
        } finally { stmt.free(); }
      },
      all(...params) {
        const rows = [];
        const stmt = _db.prepare(sql);
        try {
          if (params.length) stmt.bind(params.flat());
          while (stmt.step()) rows.push(stmt.getAsObject());
          return rows;
        } finally { stmt.free(); }
      },
      run(...params) {
        _db.run(sql, params.length ? params.flat() : null);
        const meta = _db.exec('SELECT last_insert_rowid(), changes()')[0];
        save();
        return { lastInsertRowid: meta?.values[0][0] ?? 0, changes: meta?.values[0][1] ?? 0 };
      }
    };
  },
  exec(sql) { _db.exec(sql); save(); },
  transaction(fn) {
    return (...args) => {
      _db.run('BEGIN');
      try { const r = fn(...args); _db.run('COMMIT'); save(); return r; }
      catch (e) { try { _db.run('ROLLBACK'); } catch {} throw e; }
    };
  }
};

async function initDb() {
  const SQL = await initSqlJs();
  _db = fs.existsSync(DB_PATH)
    ? new SQL.Database(fs.readFileSync(DB_PATH))
    : new SQL.Database();

  _db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE,
      password TEXT NOT NULL,
      bio TEXT DEFAULT '',
      avatar_color TEXT DEFAULT '#7c3aed',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      content TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      content TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS likes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      UNIQUE(post_id, user_id)
    );
    CREATE TABLE IF NOT EXISTS followers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      follower_id INTEGER NOT NULL,
      following_id INTEGER NOT NULL,
      UNIQUE(follower_id, following_id)
    );
  `);

  save();
  return db;
}

module.exports = { initDb, db };
