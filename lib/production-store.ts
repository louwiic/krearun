import "server-only";
import { DatabaseSync } from "node:sqlite";
import { dirname, join } from "node:path";
import { mkdirSync } from "node:fs";
import type { Lot } from "./production-plan";

function withDb<T>(operation: (db: DatabaseSync) => T) {
  const dir = process.env.MINIATURE_DB ? dirname(process.env.MINIATURE_DB) :
    process.env.NODE_ENV === "production" ? "/var/lib/krearun-miniatures" : join(process.cwd(), ".next/cache");
  mkdirSync(dir, { recursive: true });
  const db = new DatabaseSync(join(dir, "production.sqlite"));
  try {
    db.exec("PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS lots (id TEXT PRIMARY KEY, version INTEGER NOT NULL, data TEXT NOT NULL)");
    return operation(db);
  } finally { db.close(); }
}

export function listLots(): Lot[] {
  return withDb(db => db.prepare("SELECT data FROM lots ORDER BY rowid DESC").all().map(row => JSON.parse(String(row.data))));
}

export function createLot(lot: Lot) {
  withDb(db => db.prepare("INSERT INTO lots VALUES (?,?,?) ON CONFLICT(id) DO NOTHING").run(lot.id, lot.version, JSON.stringify(lot)));
}

export function editLot(id: string, version: number, change: (lot: Lot) => void) {
  withDb(db => {
    const row = db.prepare("SELECT data FROM lots WHERE id=? AND version=?").get(id, version);
    if (!row) throw new Error("Le lot a changé. Actualisez le planning.");
    const lot: Lot = JSON.parse(String(row.data));
    change(lot);
    lot.version++;
    if (!db.prepare("UPDATE lots SET data=?,version=? WHERE id=? AND version=?").run(JSON.stringify(lot),lot.version,id,version).changes)
      throw new Error("Le lot a changé. Actualisez le planning.");
  });
}
