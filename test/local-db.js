// Cloudflare D1 stand-in on Node's built-in SQLite, for tests and local rooms.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

export function localDB() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../push/schema.sql', import.meta.url), 'utf8'));
  return { prepare: sql => ({ bind: (...a) => ({ run: async () => db.prepare(sql).run(...a), all: async () => ({ results: db.prepare(sql).all(...a) }), first: async () => db.prepare(sql).get(...a) ?? null }) }) };
}
