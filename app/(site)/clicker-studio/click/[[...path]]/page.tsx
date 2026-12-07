import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import catalog from "@/data/click-catalog.json";

const root = "/clicker-studio/click";
type Props = { params: Promise<{ path?: string[] }> };

function selection(path: string[] = []) {
  const category = catalog.find(item => item.slug === path[0]);
  const model = category?.models.find(item => item.slug === path[1]);
  if (path.length > 2 || (path.length && !category) || (path.length === 2 && !model)) notFound();
  return { category, model };
}

export async function generateMetadata({ params }: Props) {
  const { path = [] } = await params;
  const { category, model } = selection(path);
  return { title: model?.name ?? category?.name ?? "Click", alternates: { canonical: [root, ...path].join("/") } };
}

export default async function ClickCatalog({ params }: Props) {
  const { category, model } = selection((await params).path);
  const title = model?.name ?? category?.name ?? "Click";
  const cards = category
    ? category.models.map(item => ({ name: item.name, href: root + "/" + category.slug + "/" + item.slug, image: item.images[0].src }))
    : catalog.map(item => ({ name: item.name, href: root + "/" + item.slug, image: item.cover }));
  return (
    <section className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-8">
      <nav aria-label="Fil d’Ariane" className="mb-5 flex flex-wrap gap-2 text-sm">
        <Link className="underline" href="/clicker-studio">Clicker Studio</Link>
        {category && <><span aria-hidden>›</span><Link className="underline" href={root}>Click</Link></>}
        {model && category && <><span aria-hidden>›</span><Link className="underline" href={root + "/" + category.slug}>{category.name}</Link></>}
      </nav>
      <h1 className="mb-6 font-display text-4xl tracking-tight sm:text-5xl">{title}</h1>
      {model && (
        <a className="mb-6 inline-flex min-h-11 items-center rounded-full bg-ink px-5 font-bold text-white" href={"https://wa.me/262692237412?text=" + encodeURIComponent("Bonjour Kréarun, je voudrais le clicker « " + model.name + " ».")}>Demander ce modèle</a>
      )}
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {model ? model.images.map(image => (
          <li key={image.src}>
            <figure className="h-full overflow-hidden rounded-xl border border-sand bg-white p-2">
              <Image unoptimized src={image.src} alt={image.label} width={640} height={480} className="aspect-[4/3] w-full object-contain" />
              {model.images.length > 1 && <figcaption className="mt-2 break-words text-sm">{image.label}</figcaption>}
            </figure>
          </li>
        )) : cards.map(card => (
          <li key={card.href}>
            <Link href={card.href} prefetch={false} className="block h-full rounded-2xl border-2 border-ink bg-white p-3 shadow-[3px_3px_0_#171717] hover:bg-[#fff4d8]">
              <Image unoptimized src={card.image} width={640} height={480} alt="" className="aspect-[4/3] w-full rounded-lg object-contain" />
              <span className="mt-2 block font-display text-lg leading-tight sm:text-xl">{card.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
