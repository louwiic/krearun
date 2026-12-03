import type { CartItem, ClickerModel, Product } from "./types";

export const CLICKER_PRODUCT_ID = "clicker-studio";
export const CLICKER_PRICE_CENTS = 1200;
export const CLICKER_LONG_PRICE_CENTS = 1390;
export const CLICKER_STANDARD_CAPS = 10;
export const CLICKER_MAX_CAPS = 14;

export const CLICKER_MODELS = {
  classic: { label: "Classique", image: "/images/clicker-lyam-etoile.webp", width: 1254, height: 1254, description: "La base d’origine avec ses touches carrées." },
  articulated: { label: "Articulé", image: "/images/clicker-modele-articule-fond-uni.webp", width: 900, height: 600, backgroundColor: "#d0e8fb", description: "Des touches reliées par des articulations." },
  "game-switch": { label: "Game Switch", image: "/images/clicker-modele-game-switch-fond-uni.webp", width: 900, height: 600, backgroundColor: "#e4d8fa", description: "Base noire, touches blanches et deux côtés à personnaliser." },
  heart: { label: "Cœur", image: "/images/clicker-modele-coeur-fond-uni.webp", width: 900, height: 600, backgroundColor: "#fbe9ac", description: "Ton texte sur des touches en forme de cœur." },
  star: { label: "Étoile", image: "/images/clicker-modele-etoile-fond-uni.webp", width: 900, height: 600, backgroundColor: "#f1c8da", description: "Ton texte sur des touches en forme d’étoile." },
} as const satisfies Record<ClickerModel, { label: string; image: string; width: number; height: number; backgroundColor?: string; description: string }>;

export function isClickerModel(value: unknown): value is ClickerModel {
  return typeof value === "string" && Object.hasOwn(CLICKER_MODELS, value);
}

export function clickerShapeSymbol(model?: ClickerModel) {
  if (model === "heart") return "♥";
  if (model === "star") return "★";
}

export const GAME_SWITCH_BASE = { name: "Noir", hex: "#171717" };
export const GAME_SWITCH_CAPS = { name: "Blanc", hex: "#ffffff" };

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
