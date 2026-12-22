"use client";

import { publicProductReferences } from "@/lib/public-copy";
import { holderCartShipping, HOLDER_CART_PRODUCT_ID } from "@/lib/holder-cart";
import dynamic from "next/dynamic";

import { coffretDetails } from "@/lib/coffrets";

import { personalizationLabel } from "@/lib/nos";

import { monsterGiftLabel } from "@/lib/monster-gift";

import CartRewards from "./CartRewards";
import { CartFlashBanner, flashProductSavings, useCartFlashOffer, useShippingPromo } from "./CartFlashOffer";
import { flashPrice } from "@/lib/cart-flash-offer";
import { rewardDiscount } from "@/lib/rewards";
import { qualifiesForGtaGift } from "@/lib/gta-gift";
import Link from "next/link";
import { useCart } from "./CartContext";
import { publicColorName } from "@/lib/colors";
import { formatPrice } from "@/lib/format";
import { billableWeight, hasMissingBillableWeight } from "@/lib/free-shipping";
import { calculateShippingCents, parseShippingRates } from "@/lib/shipping";
import { cartDiscountQuantity, cartUnitPriceCents, quantityDiscountPercent } from "@/lib/quantity-discounts";

const CoffretLivePreview = dynamic(() => import("@/components/coffrets/CoffretLivePreview"));

export default function CartDrawer({
  freeShippingThresholdCents,
  shippingFlatCents,
  shippingRatesJson,
}: {
  freeShippingThresholdCents: number;
  shippingFlatCents: number;
  shippingRatesJson: string;
}) {
  const { items, subtotalCents, rewardCode, manualPromoCode, isOpen, closeCart, setQuantity, removeItem } =
    useCart();

  const freeShippingEnabled = freeShippingThresholdCents > 0;
  const remaining = freeShippingThresholdCents - subtotalCents;
  const billableWeightGrams = billableWeight(items);
  const missingBillableWeight = hasMissingBillableWeight(items);
  const shippingRates = parseShippingRates(shippingRatesJson);
  const shippingEstimate = calculateShippingCents(billableWeightGrams || 1, shippingRates);
  const freeShipping = freeShippingEnabled && subtotalCents >= freeShippingThresholdCents;
  const standardShippingCents = freeShipping
    ? 0
    : missingBillableWeight
      ? Math.max(shippingFlatCents, shippingEstimate.priceCents)
      : billableWeightGrams === 0
        ? 0
        : shippingEstimate.priceCents;
  const holderItems = items.filter(item => item.productId === HOLDER_CART_PRODUCT_ID);
  const shippingCents = holderCartShipping(standardShippingCents, holderItems.map(item => item.holderShippingCents ?? 0), holderItems.length < items.length);
  const flashEligible = isOpen && items.length > 0 && !holderItems.length;
  const shippingPromo = useShippingPromo(manualPromoCode, shippingCents, isOpen, subtotalCents);
  const { claim, secondsLeft } = useCartFlashOffer(flashEligible && shippingCents > 0, flashEligible && subtotalCents > 0);
  const shippingSavings = !shippingPromo.selected && claim?.target === "shipping" && secondsLeft ? shippingCents - flashPrice(shippingCents, claim.percent) : 0;
  const productSavings = !shippingPromo.selected && claim?.target === "products" && secondsLeft ? flashProductSavings(items, claim.percent) : 0;
  const flashSavings = shippingSavings + productSavings;
  const rewardDiscountCents = rewardDiscount(rewardCode, subtotalCents - productSavings);
  const totalCents = subtotalCents + shippingCents - flashSavings - rewardDiscountCents - shippingPromo.savings;

  return (
    <>
      {/* Voile */}
      <div
        onClick={closeCart}
        className={`fixed inset-0 z-50 bg-ink/25 backdrop-blur-[2px] transition-opacity duration-300 ${
          isOpen ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />
      {/* Tiroir */}
      <aside
        className={`fixed right-0 top-0 z-50 flex h-full w-full max-w-md flex-col bg-linen shadow-lifted transition-transform duration-300 ease-out ${
          isOpen ? "translate-x-0" : "translate-x-full"
        }`}
        aria-hidden={!isOpen}
      >
        <div className="flex items-center justify-between border-b border-sand/70 px-4 py-4 sm:px-6 sm:py-5">
          <h2 className="font-display text-xl font-semibold">Votre panier</h2>
          <button
            onClick={closeCart}
            aria-label="Fermer le panier"
            className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-linen-deep"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {claim && !shippingPromo.selected && <div className="px-4 pt-3 sm:px-6"><CartFlashBanner claim={claim} secondsLeft={secondsLeft} savings={flashSavings} /></div>}
        {items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 px-8 text-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-full bg-linen-deep text-3xl">
              ☁️
            </div>
            <p className="font-display text-lg">Votre panier fait la sieste</p>
            <p className="text-sm text-ink-soft">
              Remplissez-le de petites choses douces.
            </p>
            <Link
              href="/boutique"
              onClick={closeCart}
              className="mt-2 rounded-full bg-terra px-6 py-3 text-sm font-bold text-cream transition-colors hover:bg-terra-deep"
            >
              Découvrir la boutique
            </Link>
          </div>
        ) : (
          <>
            <div className="border-b border-sand/70 bg-cream px-4 py-3 text-center text-xs font-semibold text-ink-soft sm:px-6">
              {shippingCents === 0 ? "La livraison est offerte pour vous ✿" : freeShippingEnabled && remaining > 0 ? (
                <>
                  Plus que <span className="text-terra">{formatPrice(remaining)}</span>{" "}
                  pour la livraison offerte ✿
                </>
              ) : freeShippingEnabled ? (
                <>La livraison est offerte pour vous ✿</>
              ) : (
                <>Frais d&apos;envoi calculés par poids ✿</>
              )}
            </div>

            <div className="soft-scroll min-h-0 flex-1 overflow-y-auto px-4 sm:px-6">
            <div className="my-4"><CartRewards offerSavings={productSavings} /></div>
            {items.some(qualifiesForGtaGift) && <div className="mb-4 rounded-xl border border-terra bg-terra/5 p-4 text-sm"><p className="font-bold">Ton porte-clés GTA 6 est offert !</p><p className="mt-2 leading-6">Le modèle rose et bleu sera ajouté au colis. Renseigne aussi ton prénom à l’étape suivante pour ton second porte-clés offert, en police GTA.</p></div>}
            <ul className="divide-y divide-sand/50">
              {items.map((item) => {
                const unitPriceCents = cartUnitPriceCents(item, cartDiscountQuantity(item, items));
                const discountPercent = quantityDiscountPercent(item.quantityDiscounts, cartDiscountQuantity(item, items));
                return (
                <li
                  key={`${item.productId}-${item.variantId ?? ""}-${item.color}-${item.customName ?? ""}-${item.keychainChoice ?? ""}`}
                  className="flex gap-3 py-4 sm:gap-4 sm:py-5"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {item.coffretConfiguration?.modele && item.coffretConfiguration.police ? <CoffretLivePreview model={item.coffretConfiguration.modele} font={item.coffretConfiguration.police} color={item.coffretConfiguration.couleur} className="h-16 w-16 shrink-0 rounded-2xl object-cover sm:h-20 sm:w-20"/> : <img
                    src={item.image || "/products/sur-mesure.svg"}
                    alt={item.name}
                    className="h-16 w-16 shrink-0 rounded-2xl object-cover sm:h-20 sm:w-20"
                  />}
                  <div className="flex flex-1 flex-col">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <Link
                          href={`/boutique/${item.slug}`}
                          onClick={closeCart}
                          className="text-sm font-bold hover:text-terra"
                        >
                          {item.name}
                        </Link>
                        {item.color && (
                          <p className="text-xs text-ink-soft">Coloris : {publicProductReferences(publicColorName(item.color))}</p>
                        )}
                        {item.coffretConfiguration && <dl className="mt-2 text-sm text-ink-soft">{coffretDetails(item.coffretConfiguration).map(d => <div key={d.label}><dt className="inline font-semibold">{d.label} : </dt><dd className="inline">{d.value}</dd></div>)}</dl>}
                        {item.variantName && (
                          <p className="text-xs font-semibold text-ink-soft">Modèle : {item.variantName}</p>
                        )}
                        {item.keychainChoice && (
                          <p className="text-xs font-semibold text-terra-deep">
                            Porte-clés offert : {publicProductReferences(monsterGiftLabel(item.keychainChoice, item.color))}
                          </p>
                        )}
                        {item.slug === "porte-canette-monster" && (
                          <div className="mt-1.5 flex items-center gap-2 rounded-lg bg-terra/5 p-1.5">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src="/api/r2/products/monster/accessoires-monster-assortis.png"
                              alt=""
                              className="h-8 w-8 shrink-0 rounded object-cover"
                            />
                            <p className="text-[10px] font-bold leading-tight text-terra-deep">
                              Offerts : couvercle, décapsuleur griffes et porte-clés griffes
                            </p>
                          </div>
                        )}
                        {item.customName && (
                          <p className="text-xs font-semibold text-terra-deep">
                            Personnalisation : {personalizationLabel(item.customName)}
                          </p>
                        )}
                        {item.preorder && (
                          <p className="mt-1 text-xs font-bold text-terra-deep">
                            {item.slug === "porte-boisson-gta-vi" || item.slug.startsWith("porte-cles-gta-vi-") ? "Fabrication sur commande" : "Pré-commande · bientôt disponible"}
                          </p>
                        )}
                      </div>
                      <button
                        onClick={() => removeItem(item.productId, item.color, item.customName, item.variantId, item.keychainChoice, item.clickerConfiguration)}
                        aria-label="Retirer l'article"
                        className="text-ink-faint transition-colors hover:text-terra"
                      >
                        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                          <path strokeLinecap="round" d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                    </div>
                    <div className="mt-auto flex items-center justify-between pt-2">
                      <div className="flex items-center rounded-full border border-sand">
                        <button
                          disabled={item.productId === HOLDER_CART_PRODUCT_ID}
                          onClick={() =>
                            setQuantity(
                              item.productId,
                              item.color,
                              item.customName,
                              item.quantity - 1,
                              item.variantId,
                              item.keychainChoice,
                              item.clickerConfiguration
                            )
                          }
                          className="px-3 py-1 text-ink-soft hover:text-ink"
                          aria-label="Diminuer la quantité"
                        >
                          −
                        </button>
                        <span className="min-w-6 text-center text-sm font-bold">{item.quantity}</span>
                        <button
                          onClick={() =>
                            setQuantity(
                              item.productId,
                              item.color,
                              item.customName,
                              item.quantity + 1,
                              item.variantId,
                              item.keychainChoice,
                              item.clickerConfiguration
                            )
                          }
                          className="px-3 py-1 text-ink-soft hover:text-ink disabled:opacity-30"
                          disabled={item.productId === HOLDER_CART_PRODUCT_ID || item.quantity >= (item.preorder ? 20 : item.stock)}
                          aria-label="Augmenter la quantité"
                        >
                          +
                        </button>
                      </div>
                      <span className="text-right text-sm font-bold">
                        {discountPercent > 0 && (
                          <span className="mr-1.5 text-[10px] font-semibold text-ink-faint line-through">
                            {formatPrice(item.priceCents * item.quantity)}
                          </span>
                        )}
                        {formatPrice(unitPriceCents * item.quantity)}
                        {discountPercent > 0 && (
                          <span className="block text-[10px] text-terra-deep">−{discountPercent} % appliqué</span>
                        )}
                      </span>
                    </div>
                  </div>
                </li>
                );
              })}
            </ul>
            </div>

            <div className="border-t border-sand/70 bg-cream px-4 py-4 sm:px-6 sm:py-5">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm text-ink-soft">Sous-total</span>
                <span className="font-display text-lg font-semibold">
                  {formatPrice(subtotalCents)}
                </span>
              </div>
              <div className="mb-2 flex items-start justify-between gap-3 text-sm">
                <span className="text-ink-soft">Livraison estimée — La Réunion</span>
                <span className="font-semibold">
                  {shippingCents === 0 ? "Offerte" : formatPrice(shippingCents)}
                </span>
              </div>
              {shippingPromo.savings > 0 && <div className="flex justify-between font-semibold"><span>{manualPromoCode.toUpperCase()} · frais de livraison</span><span>−{formatPrice(shippingPromo.savings)}</span></div>}
          {flashSavings > 0 && <div className="mb-2 flex justify-between text-sm font-semibold"><span>Offre flash {shippingSavings ? "livraison" : "articles"}</span><span>−{formatPrice(flashSavings)}</span></div>}
              {rewardDiscountCents > 0 && <div className="mb-2 flex justify-between text-sm font-semibold"><span>Récompense</span><span>−{formatPrice(rewardDiscountCents)}</span></div>}
              <p className="mb-3 text-xs text-ink-soft">Vers la métropole : tarif Colissimo calculé selon le poids et votre adresse à l’étape suivante.</p>
              <div className="mb-4 flex items-center justify-between border-t border-sand/60 pt-3">
                <span className="text-sm font-bold">Total estimé</span>
                <span className="font-display text-lg font-semibold">
                  {formatPrice(totalCents)}
                </span>
              </div>
              <Link
                href="/panier"
                onClick={closeCart}
                className="flex w-full justify-center rounded-full bg-terra py-3.5 text-sm font-bold text-cream transition-colors hover:bg-terra-deep"
              >
                Passer commande
              </Link>
            </div>
          </>
        )}
      </aside>
    </>
  );
}
