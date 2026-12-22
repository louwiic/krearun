import HomeHighlight from "@/components/home/HomeHighlight";
import { parseHomeHighlight } from "@/lib/home-highlight";
import NewArrivalsCarousel from "@/components/home/NewArrivalsCarousel";
import HomeHeroCarousel from "@/components/home/HomeHeroCarousel";
import { BLACK_FRIDAY_EXPIRES_AT } from "@/lib/black-friday";
import { hasFreeShipping } from "@/lib/free-shipping";
import ExpressOfferBanner from "@/components/site/ExpressOfferBanner";
/* eslint-disable @next/next/no-img-element -- Product media and original brand artwork. */
import Link from "next/link";
import type { Metadata } from "next";
import { BUSINESS } from "@/lib/legal";
import { siteOrigin, jsonLdString } from "@/lib/seo";

export const metadata: Metadata = {
  title: { absolute: "Objets personnalisés à La Réunion · Kréarun" },
  description: "Porte-boissons, lampes, lettres et cadeaux personnalisés : vos idées prennent forme dans notre atelier de fabrication artisanale à La Réunion. Découvrez la boutique Kréarun.",
  alternates: { canonical: "/" },
};
import HomeReviews from "@/components/home/HomeReviews";
import { withPublicProductName } from "@/lib/public-copy";
import { withSolidProductPhotos } from "@/lib/solid-product-photos";
import { CLICKER_PRODUCT } from "@/lib/clicker";
import { getApprovedReviews, getProducts, getSettings } from "@/lib/store";
import { getVisibleCategories } from "@/lib/categories";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [products, settings, reviews] = await Promise.all([getProducts(), getSettings(), getApprovedReviews()]);
  const categories = getVisibleCategories(settings.categories_json);
  const visibleValues = new Set(categories.map(category => category.value));
  const visible = products.filter(product => visibleValues.has(product.category)).map(withPublicProductName).map(withSolidProductPhotos);
  const clicker = {
    ...CLICKER_PRODUCT,
    category: "personnalisation",
    images: ["/images/clicker-lyam-etoile.webp"],
    videoUrl: "/videos/clicker-miniature.mp4",
  } as const;
  const categoryCards = [...categories].sort((a, b) => Number(b.value === "porte-boisson") - Number(a.value === "porte-boisson")).map(category => ({
    ...category,
    products: [...(category.value === "personnalisation" ? [clicker] : []), ...visible.filter(product => product.category === category.value && product.images.length)]
      .sort((a, b) => category.value === "mignonerie"
        ? Number(Boolean(b.videoUrl)) - Number(Boolean(a.videoUrl))
        : Number(b.slug === "porte-canette-monster") - Number(a.slug === "porte-canette-monster")).slice(0, 4),
  })).filter(category => category.products.length > 0);
  const deskIndex = categoryCards.findIndex(category => category.value === "bureau");
  const fidgetIndex = categoryCards.findIndex(category => category.value === "mignonerie");
  if (deskIndex >= 0 && fidgetIndex > deskIndex) {
    [categoryCards[deskIndex], categoryCards[fidgetIndex]] = [categoryCards[fidgetIndex], categoryCards[deskIndex]];
  }
  const newArrivals = visible.filter(product => product.isNew && product.images.length).slice(0, 12).map(product => {
    const prices = product.variants.filter(variant => variant.active).map(variant => variant.priceCents || product.priceCents);
    return { id: product.id, slug: product.slug, name: product.name, image: product.images[0], videoUrl: product.category === "mignonerie" ? product.videoUrl : undefined, priceCents: prices.length ? Math.min(...prices) : product.priceCents, fromPrice: prices.length > 1, freeShipping: hasFreeShipping(product.slug, product.shippingPolicy) };
  });
  const whatsappNumber = "262692237412";
  const whatsappMessage = encodeURIComponent("Bonjour Kréarun, j’aimerais vous poser une question.");

  return <>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString({
      "@context": "https://schema.org", "@type": "Organization", "@id": `${siteOrigin()}/#organization`,
      name: BUSINESS.tradeName, legalName: BUSINESS.name, url: siteOrigin(), logo: `${siteOrigin()}/brand/krearun-wordmark.webp`,
      email: BUSINESS.email, telephone: BUSINESS.phoneHref,
      address: { "@type": "PostalAddress", streetAddress: BUSINESS.address, postalCode: BUSINESS.postalCode, addressLocality: BUSINESS.city, addressRegion: "La Réunion", addressCountry: "RE" },
    }) }} />
    <h1 className="sr-only">Découvrez nos produits personnalisés — Kréarun, la personnalisation à fond !</h1>
    {/* eslint-disable-next-line react-hooks/purity -- Page dynamique : la campagne dépend de la date de la requête. */}
    <HomeHeroCarousel campaignActive={Date.now() < BLACK_FRIDAY_EXPIRES_AT} />

    <ExpressOfferBanner enabled={settings.express_offer_enabled} title={settings.express_offer_title} description={settings.express_offer_description} image={settings.express_offer_image} cta={settings.express_offer_cta} href={settings.express_offer_href} />

    {categoryCards.length > 0 && <section className="editorial-section" aria-labelledby="home-categories-title">
      <div className="editorial-section-heading"><div><p className="editorial-eyebrow mb-3">Des idées pour chaque envie</p><h2 id="home-categories-title">Découvrez nos créations.</h2></div><Link href="/boutique">Toute la boutique ↗</Link></div>
      <div className="grid grid-cols-1 items-stretch gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Link id="bandeau-clicker-studio" href="/clicker-studio" className="group col-span-full grid grid-cols-[minmax(0,1fr)_auto] scroll-mt-24 items-center gap-4 rounded-3xl border-2 border-ink bg-[#fff0bf] p-3 text-ink shadow-soft focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink sm:gap-6 sm:p-4 xl:order-1 xl:px-4 xl:py-2">
        <div className="px-2 pt-2 sm:px-5 sm:pt-0">
          <h3 className="flex flex-wrap items-baseline gap-x-2 gap-y-1 font-display text-[clamp(1.7rem,4vw,3.75rem)] font-extrabold leading-tight tracking-tight xl:text-4xl">
            <span className="text-[#243890]">CLICKER</span>
            <span className="-rotate-3 rounded-lg bg-[#ffd2dc] px-2 text-[#791742]">STUDIO</span>
          </h3>
          <span className="mt-3 inline-flex items-center gap-2 text-sm font-bold underline decoration-2 underline-offset-4">Créer mon clicker <span aria-hidden="true">↗</span></span>
        </div>
        <video
          aria-label="Démonstration d’un clicker personnalisé"
          width={432} height={768} autoPlay muted loop playsInline preload="none"
          poster="/images/clicker-studio-bandeau.jpg"
          className="block h-auto w-[clamp(5.5rem,24vw,9rem)] rounded-2xl"
        >
          <source src="/videos/clicker-studio-bandeau.mp4" type="video/mp4" media="(prefers-reduced-motion: no-preference)" />
        </video>
      </Link>
        {categoryCards.map((category, index) => {
          const colors = ["#d9eaf4", "#f9dfcf", "#efe2f5", "#e7efd9", "#fbe4a6", "#dcefed", "#f8dde2", "#e4e6f8"];
          return <section key={category.value} className={`flex min-w-0 flex-col rounded-3xl border border-ink/15 bg-white p-4 sm:p-5 ${index >= 4 ? "xl:order-2" : ""}`} aria-labelledby={`home-category-${category.value}`}>
            <div className="mb-4 flex min-h-14 items-start justify-between gap-3"><h3 id={`home-category-${category.value}`} className="font-display text-xl font-bold leading-tight text-ink">{category.label}</h3><span aria-hidden="true" className="text-xl text-terra">↗</span></div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-4">
              {category.products.map(product => <Link key={product.id} href={product.id === CLICKER_PRODUCT.id ? "/clicker-studio" : `/boutique/${product.slug}`} data-product-impression={product.id} data-product-click={product.id} className="group min-w-0">
                <div className="aspect-square overflow-hidden rounded-2xl" style={{backgroundColor: colors[index % colors.length]}}>
                  {product.videoUrl ? <video src={product.videoUrl} poster={product.images[0]} muted loop autoPlay playsInline preload="none" aria-label={`Vidéo de ${product.name}`} className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" /> : <img src={product.images[0]} alt="" loading="lazy" width={400} height={400} className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />}
                </div>
                <p className="mt-2 line-clamp-2 text-sm font-semibold leading-snug text-ink group-hover:text-terra sm:text-base">{product.name}</p>
              </Link>)}
            </div>
            <Link href={`/boutique?categorie=${category.value}`} className="mt-auto flex min-h-12 items-center justify-between pt-5 text-sm font-bold text-terra underline underline-offset-4">Voir plus <span aria-hidden="true">→</span></Link>
          </section>;
        })}
      </div>
    </section>}

    <HomeHighlight config={parseHomeHighlight(settings.homepage_highlight_json)} products={visible} />
    <section className="editorial-promises" aria-label="L’atelier Kréarun">
      {[
        ["01", "Fabrication artisanale", "Vos créations prennent forme avec soin dans notre atelier."],
        ["02", "À votre image", "Un prénom, un logo, vos couleurs : composez votre objet."],
        ["03", "Préparé avec soin", "Les créations de l’atelier demandent 2 à 4 jours de préparation."],
        ["04", "On en parle ?", "Une demande particulière ? Échangeons sur votre idée."],
      ].map(([number,title,text]) => <div key={number}><span className="editorial-promise-number">{number}</span><h2>{title}</h2><p>{text}</p></div>)}
    </section>

    <NewArrivalsCarousel items={newArrivals} />

    <section id="atelier" className="editorial-workshop"><img src="/brand/krearun-nozzle.webp" alt="" width={310} height={410} loading="lazy"/><div><p className="editorial-eyebrow">L’atelier Kréarun</p><h2>Une idée ?<br/>On lui donne forme.</h2><p>Dans notre atelier de fabrication artisanale, nous préparons vos créations avec soin. Une couleur, un prénom, un logo ou une idée à imaginer ensemble : parlons-en.</p><Link href="/contact" className="editorial-pill">Rencontrer l’atelier ↗</Link></div></section>

    <HomeReviews reviews={reviews} />
    <a
      href={`https://wa.me/${whatsappNumber}?text=${whatsappMessage}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Posez-nous une question sur WhatsApp"
      className="fixed right-4 bottom-18 z-30 flex size-12 items-center justify-center gap-2 rounded-full bg-[#25d366] text-sm font-bold text-white shadow-lifted transition-colors hover:bg-[#20bc5b] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink sm:right-6 sm:bottom-19 sm:size-auto sm:bg-[#176349] sm:px-4 sm:py-2.5 sm:hover:bg-[#104b37]"
    >
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[#25d366] text-[#103c27]" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="currentColor" className="size-7 sm:size-5">
          <path d="M12.04 2a9.84 9.84 0 0 0-8.52 14.76L2.1 22l5.36-1.4A9.87 9.87 0 1 0 12.04 2Zm0 18.04a8.14 8.14 0 0 1-4.16-1.14l-.3-.18-3.18.83.85-3.1-.2-.32a8.2 8.2 0 1 1 6.99 3.91Zm4.5-6.12c-.24-.12-1.44-.71-1.66-.79-.22-.08-.39-.12-.55.12-.16.25-.63.79-.77.96-.14.16-.28.18-.53.06-.24-.13-1.03-.38-1.97-1.22-.73-.65-1.22-1.45-1.36-1.7-.14-.24-.01-.37.11-.49.11-.11.25-.29.37-.43.12-.14.16-.24.24-.4.08-.17.04-.31-.02-.44-.06-.12-.55-1.32-.75-1.8-.2-.47-.4-.4-.55-.41H8.63c-.16 0-.43.06-.65.3-.22.25-.85.84-.85 2.04s.88 2.36 1 2.52c.12.17 1.72 2.63 4.16 3.69.58.25 1.04.4 1.39.51.58.19 1.11.16 1.53.1.47-.07 1.44-.59 1.64-1.16.21-.57.21-1.06.14-1.16-.06-.1-.22-.16-.46-.29Z" />
        </svg>
      </span>
      <span className="hidden sm:inline">Posez-nous une question sur WhatsApp</span>
    </a>
  </>;
}
