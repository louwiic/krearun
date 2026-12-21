import Link from "next/link";
import MiniatureForm from "./MiniatureForm";
export const metadata = { title:"Créer ta voiture en miniature · Kréarun",description:"Faites réaliser une miniature de votre voiture à partir de votre photo. Fabrication sur demande à La Réunion." };
export default function MiniaturePage() {
  return <section className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-12"><Link href="/boutique" className="font-mono text-sm underline">← Boutique</Link><MiniatureForm/></section>;
}
