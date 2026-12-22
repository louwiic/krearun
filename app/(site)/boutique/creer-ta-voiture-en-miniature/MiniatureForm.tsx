"use client";
import { useState, useEffect, type FormEvent } from "react";
import { MINIATURE_PRICE_LABEL } from "@/lib/miniature-product";
import { useCart } from "@/components/cart/CartContext";
import {useRouter} from "next/navigation";

const views = [{id:"avant",title:"Vue de trois quarts avant"},{id:"face",title:"Vue de face"},{id:"arriere",title:"Vue de trois quarts arrière"}];
const src=(id:string)=>`/products/voiture-miniature/${id}.webp`;
const field="mt-1 block w-full rounded-xl border border-sand bg-white px-4 py-2.5 font-normal";
export default function MiniatureForm(){
  const [view,setView]=useState(views[0]);
  const [file,setFile]=useState<File|null>(null);
  const [preview,setPreview]=useState("");
  const [dragging,setDragging]=useState(false);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const router=useRouter();
  const { addItem, closeCart, hydrated } = useCart();
  useEffect(()=>{
    if(!file){setPreview("");return;}
    const url=URL.createObjectURL(file);setPreview(url);return ()=>URL.revokeObjectURL(url);
  },[file]);
  function choose(photo?:File){
    if(!photo)return;
    if(!["image/jpeg","image/png","image/webp"].includes(photo.type)||photo.size>5*1024*1024){
      setError("Choisissez une photo JPG, PNG ou WebP de 5 Mo maximum.");setFile(null);return;
    }
    setFile(photo);setError("");
  }
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!file){setError("Ajoutez une photo de votre voiture.");return;}
    if(busy)return;
    const buy = ((event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value === "buy";
    const data=new FormData(event.currentTarget);data.set("photo",file);
    setBusy(true);setError("");
    try {
      const response=await fetch("/api/miniatures",{method:"POST",body:data});
      const result=await response.json();
      if(!response.ok||!result.token)throw Error(result.error||"Envoi impossible.");
      if (buy) { addItem(result.item,1); closeCart(); router.push("/panier"); return; }
      router.push(`/suivi/miniature/${result.token}`);
    } catch(e){setError(e instanceof Error?e.message:"Réessayez dans un instant.");setBusy(false);}
  }
  return <div className="mt-6 grid items-start gap-8 lg:grid-cols-[1.14fr_1fr] lg:gap-12">
    <div className="lg:sticky lg:top-6"><img src={src(view.id)} alt={`Miniature rouge imprimée en 3D – ${view.title}`} className="aspect-[4/3] w-full rounded-3xl border border-sand bg-cream object-contain"/>
      <div className="mt-3 flex gap-3">{views.map(v=><button key={v.id} aria-label={v.title} aria-pressed={v.id===view.id} onClick={()=>setView(v)} className={`overflow-hidden rounded-xl border-2 ${view.id===v.id?"border-ink":"border-transparent"}`}><img src={src(v.id)} alt="" className="h-16 w-24 object-cover"/></button>)}</div>
    </div>
    <div><h1 className="font-display text-4xl font-semibold leading-tight sm:text-5xl">Créer ta voiture en miniature</h1>
      <p className="my-4 text-3xl font-bold text-terra-deep">{MINIATURE_PRICE_LABEL}</p>
      <p>Retrouvez la silhouette, la couleur et les petits détails de votre voiture dans une miniature imprimée en 3D à La Réunion.</p>
      <p className="mt-3 text-sm text-ink-soft">Jusqu’à 18 cm de long. Les dimensions finales dépendent des proportions de votre véhicule.</p>
      <form onSubmit={submit} className="mt-7 space-y-4 rounded-2xl border border-sand bg-cream p-5 sm:p-6">
        <h2 className="font-display text-2xl">Votre voiture en photo</h2><p className="text-sm text-ink-soft">Une vue de trois quarts, avec toute la voiture dans le cadre, permet de bien voir la face avant et le profil.</p>
        <label onDragOver={e=>{e.preventDefault();setDragging(true);}} onDragLeave={()=>setDragging(false)} onDrop={e=>{e.preventDefault();setDragging(false);choose(e.dataTransfer.files[0]);}} className={`relative flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed p-5 text-center focus-within:ring-2 ${dragging?"border-terra bg-white":"border-sand bg-linen"}`}>
          {preview && <img src={preview} alt="Votre photo sélectionnée" className="max-h-32 rounded-lg"/>}
          <strong>{file?"Changer de photo":"Glissez votre photo ici ou cliquez pour la choisir"}</strong><span className="text-xs text-ink-soft">{file?.name||"JPG, PNG ou WebP · 5 Mo maximum"}</span>
          <input type="file" aria-label="Photo de votre voiture" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={e=>{choose(e.target.files?.[0]);e.target.value="";}}/>
        </label>
        <label className="block text-sm font-bold">Marque et modèle<input required maxLength={120} name="model" placeholder="Ex. SEAT Ibiza, 2006" className={field}/></label>
        <label className="block text-sm font-bold">Votre adresse e-mail<input required type="email" autoComplete="email" maxLength={254} name="email" className={field}/></label>
        <label className="block text-sm font-bold">Détails à reproduire (facultatif)<textarea name="note" maxLength={1000} rows={2} placeholder="Couleur, jantes, becquet…" className={field}/></label>
        <p className="text-sm">L’atelier vérifie votre photo et la faisabilité du modèle avant la fabrication. Vous pouvez commander maintenant ou demander la validation de votre photo avant de payer.</p>
        {error && <p role="alert" className="text-sm font-bold text-terra-deep">{error}</p>}
        <button value="buy" disabled={busy || !hydrated} className="w-full rounded-full bg-ink px-5 py-3 font-bold text-white disabled:opacity-60">Commander et payer · {MINIATURE_PRICE_LABEL}</button>
        <button value="review" disabled={busy} className="w-full rounded-full border border-ink px-5 py-3 font-bold disabled:opacity-60">{busy?"Envoi en cours…":"Envoyer ma demande de validation"}</button>
      </form>
    </div>
  </div>;
}
