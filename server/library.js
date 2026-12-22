// SQLite index of .ssce files, for Recent Files and Search Library.
import { Database } from "bun:sqlite";
import { existsSync, mkdirSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { isSsce } from "./files.js";

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS files (
    id INTEGER PRIMARY KEY,
    path TEXT UNIQUE NOT NULL,
    filename TEXT NOT NULL,
    thumbnail TEXT,
    title TEXT,
    summary TEXT,
    keywords TEXT,
    modified TEXT,
    last_opened TEXT,
    snapshot_count INTEGER DEFAULT 0
  );
  -- Full-text index over the files table, kept in step by the triggers
  CREATE VIRTUAL TABLE IF NOT EXISTS files_fts USING fts5(
    filename, title, summary, keywords, content='files', content_rowid='id'
  );
  CREATE TRIGGER IF NOT EXISTS files_ai AFTER INSERT ON files BEGIN
    INSERT INTO files_fts(rowid, filename, title, summary, keywords)
    VALUES (new.id, new.filename, new.title, new.summary, new.keywords);
  END;
  CREATE TRIGGER IF NOT EXISTS files_ad AFTER DELETE ON files BEGIN
    INSERT INTO files_fts(files_fts, rowid, filename, title, summary, keywords)
    VALUES ('delete', old.id, old.filename, old.title, old.summary, old.keywords);
  END;
  CREATE TRIGGER IF NOT EXISTS files_au AFTER UPDATE ON files BEGIN
    INSERT INTO files_fts(files_fts, rowid, filename, title, summary, keywords)
    VALUES ('delete', old.id, old.filename, old.title, old.summary, old.keywords);
    INSERT INTO files_fts(rowid, filename, title, summary, keywords)
    VALUES (new.id, new.filename, new.title, new.summary, new.keywords);
  END;
`;

const FIELDS = ["path", "filename", "thumbnail", "title", "summary", "keywords", "modified", "last_opened", "snapshot_count"];

const upsertSql = (lastOpened) => `
  INSERT INTO files (${FIELDS.join(", ")}) VALUES (${FIELDS.map((f) => `$${f}`).join(", ")})
  ON CONFLICT(path) DO UPDATE SET
    ${FIELDS.slice(1).map((f) => `${f} = ${f === "last_opened" ? lastOpened : `excluded.${f}`}`).join(", ")}
  RETURNING id`;

const text = (value) => (typeof value === "string" ? value : null);

/** Every .ssce file under a folder. Folders that can't be read are skipped. */
async function findSsceFiles(dir) {
  const found = [];
  for (const entry of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...(await findSsceFiles(path)));
    else if (isSsce(entry.name)) found.push(path);
  }
  return found;
}

async function describe(path) {
  const doc = JSON.parse(await readFile(path, "utf8"));
  const info = doc.frontMatter || {};
  return {
    path,
    filename: basename(path),
    thumbnail: text(doc.thumbnail),
    title: text(info.title),
    summary: text(info.summary),
    keywords: Array.isArray(doc.keywords) ? doc.keywords.filter((k) => typeof k === "string").join(" ") : null,
    modified: text(info.modified),
    last_opened: text(info.modified), // So that files never opened here still show in Recent
    snapshot_count: Array.isArray(doc.snapshots) ? doc.snapshots.length : 0,
  };
}

export function openLibrary(dbPath) {
  mkdirSync(dirname(dbPath), { recursive: true });
  const db = new Database(dbPath, { strict: true });
  db.exec(SCHEMA);

  const upsert = db.query(upsertSql("excluded.last_opened"));
  const reindex = db.query(upsertSql("COALESCE(files.last_opened, excluded.last_opened)"));
  const remove = db.query("DELETE FROM files WHERE path = ?");
  const pick = (file) => Object.fromEntries(FIELDS.map((f) => [f, file[f] ?? (f === "snapshot_count" ? 0 : null)]));

  const commands = {
    db_upsert_file: ({ file }) => upsert.get(pick(file)).id,

    db_get_recent_files: ({ limit }) =>
      db.query("SELECT * FROM files WHERE last_opened IS NOT NULL ORDER BY last_opened DESC LIMIT ?").all(limit),

    db_search_files({ params }) {
      const where = [];
      const values = [];
      // Quote each word so that punctuation isn't read as search syntax; "*" matches by prefix
      const words = (params.query || "").split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
      if (words.length) {
        where.push("id IN (SELECT rowid FROM files_fts WHERE files_fts MATCH ?)");
        values.push(words.map((w) => `"${w.replaceAll('"', '""')}"*`).join(" "));
      } else if (params.query?.trim()) {
        return []; // Only punctuation: nothing can match
      }
      if (params.from_date) {
        where.push("modified >= ?");
        values.push(params.from_date);
      }
      if (params.to_date) {
        where.push("modified <= ?");
        values.push(params.to_date);
      }
      const filter = where.length ? `WHERE ${where.join(" AND ")}` : "";
      return db.query(`SELECT * FROM files ${filter} ORDER BY modified DESC LIMIT ?`).all(...values, params.limit ?? 50);
    },

    db_remove_file: ({ path }) => void remove.run(path),

    db_update_last_opened: ({ path, timestamp }) =>
      void db.query("UPDATE files SET last_opened = ? WHERE path = ?").run(timestamp, path),

    /** Index every file in the library folder and forget files that are gone. Returns the number indexed. */
    async db_rebuild_from_library({ libraryPath }) {
      if (!existsSync(libraryPath)) throw new Error(`Library path does not exist: ${libraryPath}`);
      let count = 0;
      for (const path of await findSsceFiles(libraryPath)) {
        try {
          reindex.get(await describe(path)); // One at a time: these files can be large
          count++;
        } catch (err) {
          console.warn(`Library: skipped ${path}: ${err.message}`);
        }
      }
      for (const { path } of db.query("SELECT path FROM files").all()) if (!existsSync(path)) remove.run(path);
      return count;
    },
  };

  return { commands, close: () => db.close() };
}
