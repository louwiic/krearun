import type { Metadata } from "next";
import ReviewForm from "@/components/product/ReviewForm";

export const metadata: Metadata = {
  title: "Donner votre avis",
  description: "Partagez votre expérience avec une création Krearun Studio.",
  alternates: { canonical: "/avis" },
};

export default function ReviewsPage() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
      <p className="text-xs font-bold uppercase tracking-wide text-terra">Votre expérience</p>
      <h1 className="mt-2 font-display text-4xl font-semibold">Laisser un avis</h1>
      <p className="mb-8 mt-3 text-sm leading-relaxed text-ink-soft">Votre retour nous aide à améliorer nos créations. Il sera relu avant publication.</p>
      <ReviewForm />
    </main>
  );
}
