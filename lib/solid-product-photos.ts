import photos from "@/data/solid-product-photos.json";
import type { Product } from "./types";

const replacements: Record<string, string> = photos;

export function withSolidProductPhotos(product: Product): Product {
  const images = product.images.map(image => replacements[image] ?? image);
  return { ...product, images };
}
