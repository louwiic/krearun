import { MINIATURE_PRICE_LABEL } from "@/lib/miniature-product";
import { isAdmin } from "@/lib/auth";
import { listMiniatures, reviewMiniature, miniatureStatus } from "@/lib/miniature-requests";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
const path = "/admin/personnalisations/voitures";
export const dynamic = "force-dynamic";
async function decide(data: FormData) {
  "use server";
  if (!await isAdmin()) redirect("/admin/login");
  const status=data.get("decision");
  if(status!=="approved" && status!=="rejected") throw Error("Décision invalide.");
  reviewMiniature(String(data.get("id")),status,String(data.get("message") || "").trim().slice(0,1000));
  revalidatePath(path);
}
export default async function Requests() {
  if (!await isAdmin()) redirect("/admin/login");
  const rows=listMiniatures();
  return <section className="mx-auto max-w-3xl"><h1 className="font-display text-3xl">Voitures miniatures</h1>{!rows.length && <p className="my-5">Aucune demande pour le moment.</p>}{rows.map(r=><article id={r.id} key={r.id} className="my-5 rounded-2xl bg-cream p-6"><h2 className="font-display text-2xl">{r.model} · {MINIATURE_PRICE_LABEL}</h2><p>{r.orderId ? <a href={`/admin/commandes/${r.orderId}`} className="font-bold underline">Payée · Voir la commande</a> : "En attente de paiement"}</p><p>{r.email} · {miniatureStatus[r.status]}</p><a href={`/api/admin/miniatures/${r.id}/photo`} target="_blank" rel="noreferrer"><img src={`/api/admin/miniatures/${r.id}/photo`} alt={r.model} className="my-4 max-h-56 rounded-xl"/></a><p className="whitespace-pre-wrap">{r.note}</p>{r.status==="pending"?<form action={decide} className="mt-4 space-y-3"><input type="hidden" name="id" value={r.id}/><label className="block">Réponse au client<textarea name="message" maxLength={1000} className="block w-full rounded border p-2"/></label><button name="decision" value="approved" className="rounded-full bg-ink px-5 py-2 text-white">Valider la demande</button> <button name="decision" value="rejected" className="rounded-full border px-5 py-2">Refuser</button></form>:<p>{r.message}</p>}</article>)}</section>;
}
