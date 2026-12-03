import type { CartItem, Product } from "./types";

export const CLICKER_PRODUCT_ID = "clicker-studio";
export const CLICKER_PRICE_CENTS = 1200;
export const CLICKER_LONG_PRICE_CENTS = 1390;
export const CLICKER_STANDARD_CAPS = 10;
export const CLICKER_MAX_CAPS = 14;

export function clickerCapCount(text: string, symbol = "") {
  return Array.from(text.normalize("NFC").toUpperCase()).length + Array.from(symbol).length;
}

export function clickerPriceCents(capCount: number) {
  return capCount > CLICKER_STANDARD_CAPS ? CLICKER_LONG_PRICE_CENTS : CLICKER_PRICE_CENTS;
}

export function withClickerCartPrice(item: CartItem): CartItem {
  const config = item.clickerConfiguration;
  if (item.productId !== CLICKER_PRODUCT_ID || !config || typeof config.text !== "string") return item;
  return { ...item, priceCents: clickerPriceCents(clickerCapCount(config.text, config.symbol)) };
}

export const CLICKER_PRODUCT: Product = {
  id: CLICKER_PRODUCT_ID,
  name: "Clicker Studio personnalisé",
  slug: "clicker-studio",
  tagline: "Un clicker composé rien que pour vous",
  description: "Clicker personnalisé fabriqué à la commande.",
  priceCents: CLICKER_PRICE_CENTS,
  category: "deco",
  images: ["/images/clicker-studio-product.png"],
  videoUrl: "",
  weightGrams: 30,
  colors: [],
  stock: 999,
  featured: false,
  active: true,
  isNew: true,
  preorder: true,
  partnerShared: false,
  namePersonalizationEnabled: false,
  namePersonalizationPriceCents: 0,
  variants: [],
  quantityDiscounts: [],
  createdAt: "",
  updatedAt: "",
};
