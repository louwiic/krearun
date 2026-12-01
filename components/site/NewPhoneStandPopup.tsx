"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";

const SEEN = "krearun-phone-stand-popup-v1";

export default function NewPhoneStandPopup({ image = "/images/support-telephone-nouveaute.webp" }: { image?: string }) {
  const pathname = usePathname();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (pathname.startsWith("/panier") || pathname.startsWith("/commande") || pathname.startsWith("/compte") || pathname.startsWith("/boutique/support-telephone")) return;
    try { if (sessionStorage.getItem(SEEN) === "1") return; } catch { /* La fenêtre reste utilisable sans stockage. */ }
    const timer = window.setTimeout(() => {
      if (document.querySelector("dialog[open]")) return;
      dialog.current?.showModal();
      try { sessionStorage.setItem(SEEN, "1"); } catch { /* La fenêtre reste utilisable sans stockage. */ }
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [pathname]);
  function close() { dialog.current?.close(); }

  return <dialog ref={dialog} aria-labelledby="phone-stand-heading" onClick={event => { if (event.target === event.currentTarget) close(); }} className="m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-md overflow-y-auto rounded-3xl border-2 border-ink bg-cream p-0 text-ink shadow-2xl backdrop:bg-ink/55">
    <button type="button" aria-label="Fermer la nouveauté" onClick={close} className="absolute right-3 top-3 z-10 flex h-10 w-10 items-center justify-center rounded-full border border-sand bg-cream text-2xl">×</button>
    {/* eslint-disable-next-line @next/next/no-img-element -- Photo du produit. */}
    <img src={image} alt="Support téléphone porte-clés bleu" width={1000} height={1000} className="h-52 w-full object-cover sm:h-60" />
    <div className="p-6 sm:p-7">
      <p className="text-xs font-bold uppercase tracking-widest text-terra">Nouveauté à découvrir</p>
      <h2 id="phone-stand-heading" className="mt-3 font-display text-3xl font-extrabold leading-tight">Ton support téléphone à emporter partout !</h2>
      <p className="mt-4 text-sm leading-6 text-ink-soft">Un support pratique au format porte-clés, à personnaliser avec tes couleurs et le texte de ton choix.</p>
      <p className="mt-4 font-display text-xl font-bold">9,50 €</p>
      <Link href="/boutique/support-telephone-porte-cles-personnalisable" onClick={close} className="mt-5 block rounded-full bg-terra px-5 py-3 text-center font-bold text-cream">Je découvre la nouveauté →</Link>
      <button type="button" onClick={close} className="mt-3 w-full py-2 text-sm underline">Continuer ma visite</button>
    </div>
  </dialog>;
}
