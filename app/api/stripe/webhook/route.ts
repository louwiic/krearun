import { GTA_GIFT_OFFER, gtaGiftOrderItems } from "@/lib/gta-gift";
import { parseKeychainConfiguration, KEYCHAIN_ID, keychainLabel, type KeychainConfiguration } from "@/lib/name-keychain";
import { fulfillOrderKeychains } from "@/lib/name-keychain-fulfillment";
import { readShippingQuote } from "@/lib/metropolitan-shipping";
import { readCheckoutItems } from "@/lib/checkout-item-metadata";
import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { getStripe } from "@/lib/stripe";
import {
  createOrder,
  createCustomerActivationToken,
  decrementStock,
  ensureCustomerAccount,
  getOrderByStripeSession,
  getProductById,
} from "@/lib/store";
import {
  sendAdminNewOrder,
  sendCustomerActivation,
  sendOrderConfirmation,
} from "@/lib/email";
import type { CheckoutCustomer, OrderItem } from "@/lib/types";
import { CUSTOM_LETTER_PRICE_CENTS, parseLetterConfiguration } from "@/lib/custom-letter-settings";
import { CLICKER_PRODUCT, CLICKER_PRODUCT_ID } from "@/lib/clicker";
import type { ClickerConfiguration } from "@/lib/types";
import { fulfillHolderPayment } from "@/lib/custom-holder-fulfillment";
import { sharedCartOrderItems, type SharedCartLine } from "@/lib/shared-cart";
import { publicProductName } from "@/lib/public-copy";

function metadataCustomer(session: Stripe.Checkout.Session): CheckoutCustomer | null {
  const metadata = session.metadata ?? {};
  const email = metadata.customerEmail || session.customer_details?.email || "";
  const firstName = metadata.customerFirstName || "";
  const lastName = metadata.customerLastName || "";
  const isPickup = metadata.fulfillmentMethod === "pickup";
  const addressLine1 = metadata.addressLine1 || "";
  const city = metadata.city || "";
  const postalCode = metadata.postalCode || "";
  if (!email || !firstName || !lastName) {
    return null;
  }
  if (!isPickup && (!addressLine1 || !city || !postalCode)) {
    return null;
  }
  return {
    email,
    firstName,
    lastName,
    phone: metadata.customerPhone || session.customer_details?.phone || "",
    addressLine1: isPickup ? metadata.pickupPointAddress || addressLine1 : addressLine1,
    addressLine2: metadata.addressLine2 || "",
    city: isPickup ? metadata.pickupPointName || city : city,
    postalCode: isPickup ? "" : postalCode,
    country: metadata.country || "RE",
  };
}

export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) {
    return NextResponse.json(
      { error: "STRIPE_WEBHOOK_SECRET manquante" },
      { status: 503 }
    );
  }

  const stripe = getStripe();
  const signature = req.headers.get("stripe-signature");
  const payload = await req.text();

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(payload, signature ?? "", secret);
  } catch {
    return NextResponse.json({ error: "Signature invalide" }, { status: 400 });
  }

  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
    const session = event.data.object as Stripe.Checkout.Session;

    if (session.metadata?.customHolderRequest) {
      try { await fulfillHolderPayment(session); }
      catch { console.error("[Holder] Payment fulfillment failed"); return NextResponse.json({error:"Confirmation à réessayer."},{status:500}); }
      return NextResponse.json({received:true});
    }

    if (session.payment_status !== "paid" && session.payment_status !== "no_payment_required") return NextResponse.json({ received: true });

    // Idempotence : ne pas recréer la commande si le webhook rejoue
    const existingOrder = await getOrderByStripeSession(session.id);
    if (existingOrder) {
      try {
        if (session.metadata?.holderCart === "1") await (await import("@/lib/holder-cart-fulfillment")).linkHolderCartOrder(existingOrder);
        if (existingOrder.items.some(item=>item.productId==="voiture-miniature")) (await import("@/lib/miniature-requests")).linkPaidMiniatures(existingOrder);
        await fulfillOrderKeychains(existingOrder);
      }
      catch { return NextResponse.json({ error: "Fichier porte-clés à régénérer." }, { status: 500 }); }
      return NextResponse.json({ received: true });
    }

    const raw = readCheckoutItems(session.metadata);
    const sharedCart = session.metadata?.sharedCart === "1";
    const sharedLines: SharedCartLine[] = sharedCart && raw ? JSON.parse(raw) : [];
    const parsed: { p: string; q: number; c: string; u?: number; n?: string; v?: string; k?: string; d?: string; h?: KeychainConfiguration; b?: import("@/lib/coffrets").CoffretConfiguration }[] = raw
      && !sharedCart ? JSON.parse(raw)
      : [];

    const items: OrderItem[] = sharedCartOrderItems(sharedLines);
    const mixedHolders = session.metadata?.holderCart === "1";
    if (session.metadata?.customLetter) {
      const configuration = parseLetterConfiguration(JSON.parse(session.metadata.customLetter));
      if (!configuration) return NextResponse.json({ error: "Configuration de lettre invalide." }, { status: 400 });
      if (session.payment_status !== "paid") return NextResponse.json({ received: true });
      items.push({ productId: "custom-letter", name: `Lettre ${configuration.initial} personnalisée`,
        priceCents: CUSTOM_LETTER_PRICE_CENTS, quantity: 1, customName: configuration.name,
        color: `Lettre ${configuration.baseColor} · prénom ${configuration.nameColor}`, image: "", letterConfiguration: configuration,
      });
    }
    for (const it of parsed) {
      if (mixedHolders && it.p === "custom-holder") {
        try {
          items.push(await (await import("@/lib/holder-cart-fulfillment")).paidHolderCartItem(session, it));
        } catch {
          return NextResponse.json({ error: "Lien de personnalisation à vérifier." }, { status: 500 });
        }
        continue;
      }
      if (it.p === "voiture-miniature" && it.v && it.u !== undefined) {
        const { miniatureCartItem } = await import("@/lib/miniature-product");
        items.push({...miniatureCartItem(it.v,it.n || "Voiture personnalisée"),priceCents:it.u,quantity:it.q});
        continue;
      }
      if (it.p === "cadre-chien") {
        const { getDogFrame } = await import("@/lib/store");
        const { dogFrameItem } = await import("@/lib/dog-frame");
        const design = await getDogFrame(it.v ?? "");
        if (!design) return NextResponse.json({error:"Cadre introuvable."},{status:500});
        const item = dogFrameItem(design.id,design.configuration);
        items.push({...item,priceCents:it.u!,quantity:it.q,customName:[item.customName,design.configuration.note].filter(Boolean).join(" · ")});
        continue;
      }
      if (it.p === "coffrets-bijoux" && it.b) {
        const { coffretLabel, coffretImage } = await import("@/lib/coffrets");
        // The server-validated configuration in signed Stripe metadata is the workshop snapshot.
        items.push({productId:it.p,name:coffretLabel(it.b),priceCents:it.u!,quantity:it.q,color:it.b.couleur || "",variantId:it.v,image:coffretImage(it.b),coffretConfiguration:it.b});
        continue;
      }
      const product = it.p === CLICKER_PRODUCT_ID ? CLICKER_PRODUCT : await getProductById(it.p);
      const variant = product?.variants.find((candidate) => candidate.id === it.v);
      let clickerConfiguration: ClickerConfiguration | undefined;
      if (it.d) {
        try { clickerConfiguration = JSON.parse(it.d) as ClickerConfiguration; } catch { clickerConfiguration = undefined; }
      }
      const keychainConfiguration = it.p === KEYCHAIN_ID ? parseKeychainConfiguration(it.h) : undefined;
      items.push({
        productId: it.p,
        name: product ? publicProductName(product.slug, product.name) : "Article",
        priceCents: Math.max(
          0,
          Number(it.u) ||
            (variant?.priceCents || product?.priceCents || 0) +
              (it.n ? product?.namePersonalizationPriceCents ?? 0 : 0)
        ),
        quantity: it.q,
        color: it.c,
        customName: it.n,
        variantId: variant?.id,
        variantName: variant?.name,
        keychainChoice: it.k,
        clickerConfiguration,
        ...(keychainConfiguration ? { keychainConfiguration, customName: keychainLabel(keychainConfiguration) } : {}),
        image: variant?.image || product?.images[0] || "",
      });
    }

    // Gift eligibility was derived from current paid catalog products at checkout,
    // and persisted in the signed Stripe session. Gifts never decrement paid stock.
    if (session.metadata?.giftOffer === GTA_GIFT_OFFER) {
      items.push(...gtaGiftOrderItems(session.metadata?.giftName ?? ""));
    }
    const customer = metadataCustomer(session);
    const details = session.collected_information?.shipping_details ??
      // fallback selon versions d'API
      (session as unknown as { shipping_details?: { name?: string; address?: Stripe.Address } })
        .shipping_details;
    const address = details?.address;
    const name = customer
      ? `${customer.firstName} ${customer.lastName}`.trim()
      : details?.name ?? session.customer_details?.name ?? "";
    const isPickup = session.metadata?.fulfillmentMethod === "pickup";
    const pickupNote = isPickup
      ? [
          "Retrait choisi par le client",
          session.metadata?.pickupPointName ? `Point : ${session.metadata.pickupPointName}` : "",
          session.metadata?.pickupPointAddress
            ? `Adresse : ${session.metadata.pickupPointAddress}`
            : "",
          session.metadata?.pickupPointSchedule
            ? `Créneau : ${session.metadata.pickupPointSchedule}`
            : "",
        ]
          .filter(Boolean)
          .join("\n")
      : "";
    const customerNote = session.metadata?.orderNote?.trim() ?? "";
    const orderNote = [
      customerNote ? `Note du client : ${customerNote}` : "",
      pickupNote,
      session.metadata?.giftOffer === GTA_GIFT_OFFER ? `CADEAUX GTA OFFERTS — porte-clés GTA VI rose et bleu${session.metadata?.giftName ? ` + prénom : ${session.metadata.giftName} · POLICE GTA` : " (prénom non renseigné)"}` : "",
      session.metadata?.giftOffer === "name_keychain_v1" && session.metadata?.giftName
        ? `CADEAU OFFERT — 1 porte-clés prénom : ${session.metadata.giftName}` : "",
    ]
      .filter(Boolean)
      .join("\n\n");

    try {
      const { stopCartReminderAfterPurchase } = await import("@/lib/cart-reminder-service");
      await stopCartReminderAfterPurchase(customer?.email ?? session.customer_details?.email ?? session.customer_email ?? "");
    } catch { console.error("[Cart reminder] Purchase cancellation unavailable"); }

    const shippingLineCents = Number(session.metadata?.shippingLineCents || 0);
    const order = await createOrder({
      email: customer?.email ?? session.customer_details?.email ?? "",
      name,
      phone: customer?.phone ?? session.customer_details?.phone ?? "",
      addressLine1: customer?.addressLine1 ?? address?.line1 ?? "",
      addressLine2: customer?.addressLine2 ?? address?.line2 ?? "",
      city: customer?.city ?? address?.city ?? "",
      postalCode: customer?.postalCode ?? address?.postal_code ?? "",
      country: customer?.country ?? address?.country ?? "RE",
      subtotalCents: (session.amount_subtotal ?? 0) - shippingLineCents,
      shippingCents: shippingLineCents ? Math.max(0, shippingLineCents - (session.total_details?.amount_discount ?? 0)) : session.shipping_cost?.amount_total ?? 0,
      shippingQuote: readShippingQuote(session.metadata),
      totalCents: session.amount_total ?? 0,
      status: "paid",
      stripeSessionId: session.id,
      trackingNumber: "",
      internalNote: sharedCart
        ? `Panier partagé. CGV ${session.metadata?.termsVersion ?? ""} présentées avant le paiement Stripe.`
        : session.metadata?.termsVersion ? `CGV ${session.metadata.termsVersion} acceptées le ${session.metadata.termsAcceptedAt || "date non transmise"}.` : "",
      ...(mixedHolders ? { sourceId: `holder-cart:${session.id}` } : {}),
      note: orderNote,
      items,
    });

    await decrementStock(
      (sharedCart ? sharedLines.filter(line => line.p !== "shared-custom") : parsed.filter(it => it.p !== "voiture-miniature" && it.p !== "cadre-chien" && it.p !== "coffrets-bijoux" && it.p !== "custom-holder"))
        .map((it) => ({ productId: it.p, quantity: it.q, variantId: it.v }))
    );
    if (order.items.some(item=>item.productId==="voiture-miniature")) (await import("@/lib/miniature-requests")).linkPaidMiniatures(order);
    if (mixedHolders) await (await import("@/lib/holder-cart-fulfillment")).linkHolderCartOrder(order);

    // E-mails non bloquants : un échec d'envoi ne doit pas faire
    // rejouer le webhook (la commande est déjà enregistrée)
    try {
      await sendOrderConfirmation(order);
      if (customer) {
        try {
          const account = await ensureCustomerAccount(customer);
          if (account.created) {
            const token = await createCustomerActivationToken(account.email);
            await sendCustomerActivation(account.email, name, token);
          }
        } catch (e) {
          console.error("Compte client :", e);
        }
      }
      await sendAdminNewOrder(order);
    } catch (e) {
      console.error("E-mails de commande :", e);
    }

    try { await fulfillOrderKeychains(order); }
    catch { return NextResponse.json({ error: "Fichier porte-clés à régénérer." }, { status: 500 }); }
  }

  return NextResponse.json({ received: true });
}
