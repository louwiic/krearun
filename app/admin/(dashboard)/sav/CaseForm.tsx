"use client";
import { useActionState } from "react";
import { saveCase } from "./actions";
import type { SavRecord } from "@/lib/sav";

export default function CaseForm({id,row,number,products,types,statuses}:{
  id:string;row?:SavRecord;number?:string;products:{id:string;name:string}[];types:readonly string[];statuses:readonly string[];
}) {
  const [error,action,pending]=useActionState(saveCase,"");
  const field="mt-1 block w-full rounded-xl border border-sand bg-white px-3 py-2 font-normal";
  return <form action={action} className="grid gap-4 text-sm sm:grid-cols-2">
    <input type="hidden" name="id" value={id}/><input type="hidden" name="version" value={row?.version ?? 0}/>
    <label>N° de commande<input className={field} name="orderNumber" placeholder="Ex. 1281" defaultValue={row?.orderNumber ?? number ?? ""}/></label>
    <label>Type de dossier<select className={field} name="kind" defaultValue={row?.kind}>{types.map(x=><option key={x}>{x}</option>)}</select></label>
    <label>Produit concerné<input name="article" maxLength={200} className={field} defaultValue={row?.article} placeholder="Article, variante ou personnalisation"/></label>
    <label>Statut<select name="status" className={field} defaultValue={row?.status}>{statuses.map(x=><option key={x}>{x}</option>)}</select></label>
    <label>Produit à renvoyer<select name="replacementId" className={field} defaultValue={row?.replacementId}><option value="">Aucun produit sélectionné</option>{products.map(p=><option value={p.id} key={p.id}>{p.name}</option>)}</select></label>
    <label>Quantité concernée<input name="quantity" type="number" min="1" max="999" required defaultValue={row?.quantity ?? 1} className={field}/></label>
    <label className="sm:col-span-2">Numéro de suivi du renvoi<input name="tracking" maxLength={120} className={field} defaultValue={row?.tracking}/></label>
    <label className="sm:col-span-2">Note interne<textarea className={field} name="note" maxLength={4000} rows={3} defaultValue={row?.note} placeholder="Motif du retour, défaut constaté, consignes pour l’atelier…"/></label>
    {error && <p role="alert" className="text-terra-deep sm:col-span-2">{error}</p>}
    <button disabled={pending} className="justify-self-start rounded-full bg-ink px-5 py-3 font-semibold text-white">{pending?"Enregistrement…":row?"Enregistrer les modifications":"Créer le dossier"}</button>
  </form>;
}
