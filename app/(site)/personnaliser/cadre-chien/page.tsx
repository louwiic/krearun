import Link from "next/link";
import FrameForm from "./FrameForm";

export const metadata = {
  title: "Cadre portrait pour chien personnalisé",
  description: "Composez un cadre pour le portrait en relief de votre chien et envoyez vos photos à l’atelier Kréarun pour un devis.",
  alternates: { canonical: "/personnaliser/cadre-chien" },
};

export default function DogFramePage() {
  return <main className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
    <Link href="/personnaliser" className="text-sm underline">← Personnalisation</Link>
    <h1 className="mt-6 font-display text-4xl font-bold tracking-tight sm:text-5xl">Le portrait en relief de votre chien</h1>
    <p className="mb-8 mt-3 max-w-2xl text-ink-soft">Choisissez son cadre et confiez-nous vos photos. L’atelier vous répond par e-mail avec un prix et un délai de fabrication.</p>
    <FrameForm />
  </main>;
}
