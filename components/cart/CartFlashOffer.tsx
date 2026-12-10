"use client";

import { useEffect, useState } from "react";
import { isShippingPromo, SHIPPING_PROMO_END, shippingPromoSavings, flashPrice, type CartFlashClaim } from "@/lib/cart-flash-offer";
import { formatPrice } from "@/lib/format";
import { cartDiscountQuantity, cartUnitPriceCents } from "@/lib/quantity-discounts";
import type { CartItem } from "@/lib/types";

let claimRequest: Promise<CartFlashClaim | null> | undefined;

function requestClaim(shipping: boolean, products: boolean) {
  // Serialize requests from the drawer and checkout so both use the same cookie.
  const request = (claimRequest ?? Promise.resolve(null)).then(async () => {
    const response = await fetch("/api/cart-flash", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shipping, products }),
    });
    return response.ok ? response.json() as Promise<CartFlashClaim | null> : null;
  }).catch(() => null);
  claimRequest = request;
  void request.then(() => { if (claimRequest === request) claimRequest = undefined; });
  return request;
}

export function useCartFlashOffer(shipping: boolean, products: boolean) {
  const [claim, setClaim] = useState<CartFlashClaim | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    if (!shipping && !products) return;
    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | undefined;
    void requestClaim(shipping, products).then(result => {
      if (cancelled) return;
      setClaim(result);
      if (!result) return;
      const expires = performance.now() + Math.max(0, result.deadline - result.serverTime);
      function tick() {
        const seconds = Math.max(0, Math.ceil((expires - performance.now()) / 1000));
        setSecondsLeft(seconds);
        if (!seconds) clearInterval(timer);
      }
      timer = setInterval(tick, 250);
      tick();
    });
    return () => { cancelled = true; clearInterval(timer); };
  }, [shipping, products]);

  return {
    claim: claim && (claim.target === "shipping" ? shipping : products) ? claim : null,
    secondsLeft,
    dismiss: () => setClaim(null),
  };
}

export function flashProductSavings(items: CartItem[], percent: number) {
  return items.reduce((total, item) => {
    const unitPrice = cartUnitPriceCents(item, cartDiscountQuantity(item, items));
    return total + (unitPrice - flashPrice(unitPrice, percent)) * item.quantity;
  }, 0);
}

export function CartFlashBanner({ claim, secondsLeft, savings }: {
  claim: CartFlashClaim | null;
  secondsLeft: number;
  savings: number;
}) {
  if (!claim || (secondsLeft > 0 && savings <= 0)) return null;
  if (!secondsLeft) return <p role="status" className="rounded-xl border border-sand px-4 py-2 text-sm text-ink-soft">L’offre flash a expiré.</p>;
  const remaining = `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, "0")}`;
  return (
    <section aria-label="Offre flash du panier" className="flex items-start justify-between gap-3 rounded-2xl border border-[#f1c099] bg-[#fff0df] p-4 text-ink">
      <div>
        <p className="font-display text-lg font-bold">−{claim.percent} % {claim.target === "shipping" ? "sur la livraison" : "sur les articles"}</p>
        <p className="mt-1 text-xs leading-relaxed">Faites vite&nbsp;! Lancez le paiement avant la fin pour économiser {formatPrice(savings)}.</p>
      </div>
      <span role="timer" aria-label="Temps restant" className="shrink-0 rounded-lg bg-ink px-2.5 py-1.5 text-sm font-bold tabular-nums text-cream">{remaining}</span>
    </section>
  );
}

export function useShippingPromo(code: string, shippingCents: number, eligible: boolean, subtotalCents: number) {
  const normalized = code.trim().toUpperCase();
  const [rule, setRule] = useState<{ code: string; percent: number | null; amount: number | null; minimum: number; expiresAt: number | null } | null>(null);
  useEffect(() => {
    if (isShippingPromo(normalized) || !/^[A-Z0-9-]{3,50}$/.test(normalized)) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch("/api/promo-livraison?code=" + encodeURIComponent(normalized), { signal: controller.signal, cache: "no-store" });
        if (response.ok && !controller.signal.aborted) setRule(await response.json());
      } catch { /* Le paiement vérifie aussi le code auprès de Stripe. */ }
    }, 350);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [normalized]);
  const [expiresAtReached, setExpiresAtReached] = useState(() => Date.now() >= SHIPPING_PROMO_END);
  useEffect(() => {
    if (expiresAtReached) return;
    const timeout = setTimeout(() => setExpiresAtReached(true), Math.max(0, SHIPPING_PROMO_END - Date.now()));
    return () => clearTimeout(timeout);
  }, [expiresAtReached]);
  const selected = isShippingPromo(code);
  const savings = selected && !expiresAtReached ? shippingPromoSavings(shippingCents, eligible) : 0;
  if (rule && rule.code === normalized) {
    const expired = !!rule.expiresAt && rule.expiresAt * 1000 <= Date.now();
    const minimumMet = subtotalCents >= rule.minimum;
    const savings = eligible && minimumMet && !expired ? Math.min(shippingCents, rule.amount ?? Math.round(shippingCents * (rule.percent ?? 0) / 100)) : 0;
    return { selected: true, savings, expired, minimumMet };
  }
  return { selected, savings, expired: expiresAtReached, minimumMet: true };
}
