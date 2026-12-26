"use client";
import { useEffect, useState, useTransition } from "react";
import { assemblable, machines, remainingMinutes, type Lot, type Run } from "@/lib/production-plan";
import { updateLot } from "./actions";
import LotDrawer, {type ProductOption} from "./LotDrawer";

function duration(minutes:number) {
  const n=Math.ceil(minutes);
  return Math.floor(n/60)+" h "+String(n%60).padStart(2,"0");
}
function localDate(ms:number) {
  const d=new Date(ms);
  return new Date(ms-d.getTimezoneOffset()*60000).toISOString().slice(0,16);
}
export default function Board({products,lots}:{products:ProductOption[];lots:Lot[]}) {
  const [filter,setFilter]=useState("active");
  const [message,setMessage]=useState("");
  const [pending,start]=useTransition();
  const [now,setNow]=useState<number|null>(null);
  useEffect(()=>{
    const tick=()=>setNow(Date.now());tick();const id=setInterval(tick,15000);
    return ()=>clearInterval(id);
  },[]);
  const selected=lots.filter(l=>filter==="all"||(filter==="active"?l.ready<l.quantity:l.ready===l.quantity));
  const jobs=selected.flatMap(lot=>lot.runs.map((run,i)=>({lot,run,i,part:lot.parts[run.part]})));
  function change(lot:Lot,update:Parameters<typeof updateLot>[2]) {
    start(async()=>{try {setMessage(await updateLot(lot.id,lot.version,update));}
      catch {setMessage("Connexion interrompue. Actualisez le planning pour vérifier le lot.");}});
  }
  return <section className="space-y-6"><header className="flex flex-wrap items-center justify-between gap-3"><h1 className="font-display text-3xl font-semibold">Planning de production</h1><LotDrawer lots={lots} products={products}/></header>
    <label className="inline-flex items-center gap-2">Afficher<select className="rounded-lg border border-sand bg-white p-2" value={filter} onChange={e=>setFilter(e.target.value)}><option value="active">Lots en production</option><option value="finished">Lots terminés</option><option value="all">Tous les lots</option></select></label>
    {message&&<p role="alert" className="rounded-xl bg-white p-3 text-red-800">{message}</p>}
    {!selected.length?<p>Aucun lot dans cette vue.</p>:<>
      <div className="grid items-start gap-4 xl:grid-cols-3">{machines.map(machine=>{
        const queue=jobs.filter(j=>j.part.machine===machine);
        const done=queue.filter(j=>j.run.status==="done").length;
        return <article key={machine} className="min-w-0 rounded-2xl border border-sand bg-white p-4">
          <h2 className="font-display text-xl font-bold">{machine}</h2><p>{done} / {queue.length} plateaux terminés</p>
          <progress aria-label={'Plateaux terminés sur '+machine} value={done} max={queue.length||1} className="w-full accent-green-700"/>
          <p className="mb-3 text-sm">Temps d’impression restant · {now===null?"…":duration(queue.reduce((sum,j)=>sum+remainingMinutes(j.run,j.part,now),0))}</p>
          {queue.map(({lot,run,i,part})=><div key={lot.id+i} className={'space-y-2 border-t border-sand p-2 '+(run.status==="running"?"bg-amber-50":run.status==="done"?"bg-green-50":"")}>
            <a className="text-sm underline" href={'#lot-'+lot.id}>{lot.name} · {lot.id.slice(0,6)}</a>
            <p className="font-semibold">{run.quantity} × {part.name}{part.color&&' · '+part.color}</p>
            <label className="flex flex-wrap items-center justify-between gap-2 text-sm">Plateau {i+1} · {duration(part.minutes)}
              <select aria-label={'Statut du plateau '+(i+1)+' · '+lot.name} disabled={pending} className="rounded-lg border border-sand bg-white p-1" value={run.status} onChange={e=>change(lot,{type:"run",index:i,status:e.target.value as Run["status"]})}>
                <option value="todo">À faire</option><option value="running">En cours</option><option value="done">Terminé</option>
              </select></label>
            {run.start!==null&&now!==null&&<><label className="block text-xs">Départ réel<input key={run.start} disabled={pending} className="block rounded border p-1" type="datetime-local" defaultValue={localDate(run.start)} onBlur={e=>{
              const ms=Date.parse(e.target.value);if(Number.isFinite(ms)&&localDate(run.start!)!==e.target.value)change(lot,{type:"run",index:i,status:"running",start:ms});
            }}/></label><p className="text-xs">Fin estimée · {new Date(run.start+part.minutes*60000).toLocaleString("fr-FR",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})}</p></>}
          </div>)}
        </article>;
      })}</div>
      <h2 className="font-display text-2xl font-bold">Assemblage et contrôle</h2>
      {selected.map(lot=><article key={lot.id} id={'lot-'+lot.id} className="space-y-2 rounded-2xl border border-sand bg-white p-4">
        <h3 className="font-semibold">{lot.name} · Lot {lot.id.slice(0,6)}</h3>
        <p>{assemblable(lot)} / {lot.quantity} jeux de pièces imprimés · {lot.ready} / {lot.quantity} produits prêts</p>
        {lot.note&&<p className="whitespace-pre-wrap">{lot.note}</p>}
        <button disabled={pending||lot.ready>=assemblable(lot)} onClick={()=>change(lot,{type:"ready",quantity:lot.ready+1})} className="rounded-lg bg-ink px-3 py-2 text-white disabled:opacity-40">Valider un produit prêt</button>
        {lot.ready>0&&<button disabled={pending} className="ml-3 underline" onClick={()=>change(lot,{type:"ready",quantity:lot.ready-1})}>Retirer un produit prêt</button>}
      </article>)}</>}
  </section>;
}
