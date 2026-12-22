import Link from "next/link";
import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/auth";
import { KEYCHAIN_PRODUCT } from "@/lib/name-keychain";
import { getProducts } from "@/lib/store";
import { caseStatuses, caseTypes, listSav } from "@/lib/sav";
import CaseForm from "./CaseForm";

export const dynamic = "force-dynamic";
export default async function SavPage({searchParams}:{searchParams:Promise<{commande?:string;vue?:string;saved?:string}>}) {
  if (!await isAdmin()) redirect("/admin/login");
  const query=await searchParams;
  const all=listSav();
  const catalog=await getProducts({includeInactive:true});
  const products=(catalog.some(p=>p.id===KEYCHAIN_PRODUCT.id)?catalog:[...catalog,KEYCHAIN_PRODUCT]).map(({id,name})=>({id,name})).sort((a,b)=>a.name.localeCompare(b.name,"fr"));
  const view=query.vue==="clos"?"clos":query.vue==="tous"?"tous":"ouverts";
  const rows=all.filter(r=>view==="tous"||(view==="clos")===(r.status==="Clôturé"));
  const formProps={products,types:caseTypes,statuses:caseStatuses};
  return <section className="mx-auto max-w-5xl space-y-6"><h1 className="font-display text-3xl font-semibold">SAV et retours</h1>
    {query.saved && <p role="status" className="rounded-xl bg-sage/20 p-3">Dossier enregistré.</p>}
    <details open={Boolean(query.commande)||all.length===0} className="rounded-2xl border border-sand bg-cream p-5"><summary className="cursor-pointer font-bold">Nouveau dossier SAV</summary><div className="mt-4"><CaseForm id={randomUUID()} number={query.commande} {...formProps}/></div></details>
    <nav aria-label="Filtrer les dossiers" className="flex flex-wrap gap-2">{[["ouverts","En cours"],["clos","Clôturés"],["tous","Tous"]].map(([key,label])=><Link className={`rounded-full border border-sand px-4 py-2 text-sm font-bold ${view===key?"bg-ink text-white":"bg-cream"}`} key={key} href={`/admin/sav?vue=${key}`} aria-current={key===view?"page":undefined}>{label}</Link>)}</nav>
    {!rows.length && <p>Aucun dossier dans cette vue.</p>}
    {rows.map(r=><article key={r.id} id={`dossier-${r.id}`} className="space-y-3 rounded-2xl border border-sand bg-cream p-5">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-display text-xl">{r.kind}{r.article && ` · ${r.article}`}</h2><strong className="rounded-full bg-linen px-3 py-1 text-sm">{r.status}</strong></div>
      {r.orderId && <Link className="font-semibold text-terra-deep underline" href={`/admin/commandes/${r.orderId}`}>Commande #{r.orderNumber} ↗</Link>}
      {r.replacementName && <p>Produit à renvoyer · {r.quantity} × {r.replacementName}</p>}
      {r.tracking && <p>Suivi du renvoi · {r.tracking}</p>}
      {r.note && <p className="whitespace-pre-wrap break-words text-sm">{r.note}</p>}
      <details><summary className="cursor-pointer text-sm font-bold">Modifier le dossier</summary><div className="mt-4"><CaseForm key={r.version} id={r.id} row={r} {...formProps}/></div></details>
    </article>)}
  </section>;
}
