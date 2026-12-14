import Link from "next/link";
export const metadata = {
  title: "Utilisation et sécurité",
  alternates: { canonical: "/utilisation-et-securite" },
};
const families = [
  ["Fidgets et objets sensoriels", "/boutique?categorie=mignonerie"],
  ["Clickers personnalisés", "/clicker-studio"],
  ["Porte-clés", "/boutique?categorie=porte-cles"],
  ["Porte-boissons et décapsuleurs", "/boutique?categorie=porte-boisson"],
  ["Supports de téléphone", "/boutique?categorie=bureau"],
  ["Décorations", "/boutique?categorie=deco"],
  ["Décorations et kits de Noël", "/boutique?categorie=noel"],
  ["Coffrets à bijoux", "/boutique/coffrets-bijoux"],
  ["Lampes", "/boutique?categorie=veilleuses"],
  ["Lunettes", "/boutique?categorie=lunette"],
];
export default function Page() {
  return (
    <main className="mx-auto max-w-3xl px-5 py-12">
      <h1 className="font-display text-4xl">Utilisation et sécurité</h1>
      <p className="my-5">
        Choisissez votre modèle et sa variante pour consulter les précautions et
        les documents disponibles sur sa fiche.
      </p>
      <ul className="grid gap-3 sm:grid-cols-2">
        {families.map(([label, href]) => (
          <li key={href}>
            <Link className="underline" href={href}>
              {label}
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-8">
        Pour une question sur un produit,{" "}
        <Link className="underline" href="/contact">
          contactez l’atelier
        </Link>{" "}
        en précisant le modèle.
      </p>
    </main>
  );
}
