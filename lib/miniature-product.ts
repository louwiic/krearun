import type { CartItem } from "./types";

export const MINIATURE_PRICE_CENTS = 6000;
export const MINIATURE_PRICE_LABEL = `${MINIATURE_PRICE_CENTS / 100} €`;
export const MINIATURE_ID = "voiture-miniature";

export function miniatureCartItem(id: string, model: string): CartItem {
  return {
    productId: MINIATURE_ID, variantId: id, variantName: model, name: "Voiture en miniature personnalisée",
    slug: "creer-ta-voiture-en-miniature", priceCents: MINIATURE_PRICE_CENTS, color: "",
    image: "/products/voiture-miniature/avant.webp", stock: 1, quantity: 1, weightGrams: 0,
  };
}
