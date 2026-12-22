import "server-only";
import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";

export const miniatureStatus = { pending: "À valider", approved: "Validée", rejected: "Refusée" } as const;
type Status = keyof typeof miniatureStatus;
type RequestRow = { id: string; email: string; model: string; note: string; status: Status; message: string; orderId: string | null };

function connect() {
  const path = process.env.MINIATURE_DB || (process.env.NODE_ENV === "production" ? "/var/lib/krearun-miniatures/demandes.sqlite" : undefined);
  if (!path) throw new Error("Stockage des demandes indisponible.");
  const db = new DatabaseSync(path);
  db.exec(`CREATE TABLE IF NOT EXISTS requests (
    id TEXT PRIMARY KEY, token TEXT UNIQUE NOT NULL, email TEXT NOT NULL, model TEXT NOT NULL,
    note TEXT NOT NULL, photo BLOB NOT NULL, status TEXT NOT NULL DEFAULT 'pending', message TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE IF NOT EXISTS paid_orders (
    requestId TEXT NOT NULL, orderId TEXT NOT NULL, PRIMARY KEY(requestId,orderId)
  )`);
  return db;
}

export function submitMiniature(email: string, model: string, note: string, photo: Buffer) {
  const db = connect();
  const token = randomUUID();
  const id = randomUUID();
  try {
    db.prepare("INSERT INTO requests(id,token,email,model,note,photo) VALUES(?,?,?,?,?,?)")
      .run(id,token,email,model,note,photo);
    return {token,id};
  } finally { db.close(); }
}

export function listMiniatures() {
  const db = connect();
  try { return db.prepare("SELECT id,email,model,note,status,message,(SELECT orderId FROM paid_orders WHERE requestId=requests.id LIMIT 1) AS orderId FROM requests ORDER BY rowid DESC").all() as RequestRow[]; }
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
  try { return db.prepare("SELECT id,model,status,message,(SELECT orderId FROM paid_orders WHERE requestId=requests.id LIMIT 1) AS orderId FROM requests WHERE token=?").get(token) as Pick<RequestRow,"id"|"model"|"status"|"message"|"orderId"> | undefined; }
  finally { db.close(); }
}

export function payableMiniature(id: string) {
  const db = connect();
  try {
    return db.prepare(`SELECT model FROM requests WHERE id=? AND status!='rejected'
      AND NOT EXISTS (SELECT 1 FROM paid_orders WHERE requestId=requests.id)`).get(id) as {model:string} | undefined;
  } finally { db.close(); }
}

export function linkPaidMiniatures(order: {id:string;items:{productId:string;variantId?:string}[]}) {
  const items = order.items.filter(item => item.productId === "voiture-miniature" && item.variantId);
  if (!items.length) return;
  const db = connect();
  try {
    const insert = db.prepare("INSERT OR IGNORE INTO paid_orders(requestId,orderId) VALUES(?,?)");
    for (const item of items) insert.run(item.variantId!,order.id);
  } finally { db.close(); }
}
