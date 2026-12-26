"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { isAdmin } from "@/lib/auth";
import { getProductById } from "@/lib/store";
import { buildRuns, assemblable, type Part, type Run } from "@/lib/production-plan";
import { createLot, editLot } from "@/lib/production-store";

const path = "/admin/production";
export async function addLot(id: string, productId: string, quantity: number, parts: Part[], note: string) {
  if (!await isAdmin()) redirect("/admin/login");
  if (!/^[\da-f-]{36}$/i.test(id) || !productId || note.length > 2000) return "Vérifiez les informations du lot.";
  let runs: Run[];
  try { runs = buildRuns(quantity, parts); } catch (e) { return (e as Error).message; }
  const product = await getProductById(productId);
  if (!product) return "Ce produit est introuvable.";
  createLot({id,productId,name:product.name,quantity,parts,runs,note,version:1,ready:0});
  revalidatePath(path);
  return "";
}

export async function updateLot(id: string, version: number, update:
  {type:"ready"; quantity:number} | {type:"run"; index:number; status:Run["status"]; start?:number}) {
  if (!await isAdmin()) redirect("/admin/login");
  try {
    editLot(id,version,lot => {
      if (update.type === "ready") {
        if (!Number.isInteger(update.quantity) || update.quantity < 0 || update.quantity > assemblable(lot))
          throw new Error("Le nombre de produits prêts dépasse le nombre de jeux de pièces terminés.");
        lot.ready = update.quantity;
      } else {
        const run = lot.runs[update.index];
        if (!run || !["running","todo","done"].includes(update.status)) throw new Error("Plateau inconnu.");
        const start = update.start ?? run.start ?? Date.now();
        if (!Number.isFinite(start) || start <= 0 || start > Date.now()+60000) throw new Error("Vérifiez le départ réel.");
        run.status = update.status;
        run.start = run.status === "running" ? start : null;
        if (assemblable(lot) < lot.ready) throw new Error("Diminuez d’abord le nombre de produits prêts.");
      }
    });
  } catch (e) {
    revalidatePath(path);
    return e instanceof Error && !("code" in e) ? e.message : "Enregistrement impossible. Actualisez le planning.";
  }
  revalidatePath(path);
  return "";
}
