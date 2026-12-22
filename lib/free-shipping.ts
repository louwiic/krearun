import type { CartItem, Product, ShippingPolicy } from "./types";

const FREE_SHIPPING_SLUGS = new Set([
  "porte-cles-prenom",
  "porte-cles-gta-vi-palmiers",
  "porte-cles-gta-vi-r-etoile",
  "porte-cles-gta-vi-personnage",
  "porte-cles-gta-vi-logo",
  "porte-cles-gta-vi-vice-city",
  "porte-cle-coupe-du-monde-fifa",
  "porte-cles-sport-shaker",
  "porte-cles-sport-kettlebell",
  "porte-cles-sport-haltere",
  "porte-cles-sport-disque-50",
  "porte-cles-sport-disque-gym",
  "porte-cles-etui-anneaux",
  "porte-cles-etui-coeurs",
  "decapsuleur-a-levier",
  "decapsuleur-biere-dodo",
  "lunettes-ecaille-bourbon",
  "lunettes-retro-moka",
  "lunettes-ecaille-sunset",
  "lunettes-ovale-minuit",
  "lunettes-carree-eclipse",
  "lunettes-cristal-lagon",
]);

export function hasFreeShipping(slug: string, policy?: ShippingPolicy): boolean {
  return policy ? policy === "free" : FREE_SHIPPING_SLUGS.has(slug);
}

export function billableWeight(items: CartItem[]): number {
  return items.reduce(
    (total, item) =>
      total + (hasFreeShipping(item.slug, item.shippingPolicy) ? 0 : item.weightGrams * item.quantity),
    0
  );
}

export function hasMissingBillableWeight(items: CartItem[]): boolean {
  return items.some((item) => !hasFreeShipping(item.slug, item.shippingPolicy) && item.weightGrams <= 0);
}

export function billableProductWeight(product: Product, quantity: number): number {
  return hasFreeShipping(product.slug, product.shippingPolicy) ? 0 : (product.weightGrams || 0) * quantity;
}

export function hasMissingProductWeight(product: Product): boolean {
  return !hasFreeShipping(product.slug, product.shippingPolicy) && product.weightGrams <= 0;
}
