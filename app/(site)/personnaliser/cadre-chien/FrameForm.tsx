"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { frameColors, framePhotoLimit, frameShapes } from "@/lib/dog-frame";

const field = "mt-2 block w-full rounded-xl border border-ink/25 bg-white px-3 py-2 font-normal";
const options = Object.keys(frameColors);
function ColorChoice({ label, name, value, change }: {label: string; name: string; value: string; change: (value: string) => void}) {
  return <label className="font-semibold">{label}
    <select name={name} value={value} onChange={event => change(event.target.value)} className={field}>
      {options.map(color => <option key={color}>{color}</option>)}
    </select>
  </label>;
}

export default function FrameForm() {
  const [shape, setShape] = useState<string>(frameShapes[0]);
  const [frame, setFrame] = useState("Ivoire");
  const [background, setBackground] = useState("Sauge");
  const [photos, setPhotos] = useState<File[]>([]);
  const imageRef = useRef<HTMLImageElement>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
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
    const data = new FormData(event.currentTarget);
    for (const photo of photos) data.append("photos", photo);
    setError("");
    setBusy(true);
    try {
      const response = await fetch("/api/cadre-chien", { method: "POST", body: data });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.error || "Envoi impossible.");
      setSent(true);
    } catch (problem) {
      setError(problem instanceof Error && !(problem instanceof SyntaxError) ? problem.message : "Envoi impossible. Réessayez dans un moment.");
    } finally { setBusy(false); }
  }

  if (sent) return <p role="status" className="rounded-2xl bg-cream p-7">Votre demande et vos photos ont été envoyées à l’atelier. Vous recevrez votre devis par e-mail.</p>;
  return <div className="grid items-start gap-8 md:grid-cols-2">
    <figure className="overflow-hidden rounded-3xl border border-sand bg-cream md:sticky md:top-5">
      {/* eslint-disable-next-line @next/next/no-img-element -- Local artwork and browser photo previews. */}
      <img src="/brand/cadre-chien.webp" alt="Exemple illustré de portrait en relief dans un cadre ivoire" width={1200} height={800} className="w-full"/>
      <figcaption className="p-3 text-center text-xs">Illustration du portrait en relief</figcaption>
      <div className="flex items-center justify-center bg-[#efe8dc] p-5">
        <div aria-label={`Maquette du cadre ${shape}, ${frame}, fond ${background}`} className="grid place-items-center overflow-hidden border-[14px] shadow-lg" style={{width: shape === "Rond" ? 144 : 176, height: 144, borderRadius: shape === "Rectangle" ? 8 : "50%", borderColor: frameColors[frame], backgroundColor: frameColors[background]}}>
          {/* eslint-disable-next-line @next/next/no-img-element -- Local photo selected by the customer. */}
          {photos.length > 0 && <img ref={imageRef} alt="Votre photo de face" className="h-[80%] w-[75%] rounded-lg object-contain"/>}
        </div>
      </div>
      <p className="p-3 text-center text-xs">Maquette de vos choix · {shape}, {frame.toLowerCase()} et fond {background.toLowerCase()}</p>
    </figure>
    <form onSubmit={submit} className="grid gap-5 rounded-3xl border border-sand bg-cream p-5 sm:p-7">
      <fieldset disabled={busy} className="grid gap-5">
        <legend className="mb-3 font-display text-2xl font-bold">Votre cadre</legend>
        <label className="font-semibold">Forme<select name="shape" className={field} value={shape} onChange={e => setShape(e.target.value)}>{frameShapes.map(item => <option key={item}>{item}</option>)}</select></label>
        <div className="grid grid-cols-2 gap-3"><ColorChoice label="Couleur du cadre" name="frame" value={frame} change={setFrame}/><ColorChoice label="Couleur du fond" name="background" value={background} change={setBackground}/></div>
        <label className="font-semibold">Photos du chien
          <span className="mt-1 block text-sm font-normal text-ink-soft">Commencez par une photo de face, puis ajoutez des vues de profil si vous le souhaitez. Jusqu’à 6 photos JPG, PNG ou WebP de 5 Mo chacune.</span>
          <input ref={photoInput} type="file" multiple accept="image/jpeg,image/png,image/webp" className={field} onChange={e => {
            const added = Array.from(e.target.files || []);
            e.target.value = "";
            if (added.length + photos.length > 6 || added.some(f => f.size > framePhotoLimit || !["image/jpeg","image/png","image/webp"].includes(f.type))) {
              setError("Vérifiez le format, la taille et le nombre de photos."); return;
            }
            setPhotos([...photos, ...added]); setError("");
          }}/>
        </label>
        {photos.length > 0 && <ul className="grid gap-2 text-sm">{photos.map((photo, i) => <li key={i} className="flex items-center justify-between gap-3"><span className="truncate">{i === 0 ? "De face · " : ""}{photo.name}</span><button type="button" className="underline" onClick={() => setPhotos(photos.filter((_, n) => n !== i))} aria-label={`Retirer ${photo.name}`}>Retirer</button></li>)}</ul>}
        <label className="font-semibold">Votre e-mail<input className={field} type="email" name="email" autoComplete="email" required maxLength={254}/></label>
        <label className="font-semibold">Un détail à reproduire ? <span className="text-sm font-normal">(facultatif)</span><textarea className={field} name="note" maxLength={1200} rows={2}/></label>
      </fieldset>
      {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
      <button disabled={busy} className="rounded-full bg-ink px-5 py-3 font-bold text-white disabled:opacity-70">{busy ? "Envoi en cours…" : "Demander mon devis"}</button>
    </form>
  </div>;
}
