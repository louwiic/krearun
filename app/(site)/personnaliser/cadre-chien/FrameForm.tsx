"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { dogFramePrices, type DogFrameColor, type DogFrameSize, framePhotoLimit, frameShapes } from "@/lib/dog-frame";

import { useRouter } from "next/navigation";
import { useCart } from "@/components/cart/CartContext";
import { formatPrice } from "@/lib/format";
import FinishChoice from "./FinishChoice";

const field = "mt-2 block w-full rounded-xl border border-ink/25 bg-white px-3 py-2 font-normal";
export default function FrameForm({colors}: {colors: DogFrameColor[]}) {
  const {addItem,closeCart} = useCart();
  const router = useRouter();
  const initial = colors.find(c=>c.available);
  const [shape, setShape] = useState("crown_heart");
  const [configured, setConfigured] = useState(false);
  const [frame, setFrame] = useState(initial);
  const [background, setBackground] = useState(initial);
  const [size, setSize] = useState<DogFrameSize>("130");
  const [quantity, setQuantity] = useState(1);
  const art = "/frames/fr_" + shape;
  const [photos, setPhotos] = useState<File[]>([]);
  const imageRef = useRef<HTMLImageElement>(null);
  const [busy, setBusy] = useState(false);

  const [error, setError] = useState("");
  const photoInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const url = photos[0] ? URL.createObjectURL(photos[0]) : "";
    if (url && imageRef.current) imageRef.current.src = url;
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [photos]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!photos.length) { setError("Ajoutez une photo de face de votre chien."); photoInput.current?.focus(); return; }
    const action = ((event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value;
    const form = event.currentTarget;
    const data = new FormData(event.currentTarget);
    for (const photo of photos) data.append("photos", photo);
    setError("");
    setBusy(true);
    try {
      const response = await fetch("/api/cadre-chien", { method: "POST", body: data });
      const result = await response.json();
      if (!response.ok || !result.item) throw new Error(result.error || "Envoi impossible.");
      addItem(result.item, quantity);
      if (action === "buy") { closeCart(); router.push("/panier"); }
      if (action === "another") {
        closeCart(); form.reset(); setPhotos([]); setQuantity(1); setConfigured(false);
        setSize("130"); setShape("crown_heart"); setFrame(initial); setBackground(initial);
        photoInput.current?.focus();
      }
    } catch (problem) {
      setError(problem instanceof Error && !(problem instanceof SyntaxError) ? problem.message : "Envoi impossible. Réessayez dans un moment.");
    } finally { setBusy(false); }
  }

  return <div className="grid items-start gap-8 md:grid-cols-2">
    <figure className="overflow-hidden rounded-3xl border border-sand bg-cream md:sticky md:top-5">
      {/* eslint-disable @next/next/no-img-element -- Local artwork and browser photo previews. */}
      {configured || photos.length > 0 ? <div className="relative isolate aspect-square">
        <img src={art+".webp"} alt={frameShapes[shape]} className="h-full w-full"/>
        <div className="absolute inset-0 mix-blend-multiply" style={{backgroundColor:frame?.hex,maskImage:`url(${art}-rim.png)`,maskSize:"100% 100%"}}/>
        <div className="absolute inset-0 grid place-items-center" style={{backgroundColor:background?.hex,maskImage:`url(${art}-opening.png)`,maskSize:"100% 100%"}}>
          {photos.length>0 && <img ref={imageRef} alt="Votre photo de face" className="h-[63%] w-[63%] object-contain"/>}
        </div>
      </div> : <img src="/frames/collection.webp" alt="Les onze styles de cadres en relief" width={1100} height={1100}/>}
      <figcaption className="p-3 text-center text-sm">{configured || photos.length ? `Maquette · ${frameShapes[shape]} · ${size} mm` : "Choisissez un cadre pour prévisualiser vos couleurs."}</figcaption>
    </figure>
    <form onSubmit={submit} className="grid gap-5 rounded-3xl border border-sand bg-cream p-5 sm:p-7">
      <fieldset disabled={busy} className="grid gap-5">
        <legend className="mb-3 font-display text-2xl font-bold">Personnalisez votre cadre</legend>
        <label className="relative rounded-2xl border-2 border-dashed border-sand bg-linen p-4 font-semibold focus-within:ring-2">Photos du chien
          <span className="mt-1 block text-sm font-normal text-ink-soft">Commencez par une photo de face, puis ajoutez des vues de profil si vous le souhaitez. Jusqu’à 6 photos JPG, PNG ou WebP de 5 Mo chacune.</span>
          <span className="mt-4 grid min-h-20 place-content-center rounded-xl border-2 border-dashed border-ink/25 text-center"><span aria-hidden="true" className="text-xl">+</span>Choisir les photos</span>
          <input ref={photoInput} type="file" multiple accept="image/jpeg,image/png,image/webp" className="absolute inset-0 h-full w-full cursor-pointer opacity-0" onChange={e => {
            const added = Array.from(e.target.files || []);
            e.target.value = "";
            if (added.length + photos.length > 6 || added.some(f => f.size > framePhotoLimit || !["image/jpeg","image/png","image/webp"].includes(f.type))) {
              setError("Vérifiez le format, la taille et le nombre de photos."); return;
            }
            setPhotos([...photos, ...added]); setError("");
          }}/>
        </label>
        {photos.length > 0 && <ul className="grid gap-2 text-sm">{photos.map((photo, i) => <li key={i} className="flex items-center justify-between gap-3"><span className="truncate">{i === 0 ? "De face · " : ""}{photo.name}</span><button type="button" className="underline" onClick={() => setPhotos(photos.filter((_, n) => n !== i))} aria-label={`Retirer ${photo.name}`}>Retirer</button></li>)}</ul>}
        <fieldset><legend className="mb-2 font-bold">Forme du cadre</legend>
          <input type="hidden" name="shape" value={shape}/>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">{Object.entries(frameShapes).map(([id,label]) => <button key={id} type="button" aria-pressed={id===shape} onClick={() => {setShape(id);setConfigured(true);}} className="overflow-hidden rounded-xl border border-sand bg-white p-1.5 text-center text-xs aria-pressed:border-ink aria-pressed:ring-1"><img src={"/frames/fr_"+id+".webp"} alt="" className="mb-1 aspect-square w-full rounded-lg"/>{label}</button>)}</div>
        </fieldset>
        <fieldset><legend className="mb-2 font-bold">Taille</legend><div className="flex gap-2">{(["130","180"] as const).map(mm => <label key={mm} className="flex-1 rounded-xl border border-sand p-3 has-checked:border-ink"><input type="radio" name="size" value={mm} checked={size===mm} onChange={()=>setSize(mm)}/> {mm==="130"?"Small (S)":"Medium (M)"} · {formatPrice(dogFramePrices[mm])}<span className="block text-sm">{mm} mm</span></label>)}</div></fieldset>
        <FinishChoice title="Coloris du cadre" name="frame" colors={colors} value={frame} change={v=>{setFrame(v);setConfigured(true);}}/>
        <FinishChoice title="Coloris du fond" name="background" colors={colors} value={background} change={v=>{setBackground(v);setConfigured(true);}}/>
        <label className="font-semibold">Nom du chien (facultatif)<input className={field} name="petName" maxLength={60}/></label>
        <label className="font-semibold">Quantité<input className={field} name="quantity" type="number" min={1} max={99} required value={quantity || ""} onChange={e=>setQuantity(Number(e.target.value))}/></label>
        <label className="font-semibold">Un détail à reproduire ? <span className="text-sm font-normal">(facultatif)</span><textarea className={field} name="note" maxLength={1200} rows={2}/></label>
      </fieldset>
      {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
      <p className="font-bold" aria-live="polite">Total TTC · {formatPrice(dogFramePrices[size]*quantity)}</p>
      <button value="cart" disabled={busy || !frame || !background} className="rounded-full bg-ink px-5 py-3 font-bold text-white disabled:opacity-70">{busy ? "Enregistrement…" : "Ajouter au panier"}</button>
      <button value="buy" disabled={busy || !frame || !background} className="rounded-full border-2 border-ink bg-cream px-5 py-3 font-bold">Acheter maintenant</button>
      <button value="another" disabled={busy || !frame || !background} className="rounded-full border border-dashed border-ink px-4 py-2">Ajouter et créer un autre cadre</button>
    </form>
  </div>;
}
