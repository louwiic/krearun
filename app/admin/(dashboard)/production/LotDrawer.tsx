"use client";
import { useRef, useState, useTransition } from "react";
import { machines, type Part, type Lot } from "@/lib/production-plan";
import { addLot } from "./actions";

export type ProductOption = { id:string; name:string };
const field = "mt-1 w-full rounded-lg border border-sand bg-white px-3 py-2";
const newPart = (): Part => ({name:"",color:"",machine:machines[0],units:1,capacity:1,minutes:60});
export default function LotDrawer({products,lots}:{products:ProductOption[];lots:Lot[]}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const lotId = useRef("");
  const [query,search] = useState("");
  const [product,select] = useState<ProductOption>();
  const [parts,setParts] = useState<Part[]>([newPart()]);
  const [error,setError] = useState("");
  const [pending,start] = useTransition();
  function patch(index:number, changes:Partial<Part>) {
    setParts(prev => prev.map((p,i) => i === index ? {...p,...changes} : p));
  }
  function choose(p:ProductOption) {
    select(p);
    setParts(lots.find(l => l.productId === p.id)?.parts.map(part => ({...part})) ?? [newPart()]);
  }
  return <><button className="rounded-full bg-ink px-5 py-3 font-semibold text-white" onClick={()=>{
    lotId.current=crypto.randomUUID(); search("");select(undefined);setError("");dialog.current?.showModal();
  }}>Nouveau lot</button>
    <dialog ref={dialog} aria-labelledby="lot-title" className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-dvh w-full max-w-xl overflow-y-auto border-l border-sand bg-cream p-5 text-ink shadow-xl backdrop:bg-black/40">
      <div className="mb-5 flex items-center justify-between"><h2 id="lot-title" className="font-display text-2xl">Nouveau lot</h2><button aria-label="Fermer" onClick={()=>dialog.current?.close()}>Fermer ✕</button></div>
      {!product ? <><label>Rechercher un produit<input autoFocus className={field} value={query} onChange={e=>search(e.target.value)}/></label>
        <div className="mt-4 divide-y divide-sand">{products.filter(p=>p.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())).map(p=>
          <button key={p.id} onClick={()=>choose(p)} className="block w-full py-3 text-left font-semibold">{p.name}</button>)}</div>
        {!products.some(p=>p.name.toLowerCase().includes(query.trim().toLowerCase())) && <p>Aucun produit trouvé.</p>}</> :
        <form className="space-y-5" onSubmit={e=>{
          e.preventDefault(); const data=new FormData(e.currentTarget);
          start(async()=>{try {
            const message=await addLot(lotId.current,product.id,Number(data.get("qty")),parts,String(data.get("note")||""));
            setError(message);if(!message) dialog.current?.close();
          } catch {setError("Enregistrement interrompu. Vérifiez le planning avant de réessayer.");}});
        }}>
          <div className="flex items-center justify-between gap-3"><strong>{product.name}</strong><button type="button" disabled={pending} onClick={()=>select(undefined)} className="underline">Changer</button></div>
          <label className="block">Produits à fabriquer<input className={field} name="qty" type="number" min="1" max="999" defaultValue="1" required/></label>
          {parts.map((p,i)=><fieldset key={i} className="grid grid-cols-2 gap-3 rounded-xl border border-sand bg-white p-3 text-sm">
            <legend className="px-1 font-bold">Pièce {i+1}</legend>
            <label>Nom de la pièce<input required maxLength={100} className={field} value={p.name} onChange={e=>patch(i,{name:e.target.value})}/></label>
            <label>Couleur<input maxLength={80} className={field} value={p.color} onChange={e=>patch(i,{color:e.target.value})}/></label>
            <label className="col-span-2">Imprimante<select className={field} value={p.machine} onChange={e=>patch(i,{machine:e.target.value})}>{machines.map(m=><option key={m}>{m}</option>)}</select></label>
            {([["units","Pièces par produit",999],["capacity","Pièces par plateau",999],["minutes","Minutes par plateau",10080]] as const).map(([k,label,max])=>
              <label key={k}>{label}<input className={field} type="number" required min={1} max={max} value={p[k]||""} onChange={e=>patch(i,{[k]:Number(e.target.value)})}/></label>)}
            {parts.length>1&&<button type="button" className="underline" onClick={()=>setParts(parts.filter((_,n)=>n!==i))}>Retirer la pièce</button>}
          </fieldset>)}
          <button type="button" className="font-semibold underline" disabled={parts.length>=50} onClick={()=>setParts([...parts,newPart()])}>+ Ajouter une pièce</button>
          <label className="block">Consignes de fabrication<textarea className={field} name="note" maxLength={2000}/></label>
          {error&&<p role="alert">{error}</p>}
          <button disabled={pending} className="rounded-full bg-ink px-5 py-3 font-bold text-white">{pending?"Enregistrement…":"Créer le lot"}</button>
        </form>}
    </dialog></>;
}
