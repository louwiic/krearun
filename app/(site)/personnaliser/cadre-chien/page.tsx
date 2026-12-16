import Link from "next/link";
import FrameForm from "./FrameForm";

import { getInventoryColors } from "@/lib/store";
import { publicColorName } from "@/lib/colors";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Cadre portrait pour chien personnalisé",
  description: "Composez un cadre pour le portrait en relief de votre chien et envoyez vos photos à l’atelier Kréarun pour commander votre cadre.",
  alternates: { canonical: "/personnaliser/cadre-chien" },
};

export default async function DogFramePage() {
  const colors = (await getInventoryColors({includeInactive:true})).map(c=>({id:c.id, name:publicColorName(c.name),hex:c.hex,swatchImage:c.swatchImage,available:c.active && c.stockGrams>0}));
  return <main className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
    <Link href="/personnaliser" className="text-sm underline">← Personnalisation</Link>
    <h1 className="mt-6 font-display text-4xl font-bold tracking-tight sm:text-5xl">Le portrait en relief de votre chien</h1>
    <p className="mb-8 mt-3 max-w-2xl text-ink-soft">Choisissez le format, la forme et les couleurs, puis ajoutez vos photos. Chaque cadre est réalisé à la commande.</p>
    <FrameForm colors={colors} />
  </main>;
}
