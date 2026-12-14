import templates from "../data/notice-templates.json" with { type: "json" };

export { templates };
export const fieldLabels = {
  warning: "Avertissements avant achat",
  reference: "Référence du modèle",
  material: "Matériau",
  dimensions: "Dimensions",
  maker: "Fabricant",
  address: "Adresse postale du fabricant",
  email: "E-mail du fabricant",
  euName: "Responsable dans l’UE",
  euAddress: "Adresse postale du responsable UE",
  euEmail: "E-mail du responsable UE",
  minAge: "Âge minimum (années)",
  compatibility: "Format de contenant compatible",
  kit: "Contenu du kit",
  tutorial: "Tutoriel",
  power: "Alimentation de la lampe",
  input: "Tension et courant d’entrée",
  adapter: "Entrée et sortie de l’adaptateur",
  supplied: "Équipement fourni et références",
  light: "Source lumineuse",
  socket: "Culot et type d’ampoule",
  watts: "Puissance maximale",
  replacement: "Remplacement",
  conditions: "Installation et nettoyage",
  filter: "Catégorie du filtre",
  uv: "Protection UV",
  polarized: "Polarisation et type de filtre",
  driving: "Restrictions de conduite",
  declaration: "Déclaration UE",
  url: "Télécharger la notice",
  version: "Version de la notice",
} as const;
export type Field = keyof typeof fieldLabels;
export type Values = Partial<Record<Field, string>>;
export interface PublishedNotice {
  values: Values;
  paragraphs: string[];
}
export type NoticeMap = Record<string, PublishedNotice>;
export interface NoticeDraft {
  values: Values;
  blocks: Partial<Record<keyof typeof templates, string>>;
  classification: string;
  justification: string;
  evidence: string;
  reviewer: string;
  checks?: string;
  edited?: boolean;
}
export interface NoticeRow {
  id: string;
  productKey: string;
  variantKey: string;
  draft: NoticeDraft;
  published: PublishedNotice | null;
  status: string;
  reviewedAt: string;
}
export const fidgetParts = [
  "cube-infini-articule",
  "etoile-a-dix-pointes",
  "mini-oeuf-de-dragon-articule",
  "cone-en-spirale",
  "baguette-au-poulpe-tournant",
];
export const packSlug = "pack-decouverte-5-fidgets";

export function suggestBlocks(
  slug: string,
  category: string,
  variant = "",
): (keyof typeof templates)[] {
  if (slug === "arbre-de-vie-prenoms") return [];
  if (slug.startsWith("lampe-") || category === "veilleuses") return ["L1"];
  if (category === "lunette") return ["V1"];
  if (slug === "clicker-studio" || slug.startsWith("clicker-"))
    return ["B0", "F1", "F3"];
  if (slug === "porte-cles-animaux-flexibles") return ["B0", "F1", "F2", "K1"];
  if (slug === packSlug || fidgetParts.includes(slug))
    return ["B0", "F1", "F2"];
  if (slug.startsWith("noel-thermoforme-"))
    return variant.includes("-kit") ? ["B0", "D3", "D4"] : ["B0", "D3"];
  if (slug.startsWith("support-telephone"))
    return slug.includes("porte-cles") ? ["B0", "A3", "K1"] : ["B0", "A3"];
  if (slug.startsWith("decapsuleur")) return ["B0", "A2"];
  if (
    category === "porte-boisson" ||
    /^porte-(boisson|monster|canette|verre)/.test(slug)
  )
    return ["B0", "A1"];
  if (category === "porte-cles" || slug.startsWith("porte-cles-"))
    return ["B0", "K1"];
  if (slug === "coffrets-bijoux" || category === "rangement")
    return variant === "poissons_seuls" ? ["B0"] : ["B0", "D2"];
  if (
    slug === "lettre-personnalisee" ||
    slug.startsWith("lettre-de-naissance") ||
    slug === "lot-figurines-peres-noel" ||
    (category === "deco" && slug.startsWith("personnalisation-mural"))
  )
    return ["B0", "D1"];
  if (category === "mignonerie") return ["B0", "F1"];
  return [];
}
export function newDraft(
  slug: string,
  category: string,
  variant = "",
): NoticeDraft {
  const blocks: NoticeDraft["blocks"] = {};
  for (const key of suggestBlocks(slug, category, variant))
    blocks[key] = templates[key].text;
  const modelNotes: Record<string, string> = {
    "cube-infini-articule":
      "Vérifier la course des charnières et les zones de fermeture.",
    "etoile-a-dix-pointes":
      "Vérifier les pointes et la course des éléments mobiles.",
    "mini-oeuf-de-dragon-articule":
      "Vérifier les segments mobiles et leurs fixations.",
    "cone-en-spirale": "Vérifier les pièces coulissantes et leur séparation.",
    "baguette-au-poulpe-tournant":
      "Vérifier le maintien du poulpe, des pièces tournantes et des embouts.",
    "arbre-de-vie-prenoms":
      "Confirmer si le modèle est éclairé avant d’attribuer D1 ou L1.",
  };
  const hints = [
    modelNotes[slug],
    blocks.F1 &&
      "Vérifier matériau, dimensions, pièces amovibles, public visé et éventuels aimants.",
    blocks.A1 &&
      "Vérifier le format compatible et le contact avec la boisson ou la bouche.",
    blocks.L1 &&
      "Vérifier montage, alimentation, équipement et justificatifs du modèle. Adapter L1 pour une alimentation à piles.",
    blocks.V1 &&
      "Obtenir la notice française, la déclaration et les caractéristiques du fournisseur.",
  ].filter(Boolean);
  const values: Values = {};
  if (blocks.F1)
    values.warning =
      "Manipuler sans forcer. Ne pas porter à la bouche. Tenir hors de portée des jeunes enfants.";
  if (blocks.D4)
    values.warning = "Mise en forme à chaud par un adulte. Risque de brûlure.";

  if (blocks.D4) {
    values.kit =
      "Pièces plates, moules réutilisables, connecteurs et cordon. Sèche-cheveux non fourni.";
    values.tutorial = "/tutoriels/boules-noel-thermoformees";
  }
  return {
    values,
    blocks,
    classification: "À examiner",
    justification: "",
    evidence: "",
    reviewer: "",
    checks: hints.join("\n"),
  };
}
export function projectNotice(draft: NoticeDraft): PublishedNotice {
  return {
    values: { ...draft.values },
    paragraphs: [...new Set(Object.values(draft.blocks).filter(Boolean))],
  };
}
