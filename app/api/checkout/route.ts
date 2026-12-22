import { withPublicProductName } from "@/lib/public-copy";
import { GTA_GIFT_OFFER, GTA_GIFT_NAME, qualifiesForGtaGift } from "@/lib/gta-gift";
import { findReward, rewardDiscount } from "@/lib/rewards";
import { checkoutRewardCoupon } from "@/lib/reward-checkout";
import {birthLetterDetailColors} from "@/lib/birth-letter";
import { MONSTER_MULTICOLOR_CENTS, parseMonsterColors, monsterColorNames, isMonsterPremium } from "@/lib/monster-multicolor";
import { KEYCHAIN_ID, keychainLabel, validateKeychainColors, type KeychainConfiguration } from "@/lib/name-keychain";
import { validateKeychainGeometry } from "@/lib/name-keychain-server";
import { variantQuantityDiscounts } from "@/lib/noel-kits";
import { UUID, type CheckoutErrorCode } from "@/lib/purchase-journey";
import { recordPurchaseEvent } from "@/lib/store";
import { isAdmin } from "@/lib/auth";
import { colorKey, inventoryColorAvailable, availableInventoryPalette, usesInventoryPalette, type ColorAvailability } from "@/lib/color-availability";
import { NOS_SLUG, NOS_TEXT_MAX, nosLogoId } from "@/lib/nos";
import { parseMetropolitanShipping, shippingZone, metropolitanQuote, shippingQuoteMetadata } from "@/lib/metropolitan-shipping";
import { MONSTER_GIFT, monsterGiftLabel } from "@/lib/monster-gift";
import { isBlackFridayCode } from "@/lib/black-friday";
import { LEGAL_VERSION } from "@/lib/legal";
import { NextRequest, NextResponse } from "next/server";
import { CART_FLASH_COOKIE, cartFlashDeadline } from "@/lib/cart-flash-cookie";
import { activeCartFlashOffer, flashPrice, isShippingPromo, SHIPPING_PROMO_CODE, SHIPPING_PROMO_END, shippingPromoSavings } from "@/lib/cart-flash-offer";
import type Stripe from "stripe";
import { getProductById, getSettings, getNosLogo, getInventoryColors } from "@/lib/store";
import { getStripe, stripeConfigured } from "@/lib/stripe";
import { promotionCheckoutError, SHIPPING_PRODUCT_ID, shippingCoupon } from "@/lib/promotion-details";
import { publicColorName } from "@/lib/colors";
import { billableProductWeight, hasMissingProductWeight } from "@/lib/free-shipping";
import { calculateShippingCents, parseShippingRates } from "@/lib/shipping";
import { getPickupPoint } from "@/lib/pickup";
import type { CheckoutCustomer, FulfillmentMethod, QuantityDiscount } from "@/lib/types";
import { discountedUnitPriceCents, FLEXI_KEYCHAIN_SLUG } from "@/lib/quantity-discounts";
import { CLICKER_MAX_CAPS, CLICKER_MODELS, CLICKER_PRODUCT, CLICKER_PRODUCT_ID, GAME_SWITCH_BASE, GAME_SWITCH_CAPS, clickerCapCount, clickerPriceCents, isClickerModel } from "@/lib/clicker";
import type { ClickerConfiguration } from "@/lib/types";
import { HOLDER_SLUG } from "@/lib/custom-holder";

import { packCheckoutItems } from "@/lib/checkout-item-metadata";
import { isPersonalizedLamp, normalizeLampPersonalization } from "@/lib/lamp-personalization";

interface CheckoutItem {
  coffretConfiguration?: unknown;
  productId: string;
  variantId?: string;
  quantity: number;
  color: string;
  customName?: string;
  keychainChoice?: string;
  clickerConfiguration?: ClickerConfiguration;
  keychainConfiguration?: unknown;
}

interface CheckoutBody {
  journeySessionId?: string;
  termsAccepted?: boolean;
  termsVersion?: string;
  items: CheckoutItem[];
  customer?: Partial<CheckoutCustomer>;
  giftName?: string;
  promoCode?: string;
  flashOfferId?: string;
  note?: string;
  fulfillmentMethod?: FulfillmentMethod;
  pickupPointId?: string;
}

function normalizeCustomName(value: unknown, max = 24): string {
  return String(value ?? "").trim().replace(/\s+/g, " ").slice(0, max);
}

function text(value: unknown, max = 120): string {
  return String(value ?? "").trim().replace(/\s+/g, " ").slice(0, max);
}

function validateCustomer(
  input: Partial<CheckoutCustomer> | undefined,
  fulfillmentMethod: FulfillmentMethod
): CheckoutCustomer {
  const customer: CheckoutCustomer = {
    email: text(input?.email, 160).toLowerCase(),
    firstName: text(input?.firstName, 80),
    lastName: text(input?.lastName, 80),
    phone: text(input?.phone, 40),
    addressLine1: text(input?.addressLine1, 160),
    addressLine2: text(input?.addressLine2, 160),
    postalCode: text(input?.postalCode, 20),
    city: text(input?.city, 100),
    country: text(input?.country || "RE", 2).toUpperCase(),
  };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(customer.email)) {
    throw new Error("Indiquez une adresse e-mail valide.");
  }
  if (!customer.firstName || !customer.lastName) {
    throw new Error("Indiquez votre prénom et votre nom.");
  }
  if (!customer.phone) throw new Error("Indiquez votre téléphone.");
  if (
    fulfillmentMethod === "delivery" &&
    (!customer.addressLine1 || !customer.postalCode || !customer.city)
  ) {
    throw new Error("Complétez votre adresse de livraison.");
  }
  return customer;
}

export async function POST(req: NextRequest) {
  const reference = crypto.randomUUID();
  let response: NextResponse;
  try { response = await prepareCheckout(req); }
  catch {
    response = NextResponse.json({ error: "Impossible de préparer le paiement. Réessayez dans un instant.", code: "SERVER_ERROR" }, { status: 500 });
  }
  response.headers.set("X-Checkout-Reference", reference);
  response.headers.set("Cache-Control", "no-store");
  if (!response.ok) {
    const { code } = await response.clone().json();
    console.error("[Checkout failure]", { reference, code, status: response.status });
  }
  return response;
}

async function prepareCheckout(req: NextRequest) {
  const requestedAt = Date.now();
  if (!stripeConfigured()) {
    return NextResponse.json(
      {
        error:
          "Le paiement n'est pas encore activé sur cette boutique.",
        code: "PAYMENT_NOT_CONFIGURED",
      },
      { status: 503 }
    );
  }

  let validationCode: CheckoutErrorCode = "INVALID_CART";
  let items: CheckoutItem[];
  let customer: CheckoutCustomer;
  let promoCode = "";
  let flashOfferId = "";
  let journeyId: string | undefined;
  let orderNote = "";
  let giftName = "";
  let termsAccepted = false;
  let fulfillmentMethod: FulfillmentMethod = "delivery";
  let pickupPointId = "";
  try {
    const body = (await req.json()) as CheckoutBody;
    validationCode = "TERMS_REQUIRED";
    termsAccepted = body.termsAccepted === true && body.termsVersion === LEGAL_VERSION;
    if (!termsAccepted && !(Array.isArray(body.items) && body.items.some(item => item?.productId === "custom-holder"))) {
      throw new Error("Acceptez les conditions générales de vente à jour avant de continuer.");
    }
    journeyId = typeof body.journeySessionId === "string" && UUID.test(body.journeySessionId) ? body.journeySessionId : undefined;
    validationCode = "INVALID_CART";
    items = body.items;
    if (!Array.isArray(items) || items.length === 0) throw new Error();
    fulfillmentMethod = body.fulfillmentMethod === "pickup" ? "pickup" : "delivery";
    pickupPointId = text(body.pickupPointId, 80);
    validationCode = "INVALID_CUSTOMER";
    customer = validateCustomer(body.customer, fulfillmentMethod);
    promoCode = text(body.promoCode, 80);
    flashOfferId = text(body.flashOfferId, 60);
    orderNote = text(body.note, 500);
    giftName = text(body.giftName, 100);
    validationCode = "GIFT_NAME_INVALID";
    if (giftName && (giftName.length > 24 || !/^[\p{L}\p{M} '’‐-]+$/u.test(giftName))) throw new Error("Le prénom du cadeau doit contenir 1 à 24 lettres, espaces ou tirets.");
  } catch (e) {
    return NextResponse.json(
      {
        code: validationCode,
        error:
          e instanceof Error && e.message
            ? e.message
            : "Panier ou coordonnées client invalides.",
      },
      { status: 400 }
    );
  }

  const settings = await getSettings();
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  const pickupPoint =
    fulfillmentMethod === "pickup"
      ? getPickupPoint(settings.pickup_points_json, pickupPointId)
      : null;
  if (fulfillmentMethod === "pickup" && !pickupPoint) {
    return NextResponse.json(
      { code: "PICKUP_UNAVAILABLE", error: "Choisissez un point de retrait disponible." },
      { status: 400 }
    );
  }

  // Prix relus côté serveur — on ne fait jamais confiance au client
  const lineItems: {
    price_data: {
      currency: string;
      unit_amount: number;
      product_data: { name: string; description?: string; images?: string[] };
    };
    quantity: number;
  }[] = [];
  const metadataItems: { p: string; q: number; c: string; u: number; n?: string; v?: string; k?: string; d?: string; h?: KeychainConfiguration; b?: import("@/lib/coffrets").CoffretConfiguration }[] = [];
  const holderSelections = items.filter(item => item?.productId === "custom-holder");
  const holderRequests = new Map<string, import("@/lib/custom-holder").HolderRequest>();
  let holderAccountId = "";
  let holderDemo = false;
  if (holderSelections.length) {
    const { getCustomerSession } = await import("@/lib/customer-auth");
    const { getHolderRequest } = await import("@/lib/store");
    const { canAddHolderToCart, isHolderDemo } = await import("@/lib/holder-cart");
    const account = await getCustomerSession();
    if (!account || account.email.trim().toLowerCase() !== customer.email) {
      return NextResponse.json({ code: "PERSONALIZATION_INVALID", error: "Connectez-vous avec l’adresse du compte qui a demandé la personnalisation et utilisez-la pour la commande." }, { status: 403 });
    }
    holderAccountId = account.id;
    if (holderSelections.length > 10) return NextResponse.json({ code: "INVALID_CART", error: "Ajoutez au maximum 10 demandes personnalisées par commande." }, { status: 400 });
    for (const item of holderSelections) {
      const id = item.variantId ?? "";
      if (!/^[a-z0-9]{15}$/.test(id) || holderRequests.has(id)) return NextResponse.json({ code: "INVALID_CART", error: "Une demande personnalisée ne peut figurer qu’une fois dans le panier." }, { status: 400 });
      const holder = await getHolderRequest(id);
      if (!holder || !canAddHolderToCart(holder, account.id) || holder.quantity !== item.quantity) {
        return NextResponse.json({ code: "PERSONALIZATION_INVALID", error: "Une personnalisation a changé ou n’est plus disponible. Ouvrez votre espace client pour actualiser le panier." }, { status: 409 });
      }
      holderRequests.set(id, holder);
      holderDemo ||= isHolderDemo(holder);
    }
  }
  if (!termsAccepted && !holderDemo) return NextResponse.json({ code: "TERMS_REQUIRED", error: "Acceptez les conditions générales de vente à jour avant de continuer." }, { status: 400 });
  let gtaGiftEligible = false;
  let hasMonster = false;
  let subtotalCents = 0;
  let totalWeightGrams = 0;
  let physicalWeightGrams = 0;
  let missingBillableWeight = false;

  let inventory: ColorAvailability[] | undefined;
  const flexiLines: { index: number; basePrice: number; discounts: QuantityDiscount[]; quantity: number }[] = [];
  for (const item of items) {
    if (item.productId === "custom-holder") {
      const { holderCartItem } = await import("@/lib/holder-cart");
      const holder = holderRequests.get(item.variantId!)!;
      const cart = holderCartItem(holder);
      subtotalCents += cart.priceCents * cart.quantity;
      totalWeightGrams += cart.weightGrams * cart.quantity;
      physicalWeightGrams += cart.weightGrams * cart.quantity;
      lineItems.push({ price_data: { currency: "eur", unit_amount: cart.priceCents, product_data: { name: cart.name, description: `${cart.variantName} · ${cart.color} · Demande validée` } }, quantity: cart.quantity });
      metadataItems.push({ p: cart.productId, v: holder.id, q: cart.quantity, c: cart.color, u: cart.priceCents });
      continue;
    }
    if (item.productId === "voiture-miniature") {
      const { payableMiniature } = await import("@/lib/miniature-requests");
      const { miniatureCartItem } = await import("@/lib/miniature-product");
      const id = item.variantId ?? "";
      const design = payableMiniature(id);
      if (!design || item.quantity !== 1 || metadataItems.some(line => line.p === item.productId && line.v === id))
        return NextResponse.json({error:"Cette demande de miniature est indisponible ou déjà ajoutée."},{status:409});
      const cart = miniatureCartItem(id,design.model);
      subtotalCents += cart.priceCents;
      missingBillableWeight = true;
      lineItems.push({price_data:{currency:"eur",unit_amount:cart.priceCents,product_data:{name:cart.name,description:design.model}},quantity:1});
      metadataItems.push({p:cart.productId,v:id,n:design.model,q:1,c:"",u:cart.priceCents});
      continue;
    }
    if (item.productId === "cadre-chien") {
      const { getDogFrame, getInventoryColors } = await import("@/lib/store");
      const { dogFrameItem } = await import("@/lib/dog-frame");
      const design = await getDogFrame(item.variantId ?? "");
      if (!design || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 99)
        return NextResponse.json({error:"Le cadre ou sa quantité est invalide."},{status:400});
      const colors = await getInventoryColors();
      if (![design.configuration.frameId,design.configuration.backgroundId].every(id=>colors.some(c=>c.id===id && c.stockGrams>0)))
        return NextResponse.json({error:"Un coloris de votre cadre est en rupture de stock."},{status:409});
      const cart = dogFrameItem(design.id,design.configuration);
      subtotalCents += cart.priceCents * item.quantity;
      missingBillableWeight = true;
      lineItems.push({price_data:{currency:"eur",unit_amount:cart.priceCents,product_data:{name:cart.name,description:cart.variantName+" · "+cart.color}},quantity:item.quantity});
      metadataItems.push({p:cart.productId,v:design.id,q:item.quantity,c:cart.color,u:cart.priceCents});
      continue;
    }
    if (item.productId === "coffrets-bijoux") {
      try {
        const { coffretQuote, coffretLineId, coffretLabel, coffretDetails } = await import("@/lib/coffrets");
        const quote = coffretQuote(item.coffretConfiguration, item.quantity);
        const c = quote.configuration;
        subtotalCents += quote.totalCents;
        totalWeightGrams += quote.weightGrams * quote.quantity;
        physicalWeightGrams += quote.weightGrams * quote.quantity;
        lineItems.push({price_data:{currency:"eur",unit_amount:quote.priceCents,product_data:{name:coffretLabel(c),description:coffretDetails(c).map(d => `${d.label} : ${d.value}`).join(" · ")}},quantity:quote.quantity});
        metadataItems.push({p:item.productId,q:quote.quantity,c:c.couleur || "",u:quote.priceCents,v:coffretLineId(c),b:c});
      } catch (cause) {
        return NextResponse.json({code:"PERSONALIZATION_INVALID",error:cause instanceof Error ? cause.message : "Configuration de coffret invalide."},{status:400});
      }
      continue;
    }
    const record = item.productId === CLICKER_PRODUCT_ID ? CLICKER_PRODUCT : await getProductById(item.productId);
    const product = record && withPublicProductName(record);
    if (!product || !product.active) {
      return NextResponse.json(
        { code: "PRODUCT_UNAVAILABLE", error: "Un article du panier n'est plus disponible." },
        { status: 400 }
      );
    }
    if (product.slug === HOLDER_SLUG) return NextResponse.json({code:"VALIDATION_REQUIRED",error:"Ce produit personnalisé nécessite une demande validée. Payez-le depuis votre espace client."},{status:400});
    let keychainConfiguration: KeychainConfiguration | undefined;
    if (product.id === KEYCHAIN_ID) {
      try {
        inventory ??= await getInventoryColors({ includeInactive: true });
        keychainConfiguration = validateKeychainColors(item.keychainConfiguration, inventory);
        await validateKeychainGeometry(keychainConfiguration);
      } catch {
        return NextResponse.json({ code: "PERSONALIZATION_INVALID", error: "Vérifiez le prénom, la police et les couleurs en stock de votre porte-clés." }, { status: 400 });
      }
    }
    const activeVariants = product.variants.filter((variant) => variant.active);
    const variant = activeVariants.find((candidate) => candidate.id === text(item.variantId, 80));
    if (activeVariants.length > 0 && !variant) {
      return NextResponse.json(
        { code: "VARIANT_REQUIRED", error: `Choisissez un modèle disponible pour « ${product.name} ».` },
        { status: 400 }
      );
    }
    const selectedStock = product.slug === "lettre-de-naissance-personnalisee" ? 20 : variant?.stock ?? product.stock;
    const selectedWeight = variant?.weightGrams || product.weightGrams;
    const selectedPrice = variant?.priceCents || product.priceCents;
    const maxQuantity = product.preorder ? 20 : selectedStock;
    const quantity = Math.max(1, Math.min(Number(item.quantity) || 1, maxQuantity));
    if (selectedStock <= 0 && !product.preorder) {
      return NextResponse.json(
        { code: "OUT_OF_STOCK", error: `« ${product.name} » est épuisé pour le moment.` },
        { status: 400 }
      );
    }
    const monsterParts = product.slug === "porte-canette-monster" ? parseMonsterColors(item.color) : undefined;
    if(product.slug === "porte-canette-monster" && item.color?.startsWith("Multicolore") && !monsterParts) return NextResponse.json({code:"COLOR_INVALID",error:"Vérifiez les trois couleurs du porte-boisson Griffe."},{status:400});
    const orderColor = keychainConfiguration ? `${keychainConfiguration.baseColorName} / ${keychainConfiguration.textColorName}` : publicColorName(item.color || "");
    if (product.category !== "lunette" && product.id !== CLICKER_PRODUCT_ID && product.id !== KEYCHAIN_ID && (product.colors?.length || usesInventoryPalette(product))) {
      try { inventory ??= await getInventoryColors({ includeInactive: true }); }
      catch { return NextResponse.json({ code: "INVENTORY_UNAVAILABLE", error: "Impossible de vérifier la disponibilité des couleurs. Réessayez dans un instant." }, { status: 503 }); }
      const palette = usesInventoryPalette(product) ? availableInventoryPalette(inventory) : variant?.colors?.length ? variant.colors : product.colors;
      const requestedColors=monsterParts ? monsterColorNames(orderColor) : [orderColor];
      for(const requested of requestedColors) {
        if(isMonsterPremium(monsterParts) && requested === "Argenté")continue;
        const selectedColor = palette.find(color => colorKey(color.name) === colorKey(requested));
        if (!selectedColor) return NextResponse.json({ code: "COLOR_INVALID", error: `Choisissez un coloris disponible pour « ${product.name} ».` }, { status: 400 });
        if (!inventoryColorAvailable(selectedColor, inventory)) return NextResponse.json({ code: "COLOR_OUT_OF_STOCK", error: `Le coloris ${requested} est en rupture de stock. Choisissez une autre couleur pour « ${product.name} ».` }, { status: 400 });
      }
    }
    if (product.slug === NOS_SLUG) {
      if (!product.colors.some(color => publicColorName(color.name) === orderColor)) return NextResponse.json({code:"COLOR_INVALID",error:"Choisissez un coloris disponible pour le NOS : noir, rose ou blanc."},{status:400});
      if (product.namePersonalizationEnabled && String(item.customName ?? "").trim().replace(/\s+/g," ").length > NOS_TEXT_MAX) return NextResponse.json({code:"PERSONALIZATION_INVALID",error:`Le texte NOS doit contenir ${NOS_TEXT_MAX} caractères maximum.`},{status:400});
    }
    const personalizedLamp = isPersonalizedLamp(product.slug);
    const customName = keychainConfiguration ? keychainLabel(keychainConfiguration) : personalizedLamp ? normalizeLampPersonalization(product.slug, item.customName)
      : product.namePersonalizationEnabled ? normalizeCustomName(item.customName, product.slug === NOS_SLUG ? NOS_TEXT_MAX : 24) : "";
    const nosLogo = product.slug === NOS_SLUG ? nosLogoId(customName) : null;
    if (nosLogo && !(await getNosLogo(nosLogo))) return NextResponse.json({code:"LOGO_NOT_FOUND",error:"Votre logo NOS est introuvable. Importez-le à nouveau depuis la fiche produit."},{status:400});
    if (personalizedLamp && !customName) {
      return NextResponse.json({ code: "PERSONALIZATION_INVALID", error: `Complétez la personnalisation de « ${product.name} ».` }, { status: 400 });
    }
    if(product.slug === "lettre-de-naissance-personnalisee") {
      const detailPalette=availableInventoryPalette(inventory||[]);
      if(birthLetterDetailColors(customName).some(name=>!detailPalette.some(color=>colorKey(color.name)===colorKey(name))))return NextResponse.json({code:"COLOR_OUT_OF_STOCK",error:"Choisissez des couleurs disponibles pour le fond et le dessus des éléments."},{status:400});
    }
    let clicker: ClickerConfiguration | undefined;
    if (product.id === CLICKER_PRODUCT_ID) {
      const config = item.clickerConfiguration;
      if (!config || typeof config.text !== "string" || (!config.text.trim() && !config.symbol) ||
        (config.symbol !== undefined && (typeof config.symbol !== "string" || Array.from(config.symbol).length > 1)) ||
        !config.baseColor || !config.capColor || !config.letterColor) {
        return NextResponse.json({ code: "PERSONALIZATION_INVALID", error: "La configuration du clicker est incomplète." }, { status: 400 });
      }
      const characterCount = clickerCapCount(config.text, config.symbol);
      if (characterCount > CLICKER_MAX_CAPS) {
        return NextResponse.json({ code: "PERSONALIZATION_INVALID", error: `Le clicker peut contenir jusqu’à ${CLICKER_MAX_CAPS} touches, symbole compris.` }, { status: 400 });
      }
      const { model } = config;
      if (model !== undefined && !isClickerModel(model)) {
        return NextResponse.json({ code: "PERSONALIZATION_INVALID", error: "Choisis un modèle de clicker disponible." }, { status: 400 });
      }
      if (model === "game-switch") {
        const leftColor = publicColorName(text(config.leftColor, 60));
        const rightColor = publicColorName(text(config.rightColor, 60));
        if (!leftColor || !rightColor) return NextResponse.json({ code: "PERSONALIZATION_INVALID", error: "Choisis une couleur pour chaque côté du Game Switch." }, { status: 400 });
        clicker = { ...config, characterCount, baseColor: GAME_SWITCH_BASE.name, capColor: GAME_SWITCH_CAPS.name, leftColor, rightColor };
      } else {
        clicker = { ...config, characterCount };
      }
    }
    const checkoutColor = clicker?.model === "game-switch" ? clicker.baseColor : orderColor;
    const keychainChoice = product.slug === "porte-canette-monster" ? MONSTER_GIFT : "";
    hasMonster ||= Boolean(keychainChoice);
    const optionParts = [
      variant?.name || "",
      checkoutColor,
      clicker?.model ? CLICKER_MODELS[clicker.model].label : "",
      clicker ? `Texte : ${text(clicker.text, 14)}` : "",
      clicker ? `Caps : ${text(clicker.capColor, 60)}` : "",
      clicker ? `Lettres : ${text(clicker.letterColor, 60)}` : "",
      clicker?.model === "game-switch" ? `Côté gauche : ${clicker.leftColor} · Côté droit : ${clicker.rightColor}` : "",
      clicker ? `Symbole : ${text(clicker.symbol || "aucun", 30)}` : "",
      customName ? `Personnalisation : ${customName}` : "",
      keychainChoice ? `Porte-clés offert : ${monsterGiftLabel(keychainChoice, monsterParts?.claws || publicColorName(item.color))}` : "",
    ].filter(Boolean);
    const discounts = variantQuantityDiscounts(product, variant?.id);
    if (product.slug === FLEXI_KEYCHAIN_SLUG) {
      flexiLines.push({ index: lineItems.length, basePrice: selectedPrice, discounts, quantity });
    }
    const unitAmount =
      discountedUnitPriceCents(clicker ? clickerPriceCents(clicker.characterCount) : selectedPrice, discounts, quantity) +
      (customName && !personalizedLamp ? product.namePersonalizationPriceCents : 0) +
      (monsterParts ? MONSTER_MULTICOLOR_CENTS : 0);
    gtaGiftEligible ||= qualifiesForGtaGift({slug: product.slug, priceCents: unitAmount});
    subtotalCents += unitAmount * quantity;
    const pricedProduct = { ...product, weightGrams: selectedWeight };
    physicalWeightGrams += (selectedWeight || 0) * quantity;
    totalWeightGrams += billableProductWeight(pricedProduct, quantity);
    missingBillableWeight ||= hasMissingProductWeight(pricedProduct);
    lineItems.push({
      price_data: {
        currency: "eur",
        unit_amount: unitAmount,
        product_data: {
          name: optionParts.length
            ? `${product.name} — ${optionParts.join(" · ")}`
            : product.name,
          description: product.preorder ? product.category === "gta-6" ? "Fabrication sur commande" : "Pré-commande · bientôt disponible" : undefined,
          images: product.images[0]?.startsWith("http")
            ? [product.images[0]]
            : undefined,
        },
      },
      quantity,
    });
    metadataItems.push({
      p: product.id,
      q: quantity,
      c: checkoutColor,
      u: unitAmount,
      ...(customName ? { n: customName } : {}),
      ...(variant ? { v: variant.id } : {}),
      ...(keychainChoice ? { k: keychainChoice } : {}),
      ...(clicker ? { d: JSON.stringify(clicker) } : {}),
      ...(keychainConfiguration ? { h: keychainConfiguration } : {}),
    });
  }

  const flexiQuantity = flexiLines.reduce((total, line) => total + line.quantity, 0);
  for (const { index, basePrice, discounts, quantity } of flexiLines) {
    const adjustment = discountedUnitPriceCents(basePrice, discounts, flexiQuantity)
      - discountedUnitPriceCents(basePrice, discounts, quantity);
    lineItems[index].price_data.unit_amount += adjustment;
    metadataItems[index].u += adjustment;
    subtotalCents += adjustment * quantity;
  }

  const blackFridayGiftEligible = hasMonster && isBlackFridayCode(promoCode);
  if (giftName && !gtaGiftEligible && !blackFridayGiftEligible && !settings.cart_name_gift_enabled) return NextResponse.json({ code: "GIFT_EXPIRED", error: "L’offre de porte-clés prénom est terminée. Actualisez votre panier pour continuer." }, { status: 400 });
  if (gtaGiftEligible) {
    lineItems.push({ price_data: { currency: "eur", unit_amount: 0, product_data: { name: `${GTA_GIFT_NAME} — offert`, description: "Un cadeau GTA par commande éligible." } }, quantity: 1 });
    if (giftName) lineItems.push({ price_data: { currency: "eur", unit_amount: 0, product_data: { name: `Porte-clés prénom « ${giftName} » · police GTA — offert` } }, quantity: 1 });
  }
  if (blackFridayGiftEligible && !gtaGiftEligible && giftName) {
    lineItems.push({ price_data: { currency: "eur", unit_amount: 0, product_data: { name: `Porte-clés prénom « ${giftName} » — offert` } }, quantity: 1 });
  }
  const shippingRates = parseShippingRates(settings.shipping_rates_json);
  const shipping = calculateShippingCents(totalWeightGrams || 1, shippingRates);
  const freeShipping =
    settings.free_shipping_threshold_cents > 0 &&
    subtotalCents >= settings.free_shipping_threshold_cents;
  let metropolitan = null;
  try {
    if (!pickupPoint && shippingZone(customer.country, customer.postalCode) === "FR_METROPOLITAN") metropolitan = metropolitanQuote(totalWeightGrams, physicalWeightGrams, missingBillableWeight, freeShipping, parseMetropolitanShipping(settings.metropolitan_shipping_rates_json));
  } catch (cause) { return NextResponse.json({ code: "SHIPPING_UNAVAILABLE", error: cause instanceof Error ? cause.message : "Livraison indisponible." }, { status: 400 }); }
  let shippingCents = metropolitan ? metropolitan.priceCents : pickupPoint || freeShipping
    ? 0
    : missingBillableWeight
      ? Math.max(settings.shipping_flat_cents, shipping.priceCents)
      : totalWeightGrams === 0
        ? 0
        : shipping.priceCents;

  if (holderRequests.size) {
    const { holderCartShipping } = await import("@/lib/holder-cart");
    shippingCents = holderCartShipping(shippingCents, [...holderRequests.values()].map(holder => holder.decision!.shippingCents), holderRequests.size < items.length, Boolean(pickupPoint));
    if (metropolitan) metropolitan = { ...metropolitan, priceCents: shippingCents };
  }
  if (holderDemo) return NextResponse.json({ simulation: true, subtotalCents, shippingCents, totalCents: subtotalCents + shippingCents });

  try {
    const stripe = getStripe();
    const promotionCode = promoCode && !findReward(promoCode) && !isShippingPromo(promoCode)
      ? (await stripe.promotionCodes.list({ code: promoCode, active: true, limit: 1, expand: ["data.promotion.coupon"] })).data[0]
      : undefined;
    const deliveryCoupon = promotionCode && shippingCoupon(promotionCode);
    const shippingLineCents = deliveryCoupon ? shippingCents : 0;
    if (deliveryCoupon) {
      if (!shippingCents || pickupPoint) return NextResponse.json({ code: "PROMO_INELIGIBLE", error: "Ce code nécessite une livraison payante." }, { status: 400 });
      flashOfferId = "";
      if (metropolitan) {
        const savings = Math.min(shippingCents, deliveryCoupon.amount_off ?? Math.round(shippingCents * (deliveryCoupon.percent_off ?? 0) / 100));
        metropolitan = { ...metropolitan, priceCents: shippingCents - savings };
      }
    }
    const shippingCode = isShippingPromo(promoCode);
    let shippingCodeSavings = 0;
    if (shippingCode) {
      promoCode = SHIPPING_PROMO_CODE;
      if (requestedAt >= SHIPPING_PROMO_END) return NextResponse.json({ code: "PROMO_INELIGIBLE", error: "Le code LIVRAISON50 a expiré." }, { status: 400 });
      shippingCodeSavings = shippingPromoSavings(shippingCents, !holderRequests.size && !pickupPoint);
      if (!shippingCodeSavings) return NextResponse.json({ code: "PROMO_INELIGIBLE", error: "LIVRAISON50 nécessite une livraison payante éligible." }, { status: 400 });
      flashOfferId = "";
      shippingCents -= shippingCodeSavings;
      if (metropolitan) metropolitan = { ...metropolitan, priceCents: shippingCents };
    }
    const flashOffer = flashOfferId ? activeCartFlashOffer(settings.cart_flash_offer_json, requestedAt) : null;
    if (flashOfferId) {
      const deadline = cartFlashDeadline(req.cookies.get(CART_FLASH_COOKIE)?.value, flashOfferId);
      if (!flashOffer || flashOffer.id !== flashOfferId || !deadline || requestedAt >= deadline || holderRequests.size ||
        (flashOffer.target === "shipping" && (pickupPoint || shippingCents === 0))) {
        return NextResponse.json({ code: "FLASH_OFFER_EXPIRED", error: "L’offre flash n’est plus disponible. Vérifiez le nouveau total avant de relancer le paiement." }, { status: 409 });
      }
      if (flashOffer.target === "shipping") {
        shippingCents = flashPrice(shippingCents, flashOffer.percent);
        if (metropolitan) metropolitan = { ...metropolitan, priceCents: shippingCents };
      } else {
        for (const [index, item] of metadataItems.entries()) {
          const unit = flashPrice(item.u, flashOffer.percent);
          subtotalCents -= (item.u - unit) * item.q;
          item.u = unit;
          lineItems[index].price_data.unit_amount = unit;
        }
      }
    }

    const discounts: NonNullable<Stripe.Checkout.SessionCreateParams["discounts"]> = [];

    const reward = findReward(promoCode);
    if (reward) {
      if (!rewardDiscount(promoCode, subtotalCents)) return NextResponse.json({ code: "PROMO_INELIGIBLE", error: `Récompense non applicable : ${reward.condition.toLowerCase()}, hors livraison et après remises automatiques.` }, { status: 400 });
      discounts.push({ coupon: await checkoutRewardCoupon(stripe, reward) });
    } else if (promoCode && !shippingCode) {
      if (!promotionCode) {
        return NextResponse.json(
          { code: "PROMO_INVALID", error: "Ce code promo n'est pas valide." },
          { status: 400 }
        );
      }
      const promotionError = promotionCheckoutError(promotionCode, subtotalCents);
      if (promotionError) return NextResponse.json({ code: "PROMO_INELIGIBLE", error: promotionError }, { status: 400 });
      discounts.push({ promotion_code: promotionCode.id });
    }

    const params: Stripe.Checkout.SessionCreateParams = {
      mode: "payment",
      ...(flashOffer ? { expires_at: Math.floor(Date.now() / 1000) + 31 * 60 } : {}),
      ...(holderRequests.size ? { payment_method_types: ["card"] } : {}),
      line_items: deliveryCoupon ? [...lineItems, { price_data: { product: SHIPPING_PRODUCT_ID, currency: "eur", unit_amount: shippingLineCents }, quantity: 1 }] : lineItems,
      customer_email: customer.email,
      shipping_options: deliveryCoupon ? undefined : [
        {
          shipping_rate_data: {
            type: "fixed_amount",
            fixed_amount: { amount: shippingCents, currency: "eur" },
            display_name: shippingCode ? "Livraison · LIVRAISON50 −50 %" : flashOffer?.target === "shipping" ? `Livraison · Offre flash −${flashOffer.percent} %` : holderRequests.size && !pickupPoint ? (shippingCents === 0 ? "Livraison offerte" : "Livraison groupée") : metropolitan ? (metropolitan.priceCents === 0 ? "Livraison offerte · métropole" : metropolitan.label) : pickupPoint
              ? `Retrait · ${pickupPoint.name}`
              : freeShipping
                ? "Envoi offert"
                : missingBillableWeight
                  ? "Envoi · tarif standard"
                : `Envoi suivi · ${shipping.label}`,
            delivery_estimate: {
              minimum: { unit: "business_day", value: 4 },
              maximum: { unit: "business_day", value: 8 },
            },
          },
        },
      ],
      phone_number_collection: { enabled: false },
      billing_address_collection: "auto",
      locale: "fr",
      metadata: {
        ...packCheckoutItems(metadataItems),
        ...(flashOffer ? { flashOffer: `${flashOffer.id}:${flashOffer.target}:${flashOffer.percent}` } : {}),
        ...(holderRequests.size ? { holderCart: "1", holderCustomerId: holderAccountId } : {}),
        termsVersion: LEGAL_VERSION, termsAcceptedAt: new Date().toISOString(),
        ...(metropolitan ? shippingQuoteMetadata(metropolitan) : {}),
        customerEmail: customer.email,
        customerFirstName: customer.firstName,
        customerLastName: customer.lastName,
        customerPhone: customer.phone,
        addressLine1: customer.addressLine1,
        addressLine2: customer.addressLine2,
        postalCode: customer.postalCode,
        city: customer.city,
        country: customer.country,
        fulfillmentMethod,
        pickupPointId: pickupPoint?.id ?? "",
        pickupPointName: pickupPoint?.name ?? "",
        pickupPointAddress: pickupPoint?.address ?? "",
        pickupPointSchedule: pickupPoint?.schedule ?? "",
        ...(shippingCode ? { shippingPromoSavingsCents: String(shippingCodeSavings) } : {}),
        ...(deliveryCoupon ? { shippingLineCents: String(shippingLineCents) } : {}),
        promoCode,
        orderNote,
        ...(gtaGiftEligible ? { giftOffer: GTA_GIFT_OFFER, ...(giftName ? { giftName } : {}) } : giftName ? { giftName, giftOffer: "name_keychain_v1" } : {}),
      },
      discounts: discounts.length ? discounts : undefined,
      success_url: `${siteUrl}/commande/succes?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${siteUrl}/commande/annulee`,
    };
    const session = holderRequests.size
      ? await (await import("@/lib/holder-cart-payment")).openHolderCartCheckout(stripe, params, [...holderRequests.values()], holderAccountId)
      : await stripe.checkout.sessions.create(params);

    try {
      const { attachReminderCheckout } = await import("@/lib/cart-reminder-service");
      await attachReminderCheckout(customer.email, session.id);
    } catch { console.error("[Cart reminder] Payment association unavailable"); }

    if (journeyId) {
      try {
        if (!await isAdmin()) {
        await recordPurchaseEvent({ eventId: crypto.randomUUID(), sessionId: journeyId, kind: "payment_started", checkoutId: session.id,
          items: metadataItems.map(i => ({ productId: i.p, quantity: i.q, unitPriceCents: i.u, ...(i.v ? {variantId:i.v} : {}) })),
        });
        }
      } catch { console.error("[Purchase journeys] Checkout attribution unavailable"); }
    }
    return NextResponse.json({ url: session.url });
  } catch (e) {
    if (e instanceof Error && e.name === "HolderCheckoutConflict") return NextResponse.json({ code: "PERSONALIZATION_INVALID", error: e.message }, { status: 409 });
    const stripeType = e && typeof e === "object" && "type" in e ? e.type : "";
    const code: CheckoutErrorCode = stripeType === "StripeAuthenticationError" || stripeType === "StripePermissionError" ? "STRIPE_CONFIGURATION"
      : stripeType === "StripeConnectionError" || stripeType === "StripeAPIError" || stripeType === "StripeRateLimitError" ? "STRIPE_UNAVAILABLE"
      : stripeType === "StripeInvalidRequestError" ? "STRIPE_REQUEST_INVALID" : "SERVER_ERROR";
    return NextResponse.json(
      { error: "Impossible de préparer le paiement. Réessayez dans un instant.", code },
      { status: 502 }
    );
  }
}
