import { getProductById } from "./store";
import { CLICKER_MODELS } from "./clicker";
export const specialNotices = [
  { id: "clicker-studio", name: "Clicker Studio" },
  { id: "lettre-personnalisee", name: "Lettre et prénom à emboîter" },
  { id: "coffrets-bijoux", name: "Coffrets à bijoux tropicaux" },
  { id: "name-keychain", name: "Porte-clés prénom" },
];
export async function noticeTarget(id: string) {
  if (id === "lettre-personnalisee")
    return {
      id,
      slug: id,
      name: "Lettre et prénom à emboîter",
      category: "",
      variants: [],
    };
  if (id === "clicker-studio")
    return {
      id,
      slug: id,
      name: "Clicker Studio",
      category: "",
      variants: Object.entries(CLICKER_MODELS).map(([id, m]) => ({
        id,
        name: m.label,
      })),
    };
  if (id === "coffrets-bijoux")
    return {
      id,
      slug: id,
      name: "Coffrets à bijoux tropicaux",
      category: "",
      variants: [
        { id: "coffret_avec_poissons", name: "Coffret avec poissons" },
        { id: "poissons_seuls", name: "Poissons seuls" },
      ],
    };
  return getProductById(id);
}
