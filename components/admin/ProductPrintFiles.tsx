"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ProductPrintFile } from "@/lib/print-files";

export default function ProductPrintFiles({ productId, productName, productPhoto, files, noelKit = false }: { productId: string; productName: string; productPhoto: string; files: ProductPrintFile[]; noelKit?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  async function openInSlicer(id: string, app: "bambu" | "orca" | "snapmaker") {
    setMessage("");
    try {
      const endpoint = `/api/admin/print-files/${id}`;
      const response = await fetch(endpoint, { method: "POST" });
      if (!response.ok) throw new Error("Impossible de préparer le lien. Vérifie ta session administrateur.");
      const { ticket } = await response.json();
      const url = new URL(`/api/admin/print-files/${ticket}.3mf`, window.location.origin);
      const mac = /Mac/.test(navigator.platform);
      const file = encodeURIComponent(url.href);
      window.location.assign(app === "bambu" && mac
        ? `bambustudioopen://${file}`
        : `${{ bambu: "bambustudio", orca: "orcaslicer", snapmaker: "snapmaker-orca" }[app]}://open?file=${url.href}`);
    } catch (e) {
      setError(true);
      setMessage(e instanceof Error ? e.message : "Ouverture indisponible.");
    }
  }

  async function upload(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true); setMessage(""); setError(false);
    try {
      const response = await fetch("/api/admin/print-files", { method: "POST", body: new FormData(form) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "L’envoi a échoué.");
      setMessage("3MF enregistré dans la fiche produit."); form.reset(); router.refresh();
    } catch (e) { setError(true); setMessage(e instanceof Error ? e.message : "L’envoi a échoué."); }
    finally { setBusy(false); }
  }
  return <section id="impression" className="mb-8 rounded-2xl border border-sand bg-cream p-6">
    <h2 className="font-display text-2xl font-semibold">Fichiers d’impression 3MF</h2>
    <p className="mt-2 text-sm text-ink-soft">Réservés à l’admin. Choisis le logiciel installé sur ton ordinateur pour ouvrir le projet.</p>
    {noelKit && <p className="mt-3 rounded-xl bg-linen p-3 text-sm leading-6"><strong>Kit avec plusieurs décorations :</strong> répète les plateaux des pièces et connecteurs pour chaque décoration du kit. Imprime un seul jeu de moules par kit complet commandé, quelle que soit la quantité de décorations choisie.</p>}
    <ul className="my-5 space-y-4">
      {files.map(file => {
        const pictured = file.expand?.picturedProduct;
        const cataloguePhoto = pictured ? pictured.images?.[0] : productPhoto;
        const photo = cataloguePhoto && /^(?:https?:\/\/|\/)/.test(cataloguePhoto)
          ? cataloguePhoto
          : file.previewWebp && `data:image/webp;base64,${file.previewWebp}`;
        return <li key={file.id} className="min-w-0 rounded-xl border border-sand bg-white p-4">
        <div className="flex items-center gap-3">
          {photo && <img src={photo} alt={pictured?.name || productName} loading="lazy" width={80} height={80}
            className="h-16 w-16 shrink-0 rounded-xl bg-cream object-contain sm:h-20 sm:w-20" />}
          <div className="min-w-0">
            <p className="break-words font-semibold">{file.originalName.replaceAll("+", " ")}</p>
            <p className="mt-1 break-words text-sm text-ink-soft">{(file.sizeBytes / 1024 / 1024).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mo · Empreinte SHA-256 : {file.sha256.slice(0, 12)}…</p>
          </div>
        </div>
        {file.notes && <p className="my-3 whitespace-pre-line text-sm">{file.notes}</p>}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {([["bambu", "Bambu Studio"], ["orca", "OrcaSlicer"], ["snapmaker", "Snapmaker Orca"]] as const).map(([app, label]) =>
            <button type="button" key={app} onClick={() => openInSlicer(file.id, app)} className="rounded-full border border-sand px-4 py-2 text-sm font-semibold">Ouvrir dans {label}</button>
          )}
          <a href={`/api/admin/print-files/${file.id}`} className="px-2 py-2 text-sm underline">Télécharger le 3MF</a>
        </div>
        {/^https:\/\/makerworld\.com\//.test(file.sourceUrl) && <a href={file.sourceUrl} target="_blank" rel="noreferrer" className="ml-4 inline-block py-3 text-sm underline">Fiche du créateur ↗</a>}
      </li>;
      })}
    </ul>
    {!files.length && <p className="my-4 text-sm">Aucun fichier joint pour le moment.</p>}
    <form onSubmit={upload} className="space-y-3 border-t border-sand pt-4">
      <input type="hidden" name="productId" value={productId} />
      <label className="block font-semibold">Ajouter un projet 3MF (100 Mo maximum)
        <input type="file" name="file" accept=".3mf" required disabled={busy} className="mt-2 block w-full min-w-0 text-sm" />
      </label>
      <label className="block text-sm">Consignes d’impression (facultatif)
        <textarea name="notes" maxLength={10000} rows={3} className="mt-1 w-full rounded-xl border border-sand bg-white p-3" placeholder="Plateaux, pièces du kit, moules, filament…" />
      </label>
      <button disabled={busy} className="rounded-full bg-ink px-5 py-3 font-semibold text-white disabled:opacity-50">{busy ? "Envoi en cours…" : "Enregistrer le 3MF"}</button>
      {message && <p role={error ? "alert" : "status"} className={error ? "text-red-700" : "text-green-800"}>{message}</p>}
    </form>
  </section>;
}
