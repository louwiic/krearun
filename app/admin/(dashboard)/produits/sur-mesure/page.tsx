import Link from "next/link";
import { PrivateSaleForm } from "@/components/admin/PrivateSaleForm";

export default function PrivateSalePage() {
  return <div className="mx-auto max-w-3xl">
    <Link href="/admin/produits" className="text-sm font-semibold text-ink-soft">Voir toutes les créations · Modifier ou supprimer</Link>
    <h1 className="mt-4 font-display text-3xl font-semibold">Créer une offre sur mesure</h1>
    <p className="mb-8 mt-3 text-ink-soft">Fixez le prix d’une demande particulière et partagez son lien au client. L’offre reste hors du catalogue et des sites partenaires. Toute personne disposant du lien pourra la commander et payer sur le site.</p>
    <Link href="/admin/produits?vue=sur-mesure" className="mb-5 inline-block rounded-full border border-sand px-5 py-2 text-sm font-bold">Gérer les offres sur mesure existantes →</Link>
    <PrivateSaleForm />
  </div>;
}
