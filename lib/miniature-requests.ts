import "server-only";
import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";

export const miniatureStatus = { pending: "À valider", approved: "Validée", rejected: "Refusée" } as const;
type Status = keyof typeof miniatureStatus;
type RequestRow = { id: string; email: string; model: string; note: string; status: Status; message: string };

function connect() {
  const path = process.env.MINIATURE_DB || (process.env.NODE_ENV === "production" ? "/var/lib/krearun-miniatures/demandes.sqlite" : undefined);
  if (!path) throw new Error("Stockage des demandes indisponible.");
  const db = new DatabaseSync(path);
  db.exec(`CREATE TABLE IF NOT EXISTS requests (
    id TEXT PRIMARY KEY, token TEXT UNIQUE NOT NULL, email TEXT NOT NULL, model TEXT NOT NULL,
    note TEXT NOT NULL, photo BLOB NOT NULL, status TEXT NOT NULL DEFAULT 'pending', message TEXT NOT NULL DEFAULT ''
  )`);
  return db;
}

export function submitMiniature(email: string, model: string, note: string, photo: Buffer) {
  const db = connect();
  const token = randomUUID();
  try {
    db.prepare("INSERT INTO requests(id,token,email,model,note,photo) VALUES(?,?,?,?,?,?)")
      .run(randomUUID(),token,email,model,note,photo);
    return token;
  } finally { db.close(); }
}

export function listMiniatures() {
  const db = connect();
  try { return db.prepare("SELECT id,email,model,note,status,message FROM requests ORDER BY rowid DESC").all() as RequestRow[]; }
  finally { db.close(); }
}

export function miniaturePhoto(id: string) {
  const db = connect();
  try { return (db.prepare("SELECT photo FROM requests WHERE id=?").get(id) as {photo: Uint8Array} | undefined)?.photo; }
  finally { db.close(); }
}

export function reviewMiniature(id: string, status: "approved" | "rejected", message: string) {
  const db = connect();
  try { db.prepare("UPDATE requests SET status=?,message=? WHERE id=? AND status='pending'").run(status,message,id); }
  finally { db.close(); }
}

export function miniatureProgress(token: string) {
  const db = connect();
  try { return db.prepare("SELECT model,status,message FROM requests WHERE token=?").get(token) as Pick<RequestRow,"model"|"status"|"message"> | undefined; }
  finally { db.close(); }
}
