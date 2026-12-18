"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

const SEEN = "krearun-delais-noel-2026";

export default function DeliveryNoticePopup() {
  const pathname = usePathname();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (pathname.startsWith("/panier") || pathname.startsWith("/commande") || pathname.startsWith("/compte")) return;
    try { if (sessionStorage.getItem(SEEN) === "1") return; } catch { /* La fenêtre reste utilisable sans stockage. */ }
    const timer = window.setTimeout(() => {
      if (document.querySelector("dialog[open]")) return;
      dialog.current?.showModal();
      try { sessionStorage.setItem(SEEN, "1"); } catch { /* La fenêtre reste utilisable sans stockage. */ }
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [pathname]);
  function close() { dialog.current?.close(); }

  return <dialog ref={dialog} aria-labelledby="delivery-notice-heading" onClick={event => { if (event.target === event.currentTarget) close(); }} className="m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-md overflow-y-auto rounded-3xl border-2 border-ink bg-cream p-0 text-ink shadow-2xl backdrop:bg-ink/55">
    <button type="button" aria-label="Fermer" onClick={close} className="absolute right-3 top-3 z-10 flex h-10 w-10 items-center justify-center rounded-full border border-sand bg-cream text-2xl">×</button>
    <div className="p-6 sm:p-7">
      <h2 id="delivery-notice-heading" className="pr-10 font-display text-2xl font-bold leading-tight">Livraison pour Noël</h2>
      <p className="mt-4 leading-relaxed">Pour toute commande passée <strong>à partir du 18 décembre inclus</strong>, nous ne pouvons pas garantir une livraison avant Noël.</p>
      <p className="mt-3 leading-relaxed">En raison du nombre de commandes en cours, comptez <strong>au minimum 10 jours</strong> pour fabriquer et expédier votre commande. Le délai de transport s’ajoute ensuite.</p>
      <button type="button" onClick={close} className="mt-6 w-full rounded-full bg-ink px-5 py-3 font-bold text-cream">J’ai compris</button>
    </div>
  </dialog>;
}
