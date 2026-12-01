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
      .sort((a, b) => Number(b.slug === "porte-canette-monster") - Number(a.slug === "porte-canette-monster")).slice(0, 4),
  })).filter(category => category.products.length > 0);
  const newArrivals = visible.filter(product => product.isNew && product.images.length).slice(0, 12).map(product => {
    const prices = product.variants.filter(variant => variant.active).map(variant => variant.priceCents || product.priceCents);
    return { id: product.id, slug: product.slug, name: product.name, image: product.images[0], priceCents: prices.length ? Math.min(...prices) : product.priceCents, fromPrice: prices.length > 1, freeShipping: hasFreeShipping(product.slug) };
  });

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
        {categoryCards.map((category, index) => {
          const colors = ["#d9eaf4", "#f9dfcf", "#efe2f5", "#e7efd9", "#fbe4a6", "#dcefed", "#f8dde2", "#e4e6f8"];
          return <section key={category.value} className="flex min-w-0 flex-col rounded-3xl border border-ink/15 bg-white p-4 sm:p-5" aria-labelledby={`home-category-${category.value}`}>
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
  </>;
}
