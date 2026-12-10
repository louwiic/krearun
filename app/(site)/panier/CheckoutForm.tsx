"use client";

import { publicProductReferences } from "@/lib/public-copy";
import dynamic from "next/dynamic";

import { coffretDetails } from "@/lib/coffrets";
import { qualifiesForGtaGift, GTA_GIFT_IMAGE, GTA_GIFT_NAME } from "@/lib/gta-gift";


import { checkoutDiagnostic, type CheckoutDiagnostic } from "@/lib/purchase-journey";
import { journeySessionId, trackJourney } from "@/lib/journey-tracking";
import { parseMetropolitanShipping, shippingZone, metropolitanQuote } from "@/lib/metropolitan-shipping";

import { monsterGiftLabel } from "@/lib/monster-gift";
import { isBlackFridayCode } from "@/lib/black-friday";
import { MONSTER_SLUG } from "@/lib/monster-preview";
import { holderCartShipping, HOLDER_CART_PRODUCT_ID } from "@/lib/holder-cart";

import Link from "next/link";
import CartRewards from "@/components/cart/CartRewards";
import { CartFlashBanner, flashProductSavings, useCartFlashOffer, useShippingPromo } from "@/components/cart/CartFlashOffer";
import { flashPrice } from "@/lib/cart-flash-offer";
import { rewardDiscount } from "@/lib/rewards";
import CartNameGift from "@/components/cart/CartNameGift";
import TermsAcceptance from "@/components/legal/TermsAcceptance";
import { LEGAL_VERSION } from "@/lib/legal";
import { useMemo, useRef, useState, type Ref } from "react";
import { useCart } from "@/components/cart/CartContext";
import { publicColorName } from "@/lib/colors";
import { formatPrice } from "@/lib/format";
import { billableWeight, hasMissingBillableWeight } from "@/lib/free-shipping";
import { calculateShippingCents, parseShippingRates } from "@/lib/shipping";
import { parsePickupPoints } from "@/lib/pickup";
import type { CheckoutCustomer, FulfillmentMethod } from "@/lib/types";
import { cartDiscountQuantity, cartUnitPriceCents, quantityDiscountPercent } from "@/lib/quantity-discounts";

const inputClass =
  "w-full rounded-2xl border border-sand bg-cream px-4 py-3 text-sm outline-none transition-colors placeholder:text-ink-faint focus:border-terra";

function Field({
  label,
  name,
  type = "text",
  required = true,
  autoComplete,
  value,
  onChange,
  inputRef,
}: {
  label: string;
  name: string;
  type?: string;
  required?: boolean;
  autoComplete?: string;
  value: string;
  onChange: (value: string) => void;
  inputRef?: Ref<HTMLInputElement>;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-bold text-ink-soft">{label}</span>
      <input
        ref={inputRef}
        className={inputClass}
        name={name}
        type={type}
        required={required}
        autoComplete={autoComplete}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

const CoffretLivePreview = dynamic(() => import("@/components/coffrets/CoffretLivePreview"));

export default function CheckoutForm({
  initialCustomer,
  nameGiftEnabled,
  nameGiftContent,
  freeShippingThresholdCents,
  shippingFlatCents,
  shippingRatesJson,
  metropolitanShippingRatesJson,
  pickupPointsJson,
}: {
  initialCustomer?: CheckoutCustomer;
  nameGiftEnabled: boolean;
  nameGiftContent: { title: string; description: string; image: string; cta: string };
  freeShippingThresholdCents: number;
  shippingFlatCents: number;
  shippingRatesJson: string;
  metropolitanShippingRatesJson: string;
  pickupPointsJson: string;
}) {
  const { items, subtotalCents, rewardCode, selectReward, manualPromoCode, setManualPromoCode: setPromoCode, setQuantity, removeItem } = useCart();
  const gtaGiftEligible = items.some(qualifiesForGtaGift);
  const postalCodeInput = useRef<HTMLInputElement>(null);
  const countryNotice = useRef<HTMLDialogElement>(null);
  const [loading, setLoading] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [error, setError] = useState("");
  const [simulationTotal, setSimulationTotal] = useState<number | null>(null);
  const holderItems = items.filter(item => item.productId === HOLDER_CART_PRODUCT_ID);
  const demoCart = holderItems.some(item => item.holderDemo);
  const [orderNote, setOrderNote] = useState("");
  const [giftName, setGiftName] = useState("");
  const pickupPoints = useMemo(() => parsePickupPoints(pickupPointsJson), [pickupPointsJson]);
  const [fulfillmentMethod, setFulfillmentMethod] = useState<FulfillmentMethod>("delivery");
  const [pickupPointId, setPickupPointId] = useState(pickupPoints[0]?.id ?? "");
  const [customer, setCustomer] = useState(initialCustomer ?? {
    email: "",
    firstName: "",
    lastName: "",
    phone: "",
    addressLine1: "",
    addressLine2: "",
    postalCode: "",
    city: "",
    country: "RE",
  });

  const billableWeightGrams = billableWeight(items);
  const missingBillableWeight = hasMissingBillableWeight(items);
  const shippingRates = useMemo(() => parseShippingRates(shippingRatesJson), [shippingRatesJson]);
  const shippingEstimate = calculateShippingCents(billableWeightGrams || 1, shippingRates);
  const freeShipping =
    freeShippingThresholdCents > 0 && subtotalCents >= freeShippingThresholdCents;
  const selectedPickupPoint =
    pickupPoints.find((point) => point.id === pickupPointId) ?? pickupPoints[0] ?? null;
  const isPickup = fulfillmentMethod === "pickup" && selectedPickupPoint;
  let metropolitan = null;
  let shippingError = "";
  try {
    if (!isPickup && shippingZone(customer.country, customer.postalCode) === "FR_METROPOLITAN") metropolitan = metropolitanQuote(billableWeightGrams, items.reduce((sum,item)=>sum+(item.weightGrams || 0)*item.quantity,0), missingBillableWeight, freeShipping, parseMetropolitanShipping(metropolitanShippingRatesJson));
  } catch (cause) { shippingError = cause instanceof Error ? cause.message : "Impossible de calculer la livraison."; }
  const standardShippingCents = metropolitan ? metropolitan.priceCents :
    isPickup || freeShipping
      ? 0
      : missingBillableWeight
        ? Math.max(shippingFlatCents, shippingEstimate.priceCents)
        : billableWeightGrams === 0
          ? 0
          : shippingEstimate.priceCents;
  const shippingCents = holderCartShipping(standardShippingCents, holderItems.map(item => item.holderShippingCents ?? 0), holderItems.length < items.length, Boolean(isPickup));
  const flashEligible = items.length > 0 && !holderItems.length;
  const shippingPromo = useShippingPromo(manualPromoCode, shippingCents, !shippingError && !isPickup, subtotalCents);
  const { claim, secondsLeft, dismiss: dismissFlash } = useCartFlashOffer(flashEligible && !shippingError && shippingCents > 0, flashEligible && subtotalCents > 0);
  const shippingSavings = !shippingPromo.selected && claim?.target === "shipping" && secondsLeft ? shippingCents - flashPrice(shippingCents, claim.percent) : 0;
  const productSavings = !shippingPromo.selected && claim?.target === "products" && secondsLeft ? flashProductSavings(items, claim.percent) : 0;
  const flashSavings = shippingSavings + productSavings;
  const promoSubtotalCents = subtotalCents - productSavings;
  const promoCode = manualPromoCode || (rewardDiscount(rewardCode, promoSubtotalCents) ? rewardCode : "");
  const blackFridayGiftEligible = isBlackFridayCode(promoCode) && items.some((item) => item.slug === MONSTER_SLUG);
  const giftEligible = nameGiftEnabled || gtaGiftEligible || blackFridayGiftEligible;
  const rewardDiscountCents = rewardDiscount(promoCode, promoSubtotalCents);
  const totalCents = promoSubtotalCents + shippingCents - shippingSavings - rewardDiscountCents - shippingPromo.savings;

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (shippingError) { setError(shippingError); return; }
    if (!demoCart) trackJourney("begin_checkout", items);
    setLoading(true);
    setError("");
    setSimulationTotal(null);
    let diagnostic: CheckoutDiagnostic = { errorCode: "NETWORK_ERROR" };
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer,
          journeySessionId: journeySessionId(),
          termsAccepted, termsVersion: LEGAL_VERSION,
          promoCode,
          ...(claim && flashSavings > 0 ? { flashOfferId: claim.id } : {}),
          note: orderNote,
          giftName: giftEligible ? giftName : "",
          fulfillmentMethod,
          pickupPointId: isPickup ? selectedPickupPoint.id : "",
          items: items.map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
            color: item.color,
            customName: item.customName,
            variantId: item.variantId,
            keychainChoice: item.keychainChoice,
            clickerConfiguration: item.clickerConfiguration,
            coffretConfiguration: item.coffretConfiguration,
            keychainConfiguration: item.keychainConfiguration,
          })),
        }),
      });
      diagnostic = checkoutDiagnostic({ errorCode: "INVALID_RESPONSE", errorStatus: res.status, errorRef: res.headers.get("X-Checkout-Reference") });
      const text = await res.text();
      const data = text ? JSON.parse(text) : {};
      if (!res.ok) {
        if (data.code === "FLASH_OFFER_EXPIRED") dismissFlash();
        diagnostic = checkoutDiagnostic({ ...diagnostic, errorCode: data.code });
        throw new Error(data.error || "Impossible de préparer le paiement.");
      }
      if (data.simulation === true && Number.isSafeInteger(data.totalCents)) {
        setSimulationTotal(data.totalCents);
        setLoading(false);
        return;
      }
      if (typeof data.url !== "string" || !data.url) {
        diagnostic = { ...diagnostic, errorCode: "MISSING_PAYMENT_URL" };
        throw new Error("Le service de paiement n'a pas renvoyé de lien.");
      }
      window.location.href = data.url;
    } catch (e) {
      if (!demoCart) trackJourney("checkout_error", items, undefined, undefined, diagnostic);
      setError(e instanceof Error ? e.message : "Une erreur est survenue.");
      setLoading(false);
    }
  }

  if (items.length === 0) {
    return (
      <div className="mt-10 bg-cream px-6 py-16 text-center shadow-soft sm:px-10">
        <p className="font-display text-2xl font-semibold">Votre panier est vide</p>
        <p className="mt-3 text-sm text-ink-soft">
          Ajoutez un objet à votre panier avant de passer commande.
        </p>
        <Link
          href="/boutique"
          className="mt-7 inline-flex rounded-full bg-terra px-7 py-3 text-sm font-bold text-cream transition-colors hover:bg-terra-deep"
        >
          Retour à la boutique
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_400px]">
      {claim && !shippingPromo.selected && <div className="lg:col-span-2"><CartFlashBanner claim={claim} secondsLeft={secondsLeft} savings={flashSavings} /></div>}
      {giftEligible && <CartNameGift value={giftName} onChange={setGiftName} {...(gtaGiftEligible ? {
        title: "Ton porte-clés GTA 6 + ton prénom offerts !",
        description: "Le porte-clés GTA VI rose et bleu est ajouté gratuitement. Choisis aussi le prénom de ton second porte-clés offert, en police GTA. Une paire par commande.",
        image: GTA_GIFT_IMAGE, cta: "Je choisis mon prénom offert",
      } : blackFridayGiftEligible ? {
        ...nameGiftContent, title: "Ton porte-clés prénom offert",
        description: "Avec BLACK20 et un porte-boisson Griffe dans le panier, choisis le prénom de ton porte-clés offert.",
      } : nameGiftContent)} gta={gtaGiftEligible} />}
      {gtaGiftEligible && <section aria-label="Cadeaux GTA inclus" className="rounded-2xl border-2 border-terra bg-cream p-5 lg:col-span-2"><h2 className="font-bold">Tes cadeaux GTA — 0 €</h2><p className="mt-2 text-sm">1 × {GTA_GIFT_NAME} offert</p><p className="mt-2 text-sm">{giftName ? `1 × Porte-clés « ${giftName} » en police GTA offert` : "Ajoute ton prénom avec le bouton cadeau pour recevoir aussi ton porte-clés prénom en police GTA."}</p></section>}
      <section className="space-y-6 bg-cream p-5 shadow-soft sm:p-8">
        <div>
          <h2 className="font-display text-2xl font-semibold">Coordonnées</h2>
          <p className="mt-2 text-sm text-ink-soft">
            Ces informations seront utilisées pour préparer la commande et créer votre
            espace client après paiement.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label
            className={`cursor-pointer rounded-2xl border p-4 transition-colors ${
              fulfillmentMethod === "delivery"
                ? "border-terra bg-linen"
                : "border-sand bg-cream hover:border-terra/60"
            }`}
          >
            <input
              type="radio"
              name="fulfillment"
              value="delivery"
              checked={fulfillmentMethod === "delivery"}
              onChange={() => setFulfillmentMethod("delivery")}
              className="sr-only"
            />
            <span className="block text-sm font-bold">Envoi à domicile</span>
            <span className="mt-1 block text-xs leading-5 text-ink-soft">
              Frais calculés selon le poids du panier.
            </span>
          </label>
          <label
            className={`cursor-pointer rounded-2xl border p-4 transition-colors ${
              fulfillmentMethod === "pickup"
                ? "border-terra bg-linen"
                : "border-sand bg-cream hover:border-terra/60"
            } ${pickupPoints.length === 0 ? "cursor-not-allowed opacity-50" : ""}`}
          >
            <input
              type="radio"
              name="fulfillment"
              value="pickup"
              checked={fulfillmentMethod === "pickup"}
              onChange={() => {
                if (pickupPoints.length > 0) setFulfillmentMethod("pickup");
              }}
              disabled={pickupPoints.length === 0}
              className="sr-only"
            />
            <span className="block text-sm font-bold">Retrait</span>
            <span className="mt-1 block text-xs leading-5 text-ink-soft">
              Principalement le week-end, selon les créneaux proposés.
            </span>
          </label>
        </div>

        {fulfillmentMethod === "pickup" && pickupPoints.length > 0 && (
          <label className="block">
            <span className="mb-1.5 block text-xs font-bold text-ink-soft">
              Point de retrait
            </span>
            <select
              className={inputClass}
              value={pickupPointId}
              onChange={(event) => setPickupPointId(event.target.value)}
            >
              {pickupPoints.map((point) => (
                <option key={point.id} value={point.id}>
                  {point.name}
                </option>
              ))}
            </select>
            {selectedPickupPoint && (
              <span className="mt-2 block rounded-2xl bg-linen px-4 py-3 text-xs leading-5 text-ink-soft">
                <strong className="text-ink">{selectedPickupPoint.address}</strong>
                <br />
                {selectedPickupPoint.schedule}
                {selectedPickupPoint.note ? (
                  <>
                    <br />
                    {selectedPickupPoint.note}
                  </>
                ) : null}
              </span>
            )}
          </label>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Prénom"
            name="firstName"
            autoComplete="given-name"
            value={customer.firstName}
            onChange={(value) => setCustomer((c) => ({ ...c, firstName: value }))}
          />
          <Field
            label="Nom"
            name="lastName"
            autoComplete="family-name"
            value={customer.lastName}
            onChange={(value) => setCustomer((c) => ({ ...c, lastName: value }))}
          />
          <Field
            label="E-mail"
            name="email"
            type="email"
            autoComplete="email"
            value={customer.email}
            onChange={(value) => setCustomer((c) => ({ ...c, email: value }))}
          />
          <Field
            label="Téléphone"
            name="phone"
            type="tel"
            autoComplete="tel"
            value={customer.phone}
            onChange={(value) => setCustomer((c) => ({ ...c, phone: value }))}
          />
        </div>

        <div className="grid gap-4">
          <Field
            label="Adresse"
            name="addressLine1"
            autoComplete="address-line1"
            required={fulfillmentMethod === "delivery"}
            value={customer.addressLine1}
            onChange={(value) => setCustomer((c) => ({ ...c, addressLine1: value }))}
          />
          <Field
            label="Complément d'adresse"
            name="addressLine2"
            required={false}
            autoComplete="address-line2"
            value={customer.addressLine2}
            onChange={(value) => setCustomer((c) => ({ ...c, addressLine2: value }))}
          />
          <div className="grid gap-4 sm:grid-cols-[160px_1fr_120px]">
            <Field
              label="Code postal"
              name="postalCode"
              inputRef={postalCodeInput}
              autoComplete="postal-code"
              required={fulfillmentMethod === "delivery"}
              value={customer.postalCode}
              onChange={(value) => setCustomer((c) => ({ ...c, postalCode: value }))}
            />
            <Field
              label="Ville"
              name="city"
              autoComplete="address-level2"
              required={fulfillmentMethod === "delivery"}
              value={customer.city}
              onChange={(value) => setCustomer((c) => ({ ...c, city: value }))}
            />
            <label className="block">
              <span className="mb-1.5 block text-xs font-bold text-ink-soft">Pays</span>
              <select
                className={inputClass}
                value={customer.country}
                onChange={(event) => {
                  const country = event.target.value;
                  if (country === customer.country) return;
                  setCustomer((c) => ({ ...c, country }));
                  countryNotice.current?.showModal();
                }}
              >
                <option value="RE">Réunion</option>
                <option value="FR">France métropolitaine</option>
              </select>
            </label>
          </div>
        </div>

        <label className="block">
          <span className="mb-1.5 block text-xs font-bold text-ink-soft">
            Note pour votre commande
          </span>
          <textarea
            className={`${inputClass} min-h-28 resize-y`}
            value={orderNote}
            onChange={(event) => setOrderNote(event.target.value)}
            maxLength={500}
            placeholder="Informations complémentaires, demande particulière… (facultatif)"
          />
          <span className="mt-1 block text-right text-[11px] text-ink-faint">
            {orderNote.length}/500
          </span>
        </label>

        <CartRewards onSelect={() => setPromoCode("")} offerSavings={productSavings} />
        <label className="block">
          <span className="mb-1.5 block text-xs font-bold text-ink-soft">
            Code promo
          </span>
          <input
            className={inputClass}
            value={promoCode}
            onChange={(event) => { setPromoCode(event.target.value); selectReward(""); }}
            placeholder="Facultatif"
          />
          <span className="mt-2 block text-xs text-ink-faint">
            {shippingPromo.selected ? shippingPromo.expired ? "Ce code a expiré." : shippingPromo.savings ? "Réduction appliquée aux frais de livraison." : !shippingPromo.minimumMet ? "Le minimum d’achat pour ce code n’est pas atteint." : "Ce code nécessite une livraison payante éligible." : "Les codes actifs configurés dans le tableau de bord sont appliqués au paiement."}
          </span>
        </label>
      </section>

      <aside className="h-max bg-cream p-5 shadow-soft sm:p-6">
        <h2 className="font-display text-2xl font-semibold">Récapitulatif</h2>
        <ul className="mt-5 divide-y divide-sand/60">
          {items.map((item) => {
            const unitPriceCents = cartUnitPriceCents(item, cartDiscountQuantity(item, items));
            const discountPercent = quantityDiscountPercent(item.quantityDiscounts, cartDiscountQuantity(item, items));
            return (
            <li
              key={`${item.productId}-${item.variantId ?? ""}-${item.color}-${item.customName ?? ""}-${item.keychainChoice ?? ""}`}
              className="flex gap-3 py-4"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {item.coffretConfiguration?.modele && item.coffretConfiguration.police ? <CoffretLivePreview model={item.coffretConfiguration.modele} font={item.coffretConfiguration.police} color={item.coffretConfiguration.couleur} className="h-16 w-16 shrink-0 rounded-2xl object-cover"/> : <img
                src={item.image || "/products/sur-mesure.svg"}
                alt={item.name}
                className="h-16 w-16 shrink-0 rounded-2xl object-cover"
              />}
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold">{item.name}</p>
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
                      <p className="mt-1 text-[11px] font-bold leading-snug text-terra-deep">
                        Accessoires offerts : couvercle, décapsuleur griffes et porte-clés griffes
                      </p>
                    )}
                    {item.customName && (
                      <p className="text-xs text-terra-deep">Personnalisation : {item.customName}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => removeItem(item.productId, item.color, item.customName, item.variantId, item.keychainChoice, item.clickerConfiguration)}
                    className="text-sm text-ink-faint hover:text-terra"
                  >
                    Retirer
                  </button>
                </div>
                <div className="mt-3 flex items-center justify-between">
                  <div className="flex items-center rounded-full border border-sand">
                    <button
                      type="button"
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
                    >
                      -
                    </button>
                    <span className="min-w-6 text-center text-sm font-bold">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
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
                      disabled={item.productId === HOLDER_CART_PRODUCT_ID || item.quantity >= (item.preorder ? 20 : item.stock)}
                      className="px-3 py-1 text-ink-soft hover:text-ink disabled:opacity-30"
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

        <div className="mt-5 space-y-3 border-t border-sand/70 pt-5 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-ink-soft">Sous-total</span>
            <span className="font-semibold">{formatPrice(subtotalCents)}</span>
          </div>
          <div className="flex items-start justify-between gap-4">
            <span className="text-ink-soft">
              {isPickup
                ? `Retrait · ${selectedPickupPoint.name}`
                : metropolitan ? "Colissimo métropole · sans signature" : "Frais de livraison — La Réunion"}
            </span>
            <span className="font-semibold">
              {shippingError ? "À déterminer" : shippingCents === 0 ? "Offerte" : formatPrice(shippingCents)}
            </span>
          </div>
          {shippingPromo.savings > 0 && <div className="flex justify-between font-semibold"><span>{manualPromoCode.toUpperCase()} · frais de livraison</span><span>−{formatPrice(shippingPromo.savings)}</span></div>}
          {flashSavings > 0 && <div className="flex justify-between font-semibold"><span>Offre flash {shippingSavings ? "livraison" : "articles"}</span><span>−{formatPrice(flashSavings)}</span></div>}
          {rewardDiscountCents > 0 && <div className="flex justify-between font-semibold"><span>Récompense</span><span>−{formatPrice(rewardDiscountCents)}</span></div>}
          <div className="flex items-center justify-between border-t border-sand/70 pt-4">
            <span className="font-bold">Total estimé</span>
            <span className="font-display text-xl font-semibold">
              {shippingError ? "À déterminer" : formatPrice(totalCents)}
            </span>
          </div>
        </div>

        {shippingError && <p role="alert" className="mt-4 rounded-xl bg-blush/40 px-4 py-3 text-sm font-semibold text-terra-deep">{shippingError}</p>}
        {error && (
          <p className="mt-4 bg-blush/40 px-4 py-3 text-sm font-semibold text-terra-deep">
            {error}
          </p>
        )}

        {demoCart && <p className="mt-4 rounded-xl bg-sage/20 p-3 text-sm">Panier de démonstration. Retirez l’article de démonstration pour passer une vraie commande.</p>}
        {simulationTotal !== null && demoCart && <p role="status" className="mt-4 font-bold text-sage-deep">Simulation validée · {formatPrice(simulationTotal)} avant éventuelle remise. Aucun paiement ni commande enregistrés.</p>}
        {!demoCart && <div className="mt-5"><TermsAcceptance checked={termsAccepted} onChange={setTermsAccepted} personalized={Boolean(holderItems.length) || items.some(item => Boolean(item.customName || item.clickerConfiguration))} /></div>}
        <button
          type="submit"
          disabled={loading || (!demoCart && !termsAccepted) || Boolean(shippingError)}
          className="mt-5 w-full rounded-full bg-terra px-8 py-4 text-sm font-bold text-cream transition-colors hover:bg-terra-deep disabled:opacity-60"
        >
          {loading ? "Préparation de la commande..." : demoCart ? "Simuler le paiement" : "Continuer vers le paiement"}
        </button>
        <p className="mt-3 text-center text-[11px] text-ink-faint">
          {demoCart ? "La simulation vérifie le panier sans ouvrir Stripe." : "Le paiement sera confirmé sur la page sécurisée Stripe. La commande implique le paiement du total présenté."}
        </p>
      </aside>
      {nameGiftEnabled && <div aria-hidden="true" className="h-64 lg:col-span-2 sm:h-48" />}
      <dialog
        ref={countryNotice}
        aria-labelledby="country-postal-title"
        aria-describedby="country-postal-description"
        className="m-auto w-[calc(100%_-_2rem)] max-w-md rounded-2xl border-2 border-ink bg-cream p-6 text-ink shadow-lifted backdrop:bg-ink/40 sm:p-7"
        onClose={() => {
          postalCodeInput.current?.focus();
          postalCodeInput.current?.select();
          postalCodeInput.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            countryNotice.current?.close();
          }
        }}
      >
        <h2 id="country-postal-title" className="font-display text-2xl font-semibold">Vérifiez votre code postal</h2>
        <p id="country-postal-description" className="mt-4 text-sm leading-6 text-ink-soft">
          Vous avez changé de pays. Pensez à renseigner le code postal de votre ville de livraison pour calculer les bons frais d’envoi.
        </p>
        <p className="mt-3 text-sm font-semibold">{customer.country === "FR" ? "Exemple : 75001 pour Paris." : "Exemple : 97430 pour Le Tampon."}</p>
        <button type="button" autoFocus onClick={() => countryNotice.current?.close()} className="mt-6 w-full rounded-full bg-terra px-5 py-3 text-sm font-bold text-cream hover:bg-terra-deep">
          Renseigner mon code postal
        </button>
      </dialog>
    </form>
  );
}
