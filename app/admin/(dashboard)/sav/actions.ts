"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/auth";
import { getOrderByNumber, getProductById } from "@/lib/store";
import { caseTypes, caseStatuses, saveSav } from "@/lib/sav";

export async function saveCase(_: string, data: FormData) {
  if (!await isAdmin()) redirect("/admin/login");
  const text = (key: string) => String(data.get(key) ?? "").trim();
  const id = text("id"), version = Number(text("version")), kind = text("kind"), status = text("status");
  const quantity = Number(text("quantity")), orderNumber = text("orderNumber").replace(/^#\s*/, "");
  const article = text("article"), note = text("note"), tracking = text("tracking"), replacementId = text("replacementId");
  if (!/^[\da-f-]{36}$/i.test(id) || !Number.isSafeInteger(version) || version < 0 ||
    !caseTypes.some(t=>t===kind) || !caseStatuses.some(t=>t===status) ||
    !Number.isSafeInteger(quantity) || quantity<1 || quantity>999 || article.length>200 || note.length>4000 || tracking.length>120)
    return "Vérifiez les champs du dossier.";
  if (!article && !note && !replacementId) return "Indiquez le produit concerné, le produit de remplacement ou une note.";
  if (orderNumber && !/^\d+$/.test(orderNumber)) return "Saisissez un numéro de commande valide.";
  try {
    const order = orderNumber ? await getOrderByNumber(Number(orderNumber)) : null;
    if (orderNumber && !order) return "Commande introuvable. Vérifiez son numéro.";
    const product = replacementId ? await getProductById(replacementId) : null;
    if (replacementId && !product) return "Le produit sélectionné est introuvable.";
    saveSav(id,version,{orderId:order?.id ?? "",orderNumber:order?.number ?? null,article,kind,status,
      replacementId,replacementName:product?.name ?? "",quantity,tracking,note});
  } catch (e) {
    return e instanceof Error && e.message.startsWith("Ce dossier") ? e.message : "Enregistrement impossible. Réessayez.";
  }
  revalidatePath("/admin/sav");
  redirect(`/admin/sav?saved=1&vue=${status==="Clôturé"?"clos":"ouverts"}#dossier-${id}`);
}
