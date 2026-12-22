import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

// Local database (node:sqlite, no native dependency). Schema versions live in PRAGMA user_version; append new steps, never edit old ones.
const MIGRATIONS: string[] = [
  `CREATE TABLE posts (
     id TEXT PRIMARY KEY,
     kind TEXT NOT NULL CHECK (kind IN ('image','carousel','reel','story')),
     caption TEXT NOT NULL DEFAULT '',
     hashtags TEXT NOT NULL DEFAULT '[]',
     media TEXT NOT NULL DEFAULT '[]',
     status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','scheduled','publishing','published','failed','cancelled')),
     scheduled_at TEXT,
     published_at TEXT,
     ig_media_id TEXT,
     ig_container_id TEXT,
     permalink TEXT,
     attempts INTEGER NOT NULL DEFAULT 0,
     error TEXT,
     source TEXT NOT NULL DEFAULT 'ui',
     product_slugs TEXT NOT NULL DEFAULT '[]',
     planned_date TEXT,
     notes TEXT NOT NULL DEFAULT '',
     removed_at TEXT,
     created_at TEXT NOT NULL,
     updated_at TEXT NOT NULL
   );
   CREATE INDEX posts_status_sched ON posts (status, scheduled_at);
   CREATE INDEX posts_planned ON posts (planned_date);`,
  // The assistant: conversations, the cards it proposes, the file changes it made (to undo them) and what it spent.
  `CREATE TABLE ai_threads (
     id TEXT PRIMARY KEY,
     title TEXT NOT NULL DEFAULT '',
     created_at TEXT NOT NULL,
     updated_at TEXT NOT NULL
   );
   CREATE TABLE ai_messages (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     thread_id TEXT NOT NULL REFERENCES ai_threads(id) ON DELETE CASCADE,
     role TEXT NOT NULL CHECK (role IN ('user','assistant')),
     content TEXT NOT NULL,
     raw TEXT,
     created_at TEXT NOT NULL
   );
   CREATE INDEX ai_messages_thread ON ai_messages (thread_id, id);
   CREATE TABLE ai_proposals (
     id TEXT PRIMARY KEY,
     thread_id TEXT NOT NULL REFERENCES ai_threads(id) ON DELETE CASCADE,
     kind TEXT NOT NULL,
     payload TEXT NOT NULL,
     status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','rejected','failed')),
     result TEXT,
     created_at TEXT NOT NULL,
     updated_at TEXT NOT NULL
   );
   CREATE INDEX ai_proposals_thread ON ai_proposals (thread_id);
   CREATE TABLE ai_changes (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     thread_id TEXT NOT NULL REFERENCES ai_threads(id) ON DELETE CASCADE,
     op TEXT NOT NULL CHECK (op IN ('create','edit','delete','move')),
     path TEXT NOT NULL,
     to_path TEXT,
     snapshot TEXT,
     undone INTEGER NOT NULL DEFAULT 0,
     created_at TEXT NOT NULL
   );
   CREATE INDEX ai_changes_thread ON ai_changes (thread_id);
   CREATE TABLE ai_usage (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     ts TEXT NOT NULL,
     thread_id TEXT,
     provider TEXT NOT NULL,
     model TEXT NOT NULL,
     input INTEGER NOT NULL,
     output INTEGER NOT NULL
   );`,
];

export type Db = DatabaseSync;

export function openDb(file: string): Db {
  if (file !== ":memory:") mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
  const version = (db.prepare("PRAGMA user_version").get() as { user_version: number }).user_version;
  for (let v = version; v < MIGRATIONS.length; v++) {
    db.exec("BEGIN");
    try {
      db.exec(MIGRATIONS[v]);
      db.exec(`PRAGMA user_version = ${v + 1}`);
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  return db;
}
