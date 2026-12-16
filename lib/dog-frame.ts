export const frameShapes: Record<string, string> = {
  crown_heart: "Cœur couronné", heart_window: "Fenêtre en cœur", rococo_heart: "Cœur rococo",
  star: "Étoile baroque", shell: "Coquille classique", vine_portrait: "Vigne (portrait)",
  vine_landscape: "Vigne (paysage)", strawberry: "Jardin de fraises", royal_scroll: "Volutes royales",
  feather_wreath: "Couronne de plumes", quatrefoil: "Quadrilobe",
};
export const framePhotoLimit = 5 * 1024 * 1024;

export const dogFramePrices = { "130": 6500, "180": 7500 } as const;
export type DogFrameSize = keyof typeof dogFramePrices;
export type DogFrameColor = {id: string; name: string; hex: string; swatchImage?: string; available: boolean};
export type DogFrameDesign = {
  size: DogFrameSize; shape: string; frame: string; background: string;
  frameId: string; backgroundId: string; petName: string; note: string;
};
export function dogFrameItem(id: string, c: DogFrameDesign) {
  return {
    productId: "cadre-chien", slug: "cadre-chien", variantId: id,
    name: `Cadre portrait pour chien · ${c.size} mm`, variantName: frameShapes[c.shape],
    priceCents: dogFramePrices[c.size], color: `Cadre ${c.frame} · Fond ${c.background}`,
    customName: c.petName, image: `/frames/fr_${c.shape}.webp`, stock: 99, weightGrams: 0,
  };
}
