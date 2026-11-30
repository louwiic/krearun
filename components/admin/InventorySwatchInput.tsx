"use client";

import { useEffect, useRef, useState, type DragEvent } from "react";
import { colorSwatchStyle } from "@/lib/color-swatches";

const accepted = ["image/jpeg", "image/png", "image/webp"];
const maxSize = 5 * 1024 * 1024;

export default function InventorySwatchInput({ initialUrl = "", hex }: { initialUrl?: string; hex: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState(initialUrl);
  const [preview, setPreview] = useState("");
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  function select(file?: File) {
    if (!input.current) return;
    if (!file) { setPreview(""); setError(""); input.current.setCustomValidity(""); return; }
    const message = !accepted.includes(file.type) ? "Choisis une image JPEG, PNG ou WebP." : file.size > maxSize ? "L’image doit faire moins de 5 Mo." : "";
    setError(message);
    input.current.setCustomValidity(message);
    if (message) { input.current.value = ""; setPreview(""); return; }
    const transfer = new DataTransfer();
    transfer.items.add(file);
    input.current.files = transfer.files;
    setPreview(URL.createObjectURL(file));
  }
  function drop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    select(event.dataTransfer.files[0]);
  }
  function clear() {
    if (input.current) { input.current.value = ""; input.current.setCustomValidity(""); }
    setPreview(""); setUrl(""); setError("");
  }
  const swatch = preview || url;
  const style = preview ? { backgroundColor: hex, backgroundImage: `url("${preview}")`, backgroundSize: "260% auto", backgroundPosition: "50% 65%", backgroundRepeat: "no-repeat" } : colorSwatchStyle({hex, swatchImage:url});
  return <div>
    <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-ink-soft">Photo de la pastille (facultatif)</span>
    <input type="hidden" name="swatchImage" value={url} />
    <div onDragOver={event => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={drop} className={`flex flex-wrap items-center gap-4 rounded-2xl border-2 border-dashed p-4 ${dragging ? "border-terra bg-terra/10" : "border-sand bg-cream"}`}>
      <span aria-label="Aperçu de la pastille" role="img" className="h-14 w-14 shrink-0 rounded-full border border-ink/20" style={style} />
      <div className="min-w-0 flex-1">
        <label className="cursor-pointer text-sm font-bold text-terra underline underline-offset-4">
          Glisser une photo ici ou choisir un fichier
          <input ref={input} name="swatchFile" type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={event => select(event.currentTarget.files?.[0])} />
        </label>
        <p className="mt-1 text-xs text-ink-soft">JPEG, PNG ou WebP · 5 Mo maximum. Enregistre la couleur pour appliquer la photo.</p>
        {error && <p role="alert" className="mt-1 text-xs font-semibold text-red-700">{error}</p>}
        {preview && <p className="mt-1 text-xs font-semibold">Nouvelle photo prête à enregistrer.</p>}
      </div>
      {swatch && <button type="button" onClick={clear} className="text-xs font-bold underline">Retirer la photo</button>}
    </div>
    <details className="mt-2 text-xs text-ink-soft"><summary className="cursor-pointer">Ou utiliser une adresse d’image</summary><label className="mt-2 block">Adresse de l’image<input type="text" value={url} onChange={event => setUrl(event.target.value)} placeholder="https://…" className="mt-1 w-full rounded-xl border border-sand bg-white px-3 py-2 text-sm" /></label></details>
  </div>;
}
