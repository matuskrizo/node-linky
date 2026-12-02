import fs from 'node:fs';
import path from 'node:path';
// 💡 Node má od verzie 22 vstavanú SQLite – žiadna inštalácia databázového servera ani natívneho balíka.
import { DatabaseSync } from 'node:sqlite';

export function openDatabase(file) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });

  const db = new DatabaseSync(file);

  // Jednoduchá "migrácia": tabuľky vytvoríme, ak ešte neexistujú.
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS links (
      code        TEXT PRIMARY KEY,
      url         TEXT NOT NULL,
      created_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS clicks (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      code        TEXT NOT NULL REFERENCES links(code) ON DELETE CASCADE,
      clicked_at  TEXT NOT NULL DEFAULT (datetime('now')),
      referrer    TEXT,
      user_agent  TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_clicks_code ON clicks(code, clicked_at);
  `);

  return db;
}
