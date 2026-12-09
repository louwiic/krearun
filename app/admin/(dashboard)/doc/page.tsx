import type { Metadata } from "next";
import { ADMIN_DOCUMENTS } from "@/lib/admin-documents";
import ThankYouCardsEditor from "@/components/admin/ThankYouCardsEditor";

export const metadata: Metadata = { title: "Doc · Admin", robots: { index: false, follow: false } };

export default function AdminDocumentsPage() {
  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="font-display text-3xl font-semibold">Doc</h1>
      <p className="mt-2 text-sm text-ink-soft">Vos cartes de remerciement, votre charte graphique et vos documents de référence.</p>
      <section id="mediation" className="my-6 rounded-2xl border border-sand bg-cream p-5">
        <h2 className="text-lg font-semibold">Attestation de médiation de la consommation</h2>
        <p className="mt-2 text-sm text-ink-soft">Loïc Batonnet EI · 9 décembre 2026 · PDF</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <a href="/api/admin/doc/attestation-mediation" target="_blank" rel="noopener noreferrer" className="rounded-full border border-sand px-4 py-2 text-sm font-semibold">Ouvrir le PDF</a>
          <a href="/api/admin/doc/attestation-mediation?download=1" download className="rounded-full bg-ink px-4 py-2 text-sm font-semibold text-cream">Télécharger</a>
        </div>
      </section>
      <ThankYouCardsEditor />
      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        {ADMIN_DOCUMENTS.map((document) => {
          const href = `/api/admin/doc/${document.id}`;
          return (
            <article key={document.id} className="overflow-hidden rounded-2xl border border-sand bg-cream">
              <a href={href} target="_blank" rel="noopener noreferrer" className="block border-b border-sand bg-white p-4" aria-label={`Ouvrir ${document.title}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={document.previewFilename ? `${href}?preview=1` : href} alt={document.title} className="h-96 w-full object-contain" />
              </a>
              <div className="p-5">
                <h2 className="text-lg font-semibold">{document.title}</h2>
                <p className="mt-2 text-sm leading-relaxed text-ink-soft">{document.description}</p>
                <p className="mt-3 break-words text-xs text-ink-faint">{document.originalFilename}</p>
                <div className="mt-5 flex flex-wrap gap-3">
                  {document.contentType !== "application/zip" && <a href={href} target="_blank" rel="noopener noreferrer" className="rounded-full border border-sand px-4 py-2 text-sm font-semibold hover:bg-linen">Ouvrir</a>}
                  <a href={`${href}?download=1`} download={document.filename} className="rounded-full bg-ink px-4 py-2 text-sm font-semibold text-cream hover:bg-ink-soft">Télécharger</a>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
