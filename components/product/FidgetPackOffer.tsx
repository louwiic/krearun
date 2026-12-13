"use client";

import Link from "next/link";
import { useState } from "react";
import { formatPrice } from "@/lib/format";
import styles from "./FidgetPackOffer.module.css";

export default function FidgetPackOffer({ slug, price, savings }: { slug: string; price: number; savings: number }) {
  const [closed, setClosed] = useState(false);
  if (closed) return null;
  return (
    <aside aria-label="Offre pack découverte" className={styles.offer}>
      <button type="button" aria-label="Fermer l’offre du pack" onClick={() => setClosed(true)} className="float-right -mr-2 -mt-2 h-10 w-10 rounded-full text-xl">×</button>
      <p className="pr-8 font-bold">Les 5 fidgets ensemble</p>
      <p className="mt-1 text-sm">Économisez {formatPrice(savings)} sur les cinq modèles achetés séparément.</p>
      <Link href={`/boutique/${slug}`} className="mt-3 inline-block rounded-full bg-ink px-4 py-2 text-sm font-bold text-white">
        Acheter le pack à {formatPrice(price)}
      </Link>
    </aside>
  );
}
