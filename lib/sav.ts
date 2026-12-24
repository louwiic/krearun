import "server-only";
import { DatabaseSync } from "node:sqlite";
import { dirname, join } from "node:path";

export const caseTypes = ["SAV", "Retour", "Produit à refaire", "Remplacement"] as const;
export const caseStatuses = ["À traiter", "En attente du retour", "Retour reçu", "À refaire", "À renvoyer", "Renvoyé", "Clôturé"] as const;
export interface SavInput {
  orderId: string; orderNumber: number | null; kind: string; status: string;
  article: string; replacementId: string; replacementName: string; quantity: number; tracking: string; note: string;
}
export interface SavRecord extends SavInput { id: string; version: number; updated: string }

function connect() {
  const path = process.env.SAV_DB || (process.env.MINIATURE_DB
    ? join(dirname(process.env.MINIATURE_DB), "sav.sqlite") : "/var/lib/krearun-miniatures/sav.sqlite");
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS cases (
      id TEXT PRIMARY KEY, version INTEGER NOT NULL DEFAULT 1, updated TEXT NOT NULL,
      orderId TEXT NOT NULL, orderNumber INTEGER, kind TEXT NOT NULL, status TEXT NOT NULL,
      article TEXT NOT NULL, replacementId TEXT NOT NULL, replacementName TEXT NOT NULL,
      quantity INTEGER NOT NULL, tracking TEXT NOT NULL, note TEXT NOT NULL
    )`);
  return db;
}

export function listSav(): SavRecord[] {
  const db = connect();
  try {
    const rows = db.prepare("SELECT * FROM cases ORDER BY updated DESC,id").all();
    // React requires plain objects when passing records to the client-side form.
    return rows.map(row => ({ ...row }) as unknown as SavRecord);
  }
  finally { db.close(); }
}

export function saveSav(id: string, version: number, entry: SavInput) {
  const db = connect();
  const values = { ...entry, id, updated: new Date().toISOString() };
  try {
    if (version === 0) {
      db.prepare(`INSERT INTO cases (id,updated,orderId,orderNumber,kind,status,article,replacementId,replacementName,quantity,tracking,note)
        VALUES ($id,$updated,$orderId,$orderNumber,$kind,$status,$article,$replacementId,$replacementName,$quantity,$tracking,$note)
        ON CONFLICT(id) DO NOTHING`).run(values);
      return;
    }
    const result = db.prepare(`UPDATE cases SET updated=$updated,orderId=$orderId,orderNumber=$orderNumber,
      kind=$kind,status=$status,article=$article,replacementId=$replacementId,replacementName=$replacementName,
      quantity=$quantity,tracking=$tracking,note=$note,version=version+1 WHERE id=$id AND version=$version`).run({...values,version});
    if (!result.changes) throw new Error("Ce dossier a changé. Rechargez la page pour voir la dernière version.");
  } finally { db.close(); }
}
